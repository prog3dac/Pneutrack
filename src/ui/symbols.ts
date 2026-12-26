// Simboli grafici dei componenti, nello stile ISO 1219 (disegni originali).
//
// geometry(comp, state) restituisce, in coordinate locali con origine al centro:
//   { w, h, ports: { nome: {x, y, dir} }, svg }
// Le porte coincidono con quelle del modello (numerazione ISO 5599).
// `state` (facoltativo) è lo stato di simulazione: posizione della valvola, corsa del cilindro.
import { isElectric, isMechanical, isPilot, isReturn, restPosition, type Actuation, type ComponentData } from "../model/components";
import { camLabel } from "../model/cams";
import { boxIndex, valveBoxes, waysOf, type BoxItem, type Ways } from "../model/valveBody";
import { Quantity } from "../model/units";
import type { Position } from "../sim/network";
import { arcPts, arrowParts, bbox, bboxAll, dirVec, mapItem, motionOffset, textLinesSvg, type Dash, type Item as SymbolItem } from "../symbol-editor/model";
import { airArt, airDrawing, usesAirArt } from "./airArt";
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
/** Triangolo vuoto (ISO 1219: mezzo pneumatico), punta in (x2, y2) nella direzione x1,y1 → x2,y2. */
function hollowHead(x1: number, y1: number, x2: number, y2: number, size = 7) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const p1 = [x2 - size * Math.cos(a - 0.45), y2 - size * Math.sin(a - 0.45)];
  const p2 = [x2 - size * Math.cos(a + 0.45), y2 - size * Math.sin(a + 0.45)];
  return path(`M${x2},${y2} L${p1[0]},${p1[1]} L${p2[0]},${p2[1]} Z`, "body");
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
const arrow = (x1: number, y1: number, x2: number, y2: number) => line(x1, y1, x2, y2) + arrowHead(x1, y1, x2, y2);

function zigzag(x1: number, y1: number, x2: number, y2: number, n = 6, amp = 5) {
  const dx = (x2 - x1) / n, dy = (y2 - y1) / n;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  let d = `M${x1},${y1}`;
  for (let i = 1; i < n; i++) {
    const s = i % 2 ? amp : -amp;
    d += ` L${x1 + dx * i + nx * s},${y1 + dy * i + ny * s}`;
  }
  return path(`${d} L${x2},${y2}`, "nofill");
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
  if (comp.cam_14 && (mech(a14) || mech(comp.aux_14))) moving += text(x0 - 15, camY(a14, comp.aux_14), camLabel(comp.cam_14), "cam-label");
  if (comp.cam_12 && (mech(a12) || mech(comp.aux_12))) moving += text(-x0 + 15, camY(a12, comp.aux_12), camLabel(comp.cam_12), "cam-label");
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

const reservoirGeometry = (): Geometry => ({
  w: 56, h: 64, ports: { 1: { x: 0, y: -30, dir: up }, 2: { x: 0, y: 30, dir: down } },
  svg: line(0, -30, 0, -15) + line(0, 15, 0, 30) + `<rect x="-26" y="-15" width="52" height="30" rx="13" class="body"/>`,
});

/**
 * Filtri e separatori (ISO 1219-1 X12100–X12280): rombo dell'elemento di trattamento. La cartuccia è il
 * tratteggio perpendicolare al flusso; il tratto orizzontale in basso è il separatore di condensa, con lo scarico
 * dal vertice inferiore: manuale (tratto libero) o automatico (galleggiante).
 */
function filterGeometry(kind = "manual"): Geometry {
  let svg = line(-30, 0, -16, 0) + line(16, 0, 30, 0) + diamond(0, 0, 16);
  const drain = line(-7, 9, 7, 9) + line(0, 16, 0, 24);
  let h = 44;
  switch (kind) {
    case "auto":
      // scarico automatico: galleggiante sotto il separatore
      svg += line(0, -16, 0, 9, "dash") + line(-7, 9, 7, 9) + line(0, 16, 0, 18) + circle(0, 21, 3, "nofill") + line(0, 24, 0, 28);
      break;
    case "coalescing":
      // a coalescenza: doppia cartuccia fitta e scarico
      svg += line(-3, -13, -3, 9, "dash") + line(3, -13, 3, 9, "dash") + drain;
      break;
    case "carbon":
      // a carboni attivi: cartuccia piena, senza separatore
      svg += rect(-4, -10, 8, 20, "hatch");
      break;
    case "separator":
      // separatore di condensa: niente cartuccia, solo il separatore e lo scarico
      svg += drain;
      break;
    case "centrifugal":
      // separatore centrifugo: freccia curva del moto a ciclone
      svg += path("M-7,-4 A7,5 0 1 1 5,2", "nofill") + arrowHead(1, 4, 5, 2, 5) + drain;
      break;
    case "indicator":
      // indicatore di intasamento: piccolo strumento differenziale collegato a monte e a valle della cartuccia
      svg += line(0, -16, 0, 9, "dash") + drain + circle(0, -26, 5, "body") + arrow(-3, -23, 3, -29) +
        line(-5, -26, -16, -26, "dash") + line(-16, -26, -16, 0, "dash") + line(5, -26, 16, -26, "dash") +
        line(16, -26, 16, 0, "dash");
      h = 64;
      break;
    case "double":
      // doppio: prefiltro e filtro fine in serie
      svg += line(-5, -11, -5, 9, "dash") + line(5, -11, 5, 9, "dash") + line(0, -16, 0, -4) + drain;
      break;
    default:
      svg += line(0, -16, 0, 9, "dash") + drain;
  }
  return { w: 64, h, ports: { 1: { x: -30, y: 0, dir: left }, 2: { x: 30, y: 0, dir: right } }, svg };
}

/** Lubrificatore (X12290): tubo di pescaggio dal vertice superiore; con scarico, il tratto dal vertice inferiore. */
const lubricatorGeometry = (drain = false): Geometry => ({
  w: 64, h: 44, ports: { 1: { x: -30, y: 0, dir: left }, 2: { x: 30, y: 0, dir: right } },
  svg: line(-30, 0, -16, 0) + line(16, 0, 30, 0) + diamond(0, 0, 16) + line(0, -16, 0, -6) +
    (drain ? line(0, 16, 0, 24) + line(-4, 24, 4, 24) : ""),
});

/** Essiccatore (X12300): rombo con i due triangoli pieni dell'essiccante, affacciati. */
const dryerGeometry = (): Geometry => ({
  w: 64, h: 44, ports: { 1: { x: -30, y: 0, dir: left }, 2: { x: 30, y: 0, dir: right } },
  svg: line(-30, 0, -16, 0) + line(16, 0, 30, 0) + diamond(0, 0, 16) +
    path("M-5,-9 L5,-9 L0,-2 Z", "fill") + path("M-5,9 L5,9 L0,2 Z", "fill"),
});

/**
 * Filtro riduttore: filtro e riduttore nello stesso corpo, quindi cornice continua (5.9), non a tratto e punto.
 */
function filterRegulatorGeometry(gauge: boolean, state?: SymbolState, relief = false): Geometry {
  const filter = diamond(-16, 0, 10) + line(-16, -10, -16, 5, "dash") + line(-20, 5, -12, 5) + line(-16, 10, -16, 16);
  const reg = rect(4, -10, 16, 20, "box") + arrow(12, 8, 12, -8) + zigzag(20, 4, 27, 4, 4, 3) + adjustArrow(20, 10, 27, -2) +
    (relief ? path("M20,-9 L24,-6.5 L20,-4", "nofill") : "");
  return {
    w: 84, h: 48, ports: { 1: { x: -40, y: 0, dir: left }, 2: { x: 40, y: 0, dir: right } },
    svg: line(-40, 0, -26, 0) + line(-6, 0, 4, 0) + line(20, 0, 40, 0) + filter + reg + rect(-30, -18, 60, 38, "nofill") +
      (gauge ? line(35, 0, 35, -11) + dial(35, -16, 5, state?.gauge) : ""),
  };
}

/** Gruppo FRL, simbolo semplificato (X12330): una casella con il rombo del trattamento e la freccia della regolazione. */
const frlSimplifiedGeometry = (): Geometry => ({
  w: 84, h: 44, ports: { 1: { x: -40, y: 0, dir: left }, 2: { x: 40, y: 0, dir: right } },
  svg: line(-40, 0, -20, 0) + line(20, 0, 40, 0) + rect(-20, -16, 40, 32, "box") + diamond(-6, 0, 8) +
    line(-6, -8, -6, 4, "dash") + arrow(9, 10, 9, -10),
});

/**
 * Gruppo FRL, simbolo dettagliato, ricalcato sui DXF Festo 00991549 (scarico manuale) e 00991509 (scarico
 * automatico): coordinate del disegno originale in mm, scala 2 e origine sulla linea di flusso (X = 30, Y = 14), così
 * le porte restano a ±60 come nelle versioni precedenti. Cornice a tratto e punto del gruppo (ISO 1219-1 5.10);
 * filtro con cartuccia tratteggiata e separatore (scarico automatico: la V dentro il separatore); riduttore con
 * molla regolabile e pilotaggio dall'uscita; manometro sull'uscita con il punto di giunzione; lubrificatore.
 * Con lo scarico (relieving) la freccia del riduttore ha due punte e c'è il triangolo dello sfogo sul corpo.
 */
function frlGeometry(opts: { drain?: string; relief?: string }, state?: SymbolState): Geometry {
  const auto = opts.drain === "auto", relief = opts.relief === "yes";
  const fx = (X: number) => +((X - 30) * 2).toFixed(2);
  const fy = (Y: number) => +((14 - Y) * 2).toFixed(2);
  const L = (x1: number, y1: number, x2: number, y2: number, cls = "") => line(fx(x1), fy(y1), fx(x2), fy(y2), cls);
  const P = (pts: number[][], close = false, cls = "nofill") =>
    path(`M${pts.map(([x, y]) => `${fx(x!)},${fy(y!)}`).join(" L")}${close ? " Z" : ""}`, cls);
  const head = (pts: number[][]) => P(pts, true, "fill");
  const rhombus = (X: number) => P([[X, 19.657], [X - 5.657, 14], [X, 8.343], [X + 5.657, 14]], true, "body");
  // nel 00991509 il riduttore è spostato di 1 mm verso valle
  const d = auto ? 1 : 0;
  const frame = `<rect x="${fx(4)}" y="${fy(32)}" width="${fx(56) - fx(4)}" height="${fy(4) - fy(32)}" class="nofill dashdot"/>`;
  const flow = L(0, 14, 8.343, 14) + L(19.657, 14, 23 + d, 14) + L(31 + d, 14, 40.343, 14) + L(51.657, 14, 60, 14);
  let filter = rhombus(14) + L(14, 8.343, 14, 0);
  filter += auto
    ? L(14, 11.843, 14, 19.657, "dash") + L(10.5, 11.843, 17.5, 11.843) + P([[12.621, 11.843], [14, 10.464], [15.379, 11.843]])
    : L(14, 10.343, 14, 19.657, "dash") + L(12, 10.343, 16, 10.343);
  const R = (pts: number[][]) => pts.map(([x, y]) => [x! + d, y!]);
  let reg = P(R([[23, 12], [31, 12], [31, 20], [23, 20]]), true, "box") + L(23 + d, 14, 31 + d, 14) +
    head(R([[31, 14], [29.6, 14.275], [29.6, 13.725]])) +
    P(R([[25, 20], [27, 20.417], [23, 21.25], [27, 22.083], [23, 22.917], [27, 23.75], [23, 24.583], [25, 25]])) +
    `<g class="adjust">${L(20.557 + d, 21.27, 29.443 + d, 23.73) + head(R([[29.443, 23.73], [28.167, 23.091], [28.02, 23.621]]))}</g>` +
    P(R([[25, 12], [25, 8], [33, 8], [33, 12], [31, 14]]));
  if (relief) reg += head(R([[23, 14], [24.4, 14.275], [24.4, 13.725]])) + P(R([[23, 19], [21, 18], [23, 17]]));
  const gauge = circle(fx(36), fy(14), 1.2, "fill") + L(36, 14, 36, 20) + (state?.gauge === undefined
    ? circle(fx(36), fy(24), 8, "body") + L(37.768, 22.232, 34.232, 25.768) +
      head([[34.232, 25.768], [35.417, 24.972], [35.028, 24.583]])
    : dial(fx(36), fy(24), 8, state.gauge));
  const lub = rhombus(46) + L(46, 16.343, 46, 19.657);
  return {
    w: 124, h: 76, ports: { 1: { x: -60, y: 0, dir: left }, 2: { x: 60, y: 0, dir: right } },
    svg: frame + flow + filter + reg + gauge + lub,
  };
}

const gaugeGeometry = (): Geometry => ({
  w: 32, h: 44, ports: { 1: { x: 0, y: 20, dir: down } },
  svg: circle(0, -2, 13, "body") + arrow(-7, 5, 7, -9) + line(0, 11, 0, 20),
});

// --- valvole di blocco e logiche -------------------------------------------------

/**
 * Sfera e sede di un non ritorno (ISO 1219): la sfera è appoggiata dentro la sede a V.
 * dir = 1: passa dal basso verso l'alto (vertice della sede in basso); dir = -1: dall'alto verso il basso.
 * (x, y) è il centro della sfera; il vertice della sede è a y + 8,33·dir, così la sfera è tangente ai due bracci.
 */
const checkElement = (x: number, y: number, dir: 1 | -1 = 1) =>
  path(`M${x - 10},${y - 5 * dir} L${x},${y + 8.33 * dir} L${x + 10},${y - 5 * dir}`, "nofill") + circle(x, y, 5, "body");

/**
 * Molla di un non ritorno (ISO 1219-1, 2002V1 in X10700 e X10720): zig-zag a tratti quasi orizzontali, centrato
 * sull'asse della linea e larghezza ±8, dalla sommità (yTop) fino a poco sopra la sfera (yBottom). La molla sta dal
 * lato della sfera opposto alla sede e la spinge contro la sede.
 */
const checkSpring = (x: number, yTop: number, yBottom: number, n: number, half = 8) => {
  let d = "";
  for (let i = 0; i <= n; i++) {
    const y = +(yTop + ((yBottom - yTop) * i) / n).toFixed(2);
    d += `${i ? " L" : "M"}${x + (i % 2 ? half : -half)},${y}`;
  }
  return path(d, "nofill");
};

/**
 * Non ritorno (X10690); con la molla (X10700) la molla sta sull'asse della linea, sopra la sfera, e la preme
 * sulla sede.
 */
const checkGeometry = (spring = false): Geometry => ({
  w: 30, h: 60,
  ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: spring
    // X10700: la linea attraversa tutto il simbolo; la sfera poggia nella sede a V aperta verso l'alto e la
    // molla, a tratti quasi orizzontali attorno alla linea, la preme dall'alto
    ? line(0, 30, 0, -30) + path("M-9,1.5 L0,10.5 L9,1.5", "nofill") + circle(0, 4.84, 4, "body") +
      checkSpring(0, -19.6, -1.6, 5)
    : line(0, 30, 0, 6) + checkElement(0, -2) + line(0, -7, 0, -30),
});

const pilotCheckGeometry = (): Geometry => ({
  w: 64, h: 60,
  ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up }, 21: { x: 30, y: 0, dir: right } },
  // ISO 1219-1 X10720 (disegno come in ISO 1219-3, allegato A): corpo (101V1) attraversato dalla linea; dentro, la
  // sfera nella sede a V aperta verso 2, tangente ai due bracci, e la molla (2002V1) sull'asse, sopra la sfera, come
  // nel non ritorno con molla X10700. Il pilotaggio (422V1) sale in diagonale fino alla sfera, che solleva dalla
  // sede, ed esce dal corpo tratteggiato verso la porta 21.
  // Proporzioni del disegno di riferimento: casella stretta (larga 0,8 volte l'altezza) centrata sull'asse, così la
  // linea sporge di 1,5M sopra e sotto; molla lunga nella parte alta, sfera in basso.
  svg: rect(-12, -15, 24, 30, "box") + line(0, 30, 0, -30) +
    path("M-8,1 L0,9 L8,1", "nofill") + circle(0, 4.05, 3.5, "body") + checkSpring(0, -13, -1, 5, 6) +
    line(2.47, 6.52, 8.5, 12.55) + path("M8.5,12.55 H20 V0 H30", "nofill dash"),
});

function logicGeometry(kind: "or" | "and"): Geometry {
  let inner: string;
  if (kind === "or") {
    // ISO 1219-1 X10740: due sedi (2162V1) e la sfera (2163V1); l'uscita si innesta sulla via interna con il punto
    // di connessione dentro il simbolo (501V2)
    inner = line(-8.34, 0, 11, 0) + line(0, 0, 0, -9) + circle(0, 0, 2, "fill") +
      path("M-11,-7 L-18,0 L-11,7", "nofill") + path("M11,-7 L18,0 L11,7", "nofill") + circle(-12.34, 0, 4, "body");
  } else {
    inner = line(-16, -7, -16, 7) + line(16, -7, 16, 7) + rect(-12, -4, 24, 8, "body") +
      line(-16, 0, -12, 0) + line(12, 0, 16, 0);
  }
  return {
    w: 64, h: 40,
    ports: { 1: { x: -30, y: 0, dir: left }, 3: { x: 30, y: 0, dir: right }, 2: { x: 0, y: -20, dir: up } },
    svg: rect(-20, -9, 40, 18, "box") + line(-30, 0, -20, 0) + line(20, 0, 30, 0) + line(0, -9, 0, -20) + inner,
  };
}

const quickExhaustGeometry = (): Geometry => ({
  w: 64, h: 60,
  ports: { 1: { x: -30, y: 0, dir: left }, 2: { x: 0, y: -30, dir: up }, 3: { x: 0, y: 30, dir: down } },
  svg: rect(-18, -12, 36, 24, "box") + line(-30, 0, -18, 0) + line(0, -12, 0, -30) + line(0, 12, 0, 30) +
    // ISO 1219-1 X10750: vie interne riunite nel punto di connessione (501V2)
    line(-8.34, 0, 0, 0) + line(0, 0, 0, -12) + line(0, 0, 0, 5) + circle(0, 0, 2, "fill") +
    path("M-11,-7 L-18,0 L-11,7", "nofill") + circle(-12.34, 0, 4, "body") + path("M-6,5 L0,12 L6,5", "nofill"),
});

// --- regolazione -------------------------------------------------------------------

function oneWayFlowGeometry(): Geometry {
  const throttle = path("M-8,-10 Q-1,0 -8,10", "nofill") + path("M8,-10 Q1,0 8,10", "nofill") + arrow(-12, 12, 12, -12);
  const bypass = line(0, -18, 22, -18) + line(22, -18, 22, -6) + line(22, 7, 22, 18) + line(22, 18, 0, 18) +
    checkElement(22, 2, -1);
  return {
    w: 76, h: 60,
    ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
    // ISO 1219-1 X10640: strozzatore e non ritorno sono due funzioni principali dello stesso componente, quindi
    // cornice continua (5.9; il tratto e punto, 5.10, è per più componenti in un gruppo); punti di connessione (501V1)
    svg: line(0, -30, 0, 30) + throttle + bypass + circle(0, -18, 2.5, "fill") + circle(0, 18, 2.5, "fill") +
      rect(-16, -22, 52, 44, "nofill"),
  };
}

function pressureBoxGeometry(kind: "relief"): Geometry {
  void kind;
  const svg = rect(-18, -18, 36, 36, "box") + line(0, 18, 0, 30) + line(18, 0, 30, 0) +
    arrow(6, 12, 6, -12) + zigzag(0, -18, 0, -34, 5, 5) + arrow(-9, -22, 9, -30) +
    line(0, 23, -11, 23, "dash") + line(-11, 23, -11, 18, "dash");
  return {
    w: 64, h: 70,
    ports: { 1: { x: 0, y: 30, dir: down }, 3: { x: 30, y: 0, dir: right } },
    svg,
  };
}

/** valvola 3/2 NC pilotata sul lato 12 con taratura (sequenza) o ritardo (temporizzatore) */
function pilotedValveGeometry(comp: ComponentData, state: SymbolState | undefined, kind: "sequence" | "delay"): Geometry {
  const g = valveGeometry({ ...comp, type: "directional_valve", function: "3/2", actuation_14: "pilot", actuation_12: "spring",
                            cam_14: undefined, cam_12: undefined }, state);
  const p14 = g.ports["14"]!;
  delete g.ports["14"];
  g.ports["12"] = p14;
  const x = p14.x + 8;
  const extra = kind === "sequence"
    // elemento di misura tarabile sopra il pilotaggio
    ? rect(x - 6, -30, 12, 14, "box") + zigzag(x, -30, x, -40, 4, 3) + adjustArrow(x - 6, -32, x + 6, -40) +
      line(x, -16, x, ACT_Y, "dash")
    // strozzatore e piccolo serbatoio sul pilotaggio
    : `<rect x="${x - 8}" y="-34" width="16" height="10" rx="4" class="body"/>` +
      path(`M${x - 4},-20 Q${x},-16 ${x - 4},-12`, "nofill") + path(`M${x + 4},-20 Q${x},-16 ${x + 4},-12`, "nofill") +
      line(x, -24, x, ACT_Y, "dash");
  return { ...g, h: g.h + 30, svg: g.svg + extra };
}

/** Motore pneumatico: un triangolo vuoto rivolto all'interno per ogni senso di rotazione (X11400, X11410). */
const motorGeometry = (oneWay = false): Geometry => ({
  w: 56, h: 64,
  ports: { 1: { x: -10, y: 30, dir: down }, 2: { x: 10, y: 30, dir: down } },
  svg: circle(0, 0, 18, "body") + path("M0,-9 L-5,-17.3 L5,-17.3 Z", "body") +
    (oneWay ? "" : path("M0,9 L-5,17.3 L5,17.3 Z", "body")) +
    line(18, -2, 26, -2) + line(18, 2, 26, 2) + line(-10, 15, -10, 30) + line(10, 15, 10, 30),
});

/** Compressore (X11380): cerchio con il triangolo vuoto rivolto verso l'esterno, sulla mandata, e l'albero. */
const compressorGeometry = (): Geometry => ({
  w: 56, h: 60, ports: { 1: { x: 0, y: -30, dir: up } },
  svg: circle(0, 0, 18, "body") + path("M0,-17.3 L-5,-8 L5,-8 Z", "body") + line(0, -18, 0, -30) +
    line(18, -2, 26, -2) + line(18, 2, 26, 2),
});

/** Pompa del vuoto (X12370): come il compressore, con il triangolo verso lo scarico e l'aspirazione in alto. */
const vacuumPumpGeometry = (): Geometry => ({
  w: 56, h: 60, ports: { 1: { x: 0, y: -30, dir: up } },
  svg: circle(0, 0, 18, "body") + path("M0,17.3 L-5,8 L5,8 Z", "body") + line(0, -18, 0, -30) +
    line(18, -2, 26, -2) + line(18, 2, 26, 2),
});

// --- altri componenti -------------------------------------------------------

const sourceGeometry = (): Geometry => ({
  w: 30, h: 50, ports: { 1: { x: 0, y: -20, dir: up } },
  // sorgente di energia pneumatica (ISO 1219-1 F070V1, RF059; F071V1 è quella idraulica): triangolo vuoto con la punta sulla linea
  svg: path("M0,-10 L-9,6 L9,6 Z", "body") + line(0, -10, 0, -20),
});

/**
 * Silenziatore (ISO 1219-1 2033V1), disegnato come il Rexroth r360 p4 con 1 modulo = 4 px: rettangolo
 * con i tre denti alternati e la punta verso l'esterno. `y` è il lato alto del rettangolo.
 */
const silencerBody = (y: number) =>
  rect(-8, y, 16, 32) + line(-8, y + 16, 0, y + 16) + line(8, y + 8, 0, y + 8) + line(8, y + 24, 0, y + 24) +
  path(`M-4,${y + 32} L0,${y + 40} L4,${y + 32}`, "nofill");
/**
 * Strozzatore regolabile del silenziatore e dello scarico (Rexroth r360 p1 e p3, 1 modulo = 4 px): i due
 * archi tra `y` e `y` + 24 e la freccia obliqua della regolazione.
 */
const ventThrottle = (y: number) => {
  const arc = (s: number) =>
    path(`M${-8.59 * s},${y + 24} C${-2.48 * s},${y + 17.19} ${-2.47 * s},${y + 6.85} ${-8.59 * s},${y}`, "nofill");
  return arc(1) + arc(-1) + line(-10.32, y + 16.42, 17.68, y + 4.42) + arrowHead(-10.32, y + 16.42, 17.68, y + 4.42, 5);
};

const silencerGeometry = (): Geometry => ({
  w: 22, h: 56, ports: { 1: { x: 0, y: -20, dir: up } },
  svg: line(0, -20, 0, -12) + silencerBody(-12),
});

/** Silenziatore con strozzatore regolabile (Rexroth r360 p3): un solo apparecchio, cornice tratto-punto. */
const throttleSilencerGeometry = (): Geometry => ({
  w: 70, h: 120, ports: { 1: { x: 0, y: -60, dir: up } },
  svg: line(0, -60, 0, 4) + ventThrottle(-40) + silencerBody(4) + rect(-32, -44, 64, 96, "dashdot"),
});

/** Scarico con strozzatore regolabile (Rexroth r360 p1): lo strozzatore e il triangolo piccolo dello scarico. */
const throttleExhaustGeometry = (): Geometry => ({
  w: 40, h: 80, ports: { 1: { x: 0, y: -40, dir: up } },
  svg: line(0, -40, 0, 24) + ventThrottle(-20) + path("M-4,24 L4,24 L0,30.93 Z", "nofill"),
});

/**
 * Scarico in atmosfera (ISO 1219-1 2174V1), disegnato come il Rexroth r360 p7 con 1 modulo = 4 px: triangolo
 * equilatero vuoto con la base sulla linea e la punta verso l'esterno.
 */
const exhaustGeometry = (): Geometry => ({
  w: 22, h: 40, ports: { 1: { x: 0, y: -10, dir: up } },
  svg: line(0, -10, 0, 6) + path("M-8,6 L8,6 L0,19.86 Z", "nofill"),
});

/** Punto di connessione: il pallino pieno degli incroci collegati (ISO 1219-1 8.2.1, 501V1: Ø 0,75M). */
const junctionGeometry = (): Geometry => ({
  w: 12, h: 12, ports: { 1: { x: 0, y: 0, dir: up } },
  svg: circle(0, 0, 0.375 * M, "junction-dot"),
});

const plugGeometry = (): Geometry => ({
  w: 16, h: 14, ports: { 1: { x: 0, y: -10, dir: up } },
  // via chiusa (ISO 1219-1 2172V1): tratto trasversale con lo spessore di tutte le altre linee (5.12)
  svg: line(0, -10, 0, 0) + line(-7, 0, 7, 0),
});

function regulatorGeometry(gauge: boolean, state?: SymbolState, relief = false): Geometry {
  const h = S / 2;
  const svg = rect(-h, -h, S, S, "box") +
    line(0, h, 0, h + STUB) + line(0, -h, 0, -h - STUB) +
    arrow(0, h - 2, 0, -h + 2) +
    zigzag(h, 6, h + 16, 6, 5, 5) + adjustArrow(h + 2, 16, h + 14, -4) +
    line(-h, -h + 8, -h - 8, -h + 8, "dash") + line(-h - 8, -h + 8, -h - 8, -h - STUB + 2, "dash") +
    line(-h - 8, -h - STUB + 2, 0, -h - STUB + 2, "dash") +
    (relief ? path(`M${h},-14 L${h + 8},-9 L${h},-4`, "nofill") : "") +
    (gauge ? line(0, -h - 5, 14, -h - 5) + dial(19, -h - 5, 5, state?.gauge) : "");
  return {
    w: S + 30, h: S + 2 * STUB,
    ports: { 1: { x: 0, y: h + STUB, dir: down }, 2: { x: 0, y: -h - STUB, dir: up } },
    svg,
  };
}

/** Strozzatore fisso (come nella ISO 1219-3, all. C): i due archi senza la freccia di regolazione. */
const orificeGeometry = (): Geometry => ({
  w: 30, h: 60,
  ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: line(0, -30, 0, 30) + path("M-8,-10 Q-1,0 -8,10", "nofill") + path("M8,-10 Q1,0 8,10", "nofill"),
});

/**
 * Valvola di avviamento progressivo (ISO 1219-1 X10250): 2/2 normalmente chiusa pilotata dall'uscita contro una
 * molla, con lo strozzatore regolabile di riempimento in parallelo, nello stesso corpo: due funzioni principali,
 * quindi cornice continua (5.9), e punti di connessione (501V1) dove il ramo dello strozzatore si stacca.
 */
function softStartGeometry(): Geometry {
  const valve = rect(-12, -12, 24, 24, "box") + arrow(5, 10, 5, -10) + line(0, 12, 0, 30) + line(0, -12, 0, -30) +
    zigzag(12, 0, 22, 0, 4, 4) + line(0, -17, -20, -17, "dash") + line(-20, -17, -20, 0, "dash") + hollowHead(-20, 0, -12, 0, 7);
  const bypass = line(0, 23, 32, 23) + line(32, 23, 32, -23) + line(32, -23, 0, -23) +
    path("M26,-8 Q31,0 26,8", "nofill") + path("M38,-8 Q33,0 38,8", "nofill") + arrow(24, 10, 40, -10);
  return {
    w: 96, h: 60,
    ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
    svg: valve + bypass + circle(0, 23, 2.5, "fill") + circle(0, -23, 2.5, "fill") + rect(-28, -26, 74, 52, "nofill"),
  };
}

/** Doppia non ritorno pilotata (ISO 1219-1 X10730): due non ritorno nello stesso corpo, pilotate a croce. */
const doublePilotCheckGeometry = (): Geometry => ({
  w: 72, h: 60,
  ports: { 1: { x: -20, y: 30, dir: down }, 2: { x: -20, y: -30, dir: up }, 3: { x: 20, y: 30, dir: down }, 4: { x: 20, y: -30, dir: up } },
  svg: rect(-34, -16, 68, 34, "box") +
    line(-20, 30, -20, 6) + checkElement(-20, -2) + line(-20, -7, -20, -30) +
    line(20, 30, 20, 6) + checkElement(20, -2) + line(20, -7, 20, -30) +
    // pilotaggio a croce: la linea di ciascun ingresso solleva la sfera dell'altro lato
    line(-20, 13, 13, 3, "dash") + line(20, 13, -13, 3, "dash"),
});

const flowControlGeometry = (): Geometry => ({
  w: 30, h: 60,
  ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: line(0, -30, 0, 30) + path("M-8,-10 Q-1,0 -8,10", "nofill") + path("M8,-10 Q1,0 8,10", "nofill") +
    arrow(-12, 12, 12, -12),
});

/** Ammortizzo regolabile (ISO 1219): tampone sul pistone che entra nella testata, con freccia di regolazione. */
function cushionMark(pistonX: number, end: "cap" | "rod") {
  const plug = end === "cap" ? rect(pistonX - 9, -6, 8, 12, "body") : rect(pistonX + 1, -6, 8, 12, "body");
  // freccia di regolazione attraverso l'ammortizzo, dove il tampone entra nella testata (RF048)
  const cx = end === "cap" ? -CYL_END + 5 : CYL_END - 5;
  return plug + line(cx - 9, 13, cx + 9, -13) + arrowHead(cx - 9, 13, cx + 9, -13, 5);
}

/** Pistone magnetico (ISO 1219-1 8.4.28): due piccoli magneti sul bordo del pistone, contro la canna. */
const magnetMark = (x: number, top = -15, bottom = 15) =>
  rect(x - 3, top, 6, 4, "magnet") + rect(x - 3, bottom - 4, 6, 4, "magnet");

/**
 * Camicia del cilindro (101V13) da -CYL_END a CYL_END. ISO 1219-1 RF044: le linee delle porte stanno 0,5M dalle
 * estremità della camicia (qui le porte a ±50, sul reticolo) e il pistone, a riposo, 1M dal fondello.
 */
const CYL_END = 55;
const PISTON_LO = -CYL_END + M, PISTON_HI = CYL_END - M;

function cylinderGeometry(double: boolean, state?: SymbolState, through = false, cushioning = "none",
                          magnet = false, rod2 = 6, single: { pull?: boolean; spring?: boolean } = {}): Geometry {
  const pull = !double && !!single.pull;
  const spring = !double && single.spring !== false;
  // Il pistone (con i tamponi degli ammortizzi) resta sempre dentro la camicia per tutta la corsa; lo stelo sporge
  // sempre dalla testata (e dal fondello, se passante): la camicia resta aperta dove passa lo stelo (RF045),
  // perché lo stelo, disegnato sopra, ne copre il bordo.
  const lo = PISTON_LO;
  const travel = PISTON_HI - PISTON_LO;
  const tip = CYL_END + M; // estremità dello stelo a pistone rientrato (1M oltre la testata)
  // senza simulazione il simbolo mostra la posizione di riposo (5.4): pistone rientrato, o fuori se la molla
  // di un semplice effetto in trazione lo spinge fuori
  const frac = Math.min(1, Math.max(0, state?.stroke ?? (pull && spring ? 1 : 0)));
  const pistonX = lo + frac * travel;
  let svg = rect(-CYL_END, -15, 2 * CYL_END, 30, "body") +
    rect(pistonX, -3, tip - lo, 6, "rod") +
    (through ? rect(pistonX - (lo + travel + tip), -rod2 / 2, lo + travel + tip, rod2, "rod") : "") +
    line(pistonX, -15, pistonX, 15, "thick");
  if (cushioning === "cap" || cushioning === "both") svg += cushionMark(pistonX, "cap");
  if (cushioning === "rod" || cushioning === "both") svg += cushionMark(pistonX, "rod");
  if (magnet) svg += magnetMark(pistonX);
  const ports: Record<string, PortGeom> = {};
  if (double) {
    svg += line(-50, 15, -50, 30) + line(50, 15, 50, 30);
    ports.A = { x: -50, y: 30, dir: down };
    ports.B = { x: 50, y: 30, dir: down };
  } else if (pull) {
    // in trazione: porta sulla camera stelo, molla (2002V3) nella camera fondello, sfiato dal fondello
    svg += line(50, 15, 50, 30);
    ports.A = { x: 50, y: 30, dir: down };
    if (spring) svg += zigzag(-CYL_END + 2, 0, pistonX - 2, 0, 8, 13);
    svg += path("M-54,15 L-46,15 L-50,22 Z", "body");
  } else {
    // molla (2002V3) a tutta altezza nella camera stelo e sfiato senza raccordo (2174V1, RF002)
    svg += line(-50, 15, -50, 30);
    ports.A = { x: -50, y: 30, dir: down };
    if (spring) svg += zigzag(pistonX + 2, 0, CYL_END - 2, 0, 8, 13);
    svg += path("M46,15 L54,15 L50,22 Z", "body");
  }
  return { w: through ? 250 : 152, h: 62, ports, svg };
}

/** Cilindro senza stelo (ISO 1219-1 X11520, X11530): canna chiusa ai due lati e carrello (101V20) trascinato dal pistone. */
function rodlessGeometry(state?: SymbolState, cushioning = "none", magnet = false, magnetic = false): Geometry {
  const capCushion = cushioning === "cap" || cushioning === "both";
  const rodCushion = cushioning === "rod" || cushioning === "both";
  const lo = PISTON_LO, hi = PISTON_HI;
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const pistonX = lo + frac * (hi - lo);
  // accoppiamento magnetico: nessun collegamento meccanico, magneti affacciati sul pistone e sul carrello
  let svg = rect(-CYL_END, -15, 2 * CYL_END, 30, "body") + line(pistonX, -15, pistonX, 15, "thick") +
    (magnetic ? rect(pistonX - 6, -15, 12, 4, "magnet") + rect(pistonX - 6, -25, 12, 4, "magnet")
      : line(pistonX, -15, pistonX, -21)) + rect(pistonX - 14, -27, 28, 6, "body");
  if (capCushion) svg += cushionMark(pistonX, "cap");
  if (rodCushion) svg += cushionMark(pistonX, "rod");
  if (magnet) svg += magnetMark(pistonX, -15, 15);
  svg += line(-50, 15, -50, 30) + line(50, 15, 50, 30);
  return { w: 152, h: 70, ports: { A: { x: -50, y: 30, dir: down }, B: { x: 50, y: 30, dir: down } }, svg };
}

/**
 * Pinza a griffe parallele (ISO 1219-1 X11630–X11660): corpo con le due griffe in alto (8.4.18, 8.4.32),
 * che si chiudono con la corsa. Semplice effetto: molla di apertura nel corpo e una sola porta.
 */
function gripperGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const single = comp.gripper_kind === "single";
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const j = 24 - 12 * frac; // griffe: aperte a ±24, chiuse a ±12
  let svg = rect(-32, -10, 64, 24, "body") + line(0, -10, 0, 14, "thick");
  svg += path(`M${-j},-10 L${-j},-30 L${-j + 7},-30`, "nofill thick-jaw") + path(`M${j},-10 L${j},-30 L${j - 7},-30`, "nofill thick-jaw");
  if (single) svg += zigzag(4, 2, 30, 2, 6, 6);
  if (comp.magnet === "yes") svg += rect(-3, -10, 6, 4, "magnet") + rect(-3, 10, 6, 4, "magnet");
  const ports: Record<string, PortGeom> = { A: { x: -20, y: 30, dir: down } };
  svg += line(-20, 14, -20, 30);
  if (!single) {
    svg += line(20, 14, 20, 30);
    ports.B = { x: 20, y: 30, dir: down };
  }
  return { w: 72, h: 70, ports, svg };
}

/** Attuatore rotante: a doppio effetto la freccia curva ha due punte; a semplice effetto una, con la molla. */
function rotaryGeometry(single = false): Geometry {
  let svg = circle(0, 0, 20, "body") + path("M-11,-6 A12,12 0 0 1 11,-6", "nofill") + arrowHead(4, -11, 11, -6) +
    line(-10, 20, -10, 30) + line(0, 0, 0, -4);
  const ports: Record<string, PortGeom> = { A: { x: -10, y: 30, dir: down } };
  if (single) svg += zigzag(4, 8, 16, 8, 4, 3);
  else {
    svg += arrowHead(-4, -11, -11, -6) + line(10, 20, 10, 30);
    ports.B = { x: 10, y: 30, dir: down };
  }
  return { w: 44, h: 64, ports, svg };
}


// --- intercettazione e collegamenti -----------------------------------------------------

/**
 * Rubinetto di intercettazione (ISO 1219-1 8.7.23): due triangoli con i vertici affacciati sulla linea, con la
 * leva di comando. In simulazione, chiuso, la leva è di traverso e un tratto spesso sbarra il passaggio.
 */
function shutoffGeometry(state?: SymbolState): Geometry {
  const closed = state?.position === "12";
  // l'area trasparente (act-hit) rende la leva facile da colpire con il clic
  const handle = closed ? rect(-5, -15, 10, 15, "act-hit") + line(0, 0, 0, -14) + line(-4, -14, 4, -14)
    : rect(0, -5, 17, 10, "act-hit") + line(0, 0, 16, 0) + line(16, -4, 16, 4);
  const svg = line(0, 30, 0, 10) + line(0, -10, 0, -30) +
    path("M-8,-10 L8,-10 L0,0 Z", "body") + path("M-8,10 L8,10 L0,0 Z", "body") +
    (closed ? line(-6, 0, 6, 0, "thick") : "") +
    `<g${state?.active14 ? ` class="active"` : ""} data-side="14">${handle}${circle(0, 0, 1.5, "fill")}</g>`;
  return { w: 40, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } }, svg };
}

/** Valvola 3/2 di sezionamento (ISO 1219-1 X10260): leva con arresto e lucchetto, ritorno a molla nello scarico. */
function lockoutGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const g = valveGeometry({ ...comp, type: "directional_valve", function: "3/2", actuation_14: "lever_detent",
                            actuation_12: "spring", override: undefined, cam_14: undefined, cam_12: undefined }, state);
  // lucchetto (F039V1) 1M sopra l'impugnatura della leva (RF014)
  const x = -S - 12, y = -20;
  const lock = rect(x - 5, y, 10, 7, "body") + path(`M${x - 3},${y} L${x - 3},${y - 3} A3,3 0 0 1 ${x + 3},${y - 3} L${x + 3},${y}`, "nofill");
  return { ...g, h: g.h + 6, svg: g.svg + lock };
}

/**
 * Innesto rapido (ISO 1219-1 X11690–X11740): ogni metà ha una punta rivolta verso l'altra e, oltre la punta, il
 * tratto della faccia di accoppiamento. Staccate, le due facce sono separate e la linea è interrotta; innestate,
 * la linea è continua e le facce coincidono in un solo tratto al centro. Nella metà con la valvola di non ritorno
 * la sfera sta dentro la punta, che fa da sede. Presa (1) in basso, spina (2) in alto.
 */
function couplingGeometry(comp: ComponentData): Geometry {
  const coupled = comp.coupling_state !== "uncoupled";
  const check = comp.coupling ?? "check_one";
  const tip = 9; // distanza della punta dal centro
  const face = coupled ? 0 : 4; // distanza della faccia di accoppiamento dal centro
  /** metà verso la porta in y = 30·s (s = 1 presa in basso, -1 spina in alto) */
  const half = (s: 1 | -1, withCheck: boolean) => {
    const t = s * tip;
    let svg = path(`M-6,${t + s * 7} L0,${t} L6,${t + s * 7}`, "nofill") + line(0, t, 0, s * face);
    if (withCheck) {
      const ball = t + s * 4.61; // sfera tangente ai due lati della punta
      svg += line(0, 30 * s, 0, ball + s * 3) + circle(0, ball, 3, "body");
    } else {
      svg += line(0, 30 * s, 0, t);
    }
    if (!coupled) svg += line(-4, s * face, 4, s * face);
    return svg;
  };
  const svg = half(1, check !== "plain") + half(-1, check === "check_both") + (coupled ? line(-4, 0, 4, 0) : "");
  return { w: 30, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } }, svg };
}

// --- vuoto ---------------------------------------------------------------------------

/**
 * Generatore di vuoto (ISO 1219-1 X12380): corpo (101V1) con lo strozzatore (2031V1) sulla via 1 → 3; l'aspirazione
 * da 2 arriva alla strozzatura.
 */
function ejectorGeometry(blowoff = false): Geometry {
  let svg = rect(-20, -14, 40, 28, "box") + line(-30, 0, 30, 0) + line(0, -14, 0, -30) + line(0, -14, 0, -4.5) +
    path("M-10,-8 Q0,-1 10,-8", "nofill") + path("M-10,8 Q0,1 10,8", "nofill");
  const ports: Record<string, PortGeom> = {
    1: { x: -30, y: 0, dir: left }, 2: { x: 0, y: -30, dir: up }, 3: { x: 30, y: 0, dir: right },
  };
  if (blowoff) {
    // soffio di distacco (X12390): dalla porta 4, attraverso un non ritorno, nella linea del vuoto
    svg += line(20, -30, 20, -22) + line(20, -22, 0, -22) + circle(0, -22, 2.5, "fill") +
      `<g transform="translate(11,-22) rotate(-90) scale(0.55)">${checkElement(0, 0, 1)}</g>`;
    ports[4] = { x: 20, y: -30, dir: up };
  }
  return { w: 64, h: 64, ports, svg };
}

/** Ventosa (ISO 1219-1 X12420): campana aperta verso il pezzo. */
const suctionCupGeometry = (): Geometry => ({
  w: 36, h: 40, ports: { 1: { x: 0, y: -20, dir: up } },
  svg: line(0, -20, 0, -4) + path("M-5,-4 L5,-4 L14,8 L-14,8 Z", "nofill") + line(-16, 8, 16, 8, "thick"),
});

// --- regolazione: altri componenti ---------------------------------------------------

/**
 * Strozzatore a comando meccanico (X10660): strozzatore regolabile sulla linea, con il rullo che lo chiude e la
 * molla che lo riapre. In simulazione il rullo si illumina quando è premuto.
 */
function rollerThrottleGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const throttle = path("M-8,-10 Q-1,0 -8,10", "nofill") + path("M8,-10 Q1,0 8,10", "nofill") + arrow(-12, 12, 12, -12);
  const roller = `<g${state?.active14 ? ` class="active"` : ""} data-side="14">` +
    line(-9, 0, -20, 0) + circle(-25, 0, 5, "nofill") + "</g>";
  const svg = line(0, -30, 0, 30) + throttle + roller + zigzag(9, 0, 24, 0, 5, 4) +
    (comp.cam_14 ? text(-25, -10, camLabel(comp.cam_14), "cam-label") : "");
  return { w: 70, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } }, svg };
}

/**
 * Riduttore a tre vie, con scarico (X10520): la freccia 1 → 2 e quella 2 → 3 dello scarico nella stessa casella,
 * il pilotaggio dall'uscita contro la molla regolabile; nel regolatore proporzionale (X10560) il solenoide
 * proporzionale prende il posto della molla.
 */
function relievingRegulatorGeometry(proportional: boolean): Geometry {
  const h = S / 2;
  let svg = rect(-h, -h, S, S, "box") + line(-10, h, -10, h + STUB) + line(-10, -h, -10, -h - STUB) +
    line(10, h, 10, h + STUB) + arrow(-10, h - 2, -10, -h + 2) + arrow(-6, -h + 4, 10, h - 2) +
    line(-h, -h + 8, -h - 8, -h + 8, "dash") + line(-h - 8, -h + 8, -h - 8, -h - STUB + 2, "dash") +
    line(-h - 8, -h - STUB + 2, -10, -h - STUB + 2, "dash");
  svg += proportional
    ? rect(h, -2, 10, 16) + line(h, 14, h + 10, -2) + adjustArrow(h - 2, 18, h + 12, -6)
    : zigzag(h, 6, h + 16, 6, 5, 5) + adjustArrow(h + 2, 16, h + 14, -4);
  return {
    w: S + 40, h: S + 2 * STUB,
    ports: { 1: { x: -10, y: h + STUB, dir: down }, 2: { x: -10, y: -h - STUB, dir: up }, 3: { x: 10, y: h + STUB, dir: down } },
    svg,
  };
}

/** Riduttore pilotato a distanza (X10540): il pilotaggio esterno 12 prende il posto della molla. */
function pilotedRegulatorGeometry(): Geometry {
  const h = S / 2;
  const svg = rect(-h, -h, S, S, "box") + line(0, h, 0, h + STUB) + line(0, -h, 0, -h - STUB) + arrow(0, h - 2, 0, -h + 2) +
    line(-h, -h + 8, -h - 8, -h + 8, "dash") + line(-h - 8, -h + 8, -h - 8, -h - STUB + 2, "dash") +
    line(-h - 8, -h - STUB + 2, 0, -h - STUB + 2, "dash") +
    line(40, 0, h + 8, 0, "dash") + hollowHead(h + 9, 0, h + 1, 0, 8);
  return {
    w: S + 50, h: S + 2 * STUB,
    ports: { 1: { x: 0, y: h + STUB, dir: down }, 2: { x: 0, y: -h - STUB, dir: up }, 12: { x: 40, y: 0, dir: right } },
    svg,
  };
}

/** Moltiplicatore di pressione (X11590): la camera grande dell'aria spinge il pistone della camera piccola. */
const intensifierGeometry = (): Geometry => ({
  w: 76, h: 60,
  ports: { 1: { x: -20, y: 30, dir: down }, 2: { x: 30, y: 0, dir: right } },
  svg: rect(-34, -16, 34, 32, "body") + rect(0, -8, 22, 16, "body") + line(-24, -16, -24, 16, "thick") +
    rect(-24, -3, 34, 6, "rod") + line(10, -8, 10, 8, "thick") + line(-20, 16, -20, 30) + line(22, 0, 30, 0),
});

// --- attuatori: altri componenti ---------------------------------------------------

/**
 * Bloccaggio dello stelo (X11580): unità sulla testata con i due ceppi che stringono lo stelo, comandata dal
 * pilotaggio L. Bloccaggio di fine corsa: l'aggancio nel fondello che trattiene il pistone a riposo.
 */
function lockingCylinderGeometry(comp: ComponentData, state?: SymbolState, end = false): Geometry {
  const g = cylinderGeometry(true, state, false, "none", comp.magnet === "yes");
  if (end) {
    g.svg += path(`M${-CYL_END},-7 L${-CYL_END + 6},0 L${-CYL_END},7 Z`, "fill") + line(-CYL_END + 2, -13, -CYL_END + 2, -7);
    return g;
  }
  g.svg += rect(CYL_END, -9, 10, 18, "nofill") + path(`M${CYL_END + 1},-9 L${CYL_END + 9},-9 L${CYL_END + 5},-3 Z`, "fill") +
    path(`M${CYL_END + 1},9 L${CYL_END + 9},9 L${CYL_END + 5},3 Z`, "fill") + line(60, -9, 60, -30, "dash");
  g.ports.L = { x: 60, y: -30, dir: up };
  return { ...g, h: g.h + 20 };
}

/** Attuatore a soffietto (X11610): le pieghe del soffietto tra il fondo fisso e il piatto mobile. */
function bellowsGeometry(state?: SymbolState): Geometry {
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const xr = -10 + 30 * frac;
  const folds = (yy: number, s: number) => {
    const n = 6, dx = (xr + 30) / n;
    let d = `M-30,${yy}`;
    for (let i = 1; i <= n; i++) d += ` L${-30 + dx * i - dx / 2},${yy + s * 5} L${-30 + dx * i},${yy}`;
    return path(d, "nofill");
  };
  const svg = line(-30, -15, -30, 15, "thick") + line(xr, -15, xr, 15, "thick") + folds(-15, 1) + folds(15, -1) +
    rect(xr, -3, 25, 6, "rod") + line(-20, 15, -20, 30);
  return { w: 100, h: 62, ports: { A: { x: -20, y: 30, dir: down } }, svg };
}

/** Cilindro a membrana: la membrana (linea curva) al posto del pistone, con la molla di ritorno. */
function diaphragmGeometry(state?: SymbolState): Geometry {
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const m = -15 + 10 * frac;
  const svg = rect(-35, -15, 70, 30, "body") + path(`M${m},-15 Q${m + 9},0 ${m},15`, "nofill thick") +
    rect(m + 4, -3, 56 - m, 6, "rod") + zigzag(m + 6, 0, 33, 0, 6, 10) + line(-30, 15, -30, 30) +
    path("M26,15 L34,15 L30,22 Z", "body");
  return { w: 112, h: 62, ports: { A: { x: -30, y: 30, dir: down } }, svg };
}

/** Muscolo pneumatico: tubo con la calza intrecciata (tratti incrociati) che si accorcia in pressione. */
function muscleGeometry(state?: SymbolState): Geometry {
  const frac = Math.min(1, Math.max(0, state?.stroke ?? 0));
  const r = 40 - 12 * frac;
  let mesh = "";
  for (let x = -r + 8; x < r - 4; x += 10) mesh += line(x - 4, -8, x + 4, 8) + line(x - 4, 8, x + 4, -8);
  const svg = line(-50, 0, -r, 0) + `<rect x="${-r}" y="-10" width="${2 * r}" height="20" rx="8" class="body"/>` +
    mesh + line(r, 0, r + 8, 0) + circle(r + 11, 0, 3, "nofill");
  return { w: 110, h: 40, ports: { A: { x: -50, y: 0, dir: left } }, svg };
}

// --- collegamenti: altri componenti ----------------------------------------------------

/**
 * Rubinetto a tre vie: tre triangoli con i vertici al centro (come il rubinetto, 8.7.23). Il tratto spesso
 * indica l'uscita aperta: 2 con il lato 14, 4 con il lato 12.
 */
function threeWayCockGeometry(state?: SymbolState): Geometry {
  const to4 = state?.position === "12";
  const svg = line(0, 30, 0, 10) + line(0, -10, 0, -30) + line(10, 0, 30, 0) +
    path("M-8,10 L8,10 L0,0 Z", "body") + path("M-8,-10 L8,-10 L0,0 Z", "body") + path("M10,-8 L10,8 L0,0 Z", "body") +
    `<g${state?.active14 ? ` class="active"` : ""} data-side="14">` +
    (to4 ? rect(-16, 0, 16, 16, "act-hit") + line(0, 0, -12, 12) + line(-15, 9, -9, 15) : rect(-17, -5, 17, 10, "act-hit") + line(0, 0, -16, 0) + line(-16, -4, -16, 4)) +
    circle(0, 0, 1.5, "fill") + "</g>";
  return { w: 70, h: 60,
    ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up }, 4: { x: 30, y: 0, dir: right } }, svg };
}

/** Tubo flessibile (X10630): linea curva tra le due porte. */
const flexibleHoseGeometry = (): Geometry => ({
  w: 40, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: line(0, 30, 0, 20) + path("M0,20 C18,10 -18,-10 0,-20", "nofill") + line(0, -20, 0, -30),
});

/** Giunto rotante a una via (X11680): i due cerchi concentrici sulla linea. */
const rotaryJointGeometry = (): Geometry => ({
  w: 30, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: line(0, 30, 0, 10) + line(0, -10, 0, -30) + circle(0, 0, 10, "body") + circle(0, 0, 5, "nofill") + line(0, -10, 0, 10),
});

/** Basetta di distribuzione: canale comune (ISO 1219-3, moduli dei simboli) con le uscite sui punti di connessione. */
function manifoldGeometry(): Geometry {
  const outs = ["21", "22", "23", "24"];
  let svg = rect(-44, -10, 88, 20, "body") + line(-50, 0, 30, 0);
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

// --- misura e segnalazione -----------------------------------------------------------------

/** Sensore di pressione analogico (X11780): riquadro con il segno P e l'uscita del segnale. */
const pressureSensorGeometry = (): Geometry => ({
  w: 52, h: 60, ports: { 1: { x: 0, y: 30, dir: down } },
  svg: line(0, 16, 0, 30) + rect(-14, -16, 28, 32, "body") + text(0, 5, "P", "sym-note") +
    line(14, 0, 24, 0) + arrowHead(14, 0, 24, 0, 5),
});

/** Indicatore di pressione: ottico (X11820, cerchio con la croce), digitale (display) o acustico (tromba). */
function indicatorGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  const on = !!state?.energized;
  let svg = line(0, 10, 0, 20);
  switch (comp.indicator_kind ?? "optical") {
    case "digital":
      svg = line(0, 8, 0, 20) + rect(-14, -10, 28, 18, `body coil${on ? " active" : ""}`) + text(0, 3, "8.8", "sym-note");
      break;
    case "acoustic":
      svg += path("M-5,10 L-5,-2 L-12,-10 L12,-10 L5,-2 L5,10 Z", `body coil${on ? " active" : ""}`);
      break;
    default:
      svg += circle(0, 0, 10, `body lamp lamp-green${on ? " lit" : ""}`) + line(-7, -7, 7, 7) + line(-7, 7, 7, -7);
  }
  return { w: 36, h: 40, ports: { 1: { x: 0, y: 20, dir: down } }, svg };
}

/** Misuratore di portata (X11850): cerchio sulla linea con la freccia del flusso. */
const flowMeterGeometry = (): Geometry => ({
  w: 34, h: 60, ports: { 1: { x: 0, y: 30, dir: down }, 2: { x: 0, y: -30, dir: up } },
  svg: line(0, 30, 0, 12) + line(0, -12, 0, -30) + circle(0, 0, 12, "body") + arrow(0, 8, 0, -8) + line(-6, 10, 6, -10),
});

/** Manometro differenziale (X11800): lo strumento con due attacchi. */
const differentialGaugeGeometry = (): Geometry => ({
  w: 40, h: 44, ports: { 1: { x: -10, y: 20, dir: down }, 2: { x: 10, y: 20, dir: down } },
  svg: circle(0, -2, 13, "body") + arrow(-7, 5, 7, -9) + line(-10, 6.5, -10, 20) + line(10, 6.5, 10, 20),
});

/** Termometro (X11830): cerchio con il bulbo del termometro. */
const thermometerGeometry = (): Geometry => ({
  w: 32, h: 44, ports: { 1: { x: 0, y: 20, dir: down } },
  svg: circle(0, -2, 13, "body") + line(0, -11, 0, 2) + circle(0, 5, 3, "fill") + line(0, 11, 0, 20),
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
  const label = comp.type === "relay_contact" ? comp.relay : comp.type === "limit_switch" && comp.cam ? camLabel(comp.cam) : undefined;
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
    sideText(-32, -20, comp.cam ? camLabel(comp.cam) : "");
  return { w: 64, h: 2 * E, ports: { BN: eTop(), BU: eBottom(), BK: { x: 30, y: 0, dir: right } }, svg };
}

function pressureSwitchGeometry(comp: ComponentData, state?: SymbolState): Geometry {
  // pressostato (ISO 1219-1 X11750): riquadro (101V5) con contatto di chiusura (F050V1) e molla regolabile
  // (2002V1, 201V2); l'aria arriva dalla porta con una linea continua. Elettronico (X11760): l'amplificatore
  // (triangolo) al posto della molla. Vacuostato: il segno meno del vuoto accanto alla molla
  const on = state?.actuated ? " active" : "";
  const kind = comp.switch_kind ?? "mechanical";
  let svg = line(0, 16, 0, E) + rect(-14, -16, 28, 32, `body coil${on}`) + line(-8, 7, 0, 7) + line(0, 7, 6, 3);
  if (kind === "electronic") svg += path("M-7,-12 L-7,-1 L4,-6.5 Z", "nofill") + line(4, -6.5, 8, -6.5);
  else svg += zigzag(-8, -6, 8, -6, 4, 3) + adjustArrow(-7, 0, 7, -12);
  if (kind === "vacuum") svg += line(4, 11, 10, 11);
  return { w: 40, h: 2 * E, ports: { 1: eBottom() }, svg };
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

/** Componente del trattamento aria, di regolazione o di misura disegnato con i simboli del file TRATTAMENTO ARIA. */
function fileAirGeometry(comp: ComponentData, state?: SymbolState): Geometry | null {
  const key = airDrawing(comp);
  const art = key && airArt(key, state?.position === "14");
  if (!art) return null;
  const now = bboxAll(art.items);
  // riquadro simmetrico con gli attacchi e tutte le posizioni della valvola d'ingresso
  const all = [now, ...(art.valve ? [bboxAll(airArt(key, true)!.items)] : [])];
  const reach = (i: 0 | 1) => Math.max(...all.flatMap((b) => [-b[i], b[i + 2]!]), ...art.ports.map((p) => Math.abs(i ? p.y : p.x)));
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
  if (usesFileArt(comp)) {
    const g = fileActuatorGeometry(comp, state);
    if (g) return g;
  }
  if (usesAirArt(comp)) {
    const g = fileAirGeometry(comp, state);
    if (g) return g;
  }
  switch (comp.type) {
    case "directional_valve": return valveGeometry(comp, state);
    case "pressure_source": return sourceGeometry();
    case "silencer": return silencerGeometry();
    case "plug": return plugGeometry();
    case "junction": return junctionGeometry();
    case "exhaust": return exhaustGeometry();
    case "throttle_silencer": return throttleSilencerGeometry();
    case "throttle_exhaust": return throttleExhaustGeometry();
    case "pressure_regulator": return regulatorGeometry(comp.gauge_fitted === "yes", state, comp.relief === "yes");
    case "flow_control_valve": return flowControlGeometry();
    case "compressor": return compressorGeometry();
    case "vacuum_pump": return vacuumPumpGeometry();
    case "filter_regulator": return filterRegulatorGeometry(comp.gauge_fitted === "yes", state, comp.relief === "yes");
    case "air_dryer": return dryerGeometry();
    case "roller_flow_control": return rollerThrottleGeometry(comp, state);
    case "relieving_regulator": return relievingRegulatorGeometry(false);
    case "proportional_regulator": return relievingRegulatorGeometry(true);
    case "piloted_regulator": return pilotedRegulatorGeometry();
    case "pressure_intensifier": return intensifierGeometry();
    case "locking_cylinder": return lockingCylinderGeometry(comp, state);
    case "end_lock_cylinder": return lockingCylinderGeometry(comp, state, true);
    case "bellows_cylinder": return bellowsGeometry(state);
    case "diaphragm_cylinder": return diaphragmGeometry(state);
    case "pneumatic_muscle": return muscleGeometry(state);
    case "three_way_cock": return threeWayCockGeometry(state);
    case "flexible_hose": return flexibleHoseGeometry();
    case "rotary_joint": return rotaryJointGeometry();
    case "manifold": return manifoldGeometry();
    case "sheet_reference": return sheetReferenceGeometry();
    case "pressure_sensor": return pressureSensorGeometry();
    case "pressure_indicator": return indicatorGeometry(comp, state);
    case "flow_meter": return flowMeterGeometry();
    case "differential_gauge": return differentialGaugeGeometry();
    case "thermometer": return thermometerGeometry();
    case "single_acting_cylinder":
      return cylinderGeometry(false, state, false, "none", comp.magnet === "yes", 6,
        { pull: comp.single_kind === "pull", spring: comp.spring_return !== "no" });
    case "double_acting_cylinder": return cylinderGeometry(true, state, false, comp.cushioning, comp.magnet === "yes");
    case "double_rod_cylinder":
      return cylinderGeometry(true, state, true, comp.cushioning, comp.magnet === "yes", rod2Height(comp));
    case "rodless_cylinder": return rodlessGeometry(state, comp.cushioning, comp.magnet === "yes", comp.rodless_kind === "magnetic");
    case "gripper": return gripperGeometry(comp, state);
    case "shutoff_valve": return shutoffGeometry(state);
    case "lockout_valve": return lockoutGeometry(comp, state);
    case "quick_coupling": return couplingGeometry(comp);
    case "fixed_orifice": return orificeGeometry();
    case "soft_start_valve": return softStartGeometry();
    case "double_pilot_check": return doublePilotCheckGeometry();
    case "vacuum_ejector": return ejectorGeometry(comp.blowoff === "yes");
    case "suction_cup": return suctionCupGeometry();
    case "rotary_actuator": return rotaryGeometry(comp.rotary_kind === "single");
    case "air_reservoir": return reservoirGeometry();
    case "air_filter": return filterGeometry(comp.filter_kind);
    case "lubricator": return lubricatorGeometry(comp.lub_drain === "yes");
    case "frl_unit": return comp.frl_style === "simplified" ? frlSimplifiedGeometry()
      : frlGeometry({ drain: comp.filter_drain, relief: comp.frl_relief }, state);
    case "pressure_gauge": return gaugeGeometry();
    case "check_valve": return checkGeometry(comp.check_spring === "yes");
    case "pilot_check_valve": return pilotCheckGeometry();
    case "shuttle_valve": return logicGeometry("or");
    case "and_valve": return logicGeometry("and");
    case "quick_exhaust_valve": return quickExhaustGeometry();
    case "one_way_flow_control": return oneWayFlowGeometry();
    case "relief_valve": return pressureBoxGeometry("relief");
    case "sequence_valve": return pilotedValveGeometry(comp, state, "sequence");
    case "time_delay_valve": return pilotedValveGeometry(comp, state, "delay");
    case "air_motor": return motorGeometry(comp.motor_kind === "one_way");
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
    case "pressure_switch": return pressureSwitchGeometry(comp, state);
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
