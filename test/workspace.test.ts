// Cartella di lavoro: progetti come file .pneutrack, copia dal browser senza perdite.
import { describe, expect, it } from "vitest";
import type { Project, ProjectSummary, Store } from "../src/ui/storage";
import {
  copyToFolder, FolderStore, freeFileName, openWorkspaceInfo, parseProjectFile, PROJECT_FORMAT, projectFile,
  WORKSPACE_FILE, WorkspaceStore, type DirEntry, type FileEntry,
} from "../src/ui/workspace";
import { emptyCircuit, stripFileExt } from "../src/model/circuit";

// --- cartella in memoria con l'interfaccia della File System Access API --------------------------------

let clock = 1;
class MemFile implements FileEntry {
  kind = "file" as const;
  constructor(public name: string, public text = "", public lastModified = clock++) {}
  async getFile() { const t = this.text, m = this.lastModified; return { text: async () => t, lastModified: m }; }
  async createWritable() {
    let buf = "";
    return { write: async (d: string) => { buf += d; }, close: async () => { this.text = buf; this.lastModified = clock++; } };
  }
}
class MemDir implements DirEntry {
  kind = "directory" as const;
  items = new Map<string, MemFile | MemDir>();
  broken = false;
  constructor(public name: string) {}
  private check() { if (this.broken) throw new Error("disco scollegato"); }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    this.check();
    let d = this.items.get(name);
    if (!d && o?.create) this.items.set(name, d = new MemDir(name));
    if (!(d instanceof MemDir)) throw new DOMException("not found", "NotFoundError");
    return d;
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    this.check();
    let f = this.items.get(name);
    if (!f && o?.create) this.items.set(name, f = new MemFile(name));
    if (!(f instanceof MemFile)) throw new DOMException("not found", "NotFoundError");
    return f;
  }
  async removeEntry(name: string) { this.check(); this.items.delete(name); }
  async *values() { this.check(); yield* [...this.items.values()]; }
  dir(name: string) { return this.items.get(name) as MemDir; }
  files(name = "Schemi") { return [...(this.dir(name)?.items.keys() ?? [])].sort(); }
}

class MemStore implements Store {
  kind = "browser" as const;
  label = "browser";
  items = new Map<string, Project>();
  async list(): Promise<ProjectSummary[]> {
    return [...this.items.values()].map((p) => ({ id: p.id, name: p.name, createdAt: p.createdAt, updatedAt: p.updatedAt, components: p.circuit.components.length }));
  }
  async get(id: string) { const p = this.items.get(id); if (!p) throw new Error("non trovato"); return structuredClone(p); }
  async put(p: Project) { this.items.set(p.id, structuredClone(p)); return p; }
  async remove(id: string) { this.items.delete(id); }
}

const proj = (id: string, name: string, updatedAt = "2026-12-01T10:00:00.000Z", n = 0): Project => {
  const circuit = emptyCircuit(name);
  for (let i = 0; i < n; i++) circuit.components.push({ id: `V${i}`, type: "valve_3_2" } as never);
  return { id, name, createdAt: "2026-11-01T10:00:00.000Z", updatedAt, circuit };
};

async function folder(root = new MemDir("Pneutrack")) {
  return new FolderStore(root, await openWorkspaceInfo(root, "0.64.0"));
}

describe("cartella di lavoro", () => {
  it("crea il file della cartella con formato e versione, e lo rilegge uguale", async () => {
    const root = new MemDir("Lavoro");
    const a = await openWorkspaceInfo(root, "0.64.0");
    expect(a).toMatchObject({ format: "pneutrack/workspace", version: 1, app: "0.64.0" });
    expect(root.items.has(WORKSPACE_FILE)).toBe(true);
    expect(await openWorkspaceInfo(root)).toEqual(a);
  });

  it("rifiuta un file della cartella che non è di Pneutrack", async () => {
    const root = new MemDir("x");
    root.items.set(WORKSPACE_FILE, new MemFile(WORKSPACE_FILE, '{"format":"altro"}'));
    await expect(openWorkspaceInfo(root)).rejects.toThrow(/non è un file di Pneutrack/);
  });

  it("salva un progetto per file, con il nome dello schema, e lo rilegge identico", async () => {
    const root = new MemDir("Lavoro");
    const f = await folder(root);
    const p = proj("p1", "Sequenza A+ B+", undefined, 3);
    await f.put(p);
    expect(root.files()).toEqual(["Sequenza_A+_B+.pneutrack"]);
    const text = (root.dir("Schemi").items.get("Sequenza_A+_B+.pneutrack") as MemFile).text;
    expect(JSON.parse(text)).toMatchObject({ format: PROJECT_FORMAT, version: 1, id: "p1" });
    expect(await f.get("p1")).toEqual(p);
    expect(await f.list()).toEqual([{ id: "p1", name: "Sequenza A+ B+", createdAt: p.createdAt, updatedAt: p.updatedAt, components: 3 }]);
  });

  it("due progetti con lo stesso nome hanno file diversi (maiuscole a parte)", async () => {
    const root = new MemDir("L");
    const f = await folder(root);
    await f.put(proj("a", "Pressa"));
    await f.put(proj("b", "PRESSA"));
    expect(root.files()).toEqual(["PRESSA-2.pneutrack", "Pressa.pneutrack"]);
    expect(freeFileName("Pressa", ["pressa.pneutrack"], "Pressa-2.pneutrack")).toBe("Pressa-2.pneutrack");
  });

  it("rinominando il progetto il file cambia nome e quello vecchio sparisce", async () => {
    const root = new MemDir("L");
    const f = await folder(root);
    await f.put(proj("a", "Vecchio"));
    await f.put({ ...proj("a", "Nuovo"), updatedAt: "2026-12-02T00:00:00.000Z" });
    expect(root.files()).toEqual(["Nuovo.pneutrack"]);
    expect((await f.get("a")).name).toBe("Nuovo");
  });

  it("eliminare sposta il file in Schemi/Eliminati: non si perde", async () => {
    const root = new MemDir("L");
    const f = await folder(root);
    await f.put(proj("a", "Da togliere", undefined, 2));
    await f.remove("a");
    expect(await f.list()).toEqual([]);
    expect(root.dir("Schemi").files("Eliminati")).toEqual(["Da_togliere.pneutrack"]);
  });

  it("legge gli schemi esportati messi a mano nella cartella e ignora i file estranei", async () => {
    const root = new MemDir("L");
    const f = await folder(root);
    const schemi = await root.getDirectoryHandle("Schemi", { create: true });
    (schemi as MemDir).items.set("ciclo.pneu.json", new MemFile("ciclo.pneu.json", JSON.stringify(emptyCircuit("Ciclo"))));
    (schemi as MemDir).items.set("note.json", new MemFile("note.json", '{"ciao":1}'));
    (schemi as MemDir).items.set("rotto.json", new MemFile("rotto.json", "{"));
    const list = await f.list();
    expect(list.map((p) => [p.id, p.name])).toEqual([["file:ciclo.pneu.json", "Ciclo"]]);
    // salvato dall'app diventa un progetto in un file .pneutrack, con lo stesso id
    const p = await f.get("file:ciclo.pneu.json");
    await f.put({ ...p, updatedAt: "2026-12-05T00:00:00.000Z" });
    expect(root.files()).toEqual(["Ciclo.pneutrack", "note.json", "rotto.json"]);
    expect(JSON.parse(((schemi as MemDir).items.get("Ciclo.pneutrack") as MemFile).text).format).toBe(PROJECT_FORMAT);
    expect((await f.get("file:ciclo.pneu.json")).name).toBe("Ciclo");
  });

  it("il file di progetto si apre come prima con «Importa file…» (prende circuit)", () => {
    const p = proj("a", "X", undefined, 1);
    const data = JSON.parse(projectFile(p));
    expect(data.circuit.components).toHaveLength(1);
    expect(parseProjectFile(projectFile(p), "X.pneutrack", 0)).toEqual(p);
  });

  it("una cartella di una versione più nuova si apre in sola lettura", async () => {
    const root = new MemDir("L");
    root.items.set(WORKSPACE_FILE, new MemFile(WORKSPACE_FILE, JSON.stringify({ format: "pneutrack/workspace", version: 2, id: "w1", createdAt: "" })));
    const f = await folder(root);
    expect(f.readOnly).toBe(true);
    await expect(f.put(proj("a", "A"))).rejects.toThrow(/più nuova/);
  });
});

describe("estensione dei file", () => {
  it("toglie .pneutrack, i vecchi .pneu.json e .json", () => {
    expect(["A.pneutrack", "A.pneu.json", "A.JSON", "A.b"].map(stripFileExt)).toEqual(["A", "A", "A", "A.b"]);
  });
});

describe("copia dal browser alla cartella", () => {
  it("la prima volta copia tutti i progetti, verificati, e lascia le copie nel browser", async () => {
    const browser = new MemStore();
    await browser.put(proj("a", "Uno", undefined, 2));
    await browser.put(proj("b", "Due", undefined, 5));
    const f = await folder();
    const r = await copyToFolder(browser, f);
    expect(r.copied).toBe(2);
    expect(r.failed).toEqual([]);
    expect((await f.list()).map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(await f.get("b")).toEqual(await browser.get("b"));
    expect(browser.items.size).toBe(2);
  });

  it("non riporta un progetto eliminato nella cartella e non sovrascrive uno più recente", async () => {
    const browser = new MemStore();
    await browser.put(proj("a", "Uno"));
    await browser.put(proj("b", "Due"));
    const f = await folder();
    let r = await copyToFolder(browser, f);
    await f.remove("a");
    await f.put(proj("b", "Due", "2026-12-10T00:00:00.000Z", 4)); // cambiato nella cartella
    r = await copyToFolder(browser, f, r.synced);
    expect(r.copied).toBe(0);
    expect((await f.list()).map((p) => p.id)).toEqual(["b"]);
    expect((await f.get("b")).circuit.components).toHaveLength(4);
    // cambiato dopo nel browser: si copia
    await browser.put(proj("b", "Due", "2026-12-11T00:00:00.000Z", 1));
    r = await copyToFolder(browser, f, r.synced);
    expect(r.copied).toBe(1);
    expect((await f.get("b")).circuit.components).toHaveLength(1);
  });

  it("se la cartella non risponde salva nel browser e la ricopia al salvataggio dopo", async () => {
    const root = new MemDir("USB");
    const browser = new MemStore();
    let saved = {};
    const ws = new WorkspaceStore(await folder(root), browser, {}, (m) => { saved = m; });
    root.broken = true;
    await ws.put(proj("a", "Fuori", "2026-12-01T00:00:00.000Z", 1));
    expect(ws.warning).toMatch(/salvato nel browser/);
    expect(browser.items.has("a")).toBe(true);
    root.broken = false;
    await ws.put(proj("b", "Dentro", "2026-12-02T00:00:00.000Z"));
    expect(ws.warning).toBe("");
    expect((await ws.list()).map((p) => p.id).sort()).toEqual(["a", "b"]);
    expect(saved).toMatchObject({ a: "2026-12-01T00:00:00.000Z", b: "2026-12-02T00:00:00.000Z" });
  });
});
