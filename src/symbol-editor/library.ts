/**
 * Simboli e componenti creati con l'editor dei simboli grafici.
 *
 * - **Simbolo** (`.sbltrack`, cartella `Simboli`): un disegno da riusare nell'editor, come base o pezzo di
 *   altri disegni. Si salva anche senza porte. Non va nella palette di Pneutrack.
 * - **Componente** (`.cmptrack`, cartella `Librerie`): un disegno con le porte complete (numero, tipo, lato)
 *   sui nodi di 1M. È quello che compare nella palette dello schema. In futuro avrà anche le caratteristiche
 *   pneumatiche per la simulazione; per ora il comportamento si sceglie nello schema («Si comporta come»).
 *
 * Tutti e due stanno nella memoria del browser (localStorage, la stessa per l'editor dei simboli e per l'editor
 * degli schemi) e, con la cartella di lavoro, un file per elemento (vedi `ui/libraries.ts`). Uno schema non
 * dipende dall'archivio: quando si inserisce un componente, lo schema ne tiene una copia (vedi `custom_symbol`).
 */
import { animIn, loadDoc, PORT_DIR_LABEL, PORT_KIND_LABEL, portErrors, type Item, type PortItem, type SymbolAnim } from "./model";

export type ElementKind = "symbol" | "component";

/** Componenti: la chiave è quella del vecchio archivio unico, così ciò che era nella palette ci resta. */
export const COMPONENT_LIBRARY_KEY = "pneutrack.symbols.v1";
/** Simboli dell'editor (non nella palette). */
export const SYMBOL_LIBRARY_KEY = "pneutrack.editor-symbols.v1";
export const LIBRARY_KEY: Record<ElementKind, string> = { symbol: SYMBOL_LIBRARY_KEY, component: COMPONENT_LIBRARY_KEY };
/** Una volta divisi i simboli senza porte complete dal vecchio archivio unico (vedi `splitLegacyArchive`). */
const SPLIT_KEY = "pneutrack.symbols.split.v1";

/** Formato del vecchio archivio unico (fino alla 0.66): si legge ancora. */
export const LIBRARY_FORMAT = "pneutrack/symbols";
/** Archivio esportato dall'editor: simboli e componenti insieme. */
export const ARCHIVE_FORMAT = "pneutrack/editor-archive";
export const ARCHIVE_VERSION = 1;

/** File di un elemento: `{format, version, symbol|component: {...}}`. */
export interface ElementFileDef { kind: ElementKind; ext: string; format: string; field: ElementKind; dir: string; label: string }
export const ELEMENT_VERSION = 1;
export const ELEMENT_FILES: Record<ElementKind, ElementFileDef> = {
  symbol: { kind: "symbol", ext: ".sbltrack", format: "pneutrack/symbol", field: "symbol", dir: "Simboli", label: "simbolo" },
  component: { kind: "component", ext: ".cmptrack", format: "pneutrack/component", field: "component", dir: "Librerie", label: "componente" },
};

export interface SavedSymbol {
  name: string;
  /** forme e porte, in M con l'origine nella croce dell'editor */
  items: Item[];
  /** riferimento ISO facoltativo */
  iso: string;
  /** data dell'ultimo salvataggio (ISO 8601) */
  saved: string;
  /** passo della valvola e corsa del pistone per le parti mobili (facoltativo) */
  anim?: SymbolAnim;
}

/**
 * Perché il disegno non si può salvare come componente (elenco vuoto: si può). Servono almeno una porta e porte
 * complete: numero ISO 5599 ammesso e usato una volta sola, tipo e lato da cui esce la linea, posizione su un nodo
 * della griglia di 1M.
 */
export function componentErrors(items: readonly Item[]): string[] {
  const ports = items.filter((i): i is PortItem => i.t === "port");
  const err: string[] = [];
  if (!items.some((i) => i.t !== "port")) err.push("Manca il disegno: un componente ha bisogno di forme oltre alle porte.");
  if (!ports.length) err.push("Nessuna porta: un componente ha bisogno di almeno una porta, sui nodi di 1M.");
  for (const p of ports) {
    if (!(p.kind in PORT_KIND_LABEL)) err.push(`La porta ${p.name} non ha il tipo (alimentazione, utilizzo, scarico o pilotaggio).`);
    if (!(p.dir in PORT_DIR_LABEL)) err.push(`La porta ${p.name} non ha il lato da cui esce la linea.`);
  }
  return [...portErrors(items), ...err];
}

/**
 * Un elemento letto da file o dalla memoria, o null se non è valido. Un componente deve avere le porte complete
 * (`componentErrors`); a un simbolo basta un nome e almeno una forma.
 */
export function parseSymbol(raw: unknown, kind: ElementKind = "component"): SavedSymbol | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { name?: unknown; items?: unknown; iso?: unknown; saved?: unknown; anim?: unknown };
  if (typeof r.name !== "string" || !r.name.trim() || !Array.isArray(r.items)) return null;
  try {
    const items = loadDoc({ items: r.items }).items;
    if (!items.length) return null;
    if (kind === "component" ? componentErrors(items).length : !items.some((i) => i.t !== "port")) return null;
    return {
      name: r.name.trim(), items,
      iso: typeof r.iso === "string" ? r.iso : "",
      saved: typeof r.saved === "string" ? r.saved : "",
      ...(animIn(r.anim) ? { anim: animIn(r.anim)! } : {}),
    };
  } catch { return null; }
}

const listOf = (data: unknown, field: string): unknown[] =>
  Array.isArray(data) ? data
    : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>)[field]) ? (data as Record<string, unknown[]>)[field]!
    : [data];

/** Elenco degli elementi validi in un JSON: il vecchio archivio, un elenco semplice o un solo elemento. */
export function parseLibrary(data: unknown, kind: ElementKind = "component"): SavedSymbol[] {
  return listOf(data, "symbols").map((s) => parseSymbol(s, kind)).filter((s): s is SavedSymbol => s !== null);
}

/** Un elemento senza indicazione di tipo (vecchi archivi): componente se le porte sono complete, altrimenti simbolo. */
export function classify(raw: unknown): { kind: ElementKind; sym: SavedSymbol } | null {
  const c = parseSymbol(raw, "component");
  if (c) return { kind: "component", sym: c };
  const s = parseSymbol(raw, "symbol");
  return s ? { kind: "symbol", sym: s } : null;
}

/**
 * Simboli e componenti in un file da importare:
 * - archivio dell'editor (`pneutrack/editor-archive`): ognuno nel suo elenco;
 * - file di un elemento (`.sbltrack`, `.cmptrack`): il suo tipo;
 * - vecchio archivio unico, elenco semplice, un simbolo o un disegno salvato con «Salva JSON»: componente se le
 *   porte sono complete, altrimenti simbolo.
 */
export function parseArchive(data: unknown): { symbols: SavedSymbol[]; components: SavedSymbol[] } {
  const out = { symbols: [] as SavedSymbol[], components: [] as SavedSymbol[] };
  const d = data as Record<string, unknown> | null;
  if (d && typeof d === "object" && !Array.isArray(d) && d.format === ARCHIVE_FORMAT) {
    out.symbols = parseLibrary({ symbols: listOf(d, "symbols").filter((x) => x !== d) }, "symbol");
    out.components = parseLibrary({ symbols: listOf(d, "components").filter((x) => x !== d) }, "component");
    return out;
  }
  const one = elementFromFile(data);
  if (one) { (one.kind === "symbol" ? out.symbols : out.components).push(one.sym); return out; }
  for (const raw of listOf(data, "symbols")) {
    const isDoc = !!raw && typeof raw === "object" && "meta" in raw && !("iso" in raw);
    const c = isDoc ? classify(docAsSymbol(raw)) : classify(raw);
    if (c) (c.kind === "symbol" ? out.symbols : out.components).push(c.sym);
  }
  return out;
}

/** Elemento di un file `.sbltrack` o `.cmptrack` (null se non lo è o se è di una versione più nuova). */
export function elementFromFile(data: unknown): { kind: ElementKind; sym: SavedSymbol } | null {
  if (!data || typeof data !== "object") return null;
  const d = data as Record<string, unknown>;
  for (const def of Object.values(ELEMENT_FILES)) {
    if (d.format !== def.format) continue;
    if (typeof d.version === "number" && d.version > ELEMENT_VERSION) return null;
    const sym = parseSymbol(d[def.field], def.kind);
    return sym ? { kind: def.kind, sym } : null;
  }
  return null;
}

/** Un disegno salvato dall'editor (`{name, items, meta, anim}`) nella forma di un elemento dell'archivio. */
function docAsSymbol(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = raw as { name?: unknown; items?: unknown; meta?: { iso?: unknown }; anim?: unknown };
  return { name: r.name, items: r.items, iso: r.meta?.iso, anim: r.anim, saved: "" };
}

/** Il disegno da aprire nell'editor: da un file di elemento, oppure il file così com'è (JSON dell'editor). */
export function docSource(data: unknown): { doc: unknown; kind?: ElementKind } {
  const d = data as Record<string, unknown> | null;
  for (const def of Object.values(ELEMENT_FILES)) {
    if (!d || typeof d !== "object" || d.format !== def.format) continue;
    if (typeof d.version === "number" && d.version > ELEMENT_VERSION) throw new Error("file di una versione più nuova di Pneutrack");
    const s = d[def.field] as Partial<SavedSymbol> | undefined;
    if (!s || typeof s !== "object") break;
    return { kind: def.kind, doc: { name: s.name, items: s.items, meta: { iso: typeof s.iso === "string" ? s.iso : "", note: "" }, anim: s.anim } };
  }
  return { doc: data };
}

export function readLibrary(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage, kind: ElementKind = "component"): SavedSymbol[] {
  try { return parseLibrary(JSON.parse(storage?.getItem(LIBRARY_KEY[kind]) || "[]"), kind); } catch { return []; }
}
/** I componenti: quelli della palette di Pneutrack. */
export const readComponents = (storage?: Pick<Storage, "getItem">): SavedSymbol[] => readLibrary(storage ?? globalThis.localStorage, "component");

export function writeLibrary(list: readonly SavedSymbol[], storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage, kind: ElementKind = "component"): boolean {
  try { storage?.setItem(LIBRARY_KEY[kind], JSON.stringify(list)); return true; } catch { return false; }
}

/**
 * Il vecchio archivio unico (fino alla 0.66) è diventato quello dei componenti: i disegni che lì non hanno le
 * porte complete passano una volta sola tra i simboli, così nella palette restano solo i componenti e niente si
 * perde. Restituisce quanti ne ha spostati.
 */
export function splitLegacyArchive(storage: Pick<Storage, "getItem" | "setItem"> | undefined = globalThis.localStorage): number {
  try {
    if (!storage || storage.getItem(SPLIT_KEY)) return 0;
    const raw = JSON.parse(storage.getItem(COMPONENT_LIBRARY_KEY) || "[]") as unknown;
    const all = Array.isArray(raw) ? raw : [];
    const keep: unknown[] = [], moved: SavedSymbol[] = [];
    for (const r of all) {
      if (parseSymbol(r, "component")) keep.push(r);
      else { const s = parseSymbol(r, "symbol"); if (s) moved.push(s); }
    }
    if (moved.length) {
      storage.setItem(SYMBOL_LIBRARY_KEY, JSON.stringify(mergeLibrary(readLibrary(storage, "symbol"), moved).list));
      storage.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify(keep));
    }
    storage.setItem(SPLIT_KEY, "1");
    return moved.length;
  } catch { return 0; }
}

/** Aggiunge o sostituisce (stesso nome, maiuscole a parte) un elemento; l'elenco resta in ordine alfabetico. */
export function upsertSymbol(list: readonly SavedSymbol[], sym: SavedSymbol): { list: SavedSymbol[]; replaced: boolean } {
  const key = sym.name.toLocaleLowerCase("it");
  const replaced = list.some((s) => s.name.toLocaleLowerCase("it") === key);
  const next = list.filter((s) => s.name.toLocaleLowerCase("it") !== key).concat(sym);
  next.sort((a, b) => a.name.localeCompare(b.name, "it"));
  return { list: next, replaced };
}

/** Unisce un archivio importato: gli elementi con lo stesso nome vengono sostituiti da quelli importati. */
export function mergeLibrary(list: readonly SavedSymbol[], incoming: readonly SavedSymbol[]): { list: SavedSymbol[]; added: number; replaced: number } {
  let out = [...list], added = 0, replaced = 0;
  for (const s of incoming) {
    const r = upsertSymbol(out, s);
    out = r.list;
    if (r.replaced) replaced++; else added++;
  }
  return { list: out, added, replaced };
}

/** Contenuto del file dell'archivio esportato: simboli e componenti. */
export const archiveFile = (components: readonly SavedSymbol[], symbols: readonly SavedSymbol[]): string =>
  JSON.stringify({ format: ARCHIVE_FORMAT, version: ARCHIVE_VERSION, components, symbols }, null, 1);
/** Vecchio formato dell'archivio unico (si legge ancora). */
export const libraryFile = (list: readonly SavedSymbol[]): string =>
  JSON.stringify({ format: LIBRARY_FORMAT, version: 1, symbols: list }, null, 1);

/** Contenuto del file di un elemento (`.sbltrack` o `.cmptrack`). */
export const elementFile = (sym: SavedSymbol, kind: ElementKind): string => {
  const def = ELEMENT_FILES[kind];
  return JSON.stringify({ format: def.format, version: ELEMENT_VERSION, [def.field]: sym }, null, 1) + "\n";
};

const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i;
/**
 * Nome del file di un elemento: il nome com'è, senza i caratteri vietati su Windows, macOS e Linux, poi
 * «Nome-2», «Nome-3»… se è già preso (maiuscole a parte). `keep`: il file che l'elemento ha già, se il nome torna.
 */
export function elementFileName(name: string, ext: string, taken: Iterable<string>, keep?: string): string {
  let stem = name.normalize("NFC").replace(/[<>:"/\\|?*\u0000-\u001f]+/g, "_").replace(/[. ]+$/g, "").trim().slice(0, 120);
  if (!stem) stem = "elemento";
  if (RESERVED.test(stem)) stem += "_";
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (keep) {
    const esc = stem.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`^${esc}(-\\d+)?${ext.replace(".", "\\.")}$`, "i").test(keep)) return keep;
  }
  for (let i = 1; ; i++) {
    const n = `${stem}${i === 1 ? "" : `-${i}`}${ext}`;
    if (!used.has(n.toLowerCase())) return n;
  }
}

/** Copia del componente da mettere nello schema (ComponentData.symbol). */
export const componentSymbol = (s: SavedSymbol): { name: string; items: Item[]; anim?: SymbolAnim } =>
  ({ name: s.name, items: structuredClone(s.items), ...(s.anim ? { anim: { ...s.anim } } : {}) });
