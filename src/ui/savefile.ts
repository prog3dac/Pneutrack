/**
 * Salvataggio dei file (esportazioni, simboli) nella cartella di lavoro.
 *
 * Con una cartella di lavoro scelta e Chrome/Edge, si apre la finestra «Salva con nome» del sistema già
 * nella cartella giusta (per esempio `Esportazioni` o `Simboli`), dove si può cambiare nome e posto.
 * Altrimenti il file si scarica come prima.
 */
import { savedWorkspace, workspaceSupported, type DirEntry } from "./workspace";

export const EXPORTS_DIR = "Esportazioni";
export const SYMBOLS_DIR = "Simboli";

export interface SaveFileOptions {
  /** nome proposto */
  name: string;
  data: Blob | string;
  /** tipo MIME e descrizione per la finestra del sistema */
  type: string;
  description?: string;
  /** sottocartella della cartella di lavoro da cui parte la finestra */
  folder?: string;
}

type Picker = (o: object) => Promise<{ createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> }>;
const picker = (): Picker | null =>
  typeof window !== "undefined" && "showSaveFilePicker" in window
    ? (o) => (window as unknown as { showSaveFilePicker: Picker }).showSaveFilePicker(o) : null;

/** Cartella da cui far partire la finestra: la sottocartella della cartella di lavoro, creata se manca. */
export async function startFolder(root: DirEntry | null, folder?: string): Promise<DirEntry | null> {
  if (!root) return null;
  if (!folder) return root;
  try { return await root.getDirectoryHandle(folder, { create: true }); } catch { return root; }
}

/** Estensione del nome («schema.pdf» → «.pdf»). */
const extOf = (name: string) => /\.[^.]+$/.exec(name)?.[0] ?? "";

/** «saved» se scritto o scaricato, «declined» se l'utente annulla, null se non c'è la cartella (scaricare). */
export async function saveToWorkspace(o: SaveFileOptions): Promise<"saved" | "declined" | null> {
  const pick = picker();
  if (!pick || !workspaceSupported()) return null;
  const root = await savedWorkspace();
  if (!root) return null;
  const blob = typeof o.data === "string" ? new Blob([o.data], { type: o.type }) : o.data;
  const ext = extOf(o.name);
  const opts = {
    suggestedName: o.name,
    types: ext ? [{ description: o.description ?? ext.slice(1).toUpperCase(), accept: { [o.type]: [ext] } }] : undefined,
  };
  let handle;
  try {
    const start = await startFolder(root, o.folder);
    try { handle = await pick({ ...opts, startIn: start, id: `pneutrack-${o.folder ?? "cartella"}` }); }
    catch (err) {
      if ((err as DOMException)?.name === "AbortError") return "declined";
      handle = await pick(opts); // cartella non accessibile: la finestra parte dal posto di sempre
    }
  } catch (err) {
    if ((err as DOMException)?.name === "AbortError") return "declined";
    return null;
  }
  const w = await handle.createWritable();
  await w.write(blob);
  await w.close();
  return "saved";
}

/** Scarica il file come link (senza cartella di lavoro o fuori da Chrome/Edge). */
export function download(name: string, data: Blob | string, type: string) {
  const blob = typeof data === "string" ? new Blob([data], { type }) : data;
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Salva nella cartella di lavoro se c'è, altrimenti scarica. */
export async function saveFile(o: SaveFileOptions): Promise<"saved" | "declined"> {
  const r = await saveToWorkspace(o);
  if (r) return r;
  download(o.name, o.data, o.type);
  return "saved";
}
