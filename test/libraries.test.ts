// Librerie (simboli, blocchi, valvole) nella cartella di lavoro: allineamento senza perdite.
import { describe, expect, it } from "vitest";
import { LibrarySync, mergeLibrary, type KV } from "../src/ui/libraries";
import { MemDir, MemFile } from "./helpers/memfs";

const SYM = "pneutrack.symbols.v1", BLK = "pneutrack.blocks.v1";
class Mem implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  list(k: string) { return JSON.parse(this.m.get(k) ?? "[]") as { name: string; v?: number }[]; }
}
const it_ = (name: string, v = 1) => ({ name, v });
const fileList = (root: MemDir, file: string, field: string) =>
  JSON.parse((root.dir("Librerie").items.get(file) as MemFile).text)[field] as { name: string; v?: number }[];

describe("unione a tre vie delle librerie", () => {
  it("la prima volta unisce, con il browser che vince sui nomi uguali", () => {
    expect(mergeLibrary([it_("A", 2), it_("B")], [it_("a", 1), it_("C")])).toEqual([it_("A", 2), it_("C"), it_("B")]);
  });
  it("una modifica o un'eliminazione da una parte sola passa all'altra", () => {
    const base = [it_("A"), it_("B"), it_("C")];
    const local = [it_("A", 2), it_("B"), it_("C")]; // A cambiato nel browser
    const remote = [it_("A"), it_("C", 3)]; // B tolto e C cambiato nella cartella
    expect(mergeLibrary(local, remote, base)).toEqual([it_("A", 2), it_("C", 3)]);
  });
  it("cambiato da tutte e due: vince il browser; tolto da una e cambiato dall'altra: resta", () => {
    expect(mergeLibrary([it_("A", 2)], [it_("A", 3)], [it_("A")])).toEqual([it_("A", 2)]);
    expect(mergeLibrary([], [it_("A", 3)], [it_("A")])).toEqual([it_("A", 3)]);
  });
});

describe("allineamento con la cartella", () => {
  it("copia le librerie del browser nei file, nel formato dell'esportazione", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(SYM, JSON.stringify([it_("Valvola")]));
    await new LibrarySync(root, "w1", kv).sync();
    expect(root.files("Librerie")).toEqual(["simboli.json"]); // le librerie vuote non creano file
    const sym = JSON.parse((root.dir("Librerie").items.get("simboli.json") as MemFile).text);
    expect(sym).toMatchObject({ format: "pneutrack/symbols", version: 1, symbols: [it_("Valvola")] });
  });

  it("legge le modifiche fatte nella cartella (altro computer) e lo segnala alla pagina", async () => {
    const root = new MemDir("L"), kv = new Mem(), changed: string[] = [];
    const s = new LibrarySync(root, "w1", kv, (k) => changed.push(k));
    kv.setItem(BLK, JSON.stringify([it_("Gruppo")]));
    await s.sync();
    const f = root.dir("Librerie").items.get("blocchi.json") as MemFile;
    f.text = JSON.stringify({ format: "pneutrack/blocks", version: 1, blocks: [it_("Gruppo"), it_("Nuovo")] });
    f.lastModified += 1000;
    expect(await s.sync()).toEqual([BLK]);
    expect(kv.list(BLK).map((b) => b.name)).toEqual(["Gruppo", "Nuovo"]);
    expect(changed).toEqual([BLK]);
  });

  it("le modifiche fatte senza cartella non si perdono e quelle tolte non tornano", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(SYM, JSON.stringify([it_("A"), it_("B")]));
    await new LibrarySync(root, "w1", kv).sync();
    kv.setItem(SYM, JSON.stringify([it_("A", 5), it_("C")])); // senza cartella: B tolto, A cambiato, C nuovo
    await new LibrarySync(root, "w1", kv).sync(); // nuovo avvio
    expect(fileList(root, "simboli.json", "symbols")).toEqual([it_("A", 5), it_("C")]);
  });

  it("un file cancellato a mano svuota la libreria e non si ricrea", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(SYM, JSON.stringify([it_("A"), it_("B")]));
    const s = new LibrarySync(root, "w1", kv);
    await s.sync();
    await root.dir("Librerie").removeEntry("simboli.json");
    expect(await s.sync()).toEqual([SYM]);
    expect(kv.list(SYM)).toEqual([]);
    await s.sync();
    expect(root.files("Librerie")).toEqual([]);
    // un simbolo nuovo dopo la cancellazione ricrea il file con quello solo
    kv.setItem(SYM, JSON.stringify([it_("C")]));
    await s.sync();
    expect(fileList(root, "simboli.json", "symbols")).toEqual([it_("C")]);
  });

  it("la cartella Librerie cancellata a mano non torna se non c'è niente da scrivere", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(BLK, JSON.stringify([it_("B")]));
    const s = new LibrarySync(root, "w1", kv);
    await s.sync();
    await root.removeEntry("Librerie");
    await s.sync();
    await s.sync();
    expect(root.items.has("Librerie")).toBe(false);
    expect(kv.list(BLK)).toEqual([]);
  });

  it("la prima volta, senza file, copia quello che c'è nel browser", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(BLK, JSON.stringify([it_("B")]));
    await new LibrarySync(root, "nuova", kv).sync();
    expect(fileList(root, "blocchi.json", "blocks")).toEqual([it_("B")]);
  });

  it("un file rovinato o di una versione più nuova non si tocca", async () => {
    const root = new MemDir("L"), kv = new Mem();
    await root.getDirectoryHandle("Librerie", { create: true });
    root.dir("Librerie").items.set("valvole.json", new MemFile("valvole.json", "{rotto"));
    root.dir("Librerie").items.set("blocchi.json", new MemFile("blocchi.json", JSON.stringify({ format: "pneutrack/blocks", version: 9, blocks: [] })));
    kv.setItem("pneutrack.valves.v1", JSON.stringify([it_("V")]));
    kv.setItem(BLK, JSON.stringify([it_("B")]));
    await new LibrarySync(root, "w1", kv).sync();
    expect((root.dir("Librerie").items.get("valvole.json") as MemFile).text).toBe("{rotto");
    expect(JSON.parse((root.dir("Librerie").items.get("blocchi.json") as MemFile).text).version).toBe(9);
    expect(kv.list(BLK)).toEqual([it_("B")]);
  });

  it("senza modifiche non riscrive i file", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(SYM, JSON.stringify([it_("A")]));
    const s = new LibrarySync(root, "w1", kv);
    await s.sync();
    const t = (root.dir("Librerie").items.get("simboli.json") as MemFile).lastModified;
    await s.sync();
    expect((root.dir("Librerie").items.get("simboli.json") as MemFile).lastModified).toBe(t);
  });
});
