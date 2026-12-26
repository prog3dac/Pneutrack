/** Pezzi di disegno dello schema che non dipendono dallo stato dell'editor: linee, tubi, perdite, colori delle pressioni. */
import { type PortPoint, type RouteEnd, routePoints, aimAt } from "../model/route";
import { type ConnectionData } from "../model/circuit";
import { type Tube, parseTube, parseLeak } from "../model/tubes";
import { el, svgTitle } from "./dom";
import { fmt as fmtNum } from "./diagram";

export const GRID = 10;
export const snap = (v: number) => Math.round(v / GRID) * GRID;
export type Pt = [number, number];
export const ptsAttr = (pts: Pt[]) => pts.map((p) => p.join(",")).join(" ");
export const route = (a: PortPoint, b: RouteEnd, bends?: Pt[]) =>
  ptsAttr(routePoints(a, b, bends).pts);
/** Indice del tratto di `pts` più vicino al punto (x, y). */
export function nearestSegment(pts: Pt[], x: number, y: number) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x1, y1] = pts[i]!, [x2, y2] = pts[i + 1]!;
    const dx = x2 - x1, dy = y2 - y1, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len2)) : 0;
    const d = Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}
export const aim = aimAt;
/** Tubo valido di un collegamento, o null. */
export function tubeOf(c: ConnectionData): Tube | null {
  try { return parseTube(c.tube, "linea"); } catch { return null; }
}
/** Perdita della linea: diametro equivalente [m], o null se a tenuta o non valida. */
export function leakOf(c: ConnectionData): number | null {
  try { return parseLeak(c.leak, "linea"); } catch { return null; }
}
/** sopra questa portata [Nl/min] una perdita si vede «soffiare» sullo schema */
export const LEAK_VISIBLE = 0.5;
/**
 * Segno della perdita a metà linea: il triangolo dello scarico in atmosfera, staccato dalla linea, con la
 * punta verso di essa. In simulazione, quando la perdita soffia, il segno pulsa.
 */
export function leakMark(path: [number, number][], d: number, flow: number | undefined): SVGElement {
  const segs = path.slice(1).map((p, i) => [path[i]!, p] as const);
  const len = (a: readonly number[], b: readonly number[]) => Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!);
  let half = segs.reduce((t, [a, b]) => t + len(a, b), 0) / 2;
  let [a, b] = segs[0] ?? [[0, 0], [0, 1]];
  for (const sg of segs) { const l = len(sg[0], sg[1]); if (half <= l) { [a, b] = sg; break; } half -= l; }
  const l = len(a, b) || 1, tx = (b[0]! - a[0]!) / l, ty = (b[1]! - a[1]!) / l;
  const mx = a[0]! + tx * half, my = a[1]! + ty * half;
  // lato: sopra le linee orizzontali, a destra di quelle verticali
  const nx = ty === 0 ? 0 : 1, ny = ty === 0 ? -1 : 0;
  const at = (s: number, t: number) => `${mx + nx * s + tx * t},${my + ny * s + ty * t}`;
  const on = flow !== undefined && flow > LEAK_VISIBLE;
  const g = el("g", { class: `leak-mark${on ? " leaking" : ""}` });
  g.append(el("polyline", { points: `${at(0, 0)} ${at(5, 0)}` }));
  g.append(el("polygon", { points: `${at(5, 0)} ${at(13, 5)} ${at(13, -5)}` }));
  g.append(svgTitle(`Perdita Ø${fmtNum(d * 1000, 2)} mm` + (flow !== undefined ? ` · ${fmtNum(flow, 1)} Nl/min` : "")));
  return g;
}
export function splitRef(ref: string): [string, string] {
  const i = ref.lastIndexOf(".");
  return [ref.slice(0, i), ref.slice(i + 1)];
}
export const ANN_PAD = 4;
/** Percorso di un rettangolo con gli angoli arrotondati (archi, che il DXF spezza in segmenti). */
export function roundRectPath(x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  return `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h}` +
    ` H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`;
}
/** Fasce di pressione per il colore delle linee (bar relativi). */
export const PRESSURE_BANDS: { upTo: number; cls: string; label: string }[] = [
  { upTo: 2, cls: "p1", label: "fino a 2 bar" },
  { upTo: 4, cls: "p2", label: "2–4 bar" },
  { upTo: 6, cls: "p3", label: "4–6 bar" },
  { upTo: 8, cls: "p4", label: "6–8 bar" },
  { upTo: Infinity, cls: "p5", label: "oltre 8 bar" },
];
export const pressureBand = (bar: number) => PRESSURE_BANDS.find((b) => bar <= b.upTo)!.cls;
/** voce della legenda per le perdite: il triangolo dello scarico staccato dalla linea */
export const leakSwatch = `<li><svg width="28" height="14" aria-hidden="true"><line x1="1" y1="11" x2="27" y2="11" class="lg-none"/>` +
  `<g class="leak-mark"><polyline points="14,11 14,8"/><polygon points="14,8 10,2 18,2"/></g></svg><span>perdita d'aria</span></li>`;
