/**
 * Riferimenti dei finecorsa: quale cilindro preme un rullo, un finecorsa elettrico o un sensore, e dove.
 *
 * Nel file il riferimento è un testo nell'elemento azionato (`cam`, `cam_14`, `cam_12`):
 *
 * | testo           | significato                                                              |
 * |-----------------|--------------------------------------------------------------------------|
 * | `C1+`           | C1 a fine corsa in uscita (stelo tutto fuori)                            |
 * | `C1-`           | C1 a fine corsa in rientro (stelo tutto dentro)                          |
 * | `C1@80 mm`      | C1 a 80 mm dal fondello, in entrambi i versi                             |
 * | `C1+@80 mm`     | C1 a 80 mm dal fondello; la leva unidirezionale scatta solo in uscita    |
 * | `C1-@80 mm`     | come sopra, solo in rientro                                              |
 *
 * Le quote a fine corsa (`C1+`, `C1-`) seguono la corsa quando cambia; le quote in mm restano dove sono.
 * Un numero senza unità vale mm.
 *
 * A una quota intermedia l'elemento dà un impulso mentre la camma (corta) gli passa sopra. Con la commutazione
 * mantenuta (`cam_hold`, `cam_14_hold`, `cam_12_hold`) la camma è lunga e l'elemento resta azionato oltre il punto:
 *
 * | testo      | significato                                                                        |
 * |------------|------------------------------------------------------------------------------------|
 * | `+`        | mantenuto oltre il punto in uscita (x ≥ quota), rilascio 1 mm prima del punto      |
 * | `-`        | mantenuto oltre il punto in rientro (x ≤ quota)                                    |
 * | `+ 2 mm`   | come sopra, con la corsa di rilascio scritta                                       |
 *
 * Per la leva unidirezionale il lato è il verso del riferimento, e il rilascio avviene all'inversione dello stelo.
 */
import { HOLD_RELEASE, ONEWAY_MIN_SPEED, ONEWAY_ZONE, ROLLER_ZONE } from "../solver/constants";
import { fmtG, Quantity, UnitError } from "./units";

/** Finecorsa: il cilindro `cylinder` a fine corsa (`end`) oppure alla quota `at` [m] dal fondello. */
export interface Cam {
  cylinder: string;
  /** fine corsa in uscita ("+") o in rientro ("-"); assente con una quota intermedia */
  end?: "+" | "-";
  /** quota dal fondello [m] */
  at?: number;
  /** con la quota intermedia: verso in cui scatta la leva unidirezionale (assente = entrambi) */
  dir?: "+" | "-";
  /** con la quota intermedia: resta azionato oltre il punto (assente = impulso al passaggio) */
  hold?: CamHold;
}

/** Commutazione mantenuta: lato del punto in cui l'elemento resta azionato e corsa di ritorno per il rilascio [m]. */
export interface CamHold {
  side: "+" | "-";
  release: number;
}

/** Come il cilindro aziona l'elemento: rullo o tastatore, leva unidirezionale (ribaltabile). */
export type CamKind = "roller" | "oneway";

const CAM_RE = /^([A-Za-z0-9_-]+?)([+-])?(?:\s*@\s*(.+))?$/;

/** Legge il testo del riferimento; `null` se non è valido. */
export function parseCam(text: string): Cam | null {
  const m = CAM_RE.exec(text.trim());
  if (!m) return null;
  const [, cylinder, sign, pos] = m as unknown as [string, string, "+" | "-" | undefined, string | undefined];
  if (pos === undefined) return sign ? { cylinder, end: sign } : null;
  const raw = pos.trim();
  let at: number;
  try {
    const qty = /^[-+]?[\d.,]+$/.test(raw) ? Quantity.of(parseFloat(raw.replace(",", ".")), "mm") : Quantity.parse(raw);
    if (qty.dimension !== "length") return null;
    at = qty.si;
  } catch (e) {
    if (e instanceof UnitError) return null;
    throw e;
  }
  if (!Number.isFinite(at) || at < 0) return null;
  return sign ? { cylinder, at, dir: sign } : { cylinder, at };
}

/** Legge la commutazione mantenuta ("+", "-", "+ 2 mm"); `null` se non è valida. */
export function parseHold(text: string): CamHold | null {
  const m = /^([+-])\s*([^+-].*)?$/.exec(text.trim());
  if (!m) return null;
  const side = m[1] as "+" | "-", raw = m[2]?.trim();
  if (!raw) return { side, release: HOLD_RELEASE };
  const at = parseCam(`X@${raw}`)?.at;
  return at ? { side, release: at } : null;
}

/** Testo della commutazione mantenuta per il file; `release` come scritto, vuoto = predefinito. */
export const formatHold = (side: "+" | "-", release = ""): string => {
  const r = release.trim();
  return r ? `${side} ${/^[\d.,]+$/.test(r) ? `${r} mm` : r}` : side;
};

/** Quota in mm come si scrive nel file ("80 mm"). */
export const fmtMm = (m: number): string => `${fmtG(Number((m * 1000).toFixed(3)))} mm`;

/** Testo del riferimento per il file. */
export function formatCam(cam: Cam): string {
  if (cam.at === undefined) return `${cam.cylinder}${cam.end ?? "+"}`;
  return `${cam.cylinder}${cam.dir ?? ""}@${fmtMm(cam.at)}`;
}

/** Sigla del cilindro di un riferimento scritto (anche se non è valido). */
export function camCylinder(text: string): string {
  return parseCam(text)?.cylinder ?? text.trim().replace(/@.*$/, "").replace(/[+-]$/, "");
}

/** Lo stesso riferimento con il cilindro rinominato da `rename` (il resto del testo non cambia). */
export function renameCam(text: string, rename: (id: string) => string): string {
  const id = camCylinder(text);
  const nid = rename(id);
  if (nid === id) return text;
  const t = text.trim();
  return nid + t.slice(id.length);
}

/**
 * Testo breve accanto al simbolo: "C1+", "C1-", "C1@80", "C1+@80" (quota in mm). Con la commutazione mantenuta
 * (`hold`) segue il lato: "C1@80>" oltre il punto in uscita, "C1@80<" in rientro.
 */
export function camLabel(text: string, hold?: string): string {
  const cam = parseCam(text);
  if (!cam) return text;
  if (cam.at === undefined) return `${cam.cylinder}${cam.end}`;
  const held = hold ? parseHold(hold) : null, side = held && (cam.dir ?? held.side);
  return `${cam.cylinder}${cam.dir ?? ""}@${fmtG(Number((cam.at * 1000).toFixed(3)))}${side ? (side === "+" ? ">" : "<") : ""}`;
}

/** Quota dal fondello [m] a cui interviene il finecorsa, per un cilindro di corsa `stroke`. */
export function camPosition(cam: Cam, stroke: number): number {
  return cam.at ?? (cam.end === "-" ? 0 : stroke);
}

/**
 * Elemento premuto dal cilindro, con lo stelo alla quota `x` [m] e velocità `v` [m/s].
 *
 * - A fine corsa: il rullo è premuto negli ultimi {@link ROLLER_ZONE} di corsa, la leva unidirezionale negli
 *   ultimi {@link ONEWAY_ZONE} e solo mentre lo stelo va verso quel fine corsa.
 * - A una quota intermedia: la camma sullo stelo preme il rullo entro ±{@link ROLLER_ZONE} dalla quota; la
 *   leva unidirezionale nello stesso tratto, solo nel verso indicato (senza verso, in entrambi).
 */
export function camPressed(cam: Cam, kind: CamKind, x: number, v: number, stroke: number): boolean {
  if (cam.at === undefined) {
    const fromEnd = cam.end === "-" ? x : stroke - x;
    if (kind === "oneway") {
      const towards = cam.end === "-" ? v < -ONEWAY_MIN_SPEED : v > ONEWAY_MIN_SPEED;
      return fromEnd <= Math.min(ONEWAY_ZONE, stroke / 2) && towards;
    }
    return fromEnd <= ROLLER_ZONE;
  }
  const inZone = Math.abs(x - cam.at) <= ROLLER_ZONE + 1e-12;
  if (kind === "oneway" && cam.dir) return inZone && (cam.dir === "+" ? v > ONEWAY_MIN_SPEED : v < -ONEWAY_MIN_SPEED);
  return inZone;
}

/** Memoria di un elemento con la commutazione mantenuta. */
export interface CamLatch {
  on: boolean;
  /** ultima distanza dal punto, positiva oltre il punto [m] */
  was: number;
  /** leva unidirezionale: distanza massima raggiunta oltre il punto da quando è scattata [m] */
  far: number;
}

/**
 * Aggiorna un elemento mantenuto con lo stelo alla quota `x` [m] e dice se è azionato. Con la stessa `x` il
 * risultato non cambia, quindi si può chiamare più volte.
 *
 * - Rullo, tastatore e sensori: azionati per tutta la corsa oltre il punto, da subito anche se lo stelo parte già
 *   lì; si rilasciano tornando indietro di `release` prima del punto.
 * - Leva unidirezionale: scatta quando lo stelo passa il punto nel verso indicato e resta azionata anche a stelo
 *   fermo; si rilascia quando lo stelo inverte di `release`. Per scattare di nuovo deve ripassare dal punto.
 */
export function camHeld(cam: Cam, kind: CamKind, x: number, latch: CamLatch): boolean {
  const EPS = 1e-9, { side, release } = cam.hold!;
  const s = kind === "oneway" ? cam.dir ?? side : side;
  const d = (s === "+" ? 1 : -1) * (x - cam.at!);
  if (kind === "oneway") {
    if (!latch.on && latch.was < -EPS && d >= -EPS) { latch.on = true; latch.far = d; }
    latch.far = Math.max(latch.far, d);
    if (latch.far - d >= release - EPS) latch.on = false;
  } else {
    latch.on = latch.on ? d > -release + EPS : d >= -EPS;
  }
  latch.was = d;
  return latch.on;
}

/** Memoria iniziale: la leva unidirezionale parte a riposo anche se lo stelo è già oltre il punto. */
export const newLatch = (): CamLatch => ({ on: false, was: 0, far: 0 });

/**
 * Perché un elemento mantenuto non può commutare e rilasciarsi lungo la corsa, o `null` se va bene: serve corsa
 * prima del punto (per la leva unidirezionale, per passarlo; per gli altri, per rilasciarsi).
 */
export function holdProblem(cam: Cam, kind: CamKind, stroke: number): string | null {
  if (!cam.hold || cam.at === undefined) return null;
  const s = kind === "oneway" ? cam.dir ?? cam.hold.side : cam.hold.side;
  const before = s === "+" ? cam.at : stroke - cam.at, after = stroke - before;
  if (kind === "oneway") {
    if (before <= 1e-9) return "il punto è all'inizio della corsa: lo stelo non lo passa mai e la leva non scatta";
    return after + before < cam.hold.release - 1e-9 ? "la corsa di rilascio è più lunga della corsa: la leva non si rilascia" : null;
  }
  return before < cam.hold.release - 1e-9
    ? `prima del punto ci sono solo ${fmtMm(before)} di corsa, meno del rilascio (${fmtMm(cam.hold.release)}): resta sempre commutato` : null;
}
