/**
 * Editor dei simboli grafici: modello del disegno.
 *
 * Unità: M, il modulo della ISO 1219-1 (1M = 2 mm). Linea 0,1M. Asse y verso il basso.
 * Il disegno è un elenco di forme semplici (linee, poligoni, rettangoli, cerchi, archi, testi).
 * Solo grafica: niente porte né dati di simulazione.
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

interface Base { id: number }
export interface LineItem extends Base { t: "line"; pts: Pt[]; dash: Dash }
export interface PolyItem extends Base { t: "poly"; pts: Pt[]; fill: Fill; dash: Dash }
export interface RectItem extends Base { t: "rect"; x: number; y: number; w: number; h: number; rx: number; fill: Fill; dash: Dash }
export interface CircleItem extends Base { t: "circle"; x: number; y: number; r: number; fill: Fill; dash: Dash }
/** arco di centro (x;y) e raggio r, da a0 ad a1 in gradi (y verso il basso: angoli in senso orario) */
export interface ArcItem extends Base { t: "arc"; x: number; y: number; r: number; a0: number; a1: number; dash: Dash }
/** testo con la linea di base in y e l'inizio in x; size = altezza in M */
export interface TextItem extends Base { t: "text"; x: number; y: number; s: string; size: number }
export type Item = LineItem | PolyItem | RectItem | CircleItem | ArcItem | TextItem;
export type ItemKind = Item["t"];

export interface SymbolDoc {
  v: 2;
  name: string;
  M: number;
  items: Item[];
  /** prossimo id libero */
  nid: number;
  meta: { iso: string; note: string };
}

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
export const text = (x: number, y: number, s: string, size = TEXT_SIZE): TextItem =>
  ({ t: "text", id: 0, x: R2(x), y: R2(y), s, size });

/** punti di un arco (gradi, y verso il basso) */
export function arcPts(cx: number, cy: number, r: number, a0: number, a1: number, n = 24): Pt[] {
  const p: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    p.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return p;
}

/** freccia come la 242V1: linea più punta piena alta hl (1M) con apertura 30° */
export function arrowItems(a: readonly number[], b: readonly number[], o: { hl?: number; hw?: number; hollow?: boolean; dash?: Dash } = {}): Item[] {
  const ax = a[0] ?? 0, ay = a[1] ?? 0, bx = b[0] ?? 0, by = b[1] ?? 0;
  const dx = bx - ax, dy = by - ay, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const hl = o.hl ?? 1, hw = o.hw ?? Math.tan(15 * Math.PI / 180);
  return [
    line([[ax, ay], [bx - ux * hl * 0.5, by - uy * hl * 0.5]], o.dash ?? false),
    poly([[bx, by], [bx - ux * hl - uy * hw, by - uy * hl + ux * hw], [bx - ux * hl + uy * hw, by - uy * hl - ux * hw]], o.hollow ? "none" : "solid"),
  ];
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

/** larghezza stimata di un testo (Arial: circa 0,6 volte l'altezza per carattere) */
const textWidth = (it: TextItem) => it.size * 0.6 * Math.max(1, it.s.length);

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
    case "text": return [it.x, it.y - it.size, it.x + textWidth(it), it.y];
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
    case "rect": {
      const a = f(it.x, it.y), b = f(it.x + it.w, it.y + it.h);
      return { ...it, x: R2(Math.min(a[0], b[0])), y: R2(Math.min(a[1], b[1])), w: R2(Math.abs(a[0] - b[0])), h: R2(Math.abs(a[1] - b[1])) };
    }
    case "arc": {
      const c = f(it.x, it.y), c0 = f(0, 0), c1 = f(1, 0), c2 = f(0, 1);
      const shift = Math.abs(c1[0] - c0[0] - 1) < 1e-9 && Math.abs(c1[1] - c0[1]) < 1e-9 &&
        Math.abs(c2[0] - c0[0]) < 1e-9 && Math.abs(c2[1] - c0[1] - 1) < 1e-9;
      if (shift) return { ...it, x: R2(c[0]), y: R2(c[1]) };
      return { t: "line", id: it.id, dash: it.dash, pts: arcPts(it.x, it.y, it.r, it.a0, it.a1, 24).map((q) => pt(f(q[0], q[1]))) };
    }
    case "circle": case "text": {
      const a = f(it.x, it.y);
      return { ...it, x: R2(a[0]), y: R2(a[1]) };
    }
  }
}

export const translate = (it: Item, dx: number, dy: number): Item => mapItem(it, (x, y) => [x + dx, y + dy]);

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
 * (contorno largo 0,7M, testo come rettangolo).
 */
export function shapeSvg(it: Item, sw: number, col: string, hit = false): string {
  const da = "dash" in it ? dashOf(it.dash) : "";
  const st = hit
    ? `stroke="rgba(0,0,0,0.001)" stroke-width="0.7" pointer-events="stroke"`
    : `stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${da ? ` stroke-dasharray="${da}"` : ""}`;
  const fl = (f: Fill) => (hit ? "rgba(0,0,0,0.001)" : f === "solid" ? col : "none");
  switch (it.t) {
    case "line": return `<polyline ${st} fill="none" points="${P(it.pts)}"/>`;
    case "poly": return `<polygon ${st} fill="${fl(it.fill)}" points="${P(it.pts)}"/>`;
    case "rect": return `<rect ${st} fill="${fl(it.fill)}" x="${it.x}" y="${it.y}" width="${it.w}" height="${it.h}"${it.rx ? ` rx="${it.rx}"` : ""}/>`;
    case "circle": return `<circle ${st} fill="${fl(it.fill)}" cx="${it.x}" cy="${it.y}" r="${it.r}"/>`;
    case "arc": return `<polyline ${st} fill="none" points="${P(arcPts(it.x, it.y, it.r, it.a0, it.a1, Math.max(8, Math.ceil(Math.abs(it.a1 - it.a0) / 6))))}"/>`;
    case "text": return hit
      ? `<rect x="${it.x}" y="${R2(it.y - it.size)}" width="${R2(textWidth(it))}" height="${it.size}" fill="rgba(0,0,0,0.001)"/>`
      : `<text x="${it.x}" y="${it.y}" font-size="${it.size}" font-family="Arial, sans-serif" fill="${col}">${esc(it.s)}</text>`;
  }
}

/** il disegno come file SVG, in M con le misure reali in mm (1M = 2 mm) */
export function svgString(doc: SymbolDoc): string {
  const b = bboxAll(doc.items), pad = 1, x0 = b[0] - pad, y0 = b[1] - pad, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${R2(x0)} ${R2(y0)} ${R2(w)} ${R2(h)}" width="${R2(w * MM_PER_M)}mm" height="${R2(h * MM_PER_M)}mm">` +
    `<!-- ${esc(doc.name)} · unità: M (1M = 2 mm), linea 0,1M -->` +
    doc.items.map((i) => shapeSvg(i, 0.1, "#111")).join("") + "</svg>";
}

/** miniatura di un gruppo di forme, adattata al riquadro */
export function thumbSvg(items: readonly Item[]): string {
  const b = bboxAll(items), pad = 0.8, w = b[2] - b[0] + 2 * pad, h = b[3] - b[1] + 2 * pad;
  return `<svg viewBox="${R2(b[0] - pad)} ${R2(b[1] - pad)} ${R2(w)} ${R2(h)}" preserveAspectRatio="xMidYMid meet">` +
    items.map((i) => shapeSvg(i, Math.max(0.1, Math.max(w, h) / 160), "currentColor")).join("") + "</svg>";
}

/* ===== File ===== */

const num = (v: unknown, d = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : d);
const ptsOf = (v: unknown): Pt[] | null =>
  Array.isArray(v) && v.length >= 2 && v.every((p) => Array.isArray(p) && p.length >= 2 && p.every((c) => typeof c === "number" && Number.isFinite(c)))
    ? (v as number[][]).map(pt) : null;
const dashIn = (v: unknown): Dash => (typeof v === "string" || typeof v === "boolean" ? v : false);
const fillIn = (v: unknown): Fill => (v === "solid" ? "solid" : "none");

/** una forma letta da file, o null se non è una forma grafica (es. le porte della prima versione) */
function itemIn(raw: unknown): Item | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = num(r.id, 0);
  switch (r.t) {
    case "line": { const p = ptsOf(r.pts); return p ? { t: "line", id, pts: p, dash: dashIn(r.dash) } : null; }
    case "poly": { const p = ptsOf(r.pts); return p ? { t: "poly", id, pts: p, fill: fillIn(r.fill), dash: dashIn(r.dash) } : null; }
    case "rect": return { t: "rect", id, x: num(r.x), y: num(r.y), w: num(r.w), h: num(r.h), rx: num(r.rx), fill: fillIn(r.fill), dash: dashIn(r.dash) };
    case "circle": return { t: "circle", id, x: num(r.x), y: num(r.y), r: num(r.r), fill: fillIn(r.fill), dash: dashIn(r.dash) };
    case "arc": return { t: "arc", id, x: num(r.x), y: num(r.y), r: num(r.r), a0: num(r.a0), a1: num(r.a1), dash: dashIn(r.dash) };
    case "text": return { t: "text", id, x: num(r.x), y: num(r.y), s: String(r.s ?? ""), size: num(r.size, TEXT_SIZE) };
    default: return null;
  }
}

/**
 * Legge un file salvato dall'editor ({"editor": {...}}) o il solo disegno.
 * Compatibile con i file del prototipo: porte e dati di simulazione vengono ignorati,
 * le forme restano. Gli id doppi o mancanti vengono rinumerati.
 */
export function loadDoc(data: unknown): SymbolDoc {
  const root = data && typeof data === "object" && "editor" in data ? (data as { editor: unknown }).editor : data;
  if (!root || typeof root !== "object" || !Array.isArray((root as { items?: unknown }).items)) throw new Error("file non valido: manca l'elenco delle forme");
  const r = root as { name?: unknown; items: unknown[]; nid?: unknown; meta?: { iso?: unknown; note?: unknown } };
  const items = r.items.map(itemIn).filter((i): i is Item => i !== null);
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
  };
}

export const saveDoc = (doc: SymbolDoc): string => JSON.stringify({ editor: doc }, null, 1);

/* ===== Controlli ===== */

/** controlli di base sulle quote: non sostituiscono la verifica sulla norma */
export function checks(doc: SymbolDoc): { ok: string[]; warn: string[] } {
  const ok: string[] = [], warn: string[] = [];
  if (!doc.items.length) return { ok, warn };
  const off = doc.items.filter((i) => bbox(i).some((v) => Math.abs(v * 8 - Math.round(v * 8)) > 1e-6));
  if (off.length) warn.push(`${off.length} elementi con quote fuori dalla griglia di 0,125M (può essere voluto: 0,35M, 0,6M, 2,825M…).`);
  else ok.push("Tutte le quote sono multiple di 0,125M.");
  const texts = doc.items.filter((i): i is TextItem => i.t === "text");
  if (texts.length) ok.push(`${texts.length} testi: altezza ISO 2,5 mm = 1,25M.`);
  const bad = texts.filter((i) => Math.abs(i.size - TEXT_SIZE) > 1e-6);
  if (bad.length) warn.push(`${bad.length} testi con altezza diversa da 1,25M (2,5 mm).`);
  const b = bboxAll(doc.items), w = R2(b[2] - b[0]), h = R2(b[3] - b[1]);
  ok.push(`Dimensioni complessive: ${w}M × ${h}M (${R2(w * MM_PER_M)} × ${R2(h * MM_PER_M)} mm).`);
  return { ok, warn };
}
