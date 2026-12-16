// Simboli (.sbltrack) e componenti (.cmptrack) dell'editor dei simboli: regole di salvataggio, file, archivi e cartella.
import { describe, expect, it } from "vitest";
import { line, port, rect } from "../src/symbol-editor/model";
import {
  ARCHIVE_FORMAT, COMPONENT_LIBRARY_KEY, SYMBOL_LIBRARY_KEY, archiveFile, componentErrors, docSource, elementFile, elementFileName,
  elementFromFile, libraryFile, parseArchive, parseSymbol, readComponents, readLibrary, splitLegacyArchive, type SavedSymbol,
} from "../src/symbol-editor/library";
import { LibrarySync, type KV } from "../src/ui/libraries";
import { MemDir, MemFile } from "./helpers/memfs";

const withIds = <T extends { id: number }>(items: T[]) => items.map((it, i) => ({ ...it, id: i + 1 }));
/** componente: riquadro con le porte 1 e 2 sui nodi di 1M */
const comp = (name = "Valvola", v = 0): SavedSymbol => ({
  name, iso: "", saved: String(v),
  items: withIds([rect(-2, -2, 4, 4), line([[0, 2], [0, 3]]), port(0, 3, "1", "down"), port(0, -2, "2", "up")]),
});
/** simbolo: solo disegno, senza porte */
const sym = (name = "Corpo", v = 0): SavedSymbol => ({ name, iso: "", saved: String(v), items: withIds([rect(0, 0, 3, 2)]) });

class Mem implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  names(k: string) { return (JSON.parse(this.m.get(k) ?? "[]") as { name: string }[]).map((x) => x.name); }
}
const text = (root: MemDir, dir: string, f: string) => JSON.parse((root.dir(dir).items.get(f) as MemFile).text);

describe("simbolo o componente", () => {
  it("un componente ha bisogno di almeno una porta, completa e su un nodo di 1M", () => {
    expect(componentErrors(comp().items)).toEqual([]);
    expect(componentErrors(sym().items).join(" ")).toMatch(/Nessuna porta/);
    expect(componentErrors([rect(0, 0, 2, 2), port(0.5, 0, "1")]).join(" ")).toMatch(/non è su un nodo/);
    expect(componentErrors([rect(0, 0, 2, 2), port(0, 0, "1"), port(2, 0, "1")]).join(" ")).toMatch(/compare 2 volte/);
    expect(componentErrors([port(0, 0, "1")]).join(" ")).toMatch(/Manca il disegno/);
  });
  it("un simbolo si legge anche senza porte; come componente no", () => {
    expect(parseSymbol(sym(), "symbol")?.name).toBe("Corpo");
    expect(parseSymbol(sym(), "component")).toBeNull();
    expect(parseSymbol(comp(), "component")?.items.filter((i) => i.t === "port")).toHaveLength(2);
    expect(parseSymbol({ name: "Solo porte", items: [port(0, 0, "1")] }, "symbol")).toBeNull();
  });
});

describe("file e archivi", () => {
  it("file di un elemento: formato, tipo e versione", () => {
    const f = JSON.parse(elementFile(comp(), "component"));
    expect(f).toMatchObject({ format: "pneutrack/component", version: 1, component: { name: "Valvola" } });
    expect(elementFromFile(f)?.kind).toBe("component");
    expect(elementFromFile(JSON.parse(elementFile(sym(), "symbol")))).toMatchObject({ kind: "symbol", sym: { name: "Corpo" } });
    expect(elementFromFile({ ...f, version: 2 })).toBeNull(); // più nuovo: non si legge
    expect(elementFromFile({ format: "pneutrack/component", version: 1, component: sym() })).toBeNull(); // senza porte
  });
  it("archivio dell'editor: simboli e componenti nei loro elenchi", () => {
    const a = parseArchive(JSON.parse(archiveFile([comp("A")], [sym("S")])));
    expect(JSON.parse(archiveFile([], [])).format).toBe(ARCHIVE_FORMAT);
    expect(a.components.map((s) => s.name)).toEqual(["A"]);
    expect(a.symbols.map((s) => s.name)).toEqual(["S"]);
  });
  it("vecchio archivio, elenco e disegno salvato con «Salva JSON»: componente se le porte sono complete", () => {
    const a = parseArchive(JSON.parse(libraryFile([comp("A"), sym("S")])));
    expect([a.components.map((s) => s.name), a.symbols.map((s) => s.name)]).toEqual([["A"], ["S"]]);
    const d = parseArchive({ v: 2, name: "Disegno", items: comp().items, meta: { iso: "8.1", note: "" } });
    expect(d.components.map((s) => [s.name, s.iso])).toEqual([["Disegno", "8.1"]]);
    expect(parseArchive({ format: "pneutrack/symbol", version: 1, symbol: sym("Uno") }).symbols.map((s) => s.name)).toEqual(["Uno"]);
  });
  it("Apri… legge i file .sbltrack e .cmptrack e i vecchi JSON dell'editor", () => {
    const s = docSource(JSON.parse(elementFile({ ...comp("X"), iso: "8.5" }, "component")));
    expect(s.kind).toBe("component");
    expect(s.doc).toMatchObject({ name: "X", meta: { iso: "8.5" } });
    const old = { v: 2, name: "Vecchio", items: [] };
    expect(docSource(old).doc).toBe(old);
    expect(() => docSource({ format: "pneutrack/symbol", version: 3, symbol: sym() })).toThrow(/più nuova/);
  });
  it("nome del file: il nome dell'elemento senza caratteri vietati, unico (maiuscole a parte)", () => {
    expect(elementFileName("Valvola 5/2 \"NC\"", ".cmptrack", [])).toBe("Valvola 5_2 _NC_.cmptrack");
    expect(elementFileName("A", ".cmptrack", ["a.cmptrack"])).toBe("A-2.cmptrack");
    expect(elementFileName("con", ".sbltrack", [])).toBe("con_.sbltrack");
    expect(elementFileName("Fine.", ".sbltrack", [])).toBe("Fine.sbltrack");
    expect(elementFileName("A", ".cmptrack", ["A.cmptrack"], "A.cmptrack")).toBe("A.cmptrack");
  });
});

describe("vecchio archivio unico nel browser", () => {
  it("i disegni senza porte complete passano una volta sola tra i simboli; la palette mostra solo componenti", () => {
    const kv = new Mem();
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("A"), sym("S")]));
    expect(readComponents(kv).map((s) => s.name)).toEqual(["A"]);
    expect(splitLegacyArchive(kv)).toBe(1);
    expect(kv.names(COMPONENT_LIBRARY_KEY)).toEqual(["A"]);
    expect(readLibrary(kv, "symbol").map((s) => s.name)).toEqual(["S"]);
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("A"), sym("T")]));
    expect(splitLegacyArchive(kv)).toBe(0); // già fatto
  });
});

describe("un file per elemento nella cartella di lavoro", () => {
  it("componenti in Librerie/<nome>.cmptrack, simboli in Simboli/<nome>.sbltrack", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("Valvola 3/2")]));
    kv.setItem(SYMBOL_LIBRARY_KEY, JSON.stringify([sym("Corpo")]));
    await new LibrarySync(root, "w1", kv).sync();
    expect(root.files("Librerie")).toEqual(["Valvola 3_2.cmptrack"]);
    expect(root.files("Simboli")).toEqual(["Corpo.sbltrack"]);
    expect(text(root, "Librerie", "Valvola 3_2.cmptrack")).toMatchObject({ format: "pneutrack/component", component: { name: "Valvola 3/2" } });
  });

  it("niente file per le librerie vuote; nessuna cartella creata", async () => {
    const root = new MemDir("L");
    await new LibrarySync(root, "w1", new Mem()).sync();
    expect([...root.items.keys()]).toEqual([]);
  });

  it("un file messo nella cartella entra nel browser; uno cancellato a mano toglie l'elemento", async () => {
    const root = new MemDir("L"), kv = new Mem(), changed: string[] = [];
    kv.setItem(SYMBOL_LIBRARY_KEY, JSON.stringify([sym("A")]));
    const s = new LibrarySync(root, "w1", kv, (k) => changed.push(k));
    await s.sync();
    root.dir("Simboli").items.set("Nuovo.sbltrack", new MemFile("Nuovo.sbltrack", elementFile(sym("B"), "symbol")));
    expect(await s.sync()).toEqual([SYMBOL_LIBRARY_KEY]);
    expect(kv.names(SYMBOL_LIBRARY_KEY)).toEqual(["A", "B"]);
    await root.dir("Simboli").removeEntry("A.sbltrack");
    await s.sync();
    expect(kv.names(SYMBOL_LIBRARY_KEY)).toEqual(["B"]);
    expect(root.files("Simboli")).toEqual(["Nuovo.sbltrack"]);
    expect(changed).toEqual([SYMBOL_LIBRARY_KEY, SYMBOL_LIBRARY_KEY]);
  });

  it("un elemento tolto nell'app sposta il file in Eliminati; uno cambiato riscrive il suo file", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("A"), comp("B")]));
    const s = new LibrarySync(root, "w1", kv);
    await s.sync();
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("B", 7)]));
    await s.sync();
    expect(root.files("Librerie")).toEqual(["B.cmptrack", "Eliminati"]);
    expect(root.dir("Librerie").files("Eliminati")).toEqual(["A.cmptrack"]);
    expect(text(root, "Librerie", "B.cmptrack").component.saved).toBe("7");
  });

  it("senza modifiche non riscrive; le modifiche fatte senza cartella passano alla cartella", async () => {
    const root = new MemDir("L"), kv = new Mem();
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("A")]));
    const s = new LibrarySync(root, "w1", kv);
    await s.sync(); await s.sync();
    const f = root.dir("Librerie").items.get("A.cmptrack") as MemFile, t = f.lastModified;
    await s.sync();
    expect(f.lastModified).toBe(t);
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("A", 3), comp("C")])); // senza cartella
    await new LibrarySync(root, "w1", kv).sync();
    expect(root.files("Librerie")).toEqual(["A.cmptrack", "C.cmptrack"]);
    expect(text(root, "Librerie", "A.cmptrack").component.saved).toBe("3");
  });

  it("file rovinati, non validi o di una versione più nuova non si toccano", async () => {
    const root = new MemDir("L"), kv = new Mem();
    const lib = await root.getDirectoryHandle("Librerie", { create: true }) as MemDir;
    lib.items.set("Rotto.cmptrack", new MemFile("Rotto.cmptrack", "{rotto"));
    lib.items.set("Senza porte.cmptrack", new MemFile("Senza porte.cmptrack", JSON.stringify({ format: "pneutrack/component", version: 1, component: sym("SP") })));
    const newer = JSON.stringify({ format: "pneutrack/component", version: 2, component: { ...comp("Nuovo"), pneumatic: {} } });
    lib.items.set("Nuovo.cmptrack", new MemFile("Nuovo.cmptrack", newer));
    kv.setItem(COMPONENT_LIBRARY_KEY, JSON.stringify([comp("Nuovo", 1)]));
    await new LibrarySync(root, "w1", kv).sync();
    expect((lib.items.get("Rotto.cmptrack") as MemFile).text).toBe("{rotto");
    expect((lib.items.get("Nuovo.cmptrack") as MemFile).text).toBe(newer);
    expect(lib.files("Librerie") ?? []).toEqual([]);
    expect(kv.names(COMPONENT_LIBRARY_KEY)).toEqual(["Nuovo"]); // resta nel browser com'era
    expect(root.files("Librerie")).toEqual(["Nuovo.cmptrack", "Rotto.cmptrack", "Senza porte.cmptrack"]);
  });

  it("cartella in sola lettura: si legge, non si scrive", async () => {
    const root = new MemDir("L"), kv = new Mem();
    const lib = await root.getDirectoryHandle("Simboli", { create: true }) as MemDir;
    lib.items.set("B.sbltrack", new MemFile("B.sbltrack", elementFile(sym("B"), "symbol")));
    kv.setItem(SYMBOL_LIBRARY_KEY, JSON.stringify([sym("A")]));
    await new LibrarySync(root, "w1", kv, () => {}, true).sync();
    expect(kv.names(SYMBOL_LIBRARY_KEY)).toEqual(["B", "A"]);
    expect(root.files("Simboli")).toEqual(["B.sbltrack"]);
  });
});
