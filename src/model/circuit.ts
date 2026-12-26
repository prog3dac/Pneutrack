/**
 * Lo schema pneumatico come grafo: componenti (nodi) e collegamenti tra porte
 * (archi). Le porte unite da collegamenti formano una rete, tutta alla stessa
 * pressione. Più linee sulla stessa porta equivalgono a un raccordo a T.
 *
 * Formato file: `pneutrack/circuit` versione 1.
 */
import type { ComponentData } from "./components";
import { normalizeAnnotations, type AnnotationData } from "./annotations";
import { normalizeBlocks, type BlockData } from "./blocks";
import { parseSheet, type SheetData } from "./sheet";
import type { SheetEntry } from "./sheets";
import type { TubeData } from "./tubes";

export const FORMAT = "pneutrack/circuit";

export interface ConnectionData {
  from: string;
  to: string;
  id?: string;
  /** dimensioni del tubo; senza, il collegamento è ideale */
  tube?: TubeData;
  /**
   * perdita d'aria della linea (raccordi che non tengono): diametro equivalente del foro verso l'atmosfera,
   * es. "0.3 mm". Senza, la linea è a tenuta. Vedi `parseLeak` in tubes.ts.
   */
  leak?: string;
  /** punti di piega della linea [x, y], usati solo dall'editor */
  points?: [number, number][];
  /**
   * la linea esce di lato dalla porta `from` / entra di lato nella porta `to`: il primo (ultimo) tratto è
   * perpendicolare alla direzione della porta invece che sulla sua retta. Relativo alla porta, quindi resta
   * giusto ruotando o specchiando il componente; senza, la linea prosegue il tratto del simbolo. Solo editor.
   */
  sideFrom?: true;
  sideTo?: true;
}

export interface Placement {
  x: number;
  y: number;
  /** rotazione in quarti di giro, senso orario */
  rot: number;
  /** simbolo specchiato (x → −x nel riferimento del simbolo, prima della rotazione) */
  mirror?: boolean;
  /** sigla e descrizione spostate a mano: scostamento dal centro del componente; senza, posizione automatica */
  label?: [number, number];
  /** foglio del progetto (id di `sheets`); senza, il primo foglio */
  sheet?: string;
}

export interface CircuitDoc {
  format: typeof FORMAT;
  version: 1;
  name: string;
  components: ComponentData[];
  connections: ConnectionData[];
  /** posizione grafica dei componenti, usata solo dall'editor */
  layout: Record<string, Placement>;
  /** foglio di disegno e cartiglio (facoltativo) */
  sheet?: SheetData;
  /** blocchi: gruppi di componenti con nome e descrizione (facoltativo) */
  blocks?: BlockData[];
  /** testi e forme disegnati sullo schema (facoltativo) */
  annotations?: AnnotationData[];
  /** fogli del progetto, in ordine (facoltativo: senza, un solo foglio); vedi `sheets.ts` */
  sheets?: SheetEntry[];
}

export const emptyCircuit = (name = "Nuovo schema"): CircuitDoc =>
  ({ format: FORMAT, version: 1, name, components: [], connections: [], layout: {} });

/**
 * Nome di file dal nome dello schema: tiene lettere (anche accentate), cifre, «+», «-» e «_», toglie i caratteri
 * vietati nei nomi di file e mette «_» al posto degli spazi. «Sequenza A+ B+ con relè» → «Sequenza_A+_B+_con_relè».
 */
export function fileBaseName(name: string | undefined): string {
  return (name ?? "").normalize("NFC").replace(/[^\p{L}\p{N}_+\- ]+/gu, " ").trim().replace(/\s+/g, "_") || "schema";
}

/** Estensione dei file di Pneutrack (contenuto JSON). Si leggono anche i vecchi `.pneu.json` e i `.json`. */
export const FILE_EXT = ".pneutrack";
export const FILE_MIME = "application/vnd.pneutrack+json";
/** Nome del file senza estensione: «Pressa.pneutrack», «Pressa.pneu.json», «Pressa.json» → «Pressa». */
export const stripFileExt = (name: string): string => name.replace(/\.pneu(track|\.json)$|\.json$/i, "");

export class CircuitError extends Error {
  override name = "CircuitError";
}

export type PortRef = [component: string, port: string];

export function parseRef(value: unknown): PortRef {
  if (typeof value !== "string") throw new CircuitError("riferimento porta non valido");
  const i = value.lastIndexOf(".");
  if (i <= 0 || i === value.length - 1) {
    throw new CircuitError(`riferimento porta non valido: '${value}' (atteso 'componente.porta')`);
  }
  return [value.slice(0, i), value.slice(i + 1)];
}
export const refStr = (r: PortRef): string => `${r[0]}.${r[1]}`;
export const refCmp = (a: PortRef, b: PortRef): number =>
  a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;

/**
 * Partizione delle porte in reti (union-find). Le porte scollegate formano reti
 * di un solo elemento. Ogni rete è ordinata, e le reti sono ordinate per prima porta.
 */
export function nets(ports: string[], connections: [string, string][]): string[][] {
  const parent = new Map(ports.map((p) => [p, p]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)!)!);
      x = parent.get(x)!;
    }
    return x;
  };
  for (const [a, b] of connections) {
    if (!parent.has(a) || !parent.has(b)) continue;
    const ra = find(a), rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  }
  const groups = new Map<string, string[]>();
  for (const k of parent.keys()) {
    const r = find(k);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(k);
  }
  const sortRefs = (refs: string[]) => refs.map(parseRef).sort(refCmp).map(refStr);
  return [...groups.values()].map(sortRefs).sort((a, b) => refCmp(parseRef(a[0]!), parseRef(b[0]!)));
}

function blocksOf(d: Partial<CircuitDoc>) {
  const ids = (d.components ?? []).map((c) => c?.id).filter((x): x is string => typeof x === "string");
  const blocks = normalizeBlocks(d.blocks, ids);
  return blocks.length ? { blocks } : {};
}

function annotationsOf(d: Partial<CircuitDoc>) {
  const annotations = normalizeAnnotations(d.annotations);
  return annotations.length ? { annotations } : {};
}

/** Controlla la forma generale di un file e lo normalizza. Lancia {@link CircuitError}. */
export function normalizeCircuit(data: unknown): CircuitDoc {
  if (!data || typeof data !== "object") throw new CircuitError("il file non contiene uno schema");
  const d = data as Partial<CircuitDoc> & { format?: string; version?: number };
  if ((d.format ?? FORMAT) !== FORMAT) throw new CircuitError(`formato non riconosciuto: '${d.format}'`);
  if ((d.version ?? 1) !== 1) throw new CircuitError(`versione non supportata: ${d.version}`);
  if (!Array.isArray(d.components)) throw new CircuitError("il file non contiene uno schema");
  return {
    format: FORMAT, version: 1,
    name: typeof d.name === "string" ? d.name : "",
    components: d.components,
    connections: Array.isArray(d.connections) ? d.connections : [],
    layout: d.layout && typeof d.layout === "object" ? d.layout : {},
    ...(parseSheet(d.sheet) ? { sheet: parseSheet(d.sheet)! } : {}),
    ...blocksOf(d),
    ...annotationsOf(d),
    ...(Array.isArray(d.sheets) && d.sheets.length ? { sheets: d.sheets } : {}),
  };
}

/**
 * Schema letto da un file importato: un progetto (`{circuit}`) o uno schema. Controlla tutto prima che l'editor
 * tocchi il disegno aperto e lancia {@link CircuitError} con un messaggio per l'utente. I dati tornano come
 * sono: chi li apre li normalizza.
 */
export function readCircuitFile(data: unknown): Partial<CircuitDoc> {
  if (!data || typeof data !== "object") throw new CircuitError("il file non contiene uno schema");
  const outer = data as { circuit?: { components?: unknown }; format?: unknown; version?: unknown };
  const isProject = !!outer.circuit?.components;
  if (isProject) checkVersion(outer.version);
  const c = (isProject ? outer.circuit : outer) as Partial<CircuitDoc> & { version?: unknown };
  if (c.format && c.format !== FORMAT) throw new CircuitError("formato non riconosciuto");
  checkVersion(c.version);
  if (!Array.isArray(c.components)) throw new CircuitError("il file non contiene uno schema");
  c.components.forEach((x: unknown, i) => {
    const o = x as { id?: unknown; type?: unknown } | null;
    if (!o || typeof o !== "object" || typeof o.id !== "string" || !o.id || typeof o.type !== "string") {
      throw new CircuitError(`il componente ${i + 1} non è valido`);
    }
  });
  if (c.connections != null && !Array.isArray(c.connections)) throw new CircuitError("l'elenco dei collegamenti non è valido");
  (c.connections ?? []).forEach((x: unknown, i) => {
    const o = x as { from?: unknown; to?: unknown } | null;
    if (!o || typeof o !== "object" || typeof o.from !== "string" || typeof o.to !== "string") {
      throw new CircuitError(`il collegamento ${i + 1} non è valido`);
    }
  });
  return c;
}

/** I file senza versione sono i primi: valgono come versione 1. */
export function checkVersion(version: unknown) {
  if (version == null || version === 1) return;
  throw new CircuitError(typeof version === "number" && version > 1
    ? "è stato salvato con una versione più nuova di Pneutrack: aggiorna l'app"
    : `versione non supportata: ${String(version)}`);
}
