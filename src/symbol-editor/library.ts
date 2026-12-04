/**
 * Archivio dei simboli creati con l'editor dei simboli grafici.
 *
 * Sta nella memoria del browser (localStorage, la stessa per l'editor dei simboli e per l'editor degli schemi)
 * e si esporta e importa come file JSON, per portarlo su un altro computer. Uno schema non dipende
 * dall'archivio: quando si inserisce un simbolo, il componente ne tiene una copia (vedi `custom_symbol`).
 */
import { animIn, loadDoc, portErrors, type Item, type SymbolAnim } from "./model";

export const SYMBOL_LIBRARY_KEY = "pneutrack.symbols.v1";
export const LIBRARY_FORMAT = "pneutrack/symbols";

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

/** Un simbolo letto da file o dalla memoria, o null se non è valido (niente nome, forme illeggibili, porte errate). */
export function parseSymbol(raw: unknown): SavedSymbol | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { name?: unknown; items?: unknown; iso?: unknown; saved?: unknown; anim?: unknown };
  if (typeof r.name !== "string" || !r.name.trim() || !Array.isArray(r.items)) return null;
  try {
    const items = loadDoc({ items: r.items }).items;
    if (!items.length || portErrors(items).length) return null;
    return {
      name: r.name.trim(), items,
      iso: typeof r.iso === "string" ? r.iso : "",
      saved: typeof r.saved === "string" ? r.saved : "",
      ...(animIn(r.anim) ? { anim: animIn(r.anim)! } : {}),
    };
  } catch { return null; }
}

/** Elenco dei simboli in un JSON: il file dell'archivio, un elenco semplice o un solo simbolo. */
export function parseLibrary(data: unknown): SavedSymbol[] {
  const list = Array.isArray(data) ? data
    : data && typeof data === "object" && Array.isArray((data as { symbols?: unknown }).symbols) ? (data as { symbols: unknown[] }).symbols
    : [data];
  return list.map(parseSymbol).filter((s): s is SavedSymbol => s !== null);
}

export function readLibrary(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SavedSymbol[] {
  try { return parseLibrary(JSON.parse(storage?.getItem(SYMBOL_LIBRARY_KEY) || "[]")); } catch { return []; }
}

export function writeLibrary(list: readonly SavedSymbol[], storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): boolean {
  try { storage?.setItem(SYMBOL_LIBRARY_KEY, JSON.stringify(list)); return true; } catch { return false; }
}

/** Aggiunge o sostituisce (stesso nome, maiuscole a parte) un simbolo; l'elenco resta in ordine alfabetico. */
export function upsertSymbol(list: readonly SavedSymbol[], sym: SavedSymbol): { list: SavedSymbol[]; replaced: boolean } {
  const key = sym.name.toLocaleLowerCase("it");
  const replaced = list.some((s) => s.name.toLocaleLowerCase("it") === key);
  const next = list.filter((s) => s.name.toLocaleLowerCase("it") !== key).concat(sym);
  next.sort((a, b) => a.name.localeCompare(b.name, "it"));
  return { list: next, replaced };
}

/** Unisce un archivio importato: i simboli con lo stesso nome vengono sostituiti da quelli importati. */
export function mergeLibrary(list: readonly SavedSymbol[], incoming: readonly SavedSymbol[]): { list: SavedSymbol[]; added: number; replaced: number } {
  let out = [...list], added = 0, replaced = 0;
  for (const s of incoming) {
    const r = upsertSymbol(out, s);
    out = r.list;
    if (r.replaced) replaced++; else added++;
  }
  return { list: out, added, replaced };
}

/** Contenuto del file dell'archivio. */
export const libraryFile = (list: readonly SavedSymbol[]): string =>
  JSON.stringify({ format: LIBRARY_FORMAT, version: 1, symbols: list }, null, 1);

/** Copia del simbolo da mettere nel componente dello schema (ComponentData.symbol). */
export const componentSymbol = (s: SavedSymbol): { name: string; items: Item[]; anim?: SymbolAnim } =>
  ({ name: s.name, items: structuredClone(s.items), ...(s.anim ? { anim: { ...s.anim } } : {}) });
