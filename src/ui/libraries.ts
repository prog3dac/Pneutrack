/**
 * Librerie nella cartella di lavoro: archivio dei simboli (editor dei simboli), blocchi e «Le mie valvole».
 *
 * L'app continua a leggerle e scriverle nella memoria del browser (in modo sincrono, come prima); qui si
 * tengono allineate con un file per libreria in `Librerie/`:
 *
 *   Librerie/simboli.json   formato `pneutrack/symbols` (lo stesso di «Esporta archivio…»)
 *   Librerie/blocchi.json   formato `pneutrack/blocks`, versione 1
 *   Librerie/valvole.json   formato `pneutrack/valves`, versione 1
 *
 * L'allineamento confronta per nome tre versioni: il browser, il file e l'ultima versione allineata (la
 * «base»). Un elemento cambiato o tolto da una parte sola prende quella modifica; cambiato da tutte e due,
 * vince il browser. Così le modifiche fatte senza cartella (permesso non dato, altro computer sulla stessa
 * cartella) non si perdono e un elemento tolto non ricompare.
 *
 * Un file cancellato a mano (dopo il primo allineamento) vuol dire libreria svuotata: gli elementi che
 * c'erano si tolgono anche dal browser e il file non si ricrea finché la libreria resta vuota. Restano solo
 * quelli aggiunti nel browser nel frattempo.
 */
import type { DirEntry } from "./workspace";

export const LIBRARIES_DIR = "Librerie";
export const LIBRARY_VERSION = 1;
const BASE_KEY = "pneutrack.workspace.libraries.v1";

export interface LibraryDef { key: string; file: string; format: string; field: string }
export const LIBRARIES: readonly LibraryDef[] = [
  { key: "pneutrack.symbols.v1", file: "simboli.json", format: "pneutrack/symbols", field: "symbols" },
  { key: "pneutrack.blocks.v1", file: "blocchi.json", format: "pneutrack/blocks", field: "blocks" },
  { key: "pneutrack.valves.v1", file: "valvole.json", format: "pneutrack/valves", field: "valves" },
];

type Item = { name: string } & Record<string, unknown>;
const isItem = (x: unknown): x is Item => !!x && typeof x === "object" && typeof (x as Item).name === "string";

/** Elementi di un elenco salvato nel browser (un array) o di un file della libreria. */
export function libraryItems(data: unknown, field: string): Item[] {
  const list = Array.isArray(data) ? data
    : data && typeof data === "object" && Array.isArray((data as Record<string, unknown>)[field]) ? (data as Record<string, unknown[]>)[field]!
    : [];
  return list.filter(isItem);
}

export function libraryFileText(def: LibraryDef, items: readonly Item[]): string {
  return JSON.stringify({ format: def.format, version: LIBRARY_VERSION, [def.field]: items }, null, 1) + "\n";
}

/**
 * Unione a tre vie per nome. `base` undefined = prima volta: vale l'unione, con il browser che vince sui
 * nomi uguali. Restituisce l'elenco nell'ordine del file, con in fondo i nuovi del browser.
 */
export function mergeLibrary(local: readonly Item[], remote: readonly Item[], base?: readonly Item[]): Item[] {
  const key = (s: string) => s.toLocaleLowerCase("it");
  const map = (l: readonly Item[]) => new Map(l.map((i) => [key(i.name), JSON.stringify(i)]));
  const L = map(local), R = map(remote), B = base ? map(base) : new Map<string, string>();
  const byName = new Map<string, Item>();
  for (const i of [...remote, ...local]) byName.set(key(i.name) + "\u0000" + JSON.stringify(i), i);
  const order = [...new Set([...remote, ...local].map((i) => key(i.name)))];
  const out: Item[] = [];
  for (const n of order) {
    const l = L.get(n), r = R.get(n), b = B.get(n);
    let pick: string | undefined;
    if (l === r) pick = l;
    else if (!base) pick = l ?? r;
    else if (l === b) pick = r; // cambiato (o tolto) solo nel file
    else if (r === b) pick = l; // cambiato (o tolto) solo nel browser
    else pick = l ?? r; // cambiato da tutte e due: vince il browser; tolto da una e cambiato dall'altra: resta
    if (pick !== undefined) out.push(byName.get(n + "\u0000" + pick)!);
  }
  return out;
}

export interface KV { getItem(k: string): string | null; setItem(k: string, v: string): void }

async function readFile(dir: DirEntry, name: string): Promise<{ text: string; lastModified: number } | null> {
  try {
    const f = await (await dir.getFileHandle(name)).getFile();
    return { text: await f.text(), lastModified: f.lastModified };
  } catch { return null; }
}
async function writeFile(dir: DirEntry, name: string, text: string) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text);
  await w.close();
}

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as Navigator & { locks?: LockManager } | undefined)?.locks;
  return locks ? locks.request("pneutrack-libraries", fn) as Promise<T> : fn();
}

/** Allinea le librerie del browser con la cartella; `changed(key)` quando cambia quella nel browser. */
export class LibrarySync {
  private seen = new Map<string, number>(); // ultima data dei file letti
  constructor(private root: DirEntry, private workspaceId: string, private kv: KV,
              private changed: (key: string) => void = () => {}, private readOnly = false) {}

  private bases(): Record<string, Record<string, string>> {
    try { return JSON.parse(this.kv.getItem(BASE_KEY) || "{}"); } catch { return {}; }
  }
  private setBase(def: LibraryDef, text: string) {
    const all = this.bases();
    (all[this.workspaceId] ??= {})[def.key] = text;
    try { this.kv.setItem(BASE_KEY, JSON.stringify(all)); } catch { /* si riallinea la prossima volta */ }
  }

  /** Un giro di allineamento; restituisce le librerie cambiate nel browser. */
  sync(): Promise<string[]> {
    return withLock(async () => {
      // la cartella Librerie si crea solo se c'è qualcosa da scrivere (cancellata a mano non torna vuota)
      const dir = await this.root.getDirectoryHandle(LIBRARIES_DIR).catch(() => null) ?? this.lazyDir();
      const out: string[] = [];
      for (const def of LIBRARIES) if (await this.syncOne(dir, def)) out.push(def.key);
      return out;
    });
  }

  /** Cartella Librerie creata al primo file da scrivere. */
  private lazyDir(): DirEntry {
    const root = this.root;
    let real: Promise<DirEntry> | null = null;
    const get = () => (real ??= root.getDirectoryHandle(LIBRARIES_DIR, { create: true }));
    return {
      kind: "directory", name: LIBRARIES_DIR,
      getDirectoryHandle: (n, o) => get().then((d) => d.getDirectoryHandle(n, o)),
      getFileHandle: (n, o) => o?.create || real ? get().then((d) => d.getFileHandle(n, o))
        : Promise.reject(new DOMException("not found", "NotFoundError")),
      removeEntry: (n) => get().then((d) => d.removeEntry(n)),
      values: async function* () { /* vuota */ },
    };
  }

  private async syncOne(dir: DirEntry, def: LibraryDef): Promise<boolean> {
    const localText = this.kv.getItem(def.key) ?? "[]";
    const baseText = this.bases()[this.workspaceId]?.[def.key];
    let lastModified = -1;
    try { lastModified = (await (await dir.getFileHandle(def.file)).getFile()).lastModified; } catch { /* non c'è */ }
    // niente di nuovo da nessuna parte: nessuna lettura
    if (baseText !== undefined && localText === baseText && this.seen.get(def.key) === lastModified) return false;

    const parse = (t: string) => { try { return libraryItems(JSON.parse(t), def.field); } catch { return null; } };
    const local = parse(localText) ?? [];
    const file = lastModified >= 0 ? await readFile(dir, def.file) : null;
    const remote = file ? parse(file.text) : []; // file assente: libreria vuota (cancellata, se c'era una base)
    if (remote === null) return false; // file rovinato: non si tocca
    if (file) {
      const v = (JSON.parse(file.text) as { version?: number }).version;
      if (typeof v === "number" && v > LIBRARY_VERSION) return false; // versione più nuova: non si tocca
    }
    const base = baseText !== undefined ? parse(baseText) ?? undefined : undefined;
    const merged = mergeLibrary(local, remote, base);
    const mergedText = JSON.stringify(merged);

    // senza file e con la libreria vuota non si crea niente: un file cancellato a mano resta cancellato
    if (!this.readOnly && (file ? JSON.stringify(remote) !== mergedText : merged.length > 0)) {
      await writeFile(dir, def.file, libraryFileText(def, merged));
    }
    this.seen.set(def.key, (await readFile(dir, def.file))?.lastModified ?? lastModified);
    let changed = false;
    if (JSON.stringify(local) !== mergedText) {
      try { this.kv.setItem(def.key, mergedText); changed = true; } catch { return false; } // memoria piena: si riprova
    }
    this.setBase(def, changed ? mergedText : localText); // invariato nel browser: la base è il testo così com'è
    if (changed) this.changed(def.key);
    return changed;
  }
}

/**
 * Tiene allineate le librerie mentre la pagina è aperta: subito, ogni pochi secondi, quando la finestra
 * torna in primo piano o va in secondo piano. Le pagine aggiornano le librerie con l'evento «storage».
 */
export function keepLibrariesInSync(sync: LibrarySync, everyMs = 3000): () => void {
  let busy = false;
  const run = () => {
    if (busy) return;
    busy = true;
    sync.sync().catch(() => { /* cartella non raggiungibile: restano nel browser, si riprova */ }).finally(() => { busy = false; });
  };
  run();
  const timer = setInterval(run, everyMs);
  const onVis = () => run();
  document.addEventListener("visibilitychange", onVis);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
}

/** Avvisa la pagina che una libreria è cambiata, come se l'avesse scritta un'altra scheda. */
export function announceLibrary(key: string) {
  try { dispatchEvent(new StorageEvent("storage", { key })); } catch { /* */ }
}
