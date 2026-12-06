/**
 * Foglio di disegno: formato ISO 216 (A4–A0) o allungati A4x3 e A4x5, orientamento e dati del cartiglio.
 *
 * Nel file: `"sheet": {"format": "A3", "orientation": "landscape", "origin": [x, y],
 * "author": "…", "number": "…", "revision": "…", "bom": true, "scale": 0.5}`. Come `layout`, non conta per il modello.
 *
 * Scala (`scale`, assente = 1): rapporto tra il disegno e il foglio. Il modello resta in unità dello schema
 * (modulo M = 10 unità): la scala cambia solo quante unità stanno in un millimetro di carta
 * (`unitsPerMm` = `UNITS_PER_MM` / scala). Con scala 0,5 il foglio contiene il doppio di unità per lato,
 * quindi simboli, linee e griglia escono a metà misura sulla carta; testi, cornice e cartiglio restano
 * della loro misura in mm (vedi `textFactor`). Posizioni, porte e linee non si ricalcolano.
 */

export type SheetFormat = "A4" | "A3" | "A4x3" | "A2" | "A4x5" | "A1" | "A0";
export type Orientation = "landscape" | "portrait";

export interface SheetData {
  format: SheetFormat;
  orientation?: Orientation;
  /** angolo in alto a sinistra del foglio, in unità dello schema */
  origin?: [number, number];
  author?: string;
  number?: string;
  revision?: string;
  /** distinta componenti disegnata sopra il cartiglio */
  bom?: boolean;
  /** scala del disegno rispetto al foglio (1 = 100 %); assente nei file vecchi = 1 */
  scale?: number;
}

/**
 * Dimensioni in mm (lato corto × lato lungo): serie ISO 216 e formati allungati A4x3 (297 × 630 mm) e A4x5
 * (297 × 1050 mm): A4 moltiplicato sul lato lungo, stessa larghezza di A4 verticale. L'ordine è per area
 * crescente: `smallestFormat` e l'elenco del pannello lo seguono (A4x3 tra A3 e A2, A4x5 tra A2 e A1).
 */
export const SHEET_SIZES: Record<SheetFormat, [number, number]> = {
  A4: [210, 297], A3: [297, 420], A4x3: [297, 630], A2: [420, 594], A4x5: [297, 1050], A1: [594, 841], A0: [841, 1189],
};
export const SHEET_FORMATS = Object.keys(SHEET_SIZES) as SheetFormat[];

/** Unità dello schema per millimetro di carta (un simbolo di valvola 5/2 è largo circa 35 mm). */
export const UNITS_PER_MM = 3;
/** Scale proposte nel pannello (il campo accetta anche valori liberi tra `SCALE_MIN` e `SCALE_MAX`). */
export const SCALE_PRESETS = [0.5, 1, 1.5, 2] as const;
export const SCALE_MIN = 0.1;
export const SCALE_MAX = 10;

/** Scala del foglio (1 se manca o non è valida). */
export const sheetScale = (s: Pick<SheetData, "scale"> | null | undefined): number => {
  const k = s?.scale;
  return typeof k === "number" && isFinite(k) && k >= SCALE_MIN && k <= SCALE_MAX ? k : 1;
};
/** Unità dello schema per mm di carta, alla scala del foglio. */
export const unitsPerMm = (s: Pick<SheetData, "scale"> | null | undefined): number => UNITS_PER_MM / sheetScale(s);
/**
 * Fattore per testi e tratti legati alla carta (cornice, cartiglio): 1 / scala, così sulla carta
 * restano della stessa misura in mm a qualunque scala.
 */
export const textFactor = (s: Pick<SheetData, "scale"> | null | undefined): number => 1 / sheetScale(s);

/** Margini della cornice (squadratura): 10 mm dal bordo del foglio, su tutti i lati e per tutti i formati. */
export const FRAME = { left: 10, top: 10, right: 10, bottom: 10 };
/** Cartiglio (ISO 7200): 180 mm × 32 mm nell'angolo in basso a destra. */
export const TITLE_BLOCK = { w: 180, h: 32 };

/** Dimensioni del foglio in mm, secondo l'orientamento. */
export function sheetSizeMm(s: Pick<SheetData, "format" | "orientation">): [number, number] {
  const [a, b] = SHEET_SIZES[s.format];
  return (s.orientation ?? "landscape") === "landscape" ? [b, a] : [a, b];
}

export interface Rect { x: number; y: number; w: number; h: number }

/** Foglio in unità dello schema. */
export function sheetRect(s: SheetData): Rect {
  const [w, h] = sheetSizeMm(s);
  const [x, y] = s.origin ?? [0, 0];
  const u = unitsPerMm(s);
  return { x, y, w: w * u, h: h * u };
}

/** Area utile per il disegno (dentro la cornice, sopra il cartiglio) in unità dello schema. */
export function drawingArea(s: SheetData): Rect {
  const r = sheetRect(s), u = unitsPerMm(s);
  return { x: r.x + FRAME.left * u, y: r.y + FRAME.top * u,
           w: r.w - (FRAME.left + FRAME.right) * u, h: r.h - (FRAME.top + FRAME.bottom + TITLE_BLOCK.h) * u };
}

/** Il formato più piccolo in cui il disegno (riquadro in unità dello schema) entra nell'area utile. */
export function smallestFormat(box: Rect, orientation: Orientation = "landscape", scale = 1): SheetFormat {
  for (const f of SHEET_FORMATS) {
    const a = drawingArea({ format: f, orientation, scale });
    if (box.w <= a.w && box.h <= a.h) return f;
  }
  return "A0";
}

/** Origine che centra il disegno nell'area utile del foglio. */
export function centeredOrigin(s: SheetData, box: Rect): [number, number] {
  const a = drawingArea({ ...s, origin: [0, 0] });
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  // griglia di 20 unità, come i componenti
  const snap = (v: number) => Math.round(v / 20) * 20;
  return [snap(cx - (a.x + a.w / 2)), snap(cy - (a.y + a.h / 2))];
}

/** Legge e controlla la chiave `sheet` di un file; null se manca o non è valida. */
export function parseSheet(raw: unknown): SheetData | null {
  if (!raw || typeof raw !== "object") return null;
  const d = raw as Record<string, unknown>;
  if (!SHEET_FORMATS.includes(d.format as SheetFormat)) return null;
  const s: SheetData = { format: d.format as SheetFormat };
  if (d.orientation === "portrait" || d.orientation === "landscape") s.orientation = d.orientation;
  if (Array.isArray(d.origin) && d.origin.length === 2 && d.origin.every((v) => typeof v === "number" && isFinite(v))) {
    s.origin = [d.origin[0] as number, d.origin[1] as number];
  }
  for (const k of ["author", "number", "revision"] as const) if (typeof d[k] === "string") s[k] = d[k] as string;
  if (d.bom === true) s.bom = true;
  // la scala 1 non si scrive: un file senza `scale` resta identico a quello delle versioni precedenti
  if (typeof d.scale === "number" && d.scale !== 1 && sheetScale({ scale: d.scale }) === d.scale) s.scale = d.scale;
  return s;
}

/** Legge una scala scritta dall'utente in percentuale («50», «50 %», «12,5 %») o come rapporto («1:2», «2:1»). null se non valida. */
export function parseSheetScale(text: string): number | null {
  const t = text.trim().replace(",", ".").replace(/\s+/g, "");
  const ratio = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(t);
  const pct = /^(\d+(?:\.\d+)?)%?$/.exec(t);
  const k = ratio ? Number(ratio[1]) / Number(ratio[2]) : pct ? Number(pct[1]) / 100 : NaN;
  if (!isFinite(k) || k < SCALE_MIN || k > SCALE_MAX) return null;
  return Math.round(k * 1000) / 1000;
}

/** Scala da mostrare: «50 %». */
export const formatScale = (k: number) => `${String(Math.round(k * 1000) / 10).replace(".", ",")} %`;

/** Scala come rapporto, come nel cartiglio: «1:1», «1:2», «2:1», «1:1,5». */
export function scaleRatio(k: number): string {
  const n = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
  return k >= 1 ? `${n(k)}:1` : `1:${n(1 / k)}`;
}
