/**
 * Dallo schema dell'editor alla rete fisica da simulare.
 *
 * Modello a parametri concentrati (lo stesso di src/solver): ogni rete di porte
 * unite da collegamenti ideali è un nodo con un volume e una pressione; valvole,
 * strozzatori e tubi dimensionati sono orifizi ISO 6358 (conduttanza C, rapporto
 * critico b) tra due nodi, e il volume di un tubo va metà a ciascun capo; i cilindri
 * sono masse con attrito che cambiano il volume delle loro camere.
 */
import type { CircuitDoc } from "../model/circuit";
import { nets } from "../model/circuit";
import { conductanceOf, cushionEnd, cushionLength, FIXED_CUSHION_OPENING, strokeReduction, workingStroke, hasPilotPort, purgeConductance, isElectric, isElectricType, isPilot, isManualDetent, restPosition, simParam, type Actuation, type Cam, type Component, type ValveFunction } from "../model/components";
import { converterSetting, type ConverterInput } from "../model/converter";
import { barFromPa } from "../model/units";
import { boxPaths, STANDARD_BOXES, type BoxPosition } from "../model/valveBody";
import { TUBE_CRITICAL_RATIO, tubeConductance, tubeVolume } from "../model/tubes";
import { analyze, build, pneumaticPorts } from "../model/validation";
import { orificeConductance } from "../solver/flow";
import { BAR, P_ATM, SEAL_PRESSURE_FRICTION, VISCOUS_PER_PERIMETER } from "../solver/constants";
import { compileElectric, type ElectricNetwork } from "./electric";

/** Posizione di una valvola: casella lato 14, lato 12, o centrale (5/3). */
export type Position = BoxPosition;

export interface Orifice {
  a: number;
  b: number;
  C: number; // m³/(s·Pa)
  bcrit: number;
  /** attivo solo con la valvola `valve` in una di queste posizioni */
  valve?: number;
  positions?: Position[];
  /** riduttore: il flusso a→b si chiude quando la pressione in b raggiunge questo valore (Pa ass.) */
  limit?: number;
  /** come `limit`, ma variabile con le pressioni dei nodi (riduttore pilotato) */
  limitFn?: (P: ArrayLike<number>) => number;
  /**
   * moltiplicatore di pressione: a monte vale P_ATM + boost·(Pa − P_ATM) e il nodo `a` cede `boost` volte
   * la massa che passa (bilancio approssimato delle aree del moltiplicatore)
   */
  boost?: number;
  /** solo da a verso b (non ritorno) */
  oneWay?: boolean;
  /** misuratore di portata: sigla del componente che legge la portata di questo orifizio (verso a → b) */
  meter?: string;
  /**
   * perdita del circuito verso l'atmosfera: la chiave della perdita (sigla del componente «Perdita» o
   * `linea:A.1|B.2`). Più orifizi possono avere la stessa chiave: le loro portate si sommano.
   */
  leak?: string;
  /** scarico in atmosfera con la sua resistenza: sigla del silenziatore o dello scarico */
  vent?: string;
  /** apertura 0..1 in funzione delle pressioni assolute dei nodi (valvole logiche, di sicurezza...) */
  gate?: (P: ArrayLike<number>) => number;
  /**
   * ammortizzo: orifizio tra la camera `a` del cilindro e la sua porta `b`. Negli ultimi `length`
   * metri di corsa verso quella camera l'aria in uscita passa solo dalla vite (conduttanza `C`);
   * in ingresso passa libera (valvola di non ritorno dell'ammortizzo). Nei primi `taper` metri dell'ammortizzo
   * lo spillo conico chiude il passaggio libero a poco a poco: la conduttanza scende con continuità da `free`
   * (quella dell'orifizio) a `C`.
   */
  cushion?: { cylinder: number; end: "cap" | "rod"; length: number; taper: number; C: number };
}

export interface ValveSpec {
  id: string;
  fn: ValveFunction;
  act14: Actuation;
  act12: Actuation;
  /** nodo del pilotaggio, se il lato è pilotato */
  pilot14?: number;
  pilot12?: number;
  /** pressione relativa di commutazione dei pilotaggi [Pa] */
  pilotThreshold: number;
  initial: Position;
  /** tempo tra il comando e il cambio di casella [s] */
  switching: number;
  /** temporizzatore: il pilotaggio deve restare attivo per questo tempo [s] */
  delay?: number;
  /** rulli azionati dalla posizione di un cilindro */
  cam14?: Cam;
  cam12?: Cam;
  /** comando manuale ausiliario dei solenoidi: a impulso o con arresto */
  override?: "push" | "detent";
  /** secondo comando sullo stesso lato (manuale o meccanico): si aziona come il comando ausiliario */
  aux14?: Actuation;
  aux12?: Actuation;
  /** lato che vince quando 14 e 12 sono comandati insieme */
  dominant?: "14" | "12";
  /** lati comandati all'avvio della simulazione (rubinetti e sezionatori partono aperti) */
  startCommands?: ("14" | "12")[];
}

/** Convertitore di segnale: la grandezza che legge e, per la pressione, la porta. */
export interface ConverterSpec {
  id: string;
  input: ConverterInput;
  comp: Component;
  port?: string;
}

export interface CylinderSpec {
  id: string;
  capNode: number;
  rodNode: number;
  A1: number;
  A2: number;
  stroke: number;
  Vcap0: number;
  Vrod0: number;
  mass: number;
  load: number;
  frictionCoulomb: number;
  /** attrito di primo distacco [N]: a velocità quasi nulla l'attrito sale fino a questo valore (Stribeck) */
  frictionStatic: number;
  /** peso della massa mobile lungo l'asse, positivo se si oppone all'uscita dello stelo [N] */
  gravity: number;
  frictionViscous: number;
  /**
   * attrito delle guarnizioni che cresce con la pressione: frazione della forza di pressione relativa che
   * preme le labbra delle guarnizioni di ogni camera [-]
   */
  frictionPressure: number;
  /** forza della molla di richiamo (semplice effetto) [N]; negativa se spinge lo stelo fuori (in trazione) */
  spring: number;
  /** posizione di partenza [m] (in trazione con la molla lo stelo parte fuori) */
  x0?: number;
  /** profilo di forza lungo la corsa: sostituisce `load` */
  loadProfile?: [number, number][];
  /** il profilo è una resistenza solo in uscita o solo in rientro; assente = forza nei due versi */
  loadProfileSide?: "out" | "in";
  /**
   * bloccaggio: con il nodo `node` sotto `threshold` (relativa, Pa) lo stelo è fermo in qualunque posizione
   * ("any") o solo a riposo, tutto rientrato ("cap")
   */
  lock?: { node: number; threshold: number; at: "any" | "cap" };
}

/** grandezza di una regolazione: pressione relativa [Pa], apertura 0..1, tempo [s] */
export type TunableKind = "pressure" | "opening" | "time";

/** Regolazione che si può cambiare mentre la simulazione gira (vite, manopola, ritardo). */
export interface Tunable {
  /** sigla del componente */
  id: string;
  /** parametro dello schema che regola */
  param: string;
  label: string;
  kind: TunableKind;
  min: number;
  max: number;
  step: number;
  /** valore dello schema quando la simulazione è partita */
  initial: number;
  /** valore attuale */
  value: number;
  /** porta il nuovo valore (già nel campo) dentro la rete */
  apply(v: number): void;
}

export interface SimNetwork {
  nodeCount: number;
  /** pressione imposta [Pa ass.] dei nodi fissi */
  fixed: Map<number, number>;
  baseVolume: number[];
  orifices: Orifice[];
  valves: ValveSpec[];
  cylinders: CylinderSpec[];
  /** "C1.A" -> nodo */
  portNode: Record<string, number>;
  temperature: number;
  /** esponente della trasformazione dell'aria nei volumi: 1 isoterma, κ adiabatica */
  exponent: number;
  /** circuito elettrico di comando, se lo schema ne ha uno */
  electric: ElectricNetwork | null;
  /** regolazioni modificabili durante la simulazione */
  tunables: Tunable[];
  /** perdite del circuito: le linee con la perdita */
  leaks: LeakSpec[];
  /** silenziatori e scarichi con la loro resistenza (sigle), di cui si misura l'aria che esce */
  vents: string[];
  converters: ConverterSpec[];
}

/** Perdita del circuito: una linea che perde dai raccordi. */
export interface LeakSpec {
  /** chiave degli orifizi della perdita: `linea:A.1|B.2` */
  key: string;
  kind: "line";
  /** le due porte, nell'ordine dello schema costruito */
  ref: [string, string];
}

/** Chiave della perdita di una linea: le due porte in ordine, come `build` le mette nei collegamenti. */
export const lineLeakKey = (a: string, b: string): string => `linea:${a < b ? a : b}|${a < b ? b : a}`;

export type CompileResult =
  | { ok: true; network: SimNetwork; warnings: string[] }
  | { ok: false; errors: string[] };

/** Attuatori a semplice effetto: una sola camera in pressione e la forza di ritorno. */
const SINGLE_ACTING = new Set(["single_acting_cylinder", "bellows_cylinder", "diaphragm_cylinder", "pneumatic_muscle"]);

const PRESSURE_STEP = 0.1 * BAR;
/**
 * pressione assoluta della prova di catalogo dei silenziatori [Pa]: 6 bar relativi a monte, scarico libero,
 * flusso sonico. Da qui C = Qn / p₁
 */
const SILENCER_TEST_PRESSURE = P_ATM + 6 * BAR;
/** rapporto critico delle perdite delle linee: foro a spigolo vivo, come gli ugelli */
const LEAK_CRITICAL_RATIO = 0.5;
/** campo dei cursori di pressione senza campo di regolazione né pressione max [Pa] */
const DEFAULT_PRESSURE_SPAN = 10 * BAR;

/** Campo di regolazione di una taratura: quello di catalogo, altrimenti da 0 alla pressione max. */
function pressureRange(c: Component, value: number): [number, number] {
  const lo = c.params.setpoint_min?.si ?? 0;
  const hi = c.params.setpoint_max?.si ?? c.params.max_pressure?.si ?? DEFAULT_PRESSURE_SPAN;
  // la taratura dello schema resta sempre raggiungibile, anche se è fuori dal campo
  return [Math.min(lo, value), Math.max(hi, value)];
}

/** Volume di ogni nodo di raccordo e tubo [m³]. */
const NODE_VOLUME = 1e-6;
const G = 9.81;
/**
 * Volume morto predefinito di una camera: area della camera per questa lunghezza [m] (gioco a fine corsa e canali).
 * Per l'alesaggio 32 dà circa 5 cm³.
 */
const DEAD_LENGTH = 6e-3;
/** volume morto predefinito degli attuatori rotanti, in parte del volume per corsa */
const ROTARY_DEAD_FRACTION = 0.1;
/** tempo di commutazione predefinito delle valvole con un comando elettrico o pneumatico [s] */
const SWITCHING_TIME = 0.01;
/** Tempo di commutazione di una distributrice: con soli comandi manuali o meccanici la spola segue il comando. */
function switchingTime(c: Component): number {
  const sides = [c.actuation_14!, c.actuation_12!];
  return c.params.switching_time?.si ?? (sides.some((a) => isElectric(a) || isPilot(a)) ? SWITCHING_TIME : 0);
}
/** valvole OR e AND: differenza di pressione tra gli ingressi in cui l'uscita passa da uno all'altro [Pa] */
const LOGIC_SWAP = 0.02 * BAR;
/** raggio primitivo del pignone degli attuatori rotanti [m]: la rotazione diventa una corsa lineare */
export const ROTARY_PITCH_RADIUS = 0.01;
const DEFAULT_PILOT_THRESHOLD = 2 * BAR;
/** comandi alimentati dalla porta 1 della valvola stessa */
const internalPilot = (a: Actuation) => a === "solenoid_pilot" || a === "air_return" || a === "spring_air_return";
/**
 * passaggio libero tra camera e porta del cilindro fuori dall'ammortizzo [m³/(s·Pa)], per l'alesaggio 32
 * (5 dm³/(s·bar)); cresce con l'area del pistone, come le porte e i passaggi della testata
 */
const CUSHION_FREE_C = 5e-3 / BAR;
/** conduttanza della vite dell'ammortizzo tutta aperta [m³/(s·Pa)] per l'alesaggio 32 (0,3 dm³/(s·bar)) */
const CUSHION_MAX_C = 0.3e-3 / BAR;
/** alesaggio a cui si riferiscono le conduttanze dell'ammortizzo [m] */
const CUSHION_REF_BORE = 0.032;
/** apertura minima: anche a vite chiusa resta un piccolo trafilamento */
const CUSHION_MIN_OPENING = 0.01;
/** tratto d'ingresso dello spillo conico, come frazione della lunghezza dell'ammortizzo, tra 1 e 5 mm */
const CUSHION_TAPER_FRACTION = 0.2;
const CUSHION_TAPER_MIN = 1e-3;
const CUSHION_TAPER_MAX = 5e-3;


/** Tratto d'ingresso dello spillo conico per un ammortizzo lungo `length` [m]. */
export function cushionTaper(length: number): number {
  return Math.min(length, Math.min(CUSHION_TAPER_MAX, Math.max(CUSHION_TAPER_MIN, CUSHION_TAPER_FRACTION * length)));
}

export interface CompileOptions {
  /** volume di ogni nodo di raccordo [m³] (predefinito 1 cm³) */
  nodeVolume?: number;
  /** esponente della trasformazione dell'aria nei volumi (predefinito 1, isoterma; κ per il confronto con src/solver) */
  exponent?: number;
}

export function compileSim(doc: Pick<CircuitDoc, "components" | "connections">,
                           options: CompileOptions = {}): CompileResult {
  const analysis = analyze(doc);
  if (!analysis.ok) {
    return { ok: false, errors: analysis.issues.filter((i) => i.severity === "error").map((i) => i.message) };
  }
  const built = build(doc);
  const warnings: string[] = [];
  const comps = [...built.components.values()];

  // i collegamenti ideali uniscono le porte in un solo nodo, i tubi restano tra due nodi
  const ideal = built.connections.filter((_, i) => !built.tubes[i]);
  // porte che stanno sullo stesso volume interno (serbatoio)
  for (const c of built.components.values()) {
    if (c.type === "air_reservoir") ideal.push([`${c.id}.1`, `${c.id}.2`]);
    if (c.type === "manifold") for (const p of c.ports.slice(1)) ideal.push([`${c.id}.1`, `${c.id}.${p.name}`]);
  }
  const groups = nets(pneumaticPorts(built.components), ideal);
  const portNode: Record<string, number> = {};
  groups.forEach((g, i) => g.forEach((r) => (portNode[r] = i)));
  let nodeCount = groups.length;
  const node = (c: Component, port: string) => portNode[`${c.id}.${port}`]!;
  const connected = new Set(built.connections.flat());

  const fixed = new Map<number, number>();
  const orifices: Orifice[] = [];
  const valves: ValveSpec[] = [];
  const cylinders: CylinderSpec[] = [];
  const atmosphere = () => {
    const n = nodeCount++;
    fixed.set(n, P_ATM);
    return n;
  };

  const tubeVolumes: [number, number][] = [];
  built.connections.forEach(([ra, rb], i) => {
    const t = built.tubes[i];
    if (!t) return;
    const a = portNode[ra]!, b = portNode[rb]!;
    orifices.push({ a, b, C: tubeConductance(t), bcrit: TUBE_CRITICAL_RATIO });
    tubeVolumes.push([a, tubeVolume(t) / 2], [b, tubeVolume(t) / 2]);
  });
  // perdite delle linee: metà del foro su ciascun raccordo d'estremità, verso l'atmosfera
  const leaks: LeakSpec[] = [];
  const vents: string[] = [];
  const converters: ConverterSpec[] = [];
  built.connections.forEach(([ra, rb], i) => {
    const d = built.leaks[i];
    if (!d) return;
    const key = lineLeakKey(ra, rb), C = orificeConductance(d) / 2;
    for (const r of [ra, rb]) orifices.push({ a: portNode[r]!, b: atmosphere(), C, bcrit: LEAK_CRITICAL_RATIO, leak: key });
    leaks.push({ key, kind: "line", ref: [ra, rb] });
  });

  const extraVolumes: [number, number][] = [];
  const gauge = (P: ArrayLike<number>, n: number) => P[n]! - P_ATM;
  /** apertura progressiva tra 0 e 1 attorno a una soglia (evita commutazioni a scatto) */
  const ramp = (x: number, width: number) => Math.min(1, Math.max(0, x / width));
  /** valvola 3/2 NC (porte 1, 2, 3) comandata dal pilotaggio 12 */
  const pilotedThreeTwo = (c: Component, threshold: number, delay?: number): number => {
    const C = conductanceOf(c), bcrit = simParam(c, "critical_ratio").si;
    const vi = valves.length;
    for (const [pos, pairs] of Object.entries(boxPaths(STANDARD_BOXES["3/2"]!)) as [Position, [string, string][]][]) {
      for (const [x, y] of pairs) orifices.push({ a: node(c, x), b: node(c, y), C, bcrit, valve: vi, positions: [pos] });
    }
    valves.push({ id: c.id, fn: "3/2", act14: "pilot", act12: "spring", pilot14: node(c, "12"),
                  pilotThreshold: threshold, initial: "12", delay,
                  // il temporizzatore scatta alla fine del ritardo; la sequenza è una valvola pilotata come le altre
                  switching: delay === undefined ? SWITCHING_TIME : 0 });
    return vi;
  };

  const tunables: Tunable[] = [];
  const tune = (c: Component, param: string, label: string, kind: TunableKind, value: number,
                apply: (v: number) => void, range?: [number, number]) => {
    const [min, max, step] = range ? [...range, kind === "pressure" ? PRESSURE_STEP / 2 : 0.01]
      : kind === "pressure" ? [...pressureRange(c, value), PRESSURE_STEP]
      : kind === "opening" ? [0, 1, 0.01]
      : [0, Math.max(10, 3 * value), 0.1];
    tunables.push({ id: c.id, param, label, kind, min, max, step, initial: value, value, apply });
  };
  /** taratura di un riduttore: limite dell'orifizio 1 → 2 */
  const tuneSetpoint = (c: Component, o: Orifice, label: string, also?: (v: number) => void) =>
    tune(c, "setpoint", label, "pressure", c.params.setpoint!.si, (v) => { o.limit = P_ATM + v; also?.(v); });
  /** apertura di uno strozzatore: conduttanza a tutta apertura per l'apertura */
  const tuneOpening = (c: Component, param: string, label: string, o: Orifice, full: number) =>
    tune(c, param, label, "opening", simParam(c, param).si, (v) => { o.C = full * v; });

  for (const c of comps) {
    // la parte elettrica la compila compileElectric (il pressostato legge solo la pressione della sua porta)
    if (isElectricType(c.type)) continue;
    // simbolo personalizzato senza linee: solo un disegno (con linee la validazione blocca la simulazione)
    if (c.type === "custom_symbol") continue;
    // scarichi lasciati liberi: aperti in atmosfera
    for (const p of c.ports) {
      if (p.kind === "exhaust" && !connected.has(`${c.id}.${p.name}`)) fixed.set(node(c, p.name), P_ATM);
    }
    const orifice = (x: string, y: string, extra: Partial<Orifice> = {}): Orifice => ({
      a: node(c, x), b: node(c, y), C: conductanceOf(c), bcrit: simParam(c, "critical_ratio").si, ...extra,
    });
    /** riduttore con scarico: l'eccesso a valle oltre la taratura [Pa rel.] sfoga in atmosfera dal corpo (senza attacco) */
    const bodyRelief = (set: (P: ArrayLike<number>) => number): Orifice => {
      const o2 = node(c, "2");
      return orifice("2", "2", { b: atmosphere(), oneWay: true, gate: (P) => ramp(gauge(P, o2) - set(P) - 0.1 * BAR, 0.1 * BAR) });
    };
    switch (c.type) {
      case "pressure_source":
      case "compressor": {
        const n = node(c, "1"), p = c.params.pressure!.si;
        fixed.set(n, P_ATM + p);
        tune(c, "pressure", c.type === "compressor" ? "Pressione di mandata" : "Pressione", "pressure", p,
             (v) => fixed.set(n, P_ATM + v));
        break;
      }
      case "vacuum_pump": {
        const n = node(c, "1"), vac = c.params.vacuum!.si;
        fixed.set(n, Math.max(0.05 * BAR, P_ATM - vac));
        tune(c, "vacuum", "Grado di vuoto", "pressure", vac, (v) => fixed.set(n, Math.max(0.05 * BAR, P_ATM - v)),
             [0, Math.max(vac, P_ATM - 0.05 * BAR)]);
        break;
      }
      case "silencer":
      case "exhaust": {
        // senza dati: scarico libero (nodo all'atmosfera); con un dato: foro verso l'atmosfera
        const C = c.params.conductance?.si
          ?? (c.type === "silencer" && c.params.flow ? c.params.flow.si / SILENCER_TEST_PRESSURE : undefined)
          ?? (c.type === "exhaust" && c.params.diameter ? orificeConductance(c.params.diameter.si) : undefined);
        if (C === undefined) { fixed.set(node(c, "1"), P_ATM); break; }
        orifices.push({ a: node(c, "1"), b: atmosphere(), C, bcrit: simParam(c, "critical_ratio").si, vent: c.id });
        vents.push(c.id);
        break;
      }
      case "throttle_silencer":
      case "throttle_exhaust": {
        // strozzatore regolabile verso l'atmosfera; il silenziatore a valle si considera libero
        const full = c.params.conductance?.si ?? orificeConductance(c.params.diameter!.si);
        const o: Orifice = { a: node(c, "1"), b: atmosphere(), C: full * simParam(c, "opening").si,
                             bcrit: simParam(c, "critical_ratio").si, vent: c.id };
        orifices.push(o);
        tuneOpening(c, "opening", "Apertura dello strozzatore", o, full);
        vents.push(c.id);
        break;
      }
      case "plug":
      case "junction":
      case "pressure_gauge":
      case "pressure_sensor":
      case "pressure_indicator":
      case "differential_gauge":
      case "thermometer":
      case "sheet_reference":
        break;
      case "manifold":
        extraVolumes.push([node(c, "1"), simParam(c, "volume").si]);
        break;
      case "air_reservoir":
        extraVolumes.push([node(c, "1"), c.params.volume!.si]);
        break;
      case "frl_unit": {
        const st = { set: c.params.setpoint!.si };
        const o = orifice("1", "2", { limit: P_ATM + st.set });
        orifices.push(o);
        if (c.frl_relief === "yes") orifices.push(bodyRelief(() => st.set));
        if (c.frl_inlet === "yes") {
          // 3/2 d'ingresso con arresto: aperta alimenta il gruppo, chiusa scarica l'impianto; parte aperta
          const valve = valves.length;
          Object.assign(o, { valve, positions: ["14"] });
          orifices.push(orifice("2", "2", { b: atmosphere(), oneWay: true, valve, positions: ["12"] }));
          valves.push({ id: c.id, fn: "3/2", act14: "lever_detent", act12: "spring", pilotThreshold: DEFAULT_PILOT_THRESHOLD, switching: 0,
                        initial: "14", startCommands: ["14"] });
        }
        tuneSetpoint(c, o, "Pressione regolata", (v) => { st.set = v; });
        break;
      }
      case "pressure_regulator":
      case "filter_regulator": {
        const st = { set: c.params.setpoint!.si };
        const o = orifice("1", "2", { limit: P_ATM + st.set });
        orifices.push(o);
        if (c.relief === "yes") orifices.push(bodyRelief(() => st.set));
        tuneSetpoint(c, o, "Pressione regolata", (v) => { st.set = v; });
        break;
      }
      case "relieving_regulator":
      case "proportional_regulator": {
        const st = { set: c.params.setpoint!.si }, o2 = node(c, "2");
        const o = orifice("1", "2", { limit: P_ATM + st.set });
        orifices.push(o);
        // scarico: l'eccesso a valle oltre la taratura esce da 3
        orifices.push(orifice("2", "3", { oneWay: true, gate: (P) => ramp(gauge(P, o2) - st.set - 0.1 * BAR, 0.1 * BAR) }));
        tuneSetpoint(c, o, c.type === "proportional_regulator" ? "Pressione impostata dal segnale" : "Pressione regolata",
                     (v) => { st.set = v; });
        break;
      }
      case "piloted_regulator": {
        const x = node(c, "12"), ratio = simParam(c, "ratio").si;
        const set = (P: ArrayLike<number>) => Math.max(0, ratio * gauge(P, x));
        orifices.push(orifice("1", "2", { limitFn: (P) => P_ATM + set(P) }));
        if (c.relief === "yes") orifices.push(bodyRelief(set));
        break;
      }
      case "pressure_intensifier":
        orifices.push(orifice("1", "2", { oneWay: true, boost: c.params.ratio!.si }));
        break;
      case "roller_flow_control": {
        // a riposo (12) passaggio libero; con il rullo premuto (14) solo lo strozzatore
        const C = conductanceOf(c), bcrit = simParam(c, "critical_ratio").si;
        const vi = valves.length, a = node(c, "1"), b = node(c, "2");
        orifices.push({ a, b, C, bcrit, valve: vi, positions: ["12"] });
        const pressed: Orifice = { a, b, C: C * simParam(c, "pressed_opening").si, bcrit, valve: vi, positions: ["14"] };
        orifices.push(pressed);
        tuneOpening(c, "pressed_opening", "Apertura con il rullo premuto", pressed, C);
        valves.push({ id: c.id, fn: "2/2", act14: "mechanical", act12: "spring", pilotThreshold: DEFAULT_PILOT_THRESHOLD, switching: 0,
                      initial: "12", cam14: c.cam_14 });
        break;
      }
      case "three_way_cock": {
        const C = conductanceOf(c), bcrit = simParam(c, "critical_ratio").si;
        const vi = valves.length;
        orifices.push({ a: node(c, "1"), b: node(c, "2"), C, bcrit, valve: vi, positions: ["14"] });
        orifices.push({ a: node(c, "1"), b: node(c, "4"), C, bcrit, valve: vi, positions: ["12"] });
        // come il rubinetto: parte su 2 (lato 14 comandato), un clic lo sposta su 4
        valves.push({ id: c.id, fn: "3/2", act14: "lever_detent", act12: "spring", pilotThreshold: DEFAULT_PILOT_THRESHOLD, switching: 0,
                      initial: "14", startCommands: ["14"] });
        break;
      }
      case "flexible_hose": {
        orifices.push(orifice("1", "2"));
        const d = c.params.inner_diameter?.si, len = c.params.length?.si;
        if (d && len) {
          const v = (Math.PI * d * d / 4) * len;
          extraVolumes.push([node(c, "1"), v / 2], [node(c, "2"), v / 2]);
        }
        break;
      }
      case "fixed_orifice": {
        // ugello a spigolo vivo: C ≈ 0,8 · 0,16 · d² dm³/(s·bar) con d in mm (ISO 6358, flusso sonico ideale)
        const C = c.params.conductance?.si ?? orificeConductance(c.params.diameter!.si);
        orifices.push({ a: node(c, "1"), b: node(c, "2"), C, bcrit: simParam(c, "critical_ratio").si });
        break;
      }
      case "shutoff_valve":
      case "lockout_valve": {
        const fn: ValveFunction = c.type === "shutoff_valve" ? "2/2" : "3/2";
        const C = conductanceOf(c), bcrit = simParam(c, "critical_ratio").si;
        const vi = valves.length;
        for (const [pos, pairs] of Object.entries(boxPaths(STANDARD_BOXES[fn]!)) as [Position, [string, string][]][]) {
          for (const [x, y] of pairs) orifices.push({ a: node(c, x), b: node(c, y), C, bcrit, valve: vi, positions: [pos] });
        }
        // leva con arresto sul lato 14 (aperto), molla sul 12: parte aperto, un clic lo chiude
        valves.push({ id: c.id, fn, act14: "lever_detent", act12: "spring", pilotThreshold: DEFAULT_PILOT_THRESHOLD, switching: 0,
                      initial: "14", startCommands: ["14"] });
        break;
      }
      case "quick_coupling": {
        if (c.coupling_state !== "uncoupled") {
          orifices.push(orifice("1", "2"));
          break;
        }
        // staccato: la metà con il non ritorno resta chiusa, quella senza scarica in atmosfera
        const check = c.coupling ?? "check_one";
        if (check === "plain") orifices.push(orifice("1", "1", { b: atmosphere() }));
        if (check !== "check_both") orifices.push(orifice("2", "2", { b: atmosphere() }));
        break;
      }
      case "soft_start_valve": {
        const C = conductanceOf(c), i1 = node(c, "1"), o2 = node(c, "2");
        const ratio = simParam(c, "switch_ratio").si;
        const fill = orifice("1", "2", { C: C * simParam(c, "fill_opening").si, oneWay: true });
        orifices.push(fill);
        tuneOpening(c, "fill_opening", "Apertura dello strozzatore di riempimento", fill, C);
        // apertura piena quando la pressione a valle raggiunge la soglia
        orifices.push(orifice("1", "2", { oneWay: true,
          gate: (P) => ramp(gauge(P, o2) - ratio * gauge(P, i1) + 0.05 * BAR, 0.1 * BAR) }));
        orifices.push(orifice("2", "1", { oneWay: true }));
        break;
      }
      case "vacuum_ejector": {
        const i1 = node(c, "1"), vac = simParam(c, "max_vacuum").si;
        // il vuoto cresce con la pressione di alimentazione: pieno sopra circa 4 bar
        const on = (P: ArrayLike<number>) => ramp(gauge(P, i1) - 0.5 * BAR, 3.5 * BAR);
        const sink = nodeCount++;
        fixed.set(sink, Math.max(0.05 * BAR, P_ATM - vac));
        orifices.push(orifice("1", "3"));
        const Cs = simParam(c, "suction_conductance").si;
        orifices.push(orifice("2", "2", { b: sink, C: Cs, oneWay: true, gate: on }));
        orifices.push(orifice("2", "2", { b: atmosphere(), C: Cs, gate: (P) => 1 - on(P) }));
        // soffio di distacco: l'aria della porta 4 entra nella porta del vuoto
        if (c.blowoff === "yes") orifices.push(orifice("4", "2", { C: Cs, oneWay: true }));
        break;
      }
      case "suction_cup": {
        const d = c.params.diameter!.si;
        extraVolumes.push([node(c, "1"), (Math.PI * d * d / 4) * (d / 4)]);
        break;
      }
      case "double_pilot_check": {
        const threshold = simParam(c, "pilot_pressure").si;
        const p1 = node(c, "1"), p3 = node(c, "3");
        const open = (n: number) => (P: ArrayLike<number>) => ramp(gauge(P, n) - threshold + 0.1 * BAR, 0.2 * BAR);
        orifices.push(orifice("1", "2", { oneWay: true }), orifice("2", "1", { oneWay: true, gate: open(p3) }));
        orifices.push(orifice("3", "4", { oneWay: true }), orifice("4", "3", { oneWay: true, gate: open(p1) }));
        break;
      }
      case "flow_control_valve": {
        const o = orifice("1", "2");
        orifices.push(o);
        tuneOpening(c, "opening", "Apertura", o, conductanceOf(c, false));
        break;
      }
      case "air_filter":
      case "lubricator":
      case "heat_exchanger":
      case "rotary_joint":
        orifices.push(orifice("1", "2"));
        break;
      case "air_dryer": {
        orifices.push(orifice("1", "2"));
        // aria di rigenerazione: esce sempre, a monte dell'essiccatore, e si misura come uno scarico
        const C = purgeConductance(c);
        if (C > 0) {
          orifices.push({ a: node(c, "1"), b: atmosphere(), C, bcrit: 0.5, vent: c.id });
          vents.push(c.id);
        }
        break;
      }
      case "flow_meter":
        if (c.meter_kind !== "indicator") orifices.push(orifice("1", "2", { meter: c.id }));
        break;
      case "converter": {
        const input = c.converter_input ?? "P";
        if (input === "F") orifices.push(orifice("1", "2", { meter: c.id }));
        converters.push({ id: c.id, input, comp: c, ...(input === "P" ? { port: `${c.id}.1` } : {}) });
        break;
      }
      case "air_motor":
        orifices.push(orifice("1", "2", c.motor_kind === "one_way" ? { oneWay: true } : {}));
        break;
      case "one_way_flow_control": {
        const o = orifice("1", "2");
        orifices.push(o);
        orifices.push(orifice("2", "1", { C: simParam(c, "free_conductance").si, oneWay: true }));
        tuneOpening(c, "opening", "Apertura", o, conductanceOf(c, false));
        break;
      }
      case "check_valve": {
        // con la molla apre più tardi: 0,5 bar se la pressione di apertura non è indicata
        const crack = c.params.cracking_pressure?.si ?? (c.check_spring === "yes" ? 0.5 * BAR : 0.1 * BAR);
        const a = node(c, "1"), b = node(c, "2");
        orifices.push(orifice("1", "2", { oneWay: true, gate: (P) => ramp(P[a]! - P[b]! - crack, 0.05 * BAR) }));
        break;
      }
      case "pilot_check_valve": {
        const x = node(c, "21"), threshold = simParam(c, "pilot_pressure").si;
        orifices.push(orifice("1", "2", { oneWay: true }));
        orifices.push(orifice("2", "1", { oneWay: true, gate: (P) => ramp(gauge(P, x) - threshold + 0.1 * BAR, 0.2 * BAR) }));
        break;
      }
      case "shuttle_valve": {
        // la sfera chiude l'ingresso a pressione minore: l'uscita resta collegata all'altro
        // la sfera passa da una sede all'altra in LOGIC_SWAP: con i due ingressi quasi uguali restano aperti entrambi
        const i1 = node(c, "1"), i3 = node(c, "3");
        const g1 = (P: ArrayLike<number>) => ramp(P[i1]! - P[i3]! + LOGIC_SWAP / 2, LOGIC_SWAP);
        orifices.push(orifice("1", "2", { gate: g1 }));
        orifices.push(orifice("3", "2", { gate: (P) => 1 - g1(P) }));
        break;
      }
      case "and_valve": {
        // passa l'ingresso a pressione minore: in uscita c'è aria solo se ci sono entrambi
        const i1 = node(c, "1"), i3 = node(c, "3");
        const g1 = (P: ArrayLike<number>) => ramp(P[i3]! - P[i1]! + LOGIC_SWAP / 2, LOGIC_SWAP);
        orifices.push(orifice("1", "2", { gate: g1 }));
        orifices.push(orifice("3", "2", { gate: (P) => 1 - g1(P) }));
        break;
      }
      case "quick_exhaust_valve": {
        const i1 = node(c, "1"), o2 = node(c, "2");
        orifices.push(orifice("1", "2", { oneWay: true }));
        // con il silenziatore incorporato (disegno del file) lo scarico non ha un attacco
        orifices.push(orifice("2", c.look === "file" ? "2" : "3", { C: simParam(c, "exhaust_conductance").si, oneWay: true,
                                          ...(c.look === "file" ? { b: atmosphere() } : {}),
                                          gate: (P) => ramp(P[o2]! - P[i1]! - 0.1 * BAR, 0.1 * BAR) }));
        break;
      }
      case "relief_valve": {
        const i1 = node(c, "1"), st = { set: c.params.setpoint!.si };
        orifices.push(orifice("1", "3", { oneWay: true, gate: (P) => ramp(gauge(P, i1) - st.set, 0.2 * BAR) }));
        tune(c, "setpoint", "Pressione di taratura", "pressure", st.set, (v) => { st.set = v; });
        break;
      }
      case "sequence_valve": {
        const vi = pilotedThreeTwo(c, c.params.setpoint!.si);
        tune(c, "setpoint", "Pressione di commutazione", "pressure", c.params.setpoint!.si,
             (v) => { valves[vi]!.pilotThreshold = v; });
        break;
      }
      case "time_delay_valve": {
        const vi = pilotedThreeTwo(c, simParam(c, "pilot_pressure").si, c.params.delay!.si);
        tune(c, "delay", "Ritardo", "time", c.params.delay!.si, (v) => { valves[vi]!.delay = v; });
        break;
      }
      case "directional_valve": {
        const fn = c.function!;
        const C = conductanceOf(c), bcrit = simParam(c, "critical_ratio").si;
        const vi = valves.length;
        // collegamenti attivi in ogni casella, letti dalle stesse caselle del simbolo
        const boxes = c.boxes ?? STANDARD_BOXES[fn]!;
        for (const [pos, pairs] of Object.entries(boxPaths(boxes)) as [Position, [string, string][]][]) {
          for (const [x, y] of pairs) {
            orifices.push({ a: node(c, x), b: node(c, y), C, bcrit, valve: vi, positions: [pos] });
          }
        }
        const act14 = c.actuation_14!, act12 = c.actuation_12!;
        const initial: Position = restPosition(c);
        valves.push({
          id: c.id, fn, act14, act12,
          // pilotaggio pneumatico o alimentazione della valvola pilota (esterna: 14/12, interna: 1)
          pilot14: hasPilotPort(act14) ? node(c, "14") : internalPilot(act14) ? node(c, "1") : undefined,
          pilot12: hasPilotPort(act12) ? node(c, "12") : internalPilot(act12) ? node(c, "1") : undefined,
          pilotThreshold: c.params.min_pressure?.si ?? DEFAULT_PILOT_THRESHOLD, switching: switchingTime(c),
          initial, cam14: c.cam_14, cam12: c.cam_12,
          // parte fuori riposo con un comando manuale con arresto: la leva è già spostata da quel lato
          startCommands: c.initial && initial !== "0" && isManualDetent(initial === "14" ? act14 : act12) ? [initial] : undefined,
          override: c.override === "push" || c.override === "detent" ? c.override : undefined,
          aux14: c.aux_14, aux12: c.aux_12, dominant: c.dominant,
        });
        break;
      }
      case "single_acting_cylinder":
      case "double_acting_cylinder":
      case "double_rod_cylinder":
      case "rodless_cylinder":
      case "locking_cylinder":
      case "end_lock_cylinder":
      case "bellows_cylinder":
      case "diaphragm_cylinder":
      case "pneumatic_muscle":
      case "gripper": {
        const d = c.params.bore!.si;
        const rod = c.params.rod?.si ?? 0;
        const full = (Math.PI * d * d) / 4, annulus = full - (Math.PI * rod * rod) / 4;
        const rod2 = c.params.rod2?.si ?? rod;
        const single = SINGLE_ACTING.has(c.type) || (c.type === "gripper" && c.gripper_kind === "single");
        const through = c.type === "double_rod_cylinder" || c.type === "rodless_cylinder";
        // semplice effetto in trazione: A è la camera stelo, la camera fondello sfiata, la molla spinge fuori
        const pull = c.type === "single_acting_cylinder" && c.single_kind === "pull";
        const springForce = single && c.spring_return !== "no" ? simParam(c, "spring_force").si : 0;
        // ogni ammortizzo ha la sua vite: in uscita frena la camera stelo (B), in rientro la camera fondello (A)
        const cushionScale = (d / CUSHION_REF_BORE) ** 2;
        const screw = (end: "cap" | "rod") => `cushion_opening_${end}`;
        const reduction = strokeReduction(c), stroke = workingStroke(c);
        const A1 = c.type === "double_rod_cylinder" ? full - (Math.PI * rod2 * rod2) / 4 : through ? annulus : full;
        const chamber = (portName: "A" | "B", end: "cap" | "rod") => {
          const kind = cushionEnd(c, end);
          // la corsa ridotta dal fondello accorcia il tratto ammortizzato in rientro: il pistone si ferma prima
          const len = kind === "none" ? 0 : cushionLength(c) - (end === "cap" ? reduction : 0);
          if (len <= 1e-6) return node(c, portName);
          const n = nodeCount++;
          const opening = kind === "fixed" ? FIXED_CUSHION_OPENING
            : Math.min(1, Math.max(CUSHION_MIN_OPENING, simParam(c, screw(end)).si));
          const full = CUSHION_MAX_C * cushionScale;
          const o: Orifice = {
            a: n, b: node(c, portName), C: CUSHION_FREE_C * cushionScale, bcrit: 0.4,
            cushion: { cylinder: cylinders.length, end, length: len, taper: cushionTaper(len), C: opening * full },
          };
          orifices.push(o);
          if (kind === "adjustable") tune(c, screw(end), end === "rod" ? "Apertura vite ammortizzo in uscita (testata)" : "Apertura vite ammortizzo in rientro (fondello)",
               "opening", simParam(c, screw(end)).si, (v) => { o.cushion!.C = Math.max(CUSHION_MIN_OPENING, v) * full; });
          return n;
        };
        cylinders.push({
          id: c.id,
          capNode: pull ? atmosphere() : chamber("A", "cap"),
          rodNode: pull ? node(c, "A") : single ? atmosphere() : chamber("B", "rod"),
          // doppio stelo: la camera A ha l'area meno il secondo stelo (che può essere diverso)
          A1,
          A2: annulus,
          stroke,
          // con la corsa ridotta il volume tra fondello e pistone fermo resta nella camera A
          Vcap0: (c.params.dead_volume?.si ?? A1 * DEAD_LENGTH) + A1 * reduction,
          Vrod0: c.params.dead_volume?.si ?? annulus * DEAD_LENGTH,
          mass: simParam(c, "mass").si,
          load: simParam(c, "load").si,
          frictionCoulomb: simParam(c, "friction").si,
          frictionStatic: c.params.static_friction?.si ?? simParam(c, "friction").si,
          gravity: c.type === "gripper" ? 0 : simParam(c, "mass").si * G * Math.sin(simParam(c, "mounting_angle").si),
          frictionViscous: VISCOUS_PER_PERIMETER * Math.PI * d,
          frictionPressure: SEAL_PRESSURE_FRICTION,
          spring: pull ? -springForce : springForce,
          x0: pull && springForce > 0 ? stroke : 0,
          loadProfile: c.loadProfile, loadProfileSide: c.loadProfileSide,
          lock: c.type === "locking_cylinder"
            ? { node: node(c, "L"), threshold: simParam(c, "unlock_pressure").si, at: "any" }
            : c.type === "end_lock_cylinder"
              ? { node: node(c, "A"), threshold: simParam(c, "unlock_pressure").si, at: "cap" }
              : undefined,
        });
        break;
      }
      case "rotary_actuator": {
        // pignone e cremagliera: la rotazione θ è la corsa r·θ di un pistone di area V / (r·θ) con le due camere
        // uguali; massa, carico e attrito sono riportati al raggio primitivo r
        const theta = c.params.angle!.si, stroke = ROTARY_PITCH_RADIUS * theta;
        const A = simParam(c, "displacement").si / stroke;
        const single = c.rotary_kind === "single";
        const dead = c.params.dead_volume?.si ?? ROTARY_DEAD_FRACTION * A * stroke;
        cylinders.push({
          id: c.id, capNode: node(c, "A"), rodNode: single ? atmosphere() : node(c, "B"),
          A1: A, A2: A, stroke, Vcap0: dead, Vrod0: dead,
          mass: simParam(c, "mass").si, load: simParam(c, "load").si,
          frictionCoulomb: simParam(c, "friction").si, frictionStatic: simParam(c, "friction").si, gravity: 0,
          frictionViscous: VISCOUS_PER_PERIMETER * 2 * Math.sqrt(Math.PI * A), frictionPressure: SEAL_PRESSURE_FRICTION,
          spring: single ? simParam(c, "spring_force").si : 0,
        });
        break;
      }
      default:
        warnings.push(`${c.id}: questo componente non è ancora simulato, le sue porte restano chiuse`);
    }
  }

  const baseVolume = Array.from({ length: nodeCount }, () => options.nodeVolume ?? NODE_VOLUME);
  for (const [n, v] of [...tubeVolumes, ...extraVolumes]) baseVolume[n]! += v;
  const electric = compileElectric(built, portNode);
  // pressostati e temporizzatori del circuito elettrico
  for (const sw of electric?.pressureSwitches ?? []) {
    const c = built.components.get(sw.id)!, hyst = sw.on - sw.off;
    tune(c, "setpoint", "Pressione di intervento", "pressure", sw.on, (v) => { sw.on = v; sw.off = Math.max(0, v - hyst); });
  }
  for (const { comp: c } of electric?.converters ?? []) {
    // la soglia dell'uscita a scambio si regola in simulazione solo per la pressione: gli altri cursori non hanno la sua unità
    if (c.converter_input !== "P") continue;
    const on = converterSetting(c, "threshold");
    tune(c, "threshold", "Soglia", "pressure", on, (v) => { c.params.threshold = barFromPa(v); },
         [Math.min(0, on), Math.max(on, c.params.max_pressure?.si ?? DEFAULT_PRESSURE_SPAN)]);
  }
  for (const r of electric?.relays ?? []) {
    if (r.mode !== "relay") tune(built.components.get(r.id)!, "delay", "Ritardo", "time", r.delay, (v) => { r.delay = v; });
  }
  return {
    ok: true,
    warnings,
    network: {
      nodeCount, fixed, baseVolume,
      orifices, valves, cylinders, portNode, temperature: 293.15, exponent: options.exponent ?? 1,
      electric, tunables, leaks, vents, converters,
    },
  };
}
