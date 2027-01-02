// Simboli grafici dei componenti, nello stile ISO 1219 (disegni originali).
//
// geometry(comp, state) restituisce, in coordinate locali con origine al centro:
//   { w, h, ports: { nome: {x, y, dir} }, svg }
// Le porte coincidono con quelle del modello (numerazione ISO 5599).
// `state` (facoltativo) è lo stato di simulazione: posizione della valvola, corsa del cilindro.
import { canHold, isElectric, isMechanical, isPilot, isReturn, restPosition, type Actuation, type ComponentData } from "../model/components";
import { camLabel } from "../model/cams";
import { boxIndex, valveBoxes, waysOf, type BoxItem, type Ways } from "../model/valveBody";
import { Quantity } from "../model/units";
import type { Position } from "../sim/network";
import { arcPts, arrowParts, bbox, bboxAll, dirVec, mapItem, motionOffset, textLinesSvg, type Dash, type Item as SymbolItem } from "../symbol-editor/model";
import { componentAirArt, type AirArt } from "./airArt";
import { isoArt, padlock, pilotDelay, springAdjust } from "./isoArt";
import { actuatorArt, usesFileArt } from "./cylinderArt";
import { actuationHasArt, composeValve, VALVE_ART, type PortArt } from "./valveArt";

export type Dir = [number, number];
export interface PortGeom { x: number; y: number; dir: Dir }
export interface Geometry {
  w: number; h: number; ports: Record<string, PortGeom>; svg: string;
  /**
   * Riquadro del disegno [x0, y0, x1, y1] nelle coordinate del simbolo, quando non coincide con quello
   * simmetrico w × h (simboli dell'editor: l'origine può non stare al centro e w × h comprende tutte le
   * posizioni delle parti mobili). Serve per contorno, zona cliccabile ed etichetta.
   */
  box?: [number, number, number, number];
}

/** Riquadro del disegno nelle coordinate del simbolo (senza rotazione né specchio). */
export function drawnBox(g: Geometry): [number, number, number, number] {
  return g.box ?? [-g.w / 2, -g.h / 2, g.w / 2, g.h / 2];
}

/** Riquadro del disegno dopo specchio e rotazione, relativo al centro del componente. */
export function placedBox(g: Geometry, rot = 0, mirror = false): { x0: number; y0: number; x1: number; y1: number } {
  const [a, b, c, d] = drawnBox(g), m = mirror ? -1 : 1;
  const pts = ([[a, b], [c, b], [a, d], [c, d]] as [number, number][]).map(([x, y]) => rotate([m * x, y], rot));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
export interface SymbolState {
  /** posizione della valvola */
  position?: Position;
  /** frazione di corsa del cilindro 0..1 */
  stroke?: number;
  /** lati della valvola comandati in questo momento */
  active14?: boolean;
  active12?: boolean;
  /** comando manuale ausiliario azionato, per lato */
  override14?: boolean;
  override12?: boolean;
  /** contatto azionato (pulsante premuto, finecorsa o sensore attivo, relè commutato) */
  actuated?: boolean;
  /** bobina eccitata, lampada accesa */
  energized?: boolean;
  /** sigle delle bobine che eccitano i solenoidi della valvola */
  coil14?: string;
  coil12?: string;
  /** manometro integrato: lancetta, frazione del fondo scala 0..1 */
  gauge?: number;
}

const S = 40; // lato di una casella di valvola
const STUB = 10; // tratto di linea tra simbolo e porta

const up: Dir = [0, -1], down: Dir = [0, 1], left: Dir = [-1, 0], right: Dir = [1, 0];

const line = (x1: number, y1: number, x2: number, y2: number, cls = "") =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"${cls ? ` class="${cls}"` : ""}/>`;
const rect = (x: number, y: number, w: number, h: number, cls = "") =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}"${cls ? ` class="${cls}"` : ""}/>`;
const path = (d: string, cls = "") => `<path d="${d}"${cls ? ` class="${cls}"` : ""}/>`;
const circle = (cx: number, cy: number, r: number, cls = "") =>
  `<circle cx="${cx}" cy="${cy}" r="${r}"${cls ? ` class="${cls}"` : ""}/>`;

const esc = (t: string) => t.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const text = (x: number, y: number, t: string, cls: string) =>
  `<text x="${x}" y="${y}" class="${cls}" text-anchor="middle">${esc(t)}</text>`;

function arrowHead(x1: number, y1: number, x2: number, y2: number, size = 6) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p1 = [x2 - size * Math.cos(a - 0.4), y2 - size * Math.sin(a - 0.4)];
  const p2 = [x2 - size * Math.cos(a + 0.4), y2 - size * Math.sin(a + 0.4)];
  return path(`M${x2},${y2} L${p1[0]},${p1[1]} L${p2[0]},${p2[1]} Z`, "fill");
}
/** Molla regolabile: freccia obliqua che attraversa la molla (ISO 1219). */
const adjustArrow = (x1: number, y1: number, x2: number, y2: number) =>
  `<g class="adjust">${line(x1, y1, x2, y2) + arrowHead(x1, y1, x2, y2, 5)}</g>`;
/**
 * Manometro integrato in un gruppo: cerchio con la lancetta. In simulazione la lancetta va da −135°
 * (zero) a +135° (fondo scala) secondo `frac`; fuori simulazione resta inclinata come nel simbolo.
 */
function dial(cx: number, cy: number, r: number, frac?: number) {
  if (frac === undefined) return circle(cx, cy, r, "body") + line(cx, cy, cx + 0.6 * r, cy - 0.6 * r);
  const a = ((-135 + 270 * Math.min(1, Math.max(0, frac))) * Math.PI) / 180;
  const k = r - 1;
  return circle(cx, cy, r, "body") +
    line(cx, cy, +(cx + k * Math.sin(a)).toFixed(2), +(cy - k * Math.cos(a)).toFixed(2), "needle");
}

// --- valvole distributrici -------------------------------------------------

// Modulo ISO 1219-1 (5.12): M = 10 unità di disegno; la casella di una valvola è alta 4M.
const M = 10;
// Posizione orizzontale delle porte dal bordo sinistro della casella: quella del file VALVOLE dell'editor dei
// simboli (riquadro tratteggiato con le bocche di ogni numero di vie, come in FluidSIM): con tre vie 2 sopra 1, con
// cinque 4 sopra 5 e 2 sopra 3. Porte adiacenti a 2M, sul reticolo (ISO 1219-1 RF020). Se il file non ha le vie,
// restano le posizioni di prima.
type Layout = { top: Record<string, number>; bottom: Record<string, number> };
const FALLBACK_LAYOUT: Record<Ways, Layout> = {
  2: { top: { 2: 2 * M }, bottom: { 1: 2 * M } },
  3: { top: { 2: 2 * M }, bottom: { 1: M, 3: 3 * M } },
  4: { top: { 4: M, 2: 3 * M }, bottom: { 1: M, 3: 3 * M } },
  5: { top: { 4: 2 * M, 2: 4 * M }, bottom: { 5: M, 1: 3 * M, 3: 5 * M } },
};
const VALVE_LAYOUT: Record<Ways, Layout> = Object.fromEntries(([2, 3, 4, 5] as Ways[]).map((w) => {
  const ports = VALVE_ART.ways.get(w)?.ports;
  if (!ports?.length) return [w, FALLBACK_LAYOUT[w]];
  const lay: Layout = { top: {}, bottom: {} };
  for (const p of ports) (p.top ? lay.top : lay.bottom)[p.name] = Math.round(p.x * M);
  return [w, lay];
})) as Record<Ways, Layout>;
/** larghezza della casella: 4M fino a quattro vie (101V7), 6M con cinque (101V8) */
const boxWidth = (ways: Ways) => (ways === 5 ? 6 * M : S);
/** ISO 1219-1 RF004: l'asse dei comandi sta 1M sopra il bordo inferiore della casella */
const ACT_Y = S / 2 - M;
/** asse del secondo comando dello stesso lato (manuale o meccanico): 2M sopra il primo, sul reticolo */
const AUX_Y = ACT_Y - 2 * M;
/** porta del pilotaggio pneumatico: in fondo alla linea del comando (F044V1), 5M dal bordo della valvola */
const PILOT_REACH = 5 * M;

/*
 * Comandi delle valvole, disegnati come i simboli di base del file «valvole» dell'editor dei simboli
 * (ISO 1219-1, 8.4.11 e 8.5). Misure in M dal bordo della valvola (d, verso l'esterno) e dall'asse del comando
 * (v, verso il basso). Il comando manuale o meccanico sta su due linee parallele a 1M (±0,5M) lunghe 3M; l'elemento
 * di comando è all'estremità. Elettromagneti e pilotaggi indiretti sono caselle 3M × 2M (101V2).
 */
type Pt = [number, number];
interface ActDraw { svg: string; reach: number }

/** tacche d'arresto (655V1, 60°, profonde 0,65M) sulla linea alta del comando: una per posizione */
const notchCenters = (n: number) => (n === 1 ? [1.375] : Array.from({ length: n }, (_, i) => 0.625 + i));

function actuatorDraw(kind: string, positions: number): ActDraw | null {
  const P = (pts: Pt[]) => pts.map(([d, v]) => `${+(d * M).toFixed(2)},${+(v * M).toFixed(2)}`).join(" L");
  const pl = (pts: Pt[], cls = "nofill") => path(`M${P(pts)}`, cls);
  const pg = (pts: Pt[], cls = "nofill") => path(`M${P(pts)} Z`, cls);
  const L = (d1: number, v1: number, d2: number, v2: number) => pl([[d1, v1], [d2, v2]]);
  const C = (d: number, v: number, r: number, cls = "nofill") => circle(+(d * M).toFixed(2), +(v * M).toFixed(2), r * M, cls);
  /** stelo a due linee; con `notches` le tacche d'arresto sulla linea alta */
  const frame = (top = 3, bottom = 3, notches = 0) => {
    if (!notches) return L(0, -0.5, top, -0.5) + L(0, 0.5, bottom, 0.5);
    const cs = notchCenters(notches);
    const pts: Pt[] = [[0, -0.5]];
    for (const c of cs) pts.push([c - 0.375, -0.5], [c, 0.15], [c + 0.375, -0.5]);
    pts.push([top, -0.5]);
    return pl(pts) + L(0, 0.5, bottom, 0.5);
  };
  const box = (d0: number) => rect(d0 * M, -M, 3 * M, 2 * M, "body");
  /** triangolo del pilotaggio nella casella (244V1), con la punta verso la valvola */
  const tri = (d0: number) => pg([[d0 + 1.27, 0], [d0 + 3, -1], [d0 + 3, 1]]);
  const solenoid = (d0: number) => box(d0) + L(d0 + 2, 1, d0 + 1, -1);
  const det = (k: string) => (k.endsWith("_detent") || k === "key" || k === "rotary_knob" ? positions : 0);
  switch (kind) {
    case "solenoid": return { svg: solenoid(0), reach: 3 };
    case "proportional": return { svg: solenoid(0) + adjustArrow(0, 1.4 * M, 3 * M, -1.4 * M), reach: 3 };
    case "piezo": return { svg: box(0) + L(1, -1, 1, 1) + L(1.5, -1, 1.5, 1) + L(2, -1, 2, 1), reach: 3 };
    case "stepper":
      return { svg: L(0, 0, 1, 0) + C(1.75, 0, 0.75) + pl([[1.35, 0.3], [1.6, 0.3], [1.6, 0], [1.9, 0], [1.9, -0.3], [2.15, -0.3]]), reach: 2.5 };
    case "solenoid_pilot":
    case "solenoid_pilot_ext":
      return { svg: box(0) + tri(0) + solenoid(3), reach: 6 };
    case "pilot":
      // F044V1: linea di 2M dalla valvola, triangolo vuoto con la punta verso la valvola, linea di pilotaggio
      return { svg: L(0, 0, 2, 0) + pg([[2, 0], [3.73, -1], [3.73, 1]]) + L(3.73, 0, 5, 0), reach: 5 };
    case "pilot_differential":
      return { svg: L(0, 0, 2, 0) + pg([[2, 0], [3.73, -1], [3.73, 1]]) + pg([[3.73, -0.6], [4.3, -0.6], [4.3, 0.6], [3.73, 0.6]]) +
        L(4.3, 0, 5, 0), reach: 5 };
    case "manual":
      // 682V1: pulsante
      return { svg: frame() + pl([[2.25, -1], [3, -1], [3, 1], [2.25, 1]]), reach: 3 };
    case "pull":
      // 683V1: a trazione
      return { svg: frame() + pl([[3.75, -1], [3, -1], [3, 1], [3.75, 1]]), reach: 3.75 };
    case "pushpull":
    case "pushpull_detent":
      // 684V1: a spinta e trazione
      return { svg: frame(3, 3, det(kind)) + L(3, -1, 3, 1) + L(2.25, -1, 3.75, -1) + L(2.25, 1, 3.75, 1), reach: 3.75 };
    case "rotary":
    case "rotary_knob":
      // 685V1: a rotazione
      return { svg: frame(3, 3, det(kind)) + pl([[3.75, -1], [3, -1], [3, 1], [2.25, 1]]), reach: 3.75 };
    case "grip":
      // 686V1: impugnatura amovibile
      return { svg: frame() + pg([[2.5, 0], [3.5, -1], [4.5, 0], [3.5, 1]]), reach: 4.5 };
    case "key":
      // 687V1: chiave (toppa), con le tacche d'arresto: resta dove la si gira
      return {
        svg: frame(2.8, 3, det(kind)) + C(3.35, -0.5, 0.5) + pl([[3.17, -0.03], [2.975, 1], [3.725, 1], [3.53, -0.03]]),
        reach: 3.85,
      };
    case "lever":
    case "lever_detent":
      // 688V1: leva, asta inclinata con il pomello Ø1M
      return { svg: frame(3, 2.75, det(kind)) + L(2.65, 1, 3.51, -2.02) + C(3.65, -2.5, 0.5), reach: 4.15 };
    case "pedal":
      // 689V1: pedale
      return { svg: frame(2.75, 3) + pl([[2.65, -1], [3.168, 0.932], [3.651, 0.803]]), reach: 3.65 };
    case "pedal_double":
      // 690V1: pedale a bilanciere (come in ISO 1219-1 7.1.2.16)
      return { svg: frame(2.75, 3) + pl([[3.25, -1], [2.767, -0.871], [3.285, 1.061], [3.768, 0.932]]), reach: 3.77 };
    case "mechanical":
      // 712V1: rullo
      return { svg: frame() + C(3.6, 0, 0.75) + C(3.6, 0, 0.25, "fill"), reach: 4.35 };
    case "plunger":
    case "plunger_adjustable": {
      // 711V1: tastatore; regolabile con la freccia obliqua (X10020)
      const tip = path(`M${2.5 * M},${-0.5 * M} L${3 * M},${-0.5 * M} A${0.5 * M},${0.5 * M} 0 0 1 ${3 * M},${0.5 * M} L${2.5 * M},${0.5 * M}`, "nofill");
      const svg = L(0, -0.5, 2.5, -0.5) + L(0, 0.5, 2.5, 0.5) + tip;
      return { svg: kind === "plunger" ? svg : svg + adjustArrow(1 * M, 1.2 * M, 3.4 * M, -1.2 * M), reach: 3.5 };
    }
    case "roller_oneway":
      // X10060: rullo su leva ribaltabile, unidirezionale
      return {
        svg: frame() + C(3, 0, 0.5) + L(3.3, 0.4, 5.42, -1.72) + L(3.231, -0.485, 4.787, -2.071) +
          C(5.5, -2.5, 0.75) + C(5.5, -2.5, 0.25, "fill"),
        reach: 6.25,
      };
    case "spring":
      // 2002V1: molla, 2,5M × 2M
      return { svg: pl([[0, 0], [0.357, -1], [0.714, 1], [1.071, -1], [1.429, 1], [1.786, -1], [2.143, 1], [2.5, 0]]), reach: 2.5 };
    case "air_return":
    case "air_return_ext":
    case "spring_air_return": {
      // molla pneumatica (X10080, X10100): casella con il triangolo verso la valvola; alimentazione interna:
      // linea dalla punta del triangolo al corpo valvola (come nel file «valvole»)
      let svg = box(0) + tri(0);
      if (kind !== "air_return_ext") svg += L(0, 0, 1.27, 0);
      if (kind === "spring_air_return") {
        svg += pl([[3, 0], [3.357, -1], [3.714, 1], [4.071, -1], [4.429, 1], [4.786, -1], [5.143, 1], [5.5, 0]]);
        return { svg, reach: 5.5 };
      }
      return { svg, reach: 3 };
    }
  }
  return null;
}

/**
 * alimentazione esterna (422V1 / 401V1): dalla casella del comando alla porta sotto la valvola, sul reticolo
 * (coordinate del comando: asse in y = 0, il bordo inferiore della valvola in y = M)
 */
const extSupply = (cls: string) =>
  path(`M15,${M} L15,${M + 4} L10,${M + 4} L10,${M + STUB}`, cls);

/** Dove finisce il disegno di un comando, dal bordo della valvola (unità di disegno). */
export const actuatorReach = (kind: string, positions = 2): number => (actuatorDraw(kind, positions)?.reach ?? 2) * M;

function actuator(kind: string, x0: number, side: -1 | 1, active: boolean, axis = ACT_Y, positions = 2) {
  const cls = active ? ` class="active"` : "";
  const d = actuatorDraw(kind, positions);
  // area trasparente per il clic in simulazione: tra le due linee dello stelo non c'è tratto da colpire
  let body = d ? `<rect class="act-hit" x="0" y="${-1.2 * M}" width="${d.reach * M}" height="${2.4 * M}"/>` + d.svg : "";
  if (kind === "solenoid_pilot_ext") body += extSupply("nofill dash");
  if (kind === "air_return_ext") body += extSupply("nofill");
  // il disegno va dal bordo della valvola verso l'esterno (d > 0): sul lato 14 è specchiato
  return `<g${cls} data-side="${side < 0 ? "14" : "12"}" transform="translate(${x0},${axis}) scale(${side},1)">${body}</g>`;
}

/** Secondo comando dello stesso lato: sopra il primo; si aziona in simulazione come il comando ausiliario. */
function auxActuator(kind: string, x0: number, side: -1 | 1, active: boolean, positions = 2) {
  const g = actuator(kind, x0, side, active, AUX_Y, positions);
  return g.replace(/^<g/, `<g data-override="1"`);
}

/** comandi elettrici: dopo di loro, verso l'esterno, il comando manuale ausiliario */
const ELECTRIC = new Set(["solenoid", "solenoid_pilot", "solenoid_pilot_ext", "proportional", "piezo", "stepper"]);

/** punta delle frecce nelle caselle: lunga 1M, larga circa 0,54M (come nelle caselle di base del file «valvole») */
const flowHead = (x1: number, y1: number, x2: number, y2: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1), L = M, h = 0.268 * M;
  const bx = x2 - L * Math.cos(a), by = y2 - L * Math.sin(a);
  const nx = -Math.sin(a) * h, ny = Math.cos(a) * h;
  const f = (v: number) => +v.toFixed(2);
  return path(`M${x2},${y2} L${f(bx + nx)},${f(by + ny)} L${f(bx - nx)},${f(by - ny)} Z`, "fill");
};

/**
 * Contenuto di una casella, disegnato come le caselle di base del file «valvole» (ISO 1219-1, 8.2.9 e 8.3):
 * - passaggio (freccia, 8.3.1–8.3.2): da bordo a bordo; tra due porte dello stesso lato, a U con la freccia;
 * - porta chiusa (2172V1): tratto di 1M dal bordo e traversa larga 1M;
 * - porte collegate senza verso (8.3.5–8.3.9): a U 1M dentro il bordo se stanno tutte sullo stesso lato,
 *   altrimenti verticali fino a metà casella e un tratto orizzontale; punto di giunzione (501V2, Ø 0,5M) dove
 *   si incontrano tre tratti.
 * `px` dà la x di una porta, `top` dice se sta sul lato alto.
 */
export function boxContent(content: BoxItem[], px: (port: string) => number, top: (port: string) => boolean): string {
  const H = S / 2;
  const edge = (p: string) => (top(p) ? -H : H);
  let out = "";
  for (const item of content) {
    if (item[0] === "a") {
      const [, from, to] = item;
      if (top(from) === top(to)) {
        const yu = top(from) ? -H + 1.4 * M : H - 1.4 * M;
        const xa = px(from), xb = px(to);
        out += path(`M${xa},${edge(from)} L${xa},${yu} L${xb},${yu} L${xb},${edge(to)}`, "nofill") + flowHead(xb, yu, xb, edge(to));
      } else {
        out += line(px(from), edge(from), px(to), edge(to)) + flowHead(px(from), edge(from), px(to), edge(to));
      }
    } else if (item[0] === "x") {
      const x = px(item[1]), yIn = top(item[1]) ? -H + M : H - M;
      out += line(x, edge(item[1]), x, yIn) + line(x - M / 2, yIn, x + M / 2, yIn);
    } else {
      const ports = item.slice(1);
      const xs = [...new Set(ports.map(px))].sort((a, b) => a - b);
      const lo = xs[0]!, hi = xs[xs.length - 1]!;
      if (ports.every((p) => top(p) === top(ports[0]!))) {
        const yu = top(ports[0]!) ? -H + M : H - M;
        out += line(lo, yu, hi, yu);
        for (const p of ports) out += line(px(p), edge(p), px(p), yu);
        for (const x of xs) if (x !== lo && x !== hi) out += circle(x, yu, M / 4, "fill");
      } else {
        out += line(lo, 0, hi, 0);
        for (const x of xs) {
          const at = ports.filter((p) => px(p) === x);
          for (const p of at) out += line(x, edge(p), x, 0);
          // tre tratti nello stesso punto: in mezzo al tratto orizzontale, o agli estremi con una verticale passante
          if ((x !== lo && x !== hi) || at.length > 1) out += circle(x, 0, M / 4, "fill");
        }
      }
    }
  }
  return out;
}

/** Le bocche del file VALVOLE per queste vie sono quelle dello schema (stessa x, stesso lato). */
function sameLayout(ways: Ways, ports: PortArt[]): boolean {
  const lay = VALVE_LAYOUT[ways];
  const names = [...Object.keys(lay.top), ...Object.keys(lay.bottom)];
  return ports.length === names.length && ports.every((p) => {
    const x = (p.top ? lay.top : lay.bottom)[p.name];
    return x !== undefined && Math.abs(x - p.x * M) < 0.01;
  });
}

/**
 * Alimentazione esterna (linea tratteggiata del file sotto il comando): nello schema finisce sulla porta, 1M sotto
 * la casella, come le bocche della valvola. `H` è l'altezza della casella in M.
 */
function trimSupply(items: SymbolItem[], H: number): SymbolItem[] {
  return items.map((it) => (it.t === "line" && it.dash && it.pts.every((p) => Math.abs(p[0] - it.pts[0]![0]) < 0.01)
    ? mapItem(it, (x, y) => [x, Math.min(y, H + STUB / M)]) : it));
}

/** Linea del pilotaggio: nello schema finisce sulla porta, `reach` M dal bordo della valvola (asse in y = H − 1). */
function trimPilot(items: SymbolItem[], H: number, reach: number): SymbolItem[] {
  return items.map((it) => (it.t === "line" && it.pts.every((p) => Math.abs(p[1] - (H - 1)) < 0.01)
    ? mapItem(it, (x, y) => [Math.max(x, -reach), y]) : it));
}

function valveGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const boxes = valveBoxes(comp);
  const ways = waysOf(comp.function);
  const lay = VALVE_LAYOUT[ways];
  const n = boxes.length;
  const B = boxWidth(ways);
  const W = n * B;
  const x0 = -W / 2;
  // le porte stanno sotto la seconda casella, sempre nello stesso punto: le linee collegate non si spostano
  const rest = x0 + B;
  const kx = (name: string) => lay.top[name] ?? lay.bottom[name]!;
  const isTop = (name: string) => name in lay.top;

  // la casella allineata alle porte è quella di riposo (ISO 1219-1) e, in simulazione, quella attiva:
  // il corpo scorre sotto le porte
  const activeBox = boxIndex(state?.position ?? restPosition(comp), n);
  const shift = (1 - activeBox) * B;

  // grafica del file VALVOLE dell'editor dei simboli (src/ui/valveArt.ts): caselle, comandi, molle, mantenimento
  const art = composeValve(comp);
  // pilotaggio con il solo stadio pilota («Pilotato» senza altro comando): la porta è sul riquadro, a 3M
  const pilotReach = (side: "14" | "12") => (comp[`piloted_${side}`] ? 3 * M : PILOT_REACH);
  // alimentazione esterna: la porta è sotto la linea tratteggiata del disegno (dal bordo della valvola, verso l'esterno)
  const supply = (side: "14" | "12") => {
    const l = art.sides[side]?.main.find((it) => it.t === "line" && it.dash && it.pts.every((p) => Math.abs(p[0] - it.pts[0]![0]) < 0.01));
    return l && l.t === "line" ? Math.round(-l.pts[0]![0] * M) : M;
  };
  // il contenuto delle caselle viene dal file quando le sue bocche sono quelle dello schema (lo sono, perché lo
  // schema le prende dal file); altrimenti si disegna sulle bocche dello schema, nello stesso stile
  const fileCells = sameLayout(ways, art.ports);
  const at = (items: SymbolItem[], dx: number) => items.map((it) => customShape(mapItem(it, (x, y) => [x + dx, y - S / 2 / M]))).join("");
  let moving = "";
  boxes.forEach((content, b) => {
    const bx = x0 + b * B;
    moving += rect(bx, -S / 2, B, S, state?.position && b === activeBox ? "box active-box" : "box");
    const cell = art.cells[b];
    moving += fileCells && cell ? at(cell as SymbolItem[], bx / M) : boxContent(content, (name) => bx + kx(name), isTop);
  });
  const a14 = comp.actuation_14 ?? "solenoid";
  const a12 = comp.actuation_12 ?? "spring";
  const ovr = comp.override ?? "none";
  const hasOverride = ovr !== "none" && (isElectric(a14 as Actuation) || isElectric(a12 as Actuation));
  // area trasparente per il clic grande come il disegno: le linee da 0,1M da sole sono difficili da colpire
  const hitArea = (items: SymbolItem[]) => {
    const b = bboxAll(items);
    return `<rect class="act-hit" x="${n10(b[0])}" y="${n2(b[1] * M - S / 2)}" width="${n10(b[2] - b[0])}" height="${n10(b[3] - b[1])}"/>`;
  };
  // un lato: il comando (si aziona con un clic), la riga in alto (molle), il secondo comando e il comando
  // manuale ausiliario (si azionano come il comando ausiliario). Il disegno è quello del lato 14: sul 12 è specchiato.
  const sideSvg = (side: "14" | "12") => {
    const part = art.sides[side];
    if (!part) return "";
    const act = side === "14" ? a14 : a12;
    const sx = side === "14" ? x0 : -x0;
    const g = (body: string, extra = "") => `<g${extra} transform="translate(${sx},0)${side === "12" ? " scale(-1,1)" : ""}">${body}</g>`;
    const cls = (on: boolean | undefined) => (on ? ` class="active"` : "");
    const active = side === "14" ? state?.active14 : state?.active12;
    const ovrOn = side === "14" ? state?.override14 : state?.override12;
    // comando: dal file, oppure il disegno di Pneutrack se il file non lo ha (proporzionale, piezo…)
    let main = "";
    if (part.once || comp.detent_at === side || act === "spring_air_return" || actuationHasArt(act)) {
      // area trasparente per il clic: tra le due linee dello stelo non c'è tratto da colpire; con la leva disegnata
      // una volta sola (lato 14) il lato 12 resta azionabile con un clic nello stesso punto
      const reach = Math.max(2, -Math.min(0, ...[...part.main, ...(part.once ? art.sides["14"]?.main ?? [] : [])].map((it) => bbox(it)[0])));
      main = g(`<rect class="act-hit" x="${-reach * M}" y="${ACT_Y - 1.2 * M}" width="${reach * M}" height="${2.4 * M}"/>` +
        at(trimSupply(isPilot(act as Actuation) ? trimPilot(part.main as SymbolItem[], art.H, pilotReach(side) / M) : part.main as SymbolItem[], art.H), 0),
        `${cls(active)} data-side="${side}"`);
    } else {
      main = actuator(act, sx, side === "14" ? -1 : 1, !!active, ACT_Y, n);
    }
    let out = main + (part.upper.length ? g(at(part.upper as SymbolItem[], 0)) : "");
    // secondo comando dello stesso lato (configuratore)
    const aux = comp[`aux_${side}`];
    if (aux && aux !== "none") {
      out += part.aux.length ? g(hitArea(part.aux as SymbolItem[]) + at(part.aux as SymbolItem[], 0), `${cls(ovrOn)} data-side="${side}" data-override="1"`)
        : auxActuator(aux, sx, side === "14" ? -1 : 1, !!ovrOn, n);
    }
    if (part.override.length) out += g(hitArea(part.override as SymbolItem[]) + at(part.override as SymbolItem[], 0), `${cls(ovrOn)} data-side="${side}" data-override="1"`);
    return out;
  };
  // una posizione: nessun comando
  if (n > 1) moving += sideSvg("14") + sideSvg("12");
  // finecorsa: sigla del cilindro che preme il rullo
  const mech = (a: string | undefined) => !!a && isMechanical(a as Actuation);
  // con il rullo come secondo comando la sigla va sopra il secondo comando
  const camY = (main: string, aux?: string) => (mech(main) ? -16 : mech(aux) ? AUX_Y - 12 : -16);
  if (comp.cam_14 && (mech(a14) || mech(comp.aux_14))) moving += text(x0 - 15, camY(a14, comp.aux_14), camLabel(comp.cam_14, comp.cam_14_hold), "cam-label");
  if (comp.cam_12 && (mech(a12) || mech(comp.aux_12))) moving += text(-x0 + 15, camY(a12, comp.aux_12), camLabel(comp.cam_12, comp.cam_12_hold), "cam-label");
  // bobine del circuito elettrico che eccitano i solenoidi
  if (state?.coil14) moving += text(x0 - 15, -16, state.coil14, "cam-label coil-label");
  if (state?.coil12) moving += text(-x0 + 15, -16, state.coil12, "cam-label coil-label");

  let fixedPart = "";
  const ports: Record<string, PortGeom> = {};
  for (const [name, k] of Object.entries(lay.top)) {
    const x = rest + k;
    fixedPart += line(x, -S / 2, x, -S / 2 - STUB);
    ports[name] = { x, y: -S / 2 - STUB, dir: up };
  }
  for (const [name, k] of Object.entries(lay.bottom)) {
    const x = rest + k;
    fixedPart += line(x, S / 2, x, S / 2 + STUB);
    ports[name] = { x, y: S / 2 + STUB, dir: down };
  }
  // i pilotaggi restano fissi dove sta il comando con la valvola a riposo (nel disegno la linea arriva
  // dritta sul comando, fuori dal corpo); in simulazione una linea li collega al comando che si sposta
  const restShift = (1 - boxIndex(restPosition(comp), n)) * B;
  const pilotLink = (px: number, tip: number, y: number, cls: string) =>
    (px !== tip ? line(Math.min(px, tip), y, Math.max(px, tip), y, cls) : "");
  if (isPilot(a14 as Actuation)) {
    // la valvola a riposo è spostata solo verso il lato 12: il comando 14 a riposo si allontana dalla porta
    const px = x0 - pilotReach("14");
    ports["14"] = { x: px, y: ACT_Y, dir: left };
    if (shift > 0) fixedPart += pilotLink(px, px + shift, ACT_Y, "dash");
  }
  if (isPilot(a12 as Actuation)) {
    const px = -x0 + pilotReach("12") + restShift;
    ports["12"] = { x: px, y: ACT_Y, dir: right };
    if (shift < restShift) fixedPart += pilotLink(px, -x0 + pilotReach("12") + shift, ACT_Y, "dash");
  }
  // alimentazione esterna della valvola pilota: porta sotto il comando a riposo
  if (a14 === "solenoid_pilot_ext" || a14 === "air_return_ext") {
    const px = x0 - supply("14") + restShift;
    ports["14"] = { x: px, y: 30, dir: down };
    fixedPart += pilotLink(px, x0 - supply("14") + shift, 30, "dash");
  }
  if (a12 === "solenoid_pilot_ext" || a12 === "air_return_ext") {
    const px = -x0 + supply("12") + restShift;
    ports["12"] = { x: px, y: 30, dir: down };
    fixedPart += pilotLink(px, -x0 + supply("12") + shift, 30, "dash");
  }
  const svg = `<g transform="translate(${shift},0)" class="valve-body">${moving}</g>${fixedPart}`;
  // ingombro centrato: il comando più lungo dei due lati (con il comando ausiliario e il secondo comando);
  // con la valvola a riposo spostata (ritorno sul lato 14) il disegno sporge di una casella
  const sideReach = (side: "14" | "12", act: string) => Math.max((art.sides[side]?.reach ?? 0) * M,
    actuationHasArt(act) ? 0 : actuatorReach(act, n) + (hasOverride && ELECTRIC.has(act) ? 2 * M : 0));
  const reach = n > 1 ? Math.max(sideReach("14", a14), sideReach("12", a12)) : 0;
  return { w: W + 2 * reach + 4 + 2 * Math.abs(restShift), h: S + 2 * STUB, ports, svg };
}

// --- trattamento aria ----------------------------------------------------------

const diamond = (cx: number, cy: number, r: number) =>
  path(`M${cx - r},${cy} L${cx},${cy - r} L${cx + r},${cy} L${cx},${cy + r} Z`, "body");

// --- regolazione -------------------------------------------------------------------

/** Aggiunge tratti che si muovono con le caselle della valvola. */
const onBody = (svg: string, items: SymbolItem[]): string => svg.replace('class="valve-body">', `class="valve-body">${items.map(customShape).join("")}`);

/**
 * Valvola 3/2 NC pilotata sul lato 12: con la taratura (sequenza, X10530) la molla è regolabile; con il ritardo
 * (temporizzatore) sul pilotaggio ci sono lo strozzatore regolabile e il serbatoio.
 */
function pilotedValveGeometry(comp: ComponentData, state: SymbolState | undefined, kind: "sequence" | "delay"): Geometry {
  const g = valveGeometry({ ...comp, type: "directional_valve", function: "3/2", actuation_14: "pilot", actuation_12: "spring",
                            cam_14: undefined, cam_12: undefined }, state);
  const p14 = g.ports["14"]!;
  delete g.ports["14"];
  const y = p14.y / M;
  if (kind === "sequence") {
    g.ports["12"] = p14;
    return { ...g, h: Math.max(g.h, 2 * n10(y + 2.25)), svg: onBody(g.svg, springAdjust(S / M + 1.25, y)) };
  }
  const x = p14.x / M - 7;
  g.ports["12"] = { x: n10(x), y: p14.y, dir: left };
  return { ...g, w: 2 * n10(-x), h: 2 * n10(8 - y), svg: g.svg + pilotDelay(p14.x / M, y).map(customShape).join(""),
    box: [n10(x), n10(y - 8), g.w / 2, g.h / 2] };
}

// --- altri componenti -------------------------------------------------------

/** Punto di connessione: il pallino pieno degli incroci collegati (ISO 1219-1 8.2.1, 501V1: Ø 0,75M). */
const junctionGeometry = (): Geometry => ({
  w: 12, h: 12, ports: { 1: { x: 0, y: 0, dir: up } },
  svg: circle(0, 0, 0.375 * M, "junction-dot"),
});

const plugGeometry = (): Geometry => ({
  w: 16, h: 14, ports: { 1: { x: 0, y: -10, dir: up } },
  // via chiusa (ISO 1219-1 2172V1): tratto trasversale con lo spessore di tutte le altre linee (5.12)
  svg: line(0, -10, 0, 0) + line(-5, 0, 5, 0),
});

// --- intercettazione e collegamenti -----------------------------------------------------

/** Valvola 3/2 di sezionamento (ISO 1219-1 X10260): leva con arresto e lucchetto, ritorno a molla nello scarico. */
function lockoutGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const g = valveGeometry({ ...comp, type: "directional_valve", function: "3/2", actuation_14: "lever_detent",
                            actuation_12: "spring", override: undefined, cam_14: undefined, cam_12: undefined }, state);
  // lucchetto (F039V1) 1M oltre il comando (RF014): si muove con le caselle
  const lever = composeValve({ ...comp, type: "directional_valve", function: "3/2", actuation_14: "lever_detent", actuation_12: "spring" }).sides["14"]?.main ?? [];
  const x = -S / M + Math.min(0, ...lever.map((it) => bbox(it)[0])) - 1;
  return { ...g, w: Math.max(g.w, 2 * n10(2 - x)), svg: onBody(g.svg, padlock(x, ACT_Y / M)) };
}

// --- collegamenti: altri componenti ----------------------------------------------------

/** Basetta di distribuzione: canale comune (ISO 1219-3, moduli dei simboli) con le uscite sui punti di connessione. */
function manifoldGeometry(): Geometry {
  const outs = ["21", "22", "23", "24"];
  let svg = rect(-45, -10, 90, 20, "body") + line(-50, 0, 30, 0);
  const ports: Record<string, PortGeom> = { 1: { x: -50, y: 0, dir: left } };
  outs.forEach((n, i) => {
    const x = -30 + 20 * i;
    svg += line(x, 0, x, -20) + circle(x, 0, 2.5, "fill");
    ports[n] = { x, y: -20, dir: up };
  });
  return { w: 104, h: 44, ports, svg };
}

/** Rimando ad altro foglio: freccia che indica dove prosegue la linea; il nome è nella descrizione. */
const sheetReferenceGeometry = (): Geometry => ({
  w: 40, h: 40, ports: { 1: { x: 0, y: -20, dir: up } },
  svg: line(0, -20, 0, -10) + path("M-14,-10 L14,-10 L14,6 L0,16 L-14,6 Z", "nofill"),
});

/** Rimando elettrico: la stessa freccia, più piccola, in fondo al filo. */
const wireReferenceGeometry = (): Geometry => ({
  w: 30, h: 30, ports: { 1: { x: 0, y: -10, dir: up } },
  svg: line(0, -10, 0, -4) + path("M-9,-4 L9,-4 L9,5 L0,11 L-9,5 Z", "nofill"),
});

// --- circuito elettrico (CEI EN 60617, contatti verticali come negli schemi a scala) ----------

const E = 30; // distanza dei morsetti dal centro
const eTop = (x = 0): PortGeom => ({ x, y: -E, dir: up });
const eBottom = (x = 0): PortGeom => ({ x, y: E, dir: down });
const sideText = (x: number, y: number, t: string | undefined, cls = "cam-label") =>
  t ? `<text x="${x}" y="${y}" class="${cls}" text-anchor="start">${esc(t)}</text>` : "";

/** Segno del comando sul contatto, a sinistra della lama (x0: punto di attacco della linea di comando). */
function contactOperator(type: string, comp: ComponentData, x0: number, y0: number): string {
  if (type === "relay_contact") return "";
  const xo = -22;
  let svg = line(x0, y0, xo, y0, "dash");
  if (type === "pushbutton") {
    svg += line(xo, y0 - 6, xo, y0 + 6) + line(xo, y0 - 6, xo + 3, y0 - 6) + line(xo, y0 + 6, xo + 3, y0 + 6);
    // con ritenuta: tacca di arresto sulla linea di comando
    if (comp.operation === "latching") svg += path(`M${xo + 5},${y0 - 5} L${xo + 8},${y0} L${xo + 11},${y0 - 5}`, "nofill");
  } else if (type === "limit_switch") {
    if (comp.switch_actuation === "roller_oneway") {
      svg += line(xo, y0, xo - 4, y0 - 5) + circle(xo - 6, y0 - 8, 3.5, "nofill") + circle(xo, y0, 1.3, "fill");
    } else {
      svg += circle(xo - 4, y0, 4, "nofill");
    }
  }
  return svg;
}

/** Contatto NA (13-14), NC (11-12) o in scambio (11 comune in basso, 14 NA a sinistra, 12 NC a destra). */
function contactGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const kind = comp.contact ?? "no";
  const on = !!state?.actuated;
  const cls = on ? "blade active" : "blade";
  const label = comp.type === "relay_contact" ? comp.relay : comp.type === "limit_switch" && comp.cam ? camLabel(comp.cam, comp.cam_hold) : undefined;
  let svg = "", ports: Record<string, PortGeom>;
  if (kind === "co") {
    svg += line(-10, -E, -10, -12) + line(10, -E, 10, -12) + line(10, -12, 4, -12) + line(0, E, 0, 12);
    svg += on ? line(0, 12, -10, -12, cls) : line(0, 12, 6, -13, cls);
    svg += contactOperator(comp.type, comp, on ? -5 : 2, 0);
    ports = { 11: eBottom(), 14: eTop(-10), 12: eTop(10) };
  } else if (kind === "nc") {
    svg += line(0, -E, 0, -12) + line(0, -12, 7, -12) + line(0, E, 0, 12);
    svg += on ? line(0, 12, -10, -13, cls) : line(0, 12, 9, -14, cls);
    svg += contactOperator(comp.type, comp, on ? -5 : 4, -1);
    ports = { 11: eTop(), 12: eBottom() };
  } else {
    svg += line(0, -E, 0, -12) + line(0, E, 0, 12);
    svg += on ? line(0, 12, 0, -12, cls) : line(0, 12, -10, -13, cls);
    svg += contactOperator(comp.type, comp, on ? 0 : -5, -1);
    ports = { 13: eTop(), 14: eBottom() };
  }
  svg += sideText(kind === "co" ? 14 : 8, 4, label);
  return { w: 52, h: 2 * E, ports, svg };
}

/** Bobina (rettangolo) di relè, temporizzatore o elettrovalvola: A1 in alto, A2 in basso. */
function coilGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const on = state?.energized ? " active" : "";
  let svg = line(0, -E, 0, -8) + line(0, 8, 0, E) + rect(-12, -8, 24, 16, `body coil${on}`);
  if (comp.type === "valve_solenoid") svg += line(-12, 8, 12, -8);
  if (comp.type === "timer_relay") {
    // IEC 60617: ritardato all'eccitazione, casella con la croce (S00312); alla diseccitazione, casella piena (S00311)
    svg += comp.timer_mode === "off_delay"
      ? rect(-24, -8, 12, 16, "fill")
      : rect(-24, -8, 12, 16, "body") + line(-24, -8, -12, 8) + line(-24, 8, -12, -8);
  }
  if (comp.type === "valve_solenoid") svg += sideText(15, 4, comp.drives);
  return { w: 52, h: 2 * E, ports: { A1: eTop(), A2: eBottom() }, svg };
}

const LAMP_COLORS: Record<string, string> = { green: "VE", red: "RD", yellow: "YE", white: "WH", blue: "BU" };
function lampGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const color = comp.lamp_color ?? "green";
  const svg = line(0, -E, 0, -10) + line(0, 10, 0, E) +
    circle(0, 0, 10, `body lamp lamp-${color}${state?.energized ? " lit" : ""}`) +
    line(-7, -7, 7, 7) + line(-7, 7, 7, -7) + sideText(13, 4, LAMP_COLORS[color], "sym-note");
  return { w: 48, h: 2 * E, ports: { X1: eTop(), X2: eBottom() }, svg };
}

function supplyGeometry(comp: ComponentData): Geometry {
  // simbolo di sorgente in continua: tratto lungo (+) e tratto corto (0V)
  const svg = line(0, -E, 0, -4) + line(0, 4, 0, E) + line(-12, -4, 12, -4) + line(-6, 4, 6, 4, "thick") +
    sideText(16, 3, comp.params?.voltage ?? "", "sym-note");
  return { w: 60, h: 2 * E, ports: { "+": eTop(), "0V": eBottom() }, svg };
}

function proximityGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const on = state?.actuated ? " active" : "";
  const svg = line(0, -E, 0, -16) + line(0, 16, 0, E) + line(14, 0, 30, 0) +
    rect(-14, -16, 28, 32, `body coil${on}`) + diamond(0, 0, 9) + line(-4, 0, 4, 0) +
    (comp.sensor_kind === "reed" || !comp.sensor_kind ? "" : line(-4, 4, 4, 4)) +
    sideText(-32, -20, comp.cam ? camLabel(comp.cam, canHold(comp) ? comp.cam_hold : undefined) : "");
  return { w: 64, h: 2 * E, ports: { BN: eTop(), BU: eBottom(), BK: { x: 30, y: 0, dir: right } }, svg };
}

/** Spessore del secondo stelo del cilindro a doppio stelo: più sottile o più grosso del primo, se è diverso. */
function rod2Height(comp: ComponentData): number {
  try {
    const r1 = comp.params?.rod ? Quantity.coerce(comp.params.rod).si : 0;
    const r2 = comp.params?.rod2 ? Quantity.coerce(comp.params.rod2).si : 0;
    if (!r1 || !r2 || Math.abs(r1 - r2) < 1e-9) return 6;
    return r2 < r1 ? 4 : 8;
  } catch {
    return 6;
  }
}

/** disegni già calcolati: dipendono solo dai dati del componente e dal suo stato */
const drawn = new Map<string, Geometry>();
/** quanti disegni si tengono; oltre, escono i più vecchi (la corsa di un cilindro ne fa uno per fotogramma) */
const DRAWN_MAX = 600;

/**
 * Disegno e porte di un componente. Lo stesso disegno serve molte volte per fotogramma (porte, linee, contorno):
 * si calcola una volta sola. Chi lo riceve non lo modifica.
 */
export function geometry(comp: ComponentData, state?: SymbolState): Geometry {
  const key = JSON.stringify(state ? [comp, state] : [comp]);
  let g = drawn.get(key);
  if (g) {
    drawn.delete(key); // torna tra gli ultimi usati
  } else {
    g = computeGeometry(comp, state);
    if (drawn.size >= DRAWN_MAX) drawn.delete(drawn.keys().next().value!);
  }
  drawn.set(key, g);
  return g;
}

function computeGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  if (comp.symbol && comp.type !== "custom_symbol") return customLook(comp, state);
  return catalogGeometry(comp, state);
}

/**
 * Componente del catalogo con il disegno di un simbolo personalizzato («si comporta come»). Il disegno non
 * cambia con lo stato; i comandi che nel simbolo del catalogo si azionano con un clic (lati 14 e 12) diventano
 * due zone trasparenti, metà sinistra (14) e metà destra (12), evidenziate quando il lato è comandato.
 */
function customLook(comp: ComponentData, state?: SymbolState): Geometry {
  const g = customGeometry(comp, state);
  const std = catalogGeometry(comp, state).svg;
  // lati con un comando che si aziona (non la molla o l'aria di ritorno)
  const act = (side: "14" | "12") => (comp[`actuation_${side}`] ?? (side === "14" ? "solenoid" : "spring")) as Actuation;
  const has = (side: "14" | "12") => new RegExp(`data-side="${side}"(?! data-override)`).test(std) &&
    !(comp.type === "directional_valve" && isReturn(act(side)));
  // le zone coprono solo il disegno, non il riquadro di tutte le posizioni: fuori restano cliccabili linee e componenti
  const [x0, y0, x1, y1] = drawnBox(g), mid = (x0 + x1) / 2;
  const zone = (side: "14" | "12", x: number, w: number) => {
    const on = side === "14" ? state?.active14 : state?.active12;
    return `<g${on ? ` class="active"` : ""} data-side="${side}"><rect class="side-hit" x="${n2(x)}" y="${n2(y0)}" width="${n2(w)}" height="${n2(y1 - y0)}"/></g>`;
  };
  let hits = "";
  if (has("14") && has("12")) hits = zone("14", x0, mid - x0) + zone("12", mid, x1 - mid);
  else if (has("14")) hits = zone("14", x0, x1 - x0);
  else if (has("12")) hits = zone("12", x0, x1 - x0);
  return { ...g, svg: g.svg + hits };
}

/** Attuatore disegnato con i simboli del file CILINDRI. */
function fileActuatorGeometry(comp: ComponentData, state?: SymbolState): Geometry | null {
  const art = actuatorArt(comp, state?.stroke, comp.type === "double_rod_cylinder" ? rod2Height(comp) / 6 : 1);
  if (!art) return null;
  const [x0, y0, x1, y1] = art.extent, now = bboxAll(art.items);
  return {
    w: n10(2 * Math.max(-x0, x1)), h: n10(2 * Math.max(-y0, y1)),
    ports: Object.fromEntries(art.ports.map((p) => [p.name, { x: n10(p.x), y: n10(p.y), dir: p.dir }])),
    svg: art.items.map(customShape).join(""),
    box: [n10(now[0]), n10(now[1]), n10(now[2]), n10(now[3])],
  };
}

/** Mezza larghezza (0) o mezza altezza (1) del riquadro simmetrico che contiene disegni e attacchi [M]. */
const reachOf = (boxes: [number, number, number, number][], ports: AirArt["ports"], i: 0 | 1): number =>
  Math.max(...boxes.flatMap((b) => [-b[i], b[i + 2]!]), ...ports.map((p) => Math.abs(i ? p.y : p.x)));

/** Componente composto con gli elementi della sezione 8 della norma (isoArt.ts). */
function isoGeometry(comp: ComponentData, state?: SymbolState): Geometry | null {
  const art = isoArt(comp, state);
  if (!art) return null;
  const now = bboxAll([...art.items, ...(art.control?.items ?? [])]);
  const all = [now, ...(art.reach ? [bboxAll(art.reach)] : [])];
  let svg = art.items.map(customShape).join("");
  if (art.control) {
    const [x0, y0, x1, y1] = art.control.hit;
    svg += `<g${state?.active14 ? ` class="active"` : ""} data-side="14"><rect class="act-hit" x="${n10(x0)}" y="${n10(y0)}" ` +
      `width="${n10(x1 - x0)}" height="${n10(y1 - y0)}"/>${art.control.items.map(customShape).join("")}</g>`;
    if (comp.cam_14) svg += text(n10((x0 + x1) / 2), n10(y0) - 4, camLabel(comp.cam_14, comp.cam_14_hold), "cam-label");
  }
  return {
    w: n10(2 * reachOf(all, art.ports, 0)), h: n10(2 * reachOf(all, art.ports, 1)),
    ports: Object.fromEntries(art.ports.map((p) => [p.name, { x: n10(p.x), y: n10(p.y), dir: p.dir }])),
    svg, box: [n10(now[0]), n10(now[1]), n10(now[2]), n10(now[3])],
  };
}

/** Componente del trattamento aria, di regolazione o di misura disegnato con i simboli del file TRATTAMENTO ARIA. */
function fileAirGeometry(comp: ComponentData, state?: SymbolState): Geometry | null {
  const art = componentAirArt(comp, state?.position === "14");
  if (!art) return null;
  const now = bboxAll(art.items);
  // riquadro simmetrico con gli attacchi e tutte le posizioni della valvola d'ingresso
  const all = [now, ...(art.valve ? [bboxAll(componentAirArt(comp, true)!.items)] : [])];
  const reach = (i: 0 | 1) => reachOf(all, art.ports, i);
  const live = state?.gauge !== undefined ? art.gauge : undefined;
  let svg = "";
  // segnalazione accesa: il corpo si colora, sotto gli altri tratti
  if (state?.energized || state?.actuated) {
    const body = art.items.find((i) => i.t === "rect" && i.h === 3);
    if (body) svg += customShape(body).replace("<rect ", '<rect class="body coil active" ');
  }
  svg += art.items.filter((it) => !live?.items.includes(it)).map(customShape).join("");
  if (live) svg += dial(n10(live.x), n10(live.y), n10(live.r), state?.gauge);
  if (art.valve) {
    const [x0, y0, x1, y1] = bboxAll(art.valve);
    svg += `<g${state?.active14 ? ` class="active"` : ""} data-side="14"><rect class="side-hit" x="${n10(x0)}" y="${n10(y0)}" ` +
      `width="${n10(x1 - x0)}" height="${n10(y1 - y0)}"/></g>`;
  }
  return {
    w: n10(2 * reach(0)), h: n10(2 * reach(1)),
    ports: Object.fromEntries(art.ports.map((p) => [p.name, { x: n10(p.x), y: n10(p.y), dir: p.dir }])),
    svg, box: [n10(now[0]), n10(now[1]), n10(now[2]), n10(now[3])],
  };
}

function catalogGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const drawn = (usesFileArt(comp) && fileActuatorGeometry(comp, state)) || fileAirGeometry(comp, state) || isoGeometry(comp, state);
  if (drawn) return drawn;
  switch (comp.type) {
    case "directional_valve": return valveGeometry(comp, state);
    case "plug": return plugGeometry();
    case "junction": return junctionGeometry();
    case "manifold": return manifoldGeometry();
    case "sheet_reference": return sheetReferenceGeometry();
    case "lockout_valve": return lockoutGeometry(comp, state);
    case "sequence_valve": return pilotedValveGeometry(comp, state, "sequence");
    case "time_delay_valve": return pilotedValveGeometry(comp, state, "delay");
    case "wire_junction": return junctionGeometry();
    case "wire_reference": return wireReferenceGeometry();
    case "electric_supply": return supplyGeometry(comp);
    case "pushbutton":
    case "relay_contact":
    case "limit_switch": return contactGeometry(comp, state);
    case "relay_coil":
    case "timer_relay":
    case "valve_solenoid": return coilGeometry(comp, state);
    case "signal_lamp": return lampGeometry(comp, state);
    case "proximity_sensor": return proximityGeometry(comp, state);
    case "custom_symbol": return customGeometry(comp);
    default:
      return { w: 40, h: 40, ports: {}, svg: rect(-20, -20, 40, 40, "box") + `<text x="0" y="4" class="unknown">?</text>` };
  }
}

// --- simboli personalizzati (editor dei simboli grafici) ------------------------------------

/** unità di disegno per M: lo stesso modulo dei simboli del catalogo */
const CUSTOM_SCALE = M;
const n10 = (v: number) => +(v * CUSTOM_SCALE).toFixed(2);
const n2 = (v: number) => +v.toFixed(2);
const dashAttr = (d: Dash) => {
  if (!d) return "";
  const pattern = (typeof d === "string" ? d : "0.5 0.35").split(/[\s,]+/).map((v) => n10(Number(v) || 0)).join(" ");
  return ` stroke-dasharray="${pattern}"`;
};
/** forma piena: senza contorno, così la misura esterna è quella quotata (vedi shapeSvg); vuota: contorno e tratteggio */
const paintAttr = (it: { fill: string; dash: Dash }) =>
  (it.fill === "solid" ? ` style="fill: var(--ink); stroke: none"` : dashAttr(it.dash));
const pts10 = (p: readonly (readonly number[])[]) => p.map((q) => `${n10(q[0] ?? 0)},${n10(q[1] ?? 0)}`).join(" ");
/** forma dell'editor (in M) nell'SVG dei simboli di Pneutrack (10 unità per M, linea come gli altri simboli) */
function customShape(it: SymbolItem): string {
  switch (it.t) {
    case "line": return `<polyline points="${pts10(it.pts)}"${dashAttr(it.dash)}/>`;
    case "poly": return `<polygon points="${pts10(it.pts)}" class="custom-poly"${paintAttr(it)}/>`;
    case "rect": return `<rect x="${n10(it.x)}" y="${n10(it.y)}" width="${n10(it.w)}" height="${n10(it.h)}"${it.rx ? ` rx="${n10(it.rx)}"` : ""}${paintAttr(it)}/>`;
    case "circle": return `<circle cx="${n10(it.x)}" cy="${n10(it.y)}" r="${n10(it.r)}"${paintAttr(it)}/>`;
    case "arc": return `<polyline points="${pts10(arcPts(it.x, it.y, it.r, it.a0, it.a1, Math.max(8, Math.ceil(Math.abs(it.a1 - it.a0) / 6))))}"${dashAttr(it.dash)}/>`;
    case "text": return textLinesSvg(it, ` style="font-size: ${n10(it.size)}px; text-anchor: ${it.al ?? "start"}"`, CUSTOM_SCALE, true);
    case "arrow": return arrowParts(it).map(customShape).join("");
    case "port": return "";
  }
}

/**
 * Simbolo personalizzato: il disegno dell'editor con l'origine (la croce dell'editor) nel centro del componente.
 * Le porte stanno sui nodi di 1M, quindi sulla griglia dello schema. Il riquadro è simmetrico attorno all'origine,
 * come per gli altri simboli.
 */
function customGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const items = (comp.symbol?.items ?? []) as SymbolItem[];
  const anim = comp.symbol?.anim;
  const shapes = items.filter((i) => i.t !== "port");
  // parti mobili: la valvola scorre di `shift` caselle rispetto al disegno (fatto in posizione di riposo),
  // il pistone della frazione di corsa. Senza simulazione restano come disegnate.
  const three = comp.type === "directional_valve" && /\/3/.test(comp.function ?? "");
  let shift = 0;
  if (state?.position) {
    if (comp.type === "directional_valve") {
      const count = three ? 3 : 2;
      shift = boxIndex(restPosition(comp), count) - boxIndex(state.position, count);
    } else shift = state.position === "14" ? 1 : 0;
  }
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const moved = (it: SymbolItem, sh: number, fr: number): [number, number] => (it.mv ? motionOffset(anim, items, it.mv, sh, fr) : [0, 0]);
  // il riquadro comprende tutte le posizioni delle parti mobili (stelo tutto fuori, caselle spostate)
  const extents: [number, number, number, number][] = items.map((it) => bbox(it));
  for (const it of shapes) {
    if (!it.mv) continue;
    for (const [sh, fr] of it.mv === "rod" ? [[0, 1]] : three ? [[-1, 0], [1, 0]] : [[1, 0]]) {
      const [dx, dy] = moved(it, sh!, fr!), q = bbox(it);
      extents.push([q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy]);
    }
  }
  const b: [number, number, number, number] = extents.length
    ? [Math.min(...extents.map((e) => e[0])), Math.min(...extents.map((e) => e[1])), Math.max(...extents.map((e) => e[2])), Math.max(...extents.map((e) => e[3]))]
    : [0, 0, 0, 0];
  const hw = Math.max(1, Math.abs(b[0]), Math.abs(b[2])), hh = Math.max(1, Math.abs(b[1]), Math.abs(b[3]));
  const ports: Record<string, PortGeom> = {};
  for (const p of items) if (p.t === "port") ports[p.name] = { x: n10(p.x), y: n10(p.y), dir: dirVec(p.dir) as Dir };
  const svg = shapes.map((it) => {
    const [dx, dy] = moved(it, shift, frac);
    return dx || dy ? `<g transform="translate(${n10(dx)} ${n10(dy)})">${customShape(it)}</g>` : customShape(it);
  }).join("");
  // riquadro del disegno com'è ora (parti mobili nella posizione attuale): contorno e zona cliccabile aderenti
  const drawn = items.map((it) => {
    const [dx, dy] = moved(it, shift, frac), q = bbox(it);
    return [q[0] + dx, q[1] + dy, q[2] + dx, q[3] + dy];
  });
  const box: [number, number, number, number] | undefined = drawn.length
    ? [n10(Math.min(...drawn.map((e) => e[0]!))), n10(Math.min(...drawn.map((e) => e[1]!))),
       n10(Math.max(...drawn.map((e) => e[2]!))), n10(Math.max(...drawn.map((e) => e[3]!)))]
    : undefined;
  return { w: n10(2 * hw), h: n10(2 * hh), ports, svg, ...(box ? { box } : {}) };
}

/** Ruota un punto o una direzione di rot·90° in senso orario. */
export function rotate([x, y]: [number, number], rot: number): [number, number] {
  switch (((rot % 4) + 4) % 4) {
    case 1: return [-y, x];
    case 2: return [-x, -y];
    case 3: return [y, -x];
    default: return [x, y];
  }
}

/** Miniatura per la palette. */
export function thumbnail(comp: ComponentData, size = 44): string {
  const g = geometry(comp);
  const scale = Math.min(size / g.w, size / g.h, 1);
  return `<svg viewBox="${-size / 2} ${-size / 2} ${size} ${size}" width="${size}" height="${size}" class="symbol thumb">` +
    `<g transform="scale(${scale})">${g.svg}</g></svg>`;
}
