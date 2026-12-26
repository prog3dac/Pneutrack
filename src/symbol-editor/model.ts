/**
 * Editor dei simboli grafici: modello del disegno.
 *
 * Unità: M, il modulo della ISO 1219-1 (1M = 2 mm). Linea 0,1M. Asse y verso il basso.
 * Il disegno è un elenco di forme semplici (linee, poligoni, rettangoli, cerchi, archi, frecce, testi) e di porte.
 * Le forme con lo stesso `g` formano un elemento unico (per esempio un elemento ISO inserito dalla libreria):
 * si selezionano, spostano, ruotano, copiano ed eliminano insieme.
 * Sopra gli elementi ci sono le unioni (`u`, comando Unisci): più elementi e forme che si muovono insieme e che il
 * comando Dividi riporta come erano. Un'unione non spezza mai un elemento ISO.
 */

export const MM_PER_M = 2;
/** altezza ISO dei testi: 2,5 mm = 1,25M */
export const TEXT_SIZE = 1.25;
/** tratteggio delle linee di pilotaggio (ISO 128: tratto 12d, vuoto 3d, d = 0,1M) */
export const DASH = "1.2 0.3";

export type Pt = [number, number];
/** false = continua, true = tratteggio predefinito, stringa = stroke-dasharray in M */
export type Dash = boolean | string;
export type Fill = "none" | "solid";

/**
 * Parte mobile del simbolo, solo per la grafica in simulazione: "spool" scorre con la valvola (le caselle),
 * "rod" si muove con il pistone (pistone e stelo). Le porte non si muovono mai.
 */
export type Motion = "spool" | "rod";
interface Base {
  id: number; mv?: Motion;
  /** gruppo: le forme con lo stesso numero sono un elemento unico (indivisibile, come un elemento ISO) */
  g?: number;
  /**
   * unioni a cui appartiene la forma, dalla più interna alla più esterna (comando Unisci). L'ultima è quella che
   * si seleziona; Dividi la toglie e torna la precedente. Le porte non fanno parte di unioni.
   */
  u?: number[];
}
export interface LineItem extends Base { t: "line"; pts: Pt[]; dash: Dash }
export interface PolyItem extends Base { t: "poly"; pts: Pt[]; fill: Fill; dash: Dash }
export interface RectItem extends Base { t: "rect"; x: number; y: number; w: number; h: number; rx: number; fill: Fill; dash: Dash }
export interface CircleItem extends Base { t: "circle"; x: number; y: number; r: number; fill: Fill; dash: Dash }
/** arco di centro (x;y) e raggio r, da a0 ad a1 in gradi (y verso il basso: angoli in senso orario) */
export interface ArcItem extends Base { t: "arc"; x: number; y: number; r: number; a0: number; a1: number; dash: Dash }
/**
 * Freccia: un solo oggetto, dalla coda `a` alla punta `b`. Punta alta `hl` (1M) con semi-apertura `hw`
 * (apertura 30°), piena o vuota; `both` mette la punta anche sulla coda (freccia nei due versi).
 */
export interface ArrowItem extends Base { t: "arrow"; a: Pt; b: Pt; head: Fill; both: boolean; hl: number; hw: number; dash: Dash }
/**
 * Testo: (x;y) è sulla linea di base della prima riga, all'inizio, al centro o alla fine secondo `al`
 * (senza `al` a sinistra); size = altezza in M. `s` può avere più righe separate da "\n", distanti
 * `TEXT_LINE` volte l'altezza (ISO 3098).
 */
export interface TextItem extends Base { t: "text"; x: number; y: number; s: string; size: number; al?: TextAlign }
/** allineamento delle righe rispetto a x (come text-anchor dell'SVG); "start" non si salva */
export type TextAlign = "start" | "middle" | "end";
export const TEXT_ALIGN_LABEL: Record<TextAlign, string> = { start: "a sinistra", middle: "al centro", end: "a destra" };
/** passo tra le linee di base delle righe, in multipli dell'altezza (ISO 3098-1, scrittura tipo B: 14/10 h) */
export const TEXT_LINE = 1.4;
/** righe di un testo (anche con a capo Windows "\r\n") */
export const textLines = (s: string): string[] => s.replace(/\r\n?/g, "\n").split("\n");
/** testo come si salva: senza spazi in coda alle righe né righe vuote in testa e in coda (quelle in mezzo restano) */
export const cleanText = (s: string): string => textLines(s).map((l) => l.trimEnd()).join("\n").trim();
/** stesso testo con un altro allineamento; il punto (x;y) resta dov'è ("start" non si salva) */
export function withAlign(it: TextItem, al: TextAlign): TextItem {
  const { al: _old, ...rest } = it;
  return al === "middle" || al === "end" ? { ...rest, al } : rest;
}
/** tipo di porta, come nel catalogo dei componenti */
export type PortKind = "supply" | "work" | "exhaust" | "pilot";
/** lato da cui la linea esce dalla porta */
export type PortDir = "up" | "down" | "left" | "right";
/**
 * Punto di connessione: da qui partono le linee dello schema. Sta su un nodo della griglia di 1M;
 * `name` è il numero ISO 5599 (1, 2, 3, 12, 14…), unico nel simbolo.
 */
export interface PortItem extends Base { t: "port"; x: number; y: number; name: string; kind: PortKind; dir: PortDir }
export type Item = LineItem | PolyItem | RectItem | CircleItem | ArcItem | ArrowItem | TextItem | PortItem;
export type ItemKind = Item["t"];

export interface SymbolDoc {
  v: 2;
  name: string;
  M: number;
  items: Item[];
  /** prossimo id libero */
  nid: number;
  meta: { iso: string; note: string };
  /** movimento delle parti mobili (facoltativo) */
  anim?: SymbolAnim;
}

/**
 * Movimento in simulazione: `step` è il passo delle caselle della valvola (larghezza di una casella, in M);
 * `stroke` la corsa disegnata del pistone (in M) e `dir` il verso in cui esce lo stelo.
 */
export interface SymbolAnim { step?: number; stroke?: number; dir?: PortDir }
export const MOTION_LABEL: Record<Motion, string> = { spool: "si sposta con la valvola", rod: "si muove con il pistone" };

/** arrotonda al millesimo di M */
export const R2 = (v: number): number => Math.round(v * 1000) / 1000;
const pt = (p: readonly number[]): Pt => [R2(p[0] ?? 0), R2(p[1] ?? 0)];

export const emptyDoc = (): SymbolDoc => ({ v: 2, name: "Nuovo simbolo", M: MM_PER_M, items: [], nid: 1, meta: { iso: "", note: "" } });

/* ===== Costruttori di forme (id 0: lo assegna addItems) ===== */

export const line = (pts: readonly (readonly number[])[], dash: Dash = false): LineItem =>
  ({ t: "line", id: 0, pts: pts.map(pt), dash });
export const poly = (pts: readonly (readonly number[])[], fill: Fill = "none", dash: Dash = false): PolyItem =>
  ({ t: "poly", id: 0, pts: pts.map(pt), fill, dash });
export const rect = (x: number, y: number, w: number, h: number, o: { rx?: number; fill?: Fill; dash?: Dash } = {}): RectItem =>
  ({ t: "rect", id: 0, x: R2(x), y: R2(y), w: R2(w), h: R2(h), rx: o.rx ?? 0, fill: o.fill ?? "none", dash: o.dash ?? false });
export const circle = (x: number, y: number, r: number, o: { fill?: Fill; dash?: Dash } = {}): CircleItem =>
  ({ t: "circle", id: 0, x: R2(x), y: R2(y), r: R2(r), fill: o.fill ?? "none", dash: o.dash ?? false });
export const arc = (x: number, y: number, r: number, a0: number, a1: number, dash: Dash = false): ArcItem =>
  ({ t: "arc", id: 0, x: R2(x), y: R2(y), r: R2(r), a0: R2(a0), a1: R2(a1), dash });
/** punta predefinita delle frecce (242V1): alta 1M, apertura 30° */
export const ARROW_HL = 1;
export const ARROW_HW = R2(Math.tan(15 * Math.PI / 180));
export const arrow = (a: readonly number[], b: readonly number[], o: { hl?: number; hw?: number; hollow?: boolean; both?: boolean; dash?: Dash } = {}): ArrowItem =>
  ({ t: "arrow", id: 0, a: pt(a), b: pt(b), head: o.hollow ? "none" : "solid", both: o.both ?? false, hl: R2(o.hl ?? ARROW_HL), hw: R2(o.hw ?? ARROW_HW), dash: o.dash ?? false });
export const text = (x: number, y: number, s: string, size = TEXT_SIZE): TextItem =>
  ({ t: "text", id: 0, x: R2(x), y: R2(y), s, size });
export const port = (x: number, y: number, name: string, dir: PortDir = "down", kind: PortKind = portKindOf(name)): PortItem =>
  ({ t: "port", id: 0, x: R2(x), y: R2(y), name, kind, dir });

/* ===== Porte (ISO 5599) ===== */

/**
 * Nomi ammessi per le porte: i numeri della ISO 5599 e le lettere usate nel catalogo di Pneutrack per gli
 * attuatori (A, B camere; L sblocco del bloccaggio).
 */
export const PORT_NAMES = ["1", "2", "3", "4", "5", "10", "12", "14", "21", "22", "23", "24", "81", "82", "84", "A", "B", "L"];
export const PORT_KIND_LABEL: Record<PortKind, string> = { supply: "alimentazione", work: "utilizzo", exhaust: "scarico", pilot: "pilotaggio" };
export const PORT_DIR_LABEL: Record<PortDir, string> = { up: "verso l'alto", down: "verso il basso", left: "a sinistra", right: "a destra" };
/** tipo predefinito di una porta dal suo numero (ISO 5599: 1 alimentazione, 2/4 utilizzo, 3/5 scarico, 1x/8x pilotaggio) */
export function portKindOf(name: string): PortKind {
  if (name === "1") return "supply";
  if (name === "3" || name === "5") return "exhaust";
  if (/^(10|12|14|8\d)$/.test(name)) return "pilot";
  return "work";
}
const DIR_VEC: Record<PortDir, Pt> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const dirVec = (d: PortDir): Pt => DIR_VEC[d];
const dirOf = (v: readonly number[]): PortDir =>
  Math.abs(v[0] ?? 0) >= Math.abs(v[1] ?? 0) ? ((v[0] ?? 0) < 0 ? "left" : "right") : ((v[1] ?? 0) < 0 ? "up" : "down");
/** lato più vicino del disegno (forme senza porte): la direzione proposta per una porta nuova */
export function nearestSide(items: readonly Item[], p: Pt): PortDir {
  const shapes = items.filter((i) => i.t !== "port");
  if (!shapes.length) return "down";
  const b = bboxAll(shapes);
  const d: [PortDir, number][] = [["left", p[0] - b[0]], ["right", b[2] - p[0]], ["up", p[1] - b[1]], ["down", b[3] - p[1]]];
  return d.reduce((a, c) => (c[1] < a[1] ? c : a))[0];
}

/** punti di un arco (gradi, y verso il basso) */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 24): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return p;
}

/** freccia come la 242V1 in forme semplici: linea più punta piena alta hl (1M) con apertura 30° */
export function arrowItems(a: readonly number[], b: readonly number[], o: { hl?: number; hw?: number; hollow?: boolean; both?: boolean; dash?: Dash } = {}): Item[] {
  return arrowParts(arrow(a, b, o));
}

/** le forme semplici che disegnano una freccia: la linea e una o due punte (stessi id, gruppo e movimento) */
export function arrowParts(it: ArrowItem): (LineItem | PolyItem)[] {
  const [ax, ay] = it.a, [bx, by] = it.b;
  const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const hl = it.hl, hw = it.hw, k = hl * 0.5;
  const head = (tx: number, ty: number, vx: number, vy: number): PolyItem =>
    poly([[tx, ty], [tx - vx * hl - vy * hw, ty - vy * hl + vx * hw], [tx - vx * hl + vy * hw, ty - vy * hl - vx * hw]], it.head);
  const tail: Pt = it.both ? [ax + ux * k, ay + uy * k] : [ax, ay];
  const parts: (LineItem | PolyItem)[] = [line([tail, [bx - ux * k, by - uy * k]], it.dash), head(bx, by, ux, uy)];
  if (it.both) parts.push(head(ax, ay, -ux, -uy));
  const extra = { id: it.id, ...(it.mv ? { mv: it.mv } : {}), ...(it.g ? { g: it.g } : {}), ...(it.u?.length ? { u: [...it.u] } : {}) };
  return parts.map((p) => ({ ...p, ...extra }));
}

/** lunghezza di una freccia, dalla coda alla punta */
export const arrowLength = (it: ArrowItem): number => R2(Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]));

/**
 * Cambia un campo di una freccia dalle Proprietà: estremi (ax, ay, bx, by), lunghezza (len: la punta si sposta
 * lungo la freccia, la coda resta), punta piena o vuota (head), doppia punta (both), altezza della punta (hl).
 */
export function setArrowField(it: ArrowItem, k: string, v: number | string | boolean): ArrowItem {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  switch (k) {
    case "ax": return Number.isFinite(n) ? { ...it, a: [R2(n), it.a[1]] } : it;
    case "ay": return Number.isFinite(n) ? { ...it, a: [it.a[0], R2(n)] } : it;
    case "bx": return Number.isFinite(n) ? { ...it, b: [R2(n), it.b[1]] } : it;
    case "by": return Number.isFinite(n) ? { ...it, b: [it.b[0], R2(n)] } : it;
    case "len": {
      if (!Number.isFinite(n) || n <= 0) return it;
      const l = Math.hypot(it.b[0] - it.a[0], it.b[1] - it.a[1]);
      const u: Pt = l > 0 ? [(it.b[0] - it.a[0]) / l, (it.b[1] - it.a[1]) / l] : [1, 0];
      return { ...it, b: [R2(it.a[0] + u[0] * n), R2(it.a[1] + u[1] * n)] };
    }
    case "hl": return Number.isFinite(n) && n > 0 ? { ...it, hl: R2(n), hw: R2(it.hw * n / (it.hl || 1)) } : it;
    case "head": return { ...it, head: v === "none" ? "none" : "solid" };
    case "both": return { ...it, both: v === true };
    case "dash": return { ...it, dash: v === true };
    default: return it;
  }
}

/** lunghezza di una linea: somma dei suoi tratti */
export const lineLength = (it: LineItem): number =>
  R2(it.pts.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - it.pts[k]![0], q[1] - it.pts[k]![1]), 0));

/**
 * Cambia un campo di una linea dalle Proprietà: primo punto (ax, ay), ultimo punto (bx, by) e lunghezza (len).
 * La lunghezza è quella totale: il primo punto e la direzione restano, si allunga o accorcia l'ultimo tratto.
 * Una lunghezza che annullerebbe l'ultimo tratto viene ignorata.
 */
export function setLineField(it: LineItem, k: string, v: number | string | boolean): LineItem {
  const n = typeof v === "number" ? v : parseFloat(String(v)), last = it.pts.length - 1;
  if (!Number.isFinite(n) || last < 1) return it;
  const at = (j: number, p: Pt): LineItem => ({ ...it, pts: it.pts.map((q, m) => (m === j ? p : q)) });
  switch (k) {
    case "ax": return at(0, [R2(n), it.pts[0]![1]]);
    case "ay": return at(0, [it.pts[0]![0], R2(n)]);
    case "bx": return at(last, [R2(n), it.pts[last]![1]]);
    case "by": return at(last, [it.pts[last]![0], R2(n)]);
    case "len": {
      const a = it.pts[last - 1]!, b = it.pts[last]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const rest = lineLength(it) - l, nl = n - rest;
      if (nl <= 0) return it;
      const u: Pt = l > 0 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : [1, 0];
      return at(last, [R2(a[0] + u[0] * nl), R2(a[1] + u[1] * nl)]);
    }
    default: return it;
  }
}

/* ===== Elementi unici (gruppi) ===== */

/**
 * Unità di selezione di una forma: l'unione più esterna se c'è, altrimenti l'elemento unico (`g`), altrimenti
 * la forma da sola. Tutto ciò che ha la stessa chiave si seleziona, sposta, ruota, copia ed elimina insieme.
 */
export function unitKey(i: Item): string {
  const u = i.u?.length ? i.u[i.u.length - 1] : undefined;
  return u ? `u${u}` : i.g ? `g${i.g}` : `i${i.id}`;
}
/** gli id delle forme selezionate più quelli delle forme della stessa unità: un elemento o un'unione si seleziona tutto */
export function withGroups(items: readonly Item[], ids: Iterable<number>): Set<number> {
  const out = new Set(ids), keys = new Set<string>();
  for (const i of items) if (out.has(i.id)) keys.add(unitKey(i));
  for (const i of items) if (keys.has(unitKey(i))) out.add(i.id);
  return out;
}
/** solo le forme delle unità prese per intero (per la selezione a riquadro) */
export function wholeGroups(items: readonly Item[], ids: ReadonlySet<number>): Set<number> {
  const out = new Set<number>(), bad = new Set<string>();
  for (const i of items) if (!ids.has(i.id)) bad.add(unitKey(i));
  for (const i of items) if (ids.has(i.id) && !bad.has(unitKey(i))) out.add(i.id);
  return out;
}
/** primo numero di gruppo libero */
export const nextGroup = (items: readonly Item[]): number => Math.max(0, ...items.map((i) => i.g ?? 0)) + 1;
/** primo numero di unione libero */
export const nextUnion = (items: readonly Item[]): number => Math.max(0, ...items.flatMap((i) => i.u ?? [])) + 1;
/**
 * copia di forme con gruppi e unioni nuovi (per duplicare o inserire): ogni gruppo e ogni unione della copia è
 * distinto da quelli esistenti, e le unioni annidate restano annidate allo stesso modo.
 */
export function regroup(copy: readonly Item[], existing: readonly Item[]): Item[] {
  let next = nextGroup(existing), nextU = nextUnion(existing);
  const map = new Map<number, number>(), mapU = new Map<number, number>();
  return copy.map((i) => {
    if (!i.g && !i.u?.length) return i;
    const c = { ...i } as Item;
    if (i.g) { if (!map.has(i.g)) map.set(i.g, next++); c.g = map.get(i.g)!; }
    if (i.u?.length) c.u = i.u.map((u) => { if (!mapU.has(u)) mapU.set(u, nextU++); return mapU.get(u)!; });
    return c;
  });
}

/** unità (forme sole, elementi, unioni) presenti tra le forme `ids`, porte escluse */
export function unitsOf(items: readonly Item[], ids: Iterable<number>): { units: number; unions: number; elements: number } {
  const all = withGroups(items, ids), keys = new Set<string>();
  for (const i of items) if (all.has(i.id) && i.t !== "port") keys.add(unitKey(i));
  const k = [...keys];
  return { units: k.length, unions: k.filter((x) => x[0] === "u").length, elements: k.filter((x) => x[0] === "g").length };
}

/**
 * Unisci: le forme `ids` (con le loro unità intere, porte escluse) diventano un'unione nuova. Servono almeno due
 * unità. Le forme non si spostano e non cambiano: si aggiunge solo il numero dell'unione in fondo a `u`.
 * Restituisce null se non c'è niente da unire.
 */
export function mergeItems(items: readonly Item[], ids: Iterable<number>): { items: Item[]; union: number; units: number } | null {
  const n = unitsOf(items, ids).units;
  if (n < 2) return null;
  const all = withGroups(items, ids), union = nextUnion(items);
  return {
    items: items.map((i) => (all.has(i.id) && i.t !== "port" ? ({ ...i, u: [...(i.u ?? []), union] } as Item) : i)),
    union, units: n,
  };
}

/**
 * Dividi: scioglie le unioni più esterne delle forme `ids`, una sola volta (le unioni annidate tornano come
 * erano prima dell'ultima unione). Gli elementi unici (`g`, elementi ISO) restano interi. Restituisce null se
 * nella selezione non c'è nessuna unione.
 */
export function splitItems(items: readonly Item[], ids: Iterable<number>): { items: Item[]; unions: number } | null {
  const all = withGroups(items, ids), tops = new Set<number>();
  for (const i of items) if (all.has(i.id) && i.u?.length) tops.add(i.u[i.u.length - 1]!);
  if (!tops.size) return null;
  return {
    items: items.map((i) => {
      if (!all.has(i.id) || !i.u?.length || !tops.has(i.u[i.u.length - 1]!)) return i;
      const c = { ...i, u: i.u.slice(0, -1) } as Item;
      if (!c.u!.length) delete c.u;
      return c;
    }),
    unions: tops.size,
  };
}
/** le forme di un elemento inserito dalla libreria: se sono più di una diventano un elemento unico */
export function asElement(items: readonly Item[], existing: readonly Item[]): Item[] {
  const shapes = items.filter((i) => i.t !== "port");
  if (shapes.length < 2) return [...items];
  const g = nextGroup(existing);
  return items.map((i) => (i.t === "port" ? i : ({ ...i, g } as Item)));
}

/** triangolo equilatero costruito sul lato A-B, dal lato sinistro della direzione A→B */
export function triPts(a: Pt, b: Pt): Pt[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], h = Math.sqrt(3) / 2;
  return [a, b, [(a[0] + b[0]) / 2 + dy * h, (a[1] + b[1]) / 2 - dx * h]].map(pt);
}

/** porta a1 nell'intervallo (a0 - 180°, a0 + 180°] */
export function unwrap(a0: number, a1: number): number {
  let d = a1 - a0;
  while (d <= -180) d += 360;
  while (d > 180) d -= 360;
  return a0 + d;
}

/** larghezza stimata di un testo (Arial: circa 0,6 volte l'altezza per carattere), la riga più lunga */
const textWidth = (it: TextItem) => it.size * 0.6 * Math.max(1, ...textLines(it.s).map((l) => l.length));
/** riquadro stimato di un testo su una o più righe: [x0, y0, x1, y1] */
function textBBox(it: TextItem): BBox {
  const w = textWidth(it), n = textLines(it.s).length;
  const x0 = it.al === "middle" ? it.x - w / 2 : it.al === "end" ? it.x - w : it.x;
  return [x0, it.y - it.size, x0 + w, it.y + (n - 1) * TEXT_LINE * it.size];
}
/**
 * Testo in SVG: un elemento <text> per riga, così ogni riga resta un testo a sé anche nel DXF e nel PDF.
 * `attrs` sono gli attributi comuni (carattere, colore…).
 */
export function textLinesSvg(it: Pick<TextItem, "x" | "y" | "s" | "size" | "al">, attrs: string, scale = 1, anchorStyle = false): string {
  const k = (v: number) => +(v * scale).toFixed(3);
  const anchor = it.al ?? "start";
  return textLines(it.s).map((line, i) => {
    const y = k(it.y + i * TEXT_LINE * it.size);
    const a = anchorStyle ? "" : anchor !== "start" ? ` text-anchor="${anchor}"` : "";
    return `<text x="${k(it.x)}" y="${y}"${a}${attrs}>${esc(line)}</text>`;
  }).join("");
}

/* ===== Geometria ===== */

export type BBox = [number, number, number, number];

export function bbox(it: Item): BBox {
  switch (it.t) {
    case "line": case "poly": {
      const xs = it.pts.map((p) => p[0]), ys = it.pts.map((p) => p[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    case "rect": return [it.x, it.y, it.x + it.w, it.y + it.h];
    case "circle": return [it.x - it.r, it.y - it.r, it.x + it.r, it.y + it.r];
    case "arc": {
      const p = arcPts(it.x, it.y, it.r, it.a0, it.a1, 24), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    case "arrow": return bboxAll(arrowParts(it));
    case "text": return textBBox(it);
    case "port": return [it.x, it.y, it.x, it.y];
  }
}

export function bboxAll(items: readonly Item[]): BBox {
  if (!items.length) return [0, 0, 10, 10];
  const b = items.map(bbox);
  return [Math.min(...b.map((v) => v[0])), Math.min(...b.map((v) => v[1])), Math.max(...b.map((v) => v[2])), Math.max(...b.map((v) => v[3]))];
}

/**
 * Applica una trasformazione ai punti di una forma e restituisce la forma nuova (stesso id).
 * Un arco resta arco se la trasformazione è una traslazione; altrimenti diventa una linea.
 * Rettangoli e cerchi restano allineati agli assi (vanno bene per specchio e rotazione di 90°).
 */
export function mapItem(it: Item, f: (x: number, y: number) => Pt): Item {
  switch (it.t) {
    case "line": case "poly": return { ...it, pts: it.pts.map((p) => pt(f(p[0], p[1]))) };
    case "arrow": return { ...it, a: pt(f(it.a[0], it.a[1])), b: pt(f(it.b[0], it.b[1])) };
    case "rect": {
      const a = f(it.x, it.y), b = f(it.x + it.w, it.y + it.h);
      return { ...it, x: R2(Math.min(a[0], b[0])), y: R2(Math.min(a[1], b[1])), w: R2(Math.abs(a[0] - b[0])), h: R2(Math.abs(a[1] - b[1])) };
    }
    case "arc": {
      const c = f(it.x, it.y), c0 = f(0, 0), c1 = f(1, 0), c2 = f(0, 1);
      const shift = Math.abs(c1[0] - c0[0] - 1) < 1e-9 && Math.abs(c1[1] - c0[1]) < 1e-9 &&
        Math.abs(c2[0] - c0[0]) < 1e-9 && Math.abs(c2[1] - c0[1] - 1) < 1e-9;
      if (shift) return { ...it, x: R2(c[0]), y: R2(c[1]) };
      return { t: "line", id: it.id, dash: it.dash, ...(it.mv ? { mv: it.mv } : {}), ...(it.g ? { g: it.g } : {}), ...(it.u?.length ? { u: [...it.u] } : {}), pts: arcPts(it.x, it.y, it.r, it.a0, it.a1, 24).map((q) => pt(f(q[0], q[1]))) };
    }
    case "circle": case "text": {
      const a = f(it.x, it.y);
      return { ...it, x: R2(a[0]), y: R2(a[1]) };
    }
    case "port": { // la direzione segue la trasformazione (specchio, rotazione)
      const a = f(it.x, it.y), v = dirVec(it.dir), b = f(it.x + v[0], it.y + v[1]);
      return { ...it, x: R2(a[0]), y: R2(a[1]), dir: dirOf([b[0] - a[0], b[1] - a[1]]) };
    }
  }
}

export const translate = (it: Item, dx: number, dy: number): Item => mapItem(it, (x, y) => [x + dx, y + dy]);

/** contorno di un rettangolo (con gli angoli arrotondati se rx > 0), in senso orario da in alto a sinistra */
export function rectOutline(it: RectItem): Pt[] {
  const r = Math.min(it.rx, it.w / 2, it.h / 2), x0 = it.x, y0 = it.y, x1 = it.x + it.w, y1 = it.y + it.h;
  if (r <= 0) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return [
    ...arcPts(x1 - r, y0 + r, r, 270, 360, 6), ...arcPts(x1 - r, y1 - r, r, 0, 90, 6),
    ...arcPts(x0 + r, y1 - r, r, 90, 180, 6), ...arcPts(x0 + r, y0 + r, r, 180, 270, 6),
  ];
}

/**
 * Ruota una forma di `deg` gradi (positivo = orario sullo schermo, y verso il basso) attorno a (cx;cy).
 * Con multipli di 90° le forme restano quelle che sono. Con altri angoli (es. 45°) un rettangolo diventa un poligono
 * con la stessa campitura e lo stesso tratteggio, perché i rettangoli dell'editor sono sempre allineati agli assi;
 * cerchi e testi si spostano senza cambiare forma; una porta prende il lato più vicino (a 45° quello successivo nel verso
 * della rotazione).
 */
export function rotateItem(it: Item, deg: number, cx: number, cy: number): Item {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  const snap = (v: number) => (Math.abs(v - Math.round(v)) < 1e-12 ? Math.round(v) : v);
  const f = (x: number, y: number): Pt => [cx + snap(c) * (x - cx) - snap(s) * (y - cy), cy + snap(s) * (x - cx) + snap(c) * (y - cy)];
  if (it.t === "rect" && Math.abs(deg % 90) > 1e-9) {
    return { t: "poly", id: it.id, ...(it.g ? { g: it.g } : {}), ...(it.u?.length ? { u: [...it.u] } : {}), ...(it.mv ? { mv: it.mv } : {}), fill: it.fill, dash: it.dash, pts: rectOutline(it).map((p) => pt(f(p[0], p[1]))) };
  }
  if (it.t === "port") { // la porta prende il lato più vicino; a metà strada (45°) va avanti nel verso della rotazione
    const a0 = { right: 0, down: 90, left: 180, up: 270 }[it.dir], q = ((Math.round((a0 + deg) / 90) % 4) + 4) % 4, p = f(it.x, it.y);
    return { ...it, x: R2(p[0]), y: R2(p[1]), dir: (["right", "down", "left", "up"] as const)[q]! };
  }
  return mapItem(it, f);
}

/* ===== Griglia ===== */

/** punto di riferimento di una forma per l'allineamento alla griglia: il primo punto, l'angolo o il centro */
export function anchorOf(it: Item): Pt {
  switch (it.t) {
    case "line": case "poly": return it.pts[0] ?? [0, 0];
    case "arrow": return it.a;
    default: return [it.x, it.y];
  }
}

const roundTo = (v: number, step: number) => R2(Math.round(R2(v / step)) * step) || 0;

/**
 * Allinea alla griglia di passo `step` (in M) le forme `ids` (tutte, senza `ids`) **spostandole senza deformarle**:
 * ogni forma, o ogni elemento unico (stesso `g`) o unione tutta insieme, si sposta del poco che porta il suo punto di
 * riferimento (il primo punto della prima forma; centro per cerchi e archi, angolo per i rettangoli) sul nodo più
 * vicino. Le quote ISO di un elemento restano quelle della norma. Le porte vanno sempre sui nodi di 1M (o del
 * passo, se è più grande e intero), perché è lì che sullo schema si collegano le linee.
 */
export function snapItems(items: readonly Item[], step: number, ids?: ReadonlySet<number>): Item[] {
  const portStep = step >= 1 && Number.isInteger(step) ? step : 1;
  const offset = new Map<string, Pt>();
  const unit = unitKey;
  for (const i of items) {
    if (ids && !ids.has(i.id)) continue;
    const u = unit(i);
    if (offset.has(u)) continue;
    const q = i.t === "port" ? portStep : step, [x, y] = anchorOf(i);
    offset.set(u, [R2(roundTo(x, q) - x), R2(roundTo(y, q) - y)]);
  }
  return items.map((i) => {
    if (ids && !ids.has(i.id)) return i;
    const [dx, dy] = offset.get(unit(i))!;
    return dx || dy ? translate(i, dx, dy) : i;
  });
}

/**
 * Centro di rotazione o di specchiatura che tiene sulla griglia `step` ciò che già ci sta: per la rotazione di 90°
 * il centro va su un nodo, per lo specchio basta il mezzo passo (2·c − x resta sulla griglia).
 */
export function gridCenter(c: number, step: number, mirror: boolean): number {
  return roundTo(c, mirror ? step / 2 : step);
}

/** aggiunge forme al disegno con id nuovi; restituisce gli id */
export function addItems(doc: SymbolDoc, items: readonly Item[]): number[] {
  const ids: number[] = [];
  for (const it of items) {
    const c = { ...it, id: doc.nid++ } as Item;
    doc.items.push(c);
    ids.push(c.id);
  }
  return ids;
}

/* ===== SVG ===== */

export const esc = (s: unknown): string =>
  String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] ?? c));
const dashOf = (d: Dash | undefined): string => (d ? (typeof d === "string" ? d : "0.5 0.35") : "");
const P = (pts: readonly Pt[]) => pts.map((p) => `${R2(p[0])},${R2(p[1])}`).join(" ");

/**
 * Una forma in SVG. sw = spessore della linea in M; hit = area trasparente per il clic
 * (contorno largo 0,7M, testo come rettangolo). Le forme piene si disegnano senza contorno: la quota della norma
 * è la misura esterna (8.2.1 punto Ø 0,75M, 8.3.10 punta alta 1M, 8.3.11 triangolo di lato 1M) e lo spessore della linea
 * non vi si somma.
 */
export function shapeSvg(it: Item, sw: number, col: string, hit = false): string {
  const da = "dash" in it ? dashOf(it.dash) : "";
  const solid = "fill" in it && it.fill === "solid";
  const st = hit
    ? `stroke="rgba(0,0,0,0.001)" stroke-width="0.7" pointer-events="stroke"`
    : solid ? `stroke="none"`
    : `stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${da ? ` stroke-dasharray="${esc(da)}"` : ""}`;
  const fl = (f: Fill) => (hit ? "rgba(0,0,0,0.001)" : f === "solid" ? col : "none");
  switch (it.t) {
    case "line": return `<polyline ${st} fill="none" points="${P(it.pts)}"/>`;
    case "arrow": return hit
      ? `<polyline ${st} fill="none" points="${P([it.a, it.b])}"/>`
      : `<g>${arrowParts(it).map((p) => shapeSvg(p, sw, col)).join("")}</g>`;
    case "poly": return `<polygon ${st} fill="${fl(it.fill)}" points="${P(it.pts)}"/>`;
    case "rect": return `<rect ${st} fill="${fl(it.fill)}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"${it.rx ? ` rx="${it.rx}"` : ""}/>`;
    case "circle": return `<circle ${st} fill="${fl(it.fill)}" cx="${it.x}" cy="${it.y}" r="${it.r}"/>`;
    case "arc": return `<polyline ${st} fill="none" points="${P(arcPts(it.x, it.y, it.r, it.a0, it.a1, Math.max(8, Math.ceil(Math.abs(it.a1 - it.a0) / 6))))}"/>`;
    case "text": {
      if (!hit) return textLinesSvg(it, ` font-size="${it.size}" font-family="Arial, sans-serif" fill="${col}"`);
      const b = textBBox(it);
      return `<rect x="${R2(b[0])}" y="${R2(b[1])}" width="${R2(b[2] - b[0])}" height="${R2(b[3] - b[1])}" fill="rgba(0,0,0,0.001)"/>`;
    }
    case "port": {
      if (hit) return `<circle cx="${it.x}" cy="${it.y}" r="0.55" fill="rgba(0,0,0,0.001)"/>`;
      const v = dirVec(it.dir), l = portLabelAt(it);
      return `<g class="port"><line x1="${it.x}" y1="${it.y}" x2="${R2(it.x + v[0] * 0.7)}" y2="${R2(it.y + v[1] * 0.7)}" stroke="${col}" stroke-width="${sw}" stroke-dasharray="0.15 0.12"/>` +
        `<circle cx="${it.x}" cy="${it.y}" r="0.22" fill="${col}"/>` +
        `<text x="${l.x}" y="${l.y}" font-size="${PORT_TEXT}" font-family="Arial, sans-serif" fill="${col}" text-anchor="${l.anchor}">${esc(it.name)}</text></g>`;
    }
  }
}

/** altezza del numero della porta (in Pneutrack 9 unità = 0,9M) */
export const PORT_TEXT = 0.9;
/**
 * Posizione del numero di una porta, come sullo schema di Pneutrack: accanto al tratto tra simbolo e porta,
 * dove non arriva la linea collegata (porte verticali a destra del tratto, orizzontali sopra).
 */
export function portLabelAt(it: PortItem): { x: number; y: number; anchor: "start" | "middle" } {
  const v = dirVec(it.dir);
  return v[0] === 0
    ? { x: R2(it.x + 0.35), y: R2(it.y - v[1] * 0.5 + 0.3), anchor: "start" }
    : { x: R2(it.x - v[0] * 0.5), y: R2(it.y - 0.4), anchor: "middle" };
}

/** numero della porta nel file SVG esportato (senza il segno della porta) */
const portNumberSvg = (it: PortItem, col: string) => {
  const l = portLabelAt(it);
  return `<text x="${l.x}" y="${l.y}" font-size="${PORT_TEXT}" font-family="Arial, sans-serif" fill="${col}" text-anchor="${l.anchor}">${esc(it.name)}</text>`;
};

/** il disegno come file SVG, in M con le misure reali in mm (1M = 2 mm) */
export function svgString(doc: SymbolDoc): string {
  const b = bboxAll(doc.items), pad = 1, x0 = b[0] - pad, y0 = b[1] - pad, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${R2(x0)} ${R2(y0)} ${R2(w)} ${R2(h)}" width="${R2(w * MM_PER_M)}mm" height="${R2(h * MM_PER_M)}mm">` +
    `<!-- ${esc(doc.name)} · unità: M (1M = 2 mm), linea 0,1M -->` +
    doc.items.map((i) => (i.t === "port" ? portNumberSvg(i, "#111") : shapeSvg(i, 0.1, "#111"))).join("") + "</svg>";
}

/** miniatura di un gruppo di forme, adattata al riquadro */
export function thumbSvg(all: readonly Item[]): string {
  const items = all.filter((i) => i.t !== "port");
  const b = bboxAll(items), pad = 0.8, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  return `<svg viewBox="${R2(b[0] - pad)} ${R2(b[1] - pad)} ${R2(w)} ${R2(h)}" preserveAspectRatio="xMidYMid meet">` +
    items.map((i) => shapeSvg(i, Math.max(0.1, Math.max(w, h) / 160), "currentColor")).join("") + "</svg>";
}

/* ===== File ===== */

const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const ptsOf = (v: unknown): Pt[] | null =>
  Array.isArray(v) && v.length >= 2 && v.every((p) => Array.isArray(p) && p.length >= 2 && p.every((c) => typeof c === "number" && Number.isFinite(c)))
    ? (v as number[][]).map(pt) : null;
/** tratteggio da file: solo numeri (finisce in un attributo SVG); un testo non valido diventa il tratteggio predefinito */
const DASH_FILE = /^\s*\d*\.?\d+(?:[\s,]+\d*\.?\d+)*\s*$/;
const dashIn = (v: unknown): Dash => (typeof v === "string" ? (DASH_FILE.test(v) ? v : v.trim() !== "") : v === true);
const fillIn = (v: unknown): Fill => (v === "solid" ? "solid" : "none");

/** una forma letta da file, o null se non è una forma grafica (es. le porte della prima versione) */
function itemIn(raw: unknown): Item | null {
  const it = shapeIn(raw);
  const mv = (raw as { mv?: unknown } | null)?.mv;
  if (it && it.t !== "port" && (mv === "spool" || mv === "rod")) it.mv = mv;
  const g = (raw as { g?: unknown } | null)?.g;
  if (it && it.t !== "port" && typeof g === "number" && Number.isInteger(g) && g > 0) it.g = g;
  const u = (raw as { u?: unknown } | null)?.u;
  if (it && it.t !== "port" && Array.isArray(u)) {
    const ok = u.filter((x): x is number => typeof x === "number" && Number.isInteger(x) && x > 0);
    if (ok.length) it.u = ok;
  }
  return it;
}
function shapeIn(raw: unknown): Item | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = num(r.id, 0);
  switch (r.t) {
    case "line": { const p = ptsOf(r.pts); return p ? { t: "line", id, pts: p, dash: dashIn(r.dash) } : null; }
    case "poly": { const p = ptsOf(r.pts); return p ? { t: "poly", id, pts: p, fill: fillIn(r.fill), dash: dashIn(r.dash) } : null; }
    case "rect": return { t: "rect", id, x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h), rx: num(r.rx), fill: fillIn(r.fill), dash: dashIn(r.dash) };
    case "circle": return { t: "circle", id, x: num(r.x), y: num(r.y), r: num(r.r), fill: fillIn(r.fill), dash: dashIn(r.dash) };
    case "arc": return { t: "arc", id, x: num(r.x), y: num(r.y), r: num(r.r), a0: num(r.a0), a1: num(r.a1), dash: dashIn(r.dash) };
    case "arrow": {
      const a = ptsOf([r.a, r.b]);
      if (!a) return null;
      const hl = num(r.hl, ARROW_HL), hw = num(r.hw, ARROW_HW);
      return { t: "arrow", id, a: a[0]!, b: a[1]!, head: fillIn(r.head), both: r.both === true, hl: hl > 0 ? hl : ARROW_HL, hw: hw > 0 ? hw : ARROW_HW, dash: dashIn(r.dash) };
    }
    case "text": {
      const t: TextItem = { t: "text", id, x: num(r.x), y: num(r.y), s: textLines(String(r.s ?? "")).join("\n"), size: num(r.size, TEXT_SIZE) };
      if (r.al === "middle" || r.al === "end") t.al = r.al;
      return t;
    }
    case "port": { // porta senza nome: non si può collegare, si scarta
      const name = r.name == null ? "" : String(r.name).trim();
      if (!name || typeof r.x !== "number" || typeof r.y !== "number") return null;
      const kind = (["supply", "work", "exhaust", "pilot"] as const).find((k) => k === r.kind) ?? portKindOf(name);
      const dir = (["up", "down", "left", "right"] as const).find((d) => d === r.dir) ?? "down";
      return { t: "port", id, x: num(r.x), y: num(r.y), name, kind, dir };
    }
    default: return null;
  }
}

/** parametri del movimento letti da file: solo i numeri positivi e le direzioni note */
export function animIn(raw: unknown): SymbolAnim | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>, a: SymbolAnim = {};
  if (typeof r.step === "number" && Number.isFinite(r.step) && r.step > 0) a.step = R2(r.step);
  if (typeof r.stroke === "number" && Number.isFinite(r.stroke) && r.stroke > 0) a.stroke = R2(r.stroke);
  const d = (["up", "down", "left", "right"] as const).find((x) => x === r.dir);
  if (d) a.dir = d;
  return Object.keys(a).length ? a : undefined;
}

/** passo delle caselle proposto: il rettangolo più largo tra le parti che scorrono con la valvola (4M se nessuno) */
export function defaultStep(items: readonly Item[]): number {
  const w = items.filter((i): i is RectItem => i.t === "rect" && i.mv === "spool").map((i) => i.w);
  return w.length ? Math.max(...w) : 4;
}

/**
 * Spostamento (in M) delle parti mobili per uno stato: `shift` = caselle di cui scorre la valvola rispetto al
 * disegno (+1 = una casella verso destra), `stroke` = frazione di corsa del pistone (0 = come disegnato).
 */
export function motionOffset(anim: SymbolAnim | undefined, items: readonly Item[], mv: Motion, shift: number, stroke: number): Pt {
  if (mv === "spool") return [R2(shift * (anim?.step ?? defaultStep(items))), 0];
  const v = dirVec(anim?.dir ?? "right"), d = (anim?.stroke ?? 0) * stroke;
  return [R2(v[0] * d), R2(v[1] * d)];
}

/**
 * Legge un file salvato dall'editor ({"editor": {...}}) o il solo disegno.
 * Compatibile con i file del prototipo: porte e dati di simulazione vengono ignorati,
 * le forme restano. Gli id doppi o mancanti vengono rinumerati.
 */
export function loadDoc(data: unknown): SymbolDoc {
  const root = data && typeof data === "object" && "editor" in data ? (data as { editor: unknown }).editor : data;
  if (!root || typeof root !== "object" || !Array.isArray((root as { items?: unknown }).items)) throw new Error("file non valido: manca l'elenco delle forme");
  const r = root as { name?: unknown; items: unknown[]; nid?: unknown; meta?: { iso?: unknown; note?: unknown }; anim?: unknown };
  const items = splitOpposedAreas(mergeArrows(r.items.map(itemIn).filter((i): i is Item => i !== null)));
  const seen = new Set<number>();
  let next = Math.max(num(r.nid, 1), ...items.map((i) => i.id + 1), 1);
  for (const it of items) {
    if (it.id < 1 || seen.has(it.id)) it.id = next++;
    seen.add(it.id);
  }
  return {
    v: 2, name: typeof r.name === "string" ? r.name : "Nuovo simbolo", M: MM_PER_M, items,
    nid: Math.max(next, ...items.map((i) => i.id + 1), 1),
    meta: { iso: typeof r.meta?.iso === "string" ? r.meta.iso : "", note: typeof r.meta?.note === "string" ? r.meta.note : "" },
    ...(animIn(r.anim) ? { anim: animIn(r.anim)! } : {}),
  };
}

/**
 * Compatibilità con i file salvati prima della versione 0.54.0: la freccia era una linea seguita da un
 * triangolo (la punta). Le coppie linea + punta disegnate così, una dopo l'altra, diventano una freccia sola,
 * con la stessa geometria (entro 0,005M). Le altre forme restano come sono.
 */
export function mergeArrows(items: readonly Item[]): Item[] {
  const out: Item[] = [];
  for (let k = 0; k < items.length; k++) {
    const l = items[k]!, h = items[k + 1];
    const a = l.t === "line" && h?.t === "poly" ? arrowOf(l, h) : null;
    if (a) { out.push(a); k++; } else out.push(l);
  }
  return out;
}
function arrowOf(l: LineItem, h: PolyItem): ArrowItem | null {
  if (l.pts.length !== 2 || h.pts.length !== 3 || h.dash || l.mv !== h.mv || l.g !== h.g || String(l.u ?? "") !== String(h.u ?? "")) return null;
  const [p0, p1] = l.pts as [Pt, Pt], [tip, s1, s2] = h.pts as [Pt, Pt, Pt];
  const mx = (s1[0] + s2[0]) / 2, my = (s1[1] + s2[1]) / 2, hl = Math.hypot(tip[0] - mx, tip[1] - my);
  if (hl < 1e-6) return null;
  const ux = (tip[0] - mx) / hl, uy = (tip[1] - my) / hl, hw = Math.hypot(s1[0] - s2[0], s1[1] - s2[1]) / 2;
  const tol = 0.005;
  // base della punta perpendicolare alla freccia, simmetrica
  if (Math.abs((s1[0] - s2[0]) * ux + (s1[1] - s2[1]) * uy) > tol) return null;
  // la linea finisce a metà della punta e arriva dalla coda, sulla stessa retta
  if (Math.hypot(p1[0] - (tip[0] - ux * hl / 2), p1[1] - (tip[1] - uy * hl / 2)) > tol) return null;
  const bx = p0[0] - tip[0], by = p0[1] - tip[1];
  if (Math.abs(bx * uy - by * ux) > tol || bx * ux + by * uy >= 0) return null;
  const it: ArrowItem = { t: "arrow", id: l.id, a: p0, b: tip, head: h.fill, both: false, hl: R2(hl), hw: R2(hw), dash: l.dash };
  if (Math.abs(it.hl - ARROW_HL) < 0.002 && Math.abs(it.hw - ARROW_HW) < 0.002) { it.hl = ARROW_HL; it.hw = ARROW_HW; }
  if (l.mv) it.mv = l.mv;
  if (l.g) it.g = l.g;
  if (l.u?.length) it.u = l.u;
  return it;
}

/**
 * Dalla 0.54.1 i due rettangoli dell'elemento ISO 8.5.25 (2177V1, aree contrapposte 1M × 3M e 1M × 1,5M) sono
 * forme separate. Nei disegni fatti con la 0.54.0 erano un elemento unico: un gruppo fatto solo di questi due
 * rettangoli torna separato. Le quote non cambiano.
 */
export function splitOpposedAreas(items: Item[]): Item[] {
  const byG = new Map<number, Item[]>();
  for (const i of items) if (i.g) byG.set(i.g, [...(byG.get(i.g) ?? []), i]);
  const split = new Set<number>();
  for (const [g, its] of byG) {
    const sizes = its.map((i) => (i.t === "rect" ? `${i.w}x${i.h}` : "")).sort();
    if (its.length === 2 && sizes[0] === "1x1.5" && sizes[1] === "1x3") split.add(g);
  }
  if (!split.size) return items;
  return items.map((i) => { if (!i.g || !split.has(i.g)) return i; const c = { ...i } as Item; delete c.g; return c; });
}

export const saveDoc = (doc: SymbolDoc): string => JSON.stringify({ editor: doc }, null, 1);

/* ===== Controlli ===== */

/** segmenti del contorno di una forma (per sapere se una porta la tocca) */
function segments(it: Item): [Pt, Pt][] {
  const chain = (p: Pt[], closed: boolean): [Pt, Pt][] =>
    p.slice(closed ? 0 : 1).map((q, k, arr) => (closed ? [q, arr[(k + 1) % arr.length]!] : [p[k]!, q]) as [Pt, Pt]);
  switch (it.t) {
    case "line": return chain(it.pts, false);
    case "poly": return chain(it.pts, true);
    case "rect": return chain([[it.x, it.y], [it.x + it.w, it.y], [it.x + it.w, it.y + it.h], [it.x, it.y + it.h]], true);
    case "circle": return chain(arcPts(it.x, it.y, it.r, 0, 360, 72), false);
    case "arc": return chain(arcPts(it.x, it.y, it.r, it.a0, it.a1, 48), false);
    case "arrow": return arrowParts(it).flatMap(segments);
    default: return [];
  }
}
function distSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** il punto sta dentro una forma chiusa (rettangolo, poligono, cerchio), bordo escluso */
function insideShape(it: Item, q: Pt): boolean {
  switch (it.t) {
    case "rect": return q[0] > it.x + 1e-9 && q[0] < it.x + it.w - 1e-9 && q[1] > it.y + 1e-9 && q[1] < it.y + it.h - 1e-9;
    case "circle": return Math.hypot(q[0] - it.x, q[1] - it.y) < it.r - 1e-9;
    case "poly": {
      let k = false;
      for (let i = 0, j = it.pts.length - 1; i < it.pts.length; j = i++) {
        const a = it.pts[i]!, b = it.pts[j]!;
        if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) + a[0]) k = !k;
      }
      return k;
    }
    default: return false;
  }
}

/**
 * Coerenza tra il lato d'uscita di una porta e il disegno (avvisi, non errori). La linea dello schema esce dalla
 * porta nel verso `dir`, quindi:
 *  - non deve entrare in una forma chiusa (rettangolo, poligono, cerchio) su cui sta la porta;
 *  - non deve correre sopra un tratto del simbolo che dalla porta prosegue nello stesso verso;
 *  - se la porta chiude una linea aperta, deve proseguirla (non uscire di traverso).
 * Un tratto che arriva alla porta da dietro (verso opposto) va bene, e anche una porta a metà di una linea che
 * esce di traverso (come una derivazione). Così si vede anche una porta girata male, per esempio dopo due
 * rotazioni da 45°, che fanno scattare il lato a ogni passo. Le porte che non toccano il
 * disegno hanno già il loro avviso.
 */
export function portDirWarnings(items: readonly Item[]): string[] {
  const warn: string[] = [];
  const shapes = items.filter((i) => i.t !== "port");
  for (const p of items) {
    if (p.t !== "port") continue;
    const at: Pt = [p.x, p.y], v = dirVec(p.dir), side = PORT_DIR_LABEL[p.dir];
    const touched = shapes.filter((it) => segments(it).some(([a, b]) => distSeg(at, a, b) < 0.05));
    if (!touched.length) continue;
    const step: Pt = [p.x + v[0] * 0.3, p.y + v[1] * 0.3];
    if (touched.some((it) => insideShape(it, step))) {
      warn.push(`La porta ${p.name} esce ${side}, cioè dentro il disegno: la linea dello schema attraverserebbe il simbolo. Scegli il lato opposto.`);
      continue;
    }
    // estremi dei tratti toccati sulla retta della porta: davanti (stesso verso) o dietro
    const along = touched.flatMap((it) => segments(it).filter(([a, b]) => distSeg(at, a, b) < 0.05).flatMap((s) => s))
      .map((e) => [e[0] - p.x, e[1] - p.y] as const)
      .filter(([dx, dy]) => Math.hypot(dx, dy) > 0.05 && Math.abs(dx * v[1] - dy * v[0]) < 1e-6)
      .map(([dx, dy]) => Math.sign(dx * v[0] + dy * v[1]));
    if (along.includes(1)) {
      warn.push(`La porta ${p.name} esce ${side} lungo un tratto del simbolo: la linea dello schema ci correrebbe sopra. Di solito la porta esce nel verso in cui finisce il tratto.`);
      continue;
    }
    if (along.includes(-1)) continue;
    // la porta chiude una linea aperta che arriva di traverso: la linea dello schema farebbe un gomito sulla porta
    const ends = touched.flatMap((it): Pt[] => {
      if (it.t === "line") return [it.pts[0]!, it.pts[it.pts.length - 1]!];
      if (it.t === "arc") { const q = arcPts(it.x, it.y, it.r, it.a0, it.a1, 1); return [q[0]!, q[q.length - 1]!]; }
      return [];
    });
    if (ends.some((e) => Math.hypot(e[0] - p.x, e[1] - p.y) < 0.05)) {
      warn.push(`La porta ${p.name} esce ${side}, di traverso rispetto al tratto che finisce sulla porta: di solito la porta esce nel verso in cui finisce il tratto.`);
    }
  }
  return warn;
}

/** controlli sulle porte: errori che impediscono di usare il simbolo negli schemi */
export function portErrors(items: readonly Item[]): string[] {
  const err: string[] = [];
  const ports = items.filter((i): i is PortItem => i.t === "port");
  const seen = new Map<string, number>();
  for (const p of ports) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
  for (const [n, k] of seen) if (k > 1) err.push(`La porta ${n} compare ${k} volte: ogni numero va usato una volta sola.`);
  for (const p of ports) {
    if (!PORT_NAMES.includes(p.name)) err.push(`Porta «${p.name}»: numero non previsto (ammessi ${PORT_NAMES.join(", ")}).`);
    if (!Number.isInteger(p.x) || !Number.isInteger(p.y)) err.push(`La porta ${p.name} non è su un nodo della griglia di 1M (${p.x}; ${p.y}).`);
  }
  return err;
}

/** controlli di base sulle quote: non sostituiscono la verifica sulla norma */
export function checks(doc: SymbolDoc): { ok: string[]; warn: string[]; err: string[] } {
  const ok: string[] = [], warn: string[] = [], err = portErrors(doc.items);
  if (!doc.items.length) return { ok, warn, err };
  const ports = doc.items.filter((i): i is PortItem => i.t === "port");
  const shapes = doc.items.filter((i) => i.t !== "port");
  if (!ports.length) warn.push("Nessuna porta: nello schema il simbolo sarà solo un disegno, senza linee collegate.");
  else if (!err.length) ok.push(`${ports.length} porte: ${ports.map((p) => p.name).join(", ")}.`);
  for (const p of ports) {
    const at: Pt = [p.x, p.y];
    if (!shapes.some((it) => segments(it).some(([a, b]) => distSeg(at, a, b) < 0.05))) {
      warn.push(`La porta ${p.name} non tocca nessuna linea del simbolo: di solito la porta sta alla fine di un tratto.`);
    }
  }
  warn.push(...portDirWarnings(doc.items));
  const off = doc.items.filter((i) => bbox(i).some((v) => Math.abs(v * 8 - Math.round(v * 8)) > 1e-6));
  if (off.length) warn.push(`${off.length} elementi con quote fuori dalla griglia di 0,125M (può essere voluto: 0,35M, 0,6M, 2,825M…).`);
  else ok.push("Tutte le quote sono multiple di 0,125M.");
  const texts = doc.items.filter((i): i is TextItem => i.t === "text");
  if (texts.length) ok.push(`${texts.length} testi: altezza ISO 2,5 mm = 1,25M.`);
  const bad = texts.filter((i) => Math.abs(i.size - TEXT_SIZE) > 1e-6);
  if (bad.length) warn.push(`${bad.length} testi con altezza diversa da 1,25M (2,5 mm).`);
  if (shapes.some((i) => i.mv === "rod") && !(doc.anim?.stroke && doc.anim.stroke > 0)) {
    warn.push("Ci sono parti che si muovono con il pistone ma la corsa disegnata è zero: in simulazione restano ferme.");
  }
  if (shapes.some((i) => i.mv === "spool")) ok.push(`Parti mobili della valvola: scorrono di ${doc.anim?.step ?? defaultStep(doc.items)}M per casella.`);
  const b = bboxAll(doc.items), w = R2(b[2] - b[0]), h = R2(b[3] - b[1]);
  ok.push(`Dimensioni complessive: ${w}M × ${h}M (${R2(w * MM_PER_M)} × ${R2(h * MM_PER_M)} mm).`);
  return { ok, warn, err };
}
