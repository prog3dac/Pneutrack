/**
 * Appunti dell'editor dei simboli: si copiano forme da un simbolo e si incollano in un altro.
 * La copia resta nella memoria del browser (sopravvive all'apertura di un altro simbolo, al ricaricamento
 * della pagina e vale tra le schede) e passa anche dagli appunti del sistema come testo JSON.
 * Le forme restano in M con le loro coordinate: incollate in un altro simbolo vanno nello stesso punto.
 */
import { type Item, type PortItem, loadDoc, portKindOf, regroup, translate } from "./model";

export const SYMBOL_CLIP_KEY = "pneutrack.symbol-clipboard.v1";
export const SYMBOL_CLIP_FORMAT = "pneutrack/symbol-clipboard";

export interface SymbolClip {
  format: typeof SYMBOL_CLIP_FORMAT;
  v: 1;
  /** nome del simbolo da cui vengono le forme (solo per i messaggi) */
  from: string;
  items: Item[];
}

/** ordine in cui si danno i numeri alle porte incollate che nel simbolo ci sono già */
export const PORT_ORDER = ["1", "2", "4", "3", "5", "14", "12", "10", "A", "B", "21", "22", "23", "24", "81", "82", "84", "L"];

/** appunti con una copia staccata delle forme (null se non c'è niente da copiare) */
export function makeSymbolClip(items: readonly Item[], from = ""): SymbolClip | null {
  if (!items.length) return null;
  return { format: SYMBOL_CLIP_FORMAT, v: 1, from, items: structuredClone(items as Item[]) };
}

/** legge gli appunti da testo; le forme passano dagli stessi controlli dei file salvati */
export function parseSymbolClip(text: string | null | undefined): SymbolClip | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as { format?: unknown; items?: unknown; from?: unknown };
    if (raw?.format !== SYMBOL_CLIP_FORMAT || !Array.isArray(raw.items)) return null;
    const items = loadDoc({ items: raw.items }).items;
    if (!items.length) return null;
    return { format: SYMBOL_CLIP_FORMAT, v: 1, from: typeof raw.from === "string" ? raw.from : "", items };
  } catch { return null; }
}

const same = (a: Item, b: Item): boolean => {
  const { id: _a, g: _ga, u: _ua, ...ra } = a, { id: _b, g: _gb, u: _ub, ...rb } = b;
  return JSON.stringify(ra) === JSON.stringify(rb);
};

/**
 * Forme da aggiungere al disegno per un incolla.
 * - Le forme vanno nello stesso punto da cui sono state copiate; se lì c'è già la stessa copia (incolla nello
 *   stesso simbolo, o più volte) si scalano di 1M in basso a destra per ogni copia già presente: con passi di 1M
 *   le porte restano sui nodi della griglia.
 * - Gli elementi unici e le unioni restano tali, con numeri nuovi distinti da quelli del disegno.
 * - Una porta con un numero già usato nel disegno prende il primo numero libero (ISO 5599: ogni numero una volta sola).
 */
export function pasteItems(clip: SymbolClip, existing: readonly Item[]): { items: Item[]; dx: number; renamed: [string, string][] } {
  let dx = 0;
  const present = (d: number) => clip.items.every((c) => { const t = translate(c, d, d); return existing.some((e) => same(e, t)); });
  while (present(dx) && dx < 1000) dx++;
  const moved = clip.items.map((i) => translate(structuredClone(i), dx, dx));
  const before = new Set(existing.filter((i): i is PortItem => i.t === "port").map((i) => i.name));
  // si tengono i numeri delle porte copiate che non sono già nel disegno; si rinumerano solo le altre
  const used = new Set([...before, ...moved.filter((i): i is PortItem => i.t === "port").map((i) => i.name)]);
  const kept = new Set<string>();
  const renamed: [string, string][] = [];
  const items = regroup(moved, existing).map((i) => {
    if (i.t !== "port") return i;
    if (!before.has(i.name) && !kept.has(i.name)) { kept.add(i.name); return i; }
    const name = PORT_ORDER.find((n) => !used.has(n));
    if (!name) return i; // tutti i numeri usati: resta doppia, i controlli lo segnalano
    used.add(name);
    renamed.push([i.name, name]);
    return { ...i, name, kind: portKindOf(name) } as PortItem;
  });
  return { items, dx, renamed };
}

/** appunti salvati nel browser (null se mancano o non sono validi) */
export function storedSymbolClip(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SymbolClip | null {
  try { return parseSymbolClip(storage?.getItem(SYMBOL_CLIP_KEY)); } catch { return null; }
}
/** salva gli appunti nel browser; restituisce il testo (anche per gli appunti del sistema) */
export function storeSymbolClip(clip: SymbolClip, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): string {
  const text = JSON.stringify(clip);
  try { storage?.setItem(SYMBOL_CLIP_KEY, text); } catch { /* memoria piena: restano gli appunti del sistema */ }
  return text;
}
