/**
 * Simulazione interattiva: avanza nel tempo a passi fissi e lascia cambiare i comandi delle valvole mentre
 * gira (pulsanti, solenoidi). Le pressioni si calcolano con un metodo implicito (`pressure.ts`), il moto dei
 * cilindri con due mezzi impulsi di forza, prima e dopo lo spostamento, e l'attrito implicito.
 *
 * Equazioni dei nodi e dei cilindri:
 *   dp/dt = nRT/V · ṁ − n p/V · dV/dt   (n = 1: aria a temperatura ambiente, `SimNetwork.exponent`)
 *   m ẍ = p_A A1 − p_B A2 − p_atm (A1 − A2) − carico − attrito − molla
 *
 * Il caso base (orifizi, volumi, cilindro con attrito coulombiano e viscoso) coincide con il prototipo in
 * src/solver/simulate.ts, che test/sim.test.ts usa come riferimento indipendente. Il prototipo non ha
 * attrito di primo distacco, ammortizzo, peso, bloccaggio, arresto a fine corsa né consumo d'aria: quelli
 * esistono solo qui.
 */
import { BAR, P_ATM, R_AIR, RHO_ANR } from "../solver/constants";
import { camHeld, camPressed, newLatch, type CamLatch } from "../model/cams";
import type { CylinderSpec, Orifice, Position, SimNetwork, Tunable, ValveSpec } from "./network";
import { PressureSolver } from "./pressure";
import { ElectricState, type ElectricSnapshot } from "./electric";
import { isElectric, isManual, profileForce, isMechanical, isOnePosition, isPilot, isReturn, isThreePosition, type Actuation, type Cam } from "../model/components";



/** velocità sotto la quale l'attrito vale quello statico [m/s] */
const STRIBECK_V = 0.01;

/** passo di calcolo [s] */
export const DT = 1e-4;

/**
 * Conduttanza dello scarico di una camera ammortizzata: lo spillo conico entra nella guarnizione e chiude il
 * passaggio libero `free` con continuità fino a lasciare solo la vite `screw`. `s` è la frazione del tratto
 * conico già percorsa (0 all'ingresso, da 1 in poi resta solo la vite). L'interpolazione è sul logaritmo, con un
 * raccordo morbido ai due capi, perché la conduttanza cambia di ordini di grandezza.
 */
export function cushionConductance(free: number, screw: number, s: number): number {
  if (s <= 0) return free;
  if (s >= 1) return screw;
  const k = s * s * (3 - 2 * s);
  return Math.exp(Math.log(free) + (Math.log(screw) - Math.log(free)) * k);
}
/** il circuito elettrico si aggiorna ogni millisecondo simulato */
export const ELECTRIC_EVERY = 10;
/** con un tempo di calcolo massimo l'orologio si legge ogni tanti passi */
export const CLOCK_EVERY = 20;

/** volume minimo di un nodo [m³]: senza volume non si può dire come cambia la pressione */
const MIN_VOLUME = 1e-9;
/** quante volte si può dimezzare un passo che non converge */
const MAX_SPLIT = 6;

export interface CylinderState {
  /** corsa percorsa [m] */
  x: number;
  /** velocità [m/s] */
  v: number;
  /** frazione di corsa 0..1 */
  fraction: number;
}

/** prefisso delle perdite tra i conteggi dei misuratori di portata */
const LEAK_PREFIX = "perdita:";
/** prefisso di silenziatori e scarichi con la loro resistenza tra i conteggi dei misuratori */
const VENT_PREFIX = "scarico:";
/** sotto questa velocità [m/s] un cilindro è fermo, per il consumo a riposo */
const STILL_SPEED = 1e-3;
/** i cilindri sono a riposo dopo essere stati fermi per questo tempo [s] */
export const REST_AFTER = 0.5;

export class Simulator {
  t = 0;
  /** tratti di passo in cui il calcolo delle pressioni non è riuscito (pressioni lasciate com'erano): deve restare 0 */
  unresolved = 0;
  /** pressione assoluta di ogni nodo [Pa]; i nodi fissi hanno quella imposta */
  private readonly P: Float64Array;
  /** corsa [m] e velocità [m/s] dei cilindri */
  private readonly x: Float64Array;
  private readonly v: Float64Array;
  private readonly solver: PressureSolver;
  /** indice di ogni cilindro per sigla */
  private readonly cylIndex = new Map<string, number>();
  /** posizione di ogni misuratore di portata, per sigla */
  private readonly meterIndex = new Map<string, number>();
  /** per ogni orifizio il suo misuratore, o −1 */
  private readonly meterOfOrifice: Int32Array;
  /** 1 per gli orifizi delle perdite: il loro conteggio somma la portata in valore assoluto */
  private readonly absMeter: Uint8Array;
  /** portata di ogni misuratore nell'ultimo passo [kg/s] e massa passata dall'inizio [kg] */
  private readonly meterRate: Float64Array;
  private readonly meterMass: Float64Array;
  /** portata dalle alimentazioni nell'ultimo passo [kg/s] e massa uscita dall'inizio [kg] */
  private airRate = 0;
  private airMass = 0;
  // memoria di lavoro del passo, allocata una volta sola
  private readonly volume: Float64Array;
  private readonly nextVolume: Float64Array;
  private readonly target: Float64Array;
  private readonly gain: Float64Array;
  private readonly conductance: Float64Array;
  /** ultimo istante in cui un cilindro si muoveva [s] */
  private movedAt = 0;
  /** nodi a pressione imposta sopra l'atmosfera: le alimentazioni */
  private supplyNodes: number[] = [];
  private readonly RT: number;
  /** posizione corrente di ogni valvola */
  readonly positions: Position[];
  /** cambi di casella in corso: casella di arrivo e istante del comando, per valvola */
  private readonly moving = new Map<number, { to: Position; since: number }>();
  /** comandi esterni (pulsante premuto, solenoide eccitato) per lato */
  private readonly commands = new Map<string, boolean>();
  /** rulli con la commutazione mantenuta ("S1.14") */
  private readonly held = new Map<string, CamLatch>();
  /** comandi manuali ausiliari dei solenoidi azionati, per lato */
  private readonly overrides = new Map<string, boolean>();
  /** circuito elettrico di comando (null se lo schema non ne ha) */
  readonly electric: ElectricState | null;
  private stepCount = 0;

  constructor(readonly net: SimNetwork) {
    this.RT = R_AIR * net.temperature;
    this.meterOfOrifice = new Int32Array(net.orifices.length).fill(-1);
    this.absMeter = new Uint8Array(net.orifices.length);
    net.orifices.forEach((o, k) => {
      // le perdite usano lo stesso conteggio dei misuratori, con la chiave "perdita:…"; più orifizi della
      // stessa perdita (i due raccordi di una linea) si sommano
      const key = o.meter ?? (o.leak !== undefined ? LEAK_PREFIX + o.leak
        : o.vent !== undefined ? VENT_PREFIX + o.vent : undefined);
      if (key === undefined) return;
      if (!this.meterIndex.has(key)) this.meterIndex.set(key, this.meterIndex.size);
      this.meterOfOrifice[k] = this.meterIndex.get(key)!;
      // l'aria di una perdita o di uno scarico conta sempre positiva: esce dall'impianto in pressione o vi
      // entra sotto vuoto
      if (o.meter === undefined) this.absMeter[k] = 1;
    });
    this.meterRate = new Float64Array(this.meterIndex.size);
    this.meterMass = new Float64Array(this.meterIndex.size);
    this.P = new Float64Array(net.nodeCount).fill(P_ATM);
    this.volume = new Float64Array(net.nodeCount);
    this.nextVolume = new Float64Array(net.nodeCount);
    this.target = new Float64Array(net.nodeCount);
    this.gain = new Float64Array(net.nodeCount);
    this.conductance = new Float64Array(net.orifices.length);
    this.syncFixed();
    this.solver = new PressureSolver(net);
    net.cylinders.forEach((c, i) => this.cylIndex.set(c.id, i));
    this.x = Float64Array.from(net.cylinders, (c) => c.x0 ?? 0);
    this.v = new Float64Array(net.cylinders.length);
    this.volumes(this.volume);
    this.positions = net.valves.map((v) => v.initial);
    for (const v of net.valves) for (const side of v.startCommands ?? []) this.commands.set(`${v.id}.${side}`, true);
    for (const v of net.valves) {
      if (v.cam14?.hold) this.held.set(`${v.id}.14`, newLatch());
      if (v.cam12?.hold) this.held.set(`${v.id}.12`, newLatch());
    }
    this.electric = net.electric ? new ElectricState(net.electric) : null;
    this.updateElectric();
    this.updateValves();
  }

  /** Regolazione `param` del componente `id` (riduttore, strozzatore, ritardo...), se c'è. */
  tunable(id: string, param: string): Tunable | undefined {
    return this.net.tunables.find((t) => t.id === id && t.param === param);
  }

  /**
   * Cambia una regolazione mentre la simulazione gira; il valore resta nel suo campo. Vale anche dopo
   * un riavvio, perché sta nella rete compilata. Restituisce il valore applicato.
   */
  setTunable(id: string, param: string, value: number): number | null {
    const t = this.tunable(id, param);
    if (!t || !Number.isFinite(value)) return null;
    t.value = Math.min(t.max, Math.max(t.min, value));
    t.apply(t.value);
    this.syncFixed(); // la pressione di un'alimentazione sta tra i nodi fissi
    return t.value;
  }

  /** Aziona a mano un pulsante, un interruttore o un finecorsa elettrico (premuto o rilasciato). */
  setSwitch(id: string, on: boolean): void {
    if (!this.electric) return;
    this.electric.setManual(id, on);
    this.updateElectric();
    this.updateValves();
  }

  switchState(id: string): boolean {
    return this.electric?.manualState(id) ?? false;
  }

  /** Stato del circuito elettrico (bobine eccitate, contatti, potenziali), o null. */
  electricState(): ElectricSnapshot | null {
    return this.electric?.snapshot ?? null;
  }

  /** Il solenoide è comandato da una bobina del circuito elettrico (e non si aziona a clic). */
  isDriven(valveId: string, side: "14" | "12"): boolean {
    return this.electric?.drive(`${valveId}.${side}`) !== undefined;
  }

  private updateElectric(): void {
    if (!this.electric) return;
    const P = this.P;
    this.electric.update({
      t: this.t,
      cylinder: (id) => this.cylinder(id),
      gauge: (n) => P[n]! - P_ATM,
      converter: (id) => this.converterInput(id),
    });
  }

  /** Imposta un comando esterno: lato "14" o "12" di una valvola, attivo o no. */
  setCommand(valveId: string, side: "14" | "12", active: boolean): void {
    this.commands.set(`${valveId}.${side}`, active);
    this.updateValves();
  }

  command(valveId: string, side: "14" | "12"): boolean {
    return this.commands.get(`${valveId}.${side}`) ?? false;
  }

  /** Aziona il comando manuale ausiliario di un solenoide (anche se il solenoide segue una bobina). */
  setOverride(valveId: string, side: "14" | "12", active: boolean): void {
    this.overrides.set(`${valveId}.${side}`, active);
    this.updateValves();
  }

  override(valveId: string, side: "14" | "12"): boolean {
    return this.overrides.get(`${valveId}.${side}`) ?? false;
  }

  /**
   * Avanza di `duration` secondi (a passi di {@link DT}). Con `budgetMs` si ferma prima se il calcolo supera quel
   * tempo (per non bloccare la pagina con schemi grandi). Restituisce il tempo simulato davvero percorso [s].
   */
  advance(duration: number, budgetMs = Infinity): number {
    const steps = Math.max(1, Math.round(duration / DT));
    const start = budgetMs < Infinity ? performance.now() : 0;
    let i = 0;
    while (i < steps) {
      this.step();
      i++;
      // l'orologio si legge ogni 20 passi (2 ms simulati): leggerlo a ogni passo costerebbe
      if (i % CLOCK_EVERY === 0 && budgetMs < Infinity && performance.now() - start > budgetMs) break;
    }
    return i * DT;
  }

  /** Pressione assoluta di ogni nodo [Pa]. */
  pressures(): number[] {
    return Array.from(this.P);
  }

  private syncFixed(): void {
    for (const [n, p] of this.net.fixed) this.P[n] = p;
    // un'alimentazione partita da 0 bar conta da quando sale; una scesa a 0 resta tra le alimentazioni
    for (const [n, p] of this.net.fixed) if (p > P_ATM + 1 && !this.supplyNodes.includes(n)) this.supplyNodes.push(n);
  }

  /** Pressione relativa [bar] su una porta ("C1.A"). */
  gauge(port: string): number {
    const n = this.net.portNode[port];
    if (n === undefined) return 0;
    return (this.P[n]! - P_ATM) / BAR;
  }

  cylinder(id: string): CylinderState | undefined {
    const i = this.cylIndex.get(id);
    if (i === undefined) return undefined;
    const x = this.x[i]!, v = this.v[i]!;
    return { x, v, fraction: x / this.net.cylinders[i]!.stroke };
  }

  /** Forza delle pressioni nelle camere del cilindro [N], senza attriti né molla: positiva se spinge fuori lo stelo. */
  pressureForce(id: string): number | undefined {
    const i = this.cylIndex.get(id);
    if (i === undefined) return undefined;
    const c = this.net.cylinders[i]!, P = this.P;
    return (P[c.capNode]! - P_ATM) * c.A1 - (P[c.rodNode]! - P_ATM) * c.A2;
  }

  /**
   * Grandezza letta dal convertitore `id`, in unità SI (°C per la temperatura): pressione relativa, portata da 1 a 2,
   * posizione, velocità senza verso o forza del cilindro. `undefined` se non legge niente (livello, cilindro mancante).
   */
  converterInput(id: string): number | undefined {
    const c = this.net.converters.find((x) => x.id === id);
    if (!c) return undefined;
    const cyl = c.comp.cylinder ?? "";
    switch (c.input) {
      case "P": return this.gauge(c.port!) * BAR;
      case "F": return (this.meterFlow(id) ?? 0) / 60000;
      case "T": return this.net.temperature - 273.15;
      case "G": return this.cylinder(cyl)?.x;
      case "S": { const v = this.cylinder(cyl)?.v; return v === undefined ? undefined : Math.abs(v); }
      case "W": return this.pressureForce(cyl);
      case "L": return undefined;
    }
  }

  /** Aria consumata dall'inizio della simulazione, in litri normali ANR (ISO 8778: 20 °C, 1 bar ass.). */
  airUsed(): number {
    return (this.airMass / RHO_ANR) * 1000;
  }

  /**
   * Consumo a riposo [Nl/min, ANR]: la portata dalle alimentazioni quando tutti i cilindri sono fermi da
   * almeno {@link REST_AFTER}; `undefined` mentre qualcosa si muove. Con le perdite non scende mai a zero.
   */
  restFlow(): number | undefined {
    return this.t - this.movedAt >= REST_AFTER ? this.airFlow() : undefined;
  }

  /** Portata che esce dalle alimentazioni [Nl/min, ANR]: quella che ha spostato aria nell'ultimo passo. */
  airFlow(): number {
    return (this.airRate / RHO_ANR) * 1000 * 60;
  }

  /**
   * Portata che attraversa il misuratore di portata `id` [Nl/min, ANR]: positiva da 1 verso 2,
   * negativa nel verso opposto. `undefined` se `id` non è un misuratore della rete.
   */
  meterFlow(id: string): number | undefined {
    const i = this.meterIndex.get(id);
    if (i === undefined) return undefined;
    return (this.meterRate[i]! / RHO_ANR) * 1000 * 60;
  }

  /** Sigle dei misuratori di portata della rete. */
  meters(): string[] {
    return [...this.meterIndex.keys()].filter((k) => !k.startsWith(LEAK_PREFIX) && !k.startsWith(VENT_PREFIX));
  }

  /**
   * Portata persa dalla perdita `key` (chiave della linea, vedi `lineLeakKey`) [Nl/min, ANR], sempre positiva; senza `key` la somma di tutte le perdite.
   * `undefined` se `key` non è una perdita della rete.
   */
  leakFlow(key?: string): number | undefined {
    if (key !== undefined) return this.meterFlow(LEAK_PREFIX + key);
    return this.net.leaks.reduce((s, l) => s + (this.meterFlow(LEAK_PREFIX + l.key) ?? 0), 0);
  }

  /** Aria persa dalla perdita `key` dall'inizio [Nl, ANR]; senza `key` la somma di tutte le perdite. */
  leakVolume(key?: string): number | undefined {
    if (key !== undefined) return this.meterVolume(LEAK_PREFIX + key);
    return this.net.leaks.reduce((s, l) => s + (this.meterVolume(LEAK_PREFIX + l.key) ?? 0), 0);
  }
  /**
   * Portata che esce in atmosfera dal silenziatore o dallo scarico `id` con la sua resistenza [Nl/min, ANR],
   * sempre positiva; senza `id` la somma di tutti. `undefined` se `id` non ne è uno (o è uno scarico libero).
   */
  ventFlow(id?: string): number | undefined {
    if (id !== undefined) return this.meterFlow(VENT_PREFIX + id);
    return this.net.vents.reduce((s, v) => s + (this.meterFlow(VENT_PREFIX + v) ?? 0), 0);
  }

  /** Aria uscita dal silenziatore o dallo scarico `id` dall'inizio [Nl, ANR]; senza `id` la somma di tutti. */
  ventVolume(id?: string): number | undefined {
    if (id !== undefined) return this.meterVolume(VENT_PREFIX + id);
    return this.net.vents.reduce((s, v) => s + (this.meterVolume(VENT_PREFIX + v) ?? 0), 0);
  }


  /** Aria passata dal misuratore di portata `id` dall'inizio [Nl, ANR], con segno come {@link meterFlow}. */
  meterVolume(id: string): number | undefined {
    const i = this.meterIndex.get(id);
    return i === undefined ? undefined : (this.meterMass[i]! / RHO_ANR) * 1000;
  }

  valvePosition(id: string): Position | undefined {
    const i = this.net.valves.findIndex((v) => v.id === id);
    return i < 0 ? undefined : this.positions[i];
  }

  /** da quando il pilotaggio di ogni temporizzatore è attivo (s), per lato */
  private readonly pilotSince = new Map<string, number>();

  /** Lato comandato in questo istante (pilotaggio, finecorsa o comando esterno, o il secondo comando del lato). */
  sideActive(v: ValveSpec, side: "14" | "12", P: ArrayLike<number> = this.P): boolean {
    return this.mainActive(v, side, P) || this.auxActive(v, side);
  }

  /** Secondo comando del lato: manuale (come il comando ausiliario) o meccanico (rullo premuto dal cilindro). */
  auxActive(v: ValveSpec, side: "14" | "12"): boolean {
    const aux = side === "14" ? v.aux14 : v.aux12;
    if (!aux) return false;
    const cam = side === "14" ? v.cam14 : v.cam12;
    // un rullo senza cilindro si preme a mano, come il comando manuale
    if (isManual(aux) || (isMechanical(aux) && !cam)) return this.override(v.id, side);
    return isMechanical(aux) && !!cam && this.camPressed(aux, cam, `${v.id}.${side}`);
  }

  /** Aggiorna tutti i rulli con la commutazione mantenuta, anche quelli di un lato già comandato in altro modo. */
  private updateHeld(): void {
    if (!this.held.size) return;
    for (const v of this.net.valves) for (const side of ["14", "12"] as const) {
      const latch = this.held.get(`${v.id}.${side}`);
      if (!latch) continue;
      const cam = (side === "14" ? v.cam14 : v.cam12)!, c = this.cylinder(cam.cylinder);
      const main = side === "14" ? v.act14 : v.act12, act = isMechanical(main) ? main : side === "14" ? v.aux14 : v.aux12;
      if (c) camHeld(cam, act === "roller_oneway" ? "oneway" : "roller", c.x, latch);
    }
  }

  /** Rullo o tastatore premuto dal cilindro del finecorsa (vedi {@link camPressed}). */
  private camPressed(act: Actuation, cam: Cam, key: string): boolean {
    const latch = this.held.get(key);
    if (latch) return latch.on;
    const i = this.cylIndex.get(cam.cylinder);
    if (i === undefined) return false;
    const c = this.cylinder(cam.cylinder)!;
    return camPressed(cam, act === "roller_oneway" ? "oneway" : "roller", c.x, c.v, this.net.cylinders[i]!.stroke);
  }

  private mainActive(v: ValveSpec, side: "14" | "12", P: ArrayLike<number>): boolean {
    const act = side === "14" ? v.act14 : v.act12;
    if (isReturn(act)) return false;
    if (isPilot(act)) {
      const n = side === "14" ? v.pilot14 : v.pilot12;
      const on = n !== undefined && P[n]! - P_ATM >= v.pilotThreshold;
      if (!v.delay) return on;
      const key = `${v.id}.${side}`;
      if (!on) { this.pilotSince.delete(key); return false; }
      if (!this.pilotSince.has(key)) this.pilotSince.set(key, this.t);
      return this.t - this.pilotSince.get(key)! >= v.delay - 1e-9;
    }
    const cam = side === "14" ? v.cam14 : v.cam12;
    if (isMechanical(act) && cam) return this.camPressed(act, cam, `${v.id}.${side}`);
    const on = (this.electric?.drive(`${v.id}.${side}`) ?? this.command(v.id, side)) ||
      (!!v.override && isElectric(act) && this.override(v.id, side));
    if (act === "solenoid_pilot" || act === "solenoid_pilot_ext") {
      // la valvola pilota commuta solo se la sua alimentazione ha pressione sufficiente
      const n = side === "14" ? v.pilot14 : v.pilot12;
      return on && n !== undefined && P[n]! - P_ATM >= v.pilotThreshold;
    }
    return on;
  }

  /** Tempo che manca allo scatto di un temporizzatore, o null se non sta contando. */
  delayRemaining(id: string): number | null {
    const v = this.net.valves.find((x) => x.id === id);
    if (!v?.delay) return null;
    const since = this.pilotSince.get(`${id}.14`);
    return since === undefined ? null : Math.max(0, v.delay - (this.t - since));
  }

  /** Il lato riporta la valvola a riposo (molla, o ritorno pneumatico con pressione). */
  private returns(v: ValveSpec, side: "14" | "12", P: ArrayLike<number>): boolean {
    const act = side === "14" ? v.act14 : v.act12;
    if (act === "spring" || act === "spring_air_return") return true;
    if (act !== "air_return" && act !== "air_return_ext") return false;
    const n = side === "14" ? v.pilot14 : v.pilot12;
    return n !== undefined && P[n]! - P_ATM >= v.pilotThreshold;
  }

  /** Il bloccaggio del cilindro tiene fermo lo stelo (pilotaggio sotto la pressione di sblocco). */
  private locked(c: CylinderSpec, P: ArrayLike<number>, x: number): boolean {
    if (!c.lock || P[c.lock.node]! - P_ATM >= c.lock.threshold) return false;
    return c.lock.at === "any" || x <= 1e-6;
  }

  /** Logica discreta delle valvole: comandi, pilotaggi, molle e memoria delle bistabili. */
  private updateValves(): void {
    this.updateHeld();
    const P = this.P;
    this.net.valves.forEach((v, i) => {
      const s14 = this.sideActive(v, "14", P), s12 = this.sideActive(v, "12", P);
      let pos = this.positions[i]!;
      if (isOnePosition(v.fn)) {
        pos = "0"; // una posizione: passaggi fissi
      } else if (s14 && s12 && v.dominant) {
        // segnale dominante: con i due comandi insieme vince il lato indicato
        pos = v.dominant;
      } else if (isThreePosition(v.fn)) {
        pos = s14 && !s12 ? "14" : s12 && !s14 ? "12" : "0";
      } else if (s14 && !s12) {
        pos = "14";
      } else if (s12 && !s14) {
        pos = "12";
      } else if (!s14 && !s12) {
        // ritorno: la molla agisce sempre, il ritorno pneumatico solo se ha pressione
        if (this.returns(v, "12", P)) pos = "12";
        else if (this.returns(v, "14", P)) pos = "14";
        // bistabile (o ritorno pneumatico senz'aria): resta dov'è
      }
      this.positions[i] = this.shift(i, pos, v.switching);
    });
  }

  /**
   * Casella della valvola `i` comandata verso `to`: cambia dopo il tempo di commutazione. Se il comando finisce prima,
   * la valvola resta dov'era.
   */
  private shift(i: number, to: Position, time: number): Position {
    const now = this.positions[i]!;
    if (to === now) { this.moving.delete(i); return now; }
    if (time <= 0) return to;
    const m = this.moving.get(i);
    if (m?.to !== to) { this.moving.set(i, { to, since: this.t }); return now; }
    if (this.t - m.since < time - 1e-9) return now;
    this.moving.delete(i);
    return to;
  }

  /** Volume di ogni nodo [m³] con i cilindri nella posizione attuale, scritto in `out`. */
  private volumes(out: Float64Array): void {
    const net = this.net;
    for (let n = 0; n < out.length; n++) out[n] = Math.max(MIN_VOLUME, net.baseVolume[n]!);
    for (let i = 0; i < net.cylinders.length; i++) {
      const c = net.cylinders[i]!, x = this.x[i]!;
      out[c.capNode] = out[c.capNode]! + c.Vcap0 + c.A1 * x;
      out[c.rodNode] = out[c.rodNode]! + c.Vrod0 + c.A2 * (c.stroke - x);
    }
  }

  /**
   * Velocità del cilindro `i` dopo `h` secondi con le pressioni attuali. L'attrito coulombiano è implicito: se le
   * altre forze non lo superano il pistone si ferma e resta fermo, senza scivolare.
   */
  private push(i: number, h: number): void {
    const c = this.net.cylinders[i]!, P = this.P, x = this.x[i]!, v = this.v[i]!;
    if (this.locked(c, P, x)) { this.v[i] = 0; return; }
    const force = P[c.capNode]! * c.A1 - P[c.rodNode]! * c.A2 - P_ATM * (c.A1 - c.A2) - c.spring;
    // le guarnizioni premono di più con la camera in pressione: l'attrito coulombiano cresce con la pressione
    const sealLoad = c.frictionPressure *
      (Math.max(0, P[c.capNode]! - P_ATM) * c.A1 + Math.max(0, P[c.rodNode]! - P_ATM) * c.A2);
    // attrito di Stribeck: dal valore statico a quello dinamico man mano che la velocità supera STRIBECK_V
    const coulomb = c.frictionCoulomb + sealLoad + (c.frictionStatic - c.frictionCoulomb) * Math.exp(-((v / STRIBECK_V) ** 2));
    const along = c.loadProfile ? profileForce(c.loadProfile, x) : c.load, side = c.loadProfileSide;
    // con un verso solo il profilo è una resistenza: frena in quel verso come un attrito, ma non spinge lo stelo
    const load = side ? 0 : along;
    const drive = (c.mass / h) * v + force - load - c.gravity;
    const hold = coulomb + (side === (drive > 0 ? "out" : "in") ? along : 0);
    let w = Math.abs(drive) <= hold ? 0 : (drive - Math.sign(drive) * hold) / (c.mass / h + c.frictionViscous);
    // a fine corsa, spinto contro l'arresto: il pistone sta fermo
    if ((x <= 0 && w < 0) || (x >= c.stroke && w > 0)) w = 0;
    this.v[i] = w;
  }

  /** Conduttanza di un orifizio in questo passo (0 = chiuso dalla valvola). */
  private conductanceOf(o: Orifice): number {
    if (o.valve !== undefined && !o.positions!.includes(this.positions[o.valve]!)) return 0;
    const cu = o.cushion;
    if (!cu || this.P[o.a]! <= this.P[o.b]!) return o.C;
    // aria che esce dalla camera: dentro l'ammortizzo passa solo dalla vite
    const cy = this.net.cylinders[cu.cylinder]!, x = this.x[cu.cylinder]!;
    // profondità dentro l'ammortizzo: 0 all'ingresso dello spillo, cresce verso il fine corsa
    const depth = cu.end === "cap" ? cu.length - x : x - (cy.stroke - cu.length);
    return depth > 0 ? cushionConductance(o.C, cu.C, depth / cu.taper) : o.C;
  }

  /** Pressioni dopo `h` secondi con i volumi `next`; se il calcolo non converge divide il passo. */
  private exchange(h: number, next: Float64Array, depth = 0): void {
    const { P, volume, target, gain, conductance, net, solver } = this;
    const exponent = net.exponent;
    for (let n = 0; n < P.length; n++) {
      target[n] = P[n]! * (volume[n]! / next[n]!) ** exponent;
      gain[n] = (exponent * this.RT * h) / next[n]!;
    }
    for (let k = 0; k < conductance.length; k++) conductance[k] = this.conductanceOf(net.orifices[k]!);
    const solved = solver.step(P, target, gain, conductance);
    if (!solved && depth < MAX_SPLIT) {
      const middle = next.map((v, n) => (v + volume[n]!) / 2);
      this.exchange(h / 2, middle, depth + 1);
      this.exchange(h / 2, next, depth + 1);
      return;
    }
    if (!solved) this.unresolved++;
    volume.set(next);
    const flow = solver.flow;
    for (let k = 0; k < flow.length; k++) {
      const m = flow[k]! * h, mi = this.meterOfOrifice[k]!, o = net.orifices[k]!;
      if (mi >= 0) this.meterMass[mi] = this.meterMass[mi]! + (this.absMeter[k] ? Math.abs(m) : m);
      // consumo: aria che esce dalle alimentazioni (quella che vi rientra si sottrae)
      if (this.supplyNodes.includes(o.a)) this.airMass += m * (o.boost ?? 1);
      if (this.supplyNodes.includes(o.b)) this.airMass -= m;
    }
  }

  private step(): void {
    const { x, v, net, meterMass, meterRate } = this;
    const air = this.airMass;
    for (let i = 0; i < meterMass.length; i++) meterRate[i] = -meterMass[i]!;
    for (let i = 0; i < x.length; i++) {
      this.push(i, DT / 2);
      const stroke = net.cylinders[i]!.stroke, to = x[i]! + v[i]! * DT;
      x[i] = Math.min(stroke, Math.max(0, to));
      if (to <= 0 || to >= stroke) v[i] = 0;
    }
    this.volumes(this.nextVolume);
    this.exchange(DT, this.nextVolume);
    for (let i = 0; i < x.length; i++) this.push(i, DT / 2);
    this.t += DT;
    for (let i = 0; i < x.length; i++) if (Math.abs(v[i]!) > STILL_SPEED) this.movedAt = this.t;
    for (let i = 0; i < meterMass.length; i++) meterRate[i] = (meterRate[i]! + meterMass[i]!) / DT;
    this.airRate = (this.airMass - air) / DT;
    if (this.electric && ++this.stepCount % ELECTRIC_EVERY === 0) this.updateElectric();
    this.updateValves();
  }
}
