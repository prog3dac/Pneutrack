/**
 * Cartella di lavoro: i progetti diventano file .pneutrack in una cartella scelta dall'utente.
 *
 * Usa la File System Access API (Chrome ed Edge su computer, app installata o scheda). Il riferimento alla
 * cartella resta in IndexedDB; il permesso il browser lo può chiedere di nuovo all'avvio.
 *
 * Struttura della cartella:
 *   pneutrack-cartella.json      formato `pneutrack/workspace`, versione 1
 *   Schemi/<nome>.pneutrack           un progetto per file (JSON), formato `pneutrack/project` versione 1
 *   Schemi/Eliminati/            i progetti eliminati dall'app (nessun file si cancella davvero)
 *
 * Un file di progetto è `{format, version, id, name, createdAt, updatedAt, circuit}`: «Importa file…» delle
 * versioni precedenti lo apre già (prende `circuit`). Nella cartella si leggono anche gli schemi esportati
 * (`pneutrack/circuit`, anche i vecchi .pneu.json) messi lì a mano: al primo salvataggio diventano progetti
 * in un file .pneu.
 */
import { FILE_EXT, fileBaseName, stripFileExt, type CircuitDoc } from "../model/circuit";
import { checkBase, ConflictError, type Project, type ProjectSummary, type Store } from "./storage";

export const WORKSPACE_FILE = "pneutrack-cartella.json";
export const WORKSPACE_FORMAT = "pneutrack/workspace";
export const WORKSPACE_VERSION = 1;
export const PROJECTS_DIR = "Schemi";
export const TRASH_DIR = "Eliminati";
export const PROJECT_FORMAT = "pneutrack/project";
export const PROJECT_VERSION = 1;
/** id dei file messi a mano nella cartella, senza id proprio */
const FILE_ID = "file:";

// --- handle minimi (quelli del browser li soddisfano; nei test c'è una cartella in memoria) -------------

export interface Writable { write(data: string): Promise<void>; close(): Promise<void> }
export interface FileEntry {
  kind: "file";
  name: string;
  getFile(): Promise<{ text(): Promise<string>; lastModified: number }>;
  createWritable(): Promise<Writable>;
}
export interface DirEntry {
  kind: "directory";
  name: string;
  getDirectoryHandle(name: string, opts?: { create?: boolean }): Promise<DirEntry>;
  getFileHandle(name: string, opts?: { create?: boolean }): Promise<FileEntry>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<FileEntry | DirEntry>;
  queryPermission?(d: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(d: { mode: "readwrite" }): Promise<PermissionState>;
}

export interface WorkspaceInfo { format: string; version: number; id: string; createdAt: string; app?: string }

async function readText(dir: DirEntry, name: string): Promise<string | null> {
  try { return await (await (await dir.getFileHandle(name)).getFile()).text(); } catch { return null; }
}
async function writeText(dir: DirEntry, name: string, text: string) {
  const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
  await w.write(text); // Chrome scrive in un file temporaneo e lo sostituisce alla chiusura
  await w.close();
}

/** Un solo salvataggio alla volta tra finestre e schede (Web Locks, dove c'è). */
function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (globalThis.navigator as Navigator & { locks?: LockManager } | undefined)?.locks;
  return locks ? locks.request("pneutrack-workspace", fn) as Promise<T> : fn();
}

/** Legge il file della cartella, o lo crea in una cartella nuova (anche se contiene già altri file). */
export async function openWorkspaceInfo(root: DirEntry, app = ""): Promise<WorkspaceInfo> {
  const raw = await readText(root, WORKSPACE_FILE);
  if (raw != null) {
    let info: Partial<WorkspaceInfo>;
    try { info = JSON.parse(raw); } catch { throw new Error(`${WORKSPACE_FILE} non è leggibile`); }
    if (info.format !== WORKSPACE_FORMAT || typeof info.version !== "number" || !info.id) {
      throw new Error(`${WORKSPACE_FILE} non è un file di Pneutrack`);
    }
    return info as WorkspaceInfo;
  }
  const rnd = crypto.getRandomValues(new Uint8Array(6));
  const info: WorkspaceInfo = {
    format: WORKSPACE_FORMAT, version: WORKSPACE_VERSION,
    id: "w" + Date.now().toString(36) + Array.from(rnd, (b) => b.toString(16).padStart(2, "0")).join(""),
    createdAt: new Date().toISOString(), app,
  };
  await writeText(root, WORKSPACE_FILE, JSON.stringify(info, null, 2) + "\n");
  return info;
}

/** Testo del file di un progetto. */
export function projectFile(p: Project): string {
  return JSON.stringify({ format: PROJECT_FORMAT, version: PROJECT_VERSION, id: p.id, name: p.name,
                          createdAt: p.createdAt, updatedAt: p.updatedAt, circuit: p.circuit }, null, 2) + "\n";
}

/** Progetto letto da un file della cartella; null se il file non è un progetto né uno schema. */
export function parseProjectFile(text: string, fileName: string, lastModified: number): Project | null {
  let data: Record<string, unknown>;
  try { data = JSON.parse(text); } catch { return null; }
  if (!data || typeof data !== "object") return null;
  const modified = new Date(lastModified || 0).toISOString();
  const stem = stripFileExt(fileName);
  const circ = data.circuit as Partial<CircuitDoc> | undefined;
  if (circ && Array.isArray(circ.components)) { // progetto
    if (data.format === PROJECT_FORMAT && typeof data.version === "number" && data.version > PROJECT_VERSION) return null;
    return {
      id: typeof data.id === "string" && data.id ? data.id : FILE_ID + fileName,
      name: typeof data.name === "string" && data.name ? data.name : circ.name || stem,
      createdAt: typeof data.createdAt === "string" ? data.createdAt : modified,
      updatedAt: typeof data.updatedAt === "string" ? data.updatedAt : modified,
      circuit: circ as CircuitDoc,
    };
  }
  if (Array.isArray(data.components) && (!data.format || data.format === "pneutrack/circuit")) { // schema esportato
    const circuit = data as unknown as CircuitDoc;
    return { id: FILE_ID + fileName, name: circuit.name || stem, createdAt: modified, updatedAt: modified, circuit };
  }
  return null;
}

/** Nome di file libero per un progetto: «Nome.pneutrack», poi «Nome-2.pneutrack»… (maiuscole a parte, come su Windows). */
export function freeFileName(name: string, taken: Iterable<string>, keep?: string): string {
  const stem = fileBaseName(name).slice(0, 120);
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (keep) {
    const re = new RegExp(`^${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(-\\d+)?\\.pneutrack$`, "i");
    if (re.test(keep)) return keep; // stesso nome: il file resta quello
  }
  for (let i = 1; ; i++) {
    const n = `${stem}${i === 1 ? "" : `-${i}`}${FILE_EXT}`;
    if (!used.has(n.toLowerCase())) return n;
  }
}

interface Entry { file: string; project: Project }

export class FolderStore implements Store {
  kind = "folder" as const;
  label: string;
  readonly readOnly: boolean;
  private cache = new Map<string, { lastModified: number; project: Project | null }>();
  private entries: Entry[] = [];

  constructor(readonly root: DirEntry, readonly info: WorkspaceInfo) {
    this.readOnly = info.version > WORKSPACE_VERSION;
    this.label = `la cartella di lavoro «${root.name}» (un file .pneutrack per progetto in ${PROJECTS_DIR})` +
      (this.readOnly ? ": sola lettura, creata da una versione più nuova di Pneutrack" : "");
  }

  private dir(create = true) { return this.root.getDirectoryHandle(PROJECTS_DIR, { create }); }

  /** Legge i file della cartella Schemi (rilegge solo quelli cambiati). */
  private async scan(): Promise<Entry[]> {
    const dir = await this.dir(!this.readOnly).catch(() => null);
    const out: Entry[] = [];
    const seen = new Set<string>();
    if (dir) {
      for await (const h of dir.values()) {
        if (h.kind !== "file" || !/\.(pneutrack|json)$/i.test(h.name)) continue;
        seen.add(h.name);
        const f = await h.getFile();
        let c = this.cache.get(h.name);
        if (!c || c.lastModified !== f.lastModified) {
          c = { lastModified: f.lastModified, project: parseProjectFile(await f.text(), h.name, f.lastModified) };
          this.cache.set(h.name, c);
        }
        if (c.project) out.push({ file: h.name, project: c.project });
      }
    }
    for (const k of this.cache.keys()) if (!seen.has(k)) this.cache.delete(k);
    // due file con lo stesso id (copiato a mano): vale il più recente, l'altro diventa un progetto a sé
    out.sort((a, b) => b.project.updatedAt.localeCompare(a.project.updatedAt));
    const ids = new Set<string>();
    for (const e of out) {
      if (ids.has(e.project.id)) e.project = { ...e.project, id: FILE_ID + e.file };
      ids.add(e.project.id);
    }
    this.entries = out;
    return out;
  }

  async list(): Promise<ProjectSummary[]> {
    return (await this.scan()).map(({ project: p }) => ({
      id: p.id, name: p.name, createdAt: p.createdAt, updatedAt: p.updatedAt,
      components: p.circuit.components?.length ?? 0,
    }));
  }

  async get(id: string): Promise<Project> {
    const e = (await this.scan()).find((x) => x.project.id === id);
    if (!e) throw new Error("progetto non trovato nella cartella di lavoro");
    return structuredClone(e.project);
  }

  async put(project: Project, base?: string): Promise<Project> {
    if (this.readOnly) throw new Error("cartella creata da una versione più nuova di Pneutrack: aggiorna l'app");
    return withLock(async () => {
      const dir = await this.dir();
      const all = await this.scan();
      const stored = all.find((e) => e.project.id === project.id);
      checkBase(stored?.project, base);
      const old = stored?.file;
      const name = freeFileName(project.name, all.map((e) => e.file).filter((f) => f !== old), old);
      await writeText(dir, name, projectFile(project));
      if (old && old.toLowerCase() !== name.toLowerCase()) await dir.removeEntry(old); // rinominato
      return project;
    });
  }

  /** Elimina dall'elenco: il file passa in Schemi/Eliminati, non si cancella. */
  async remove(id: string): Promise<void> {
    if (this.readOnly) throw new Error("cartella in sola lettura");
    await withLock(async () => {
      const dir = await this.dir();
      const e = (await this.scan()).find((x) => x.project.id === id);
      if (!e) return;
      const text = await readText(dir, e.file);
      if (text == null) return;
      const trash = await dir.getDirectoryHandle(TRASH_DIR, { create: true });
      const taken: string[] = [];
      for await (const h of trash.values()) taken.push(h.name);
      await writeText(trash, freeFileName(e.project.name, taken), text);
      await dir.removeEntry(e.file);
    });
  }
}

// --- copia dal browser alla cartella ---------------------------------------------------------------

/** Per ogni progetto, la data dell'ultima versione già copiata nella cartella. */
export type SyncedMap = Record<string, string>;
export interface SyncResult { copied: number; failed: string[]; synced: SyncedMap }

const sameCircuit = (a: Project, b: Project) => JSON.stringify(a.circuit) === JSON.stringify(b.circuit);

/**
 * Copia nella cartella i progetti del browser nuovi o cambiati dall'ultima copia. Ogni copia si rilegge per
 * verificarla. Non cancella nulla: le copie nel browser restano. Un progetto già copiato e poi eliminato
 * nella cartella non torna; uno più recente nella cartella non si sovrascrive.
 */
export async function copyToFolder(from: Store, to: Store, done: SyncedMap = {}): Promise<SyncResult> {
  const synced = { ...done };
  const failed: string[] = [];
  let copied = 0;
  const there = new Map((await to.list()).map((p) => [p.id, p]));
  for (const s of await from.list()) {
    if (synced[s.id] && synced[s.id]! >= s.updatedAt) continue;
    const t = there.get(s.id);
    if (t && t.updatedAt >= s.updatedAt) { synced[s.id] = s.updatedAt; continue; }
    try {
      const p = await from.get(s.id);
      await to.put(p);
      if (!sameCircuit(p, await to.get(p.id))) throw new Error("verifica non riuscita");
      synced[s.id] = s.updatedAt;
      copied++;
    } catch {
      failed.push(s.name);
    }
  }
  return { copied, failed, synced };
}

/**
 * Archivio della cartella di lavoro con la memoria del browser come riserva: se la cartella non risponde
 * (permesso tolto, disco scollegato) il progetto si salva nel browser e torna nella cartella al primo
 * salvataggio riuscito.
 */
export class WorkspaceStore implements Store {
  kind = "folder" as const;
  warning = "";
  /** per i progetti salvati nel browser perché la cartella non rispondeva: la versione rimasta nella cartella */
  private readonly inFolder = new Map<string, string | undefined>();
  constructor(readonly folder: FolderStore, readonly browser: Store,
              private synced: SyncedMap, private saveSynced: (m: SyncedMap) => void) {}
  get label() { return this.folder.label; }
  get name() { return this.folder.root.name; }

  list() { return this.folder.list(); }
  async get(id: string) {
    try { return await this.folder.get(id); } catch (err) {
      try { return await this.browser.get(id); } catch { throw err; }
    }
  }
  async put(p: Project, base?: string) {
    const from = base !== undefined && this.inFolder.has(p.id) ? this.inFolder.get(p.id) : base;
    try {
      await this.folder.put(p, from);
    } catch (err) {
      if (this.folder.readOnly || err instanceof ConflictError) throw err;
      if (!this.inFolder.has(p.id)) this.inFolder.set(p.id, base);
      await this.browser.put(p);
      this.warning = `salvato nel browser: la cartella «${this.name}» non risponde (${(err as Error).message || "errore"})`;
      return p;
    }
    this.inFolder.delete(p.id);
    this.synced[p.id] = p.updatedAt;
    this.saveSynced(this.synced);
    if (this.warning) { this.warning = ""; await this.sync(); }
    return p;
  }
  remove(id: string) { return this.folder.remove(id); }

  /** Copia nella cartella quello che è nel browser e non c'è ancora. */
  async sync(): Promise<SyncResult> {
    const r = await copyToFolder(this.browser, this.folder, this.synced);
    this.synced = r.synced;
    this.saveSynced(r.synced);
    return r;
  }
}

// --- riferimento alla cartella (IndexedDB) e permesso --------------------------------------------------

const DB = "pneutrack";
const KV = "kv";
const HANDLE_KEY = "workspace";
const SYNCED_KEY = "pneutrack.workspace.synced.v1";

function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(KV);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(KV, mode);
      const req = fn(tx.objectStore(KV));
      tx.oncomplete = () => { open.result.close(); resolve(req.result as T); };
      tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}

/** La cartella si può usare: Chrome o Edge su computer, pagina sicura, non dentro claude.ai. */
export function workspaceSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window && isSecureContext &&
    !("claude" in window) && "indexedDB" in window;
}

export async function savedWorkspace(): Promise<DirEntry | null> {
  try { return (await idb<DirEntry | undefined>("readonly", (s) => s.get(HANDLE_KEY))) ?? null; } catch { return null; }
}
export async function forgetWorkspace() {
  await idb("readwrite", (s) => s.delete(HANDLE_KEY));
}

/** Chiede la cartella all'utente (serve un clic). null se annulla. */
export async function pickWorkspace(): Promise<DirEntry | null> {
  const pick = (window as unknown as { showDirectoryPicker(o: object): Promise<DirEntry> }).showDirectoryPicker;
  try {
    return await pick.call(window, { id: "pneutrack-cartella", mode: "readwrite", startIn: "documents" });
  } catch (err) {
    if ((err as DOMException)?.name === "AbortError") return null;
    throw new Error((err as Error)?.message || "cartella non disponibile");
  }
}

/** Stato del permesso; con ask=true lo chiede (serve un clic). */
export async function workspacePermission(h: DirEntry, ask = false): Promise<PermissionState> {
  const d = { mode: "readwrite" as const };
  let state = (await h.queryPermission?.(d)) ?? "granted";
  if (state !== "granted" && ask && h.requestPermission) state = await h.requestPermission(d);
  return state;
}

function readSyncedAll(): Record<string, SyncedMap> {
  try { return JSON.parse(localStorage.getItem(SYNCED_KEY) || "{}"); } catch { return {}; }
}

/**
 * Collega la cartella: file della cartella, copia dei progetti del browser (la prima volta tutti) e
 * riferimento salvato per i prossimi avvii.
 */
export async function connectWorkspace(h: DirEntry, browser: Store, app = ""): Promise<{ store: WorkspaceStore; result: SyncResult }> {
  const info = await openWorkspaceInfo(h, app);
  const folder = new FolderStore(h, info);
  const all = readSyncedAll();
  const store = new WorkspaceStore(folder, browser, all[info.id] ?? {}, (m) => {
    const now = readSyncedAll();
    now[info.id] = m;
    try { localStorage.setItem(SYNCED_KEY, JSON.stringify(now)); } catch { /* resta da copiare la prossima volta */ }
  });
  const result = folder.readOnly ? { copied: 0, failed: [], synced: {} } : await store.sync();
  await idb("readwrite", (s) => s.put(h, HANDLE_KEY)).catch(() => {});
  return { store, result };
}
