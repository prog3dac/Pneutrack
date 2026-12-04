// Simboli personalizzati: archivio dell'editor dei simboli e componente `custom_symbol` nello schema.
import { describe, expect, it } from "vitest";
import { buildComponent, type ComponentData } from "../src/model/components";
import { normalizeCircuit } from "../src/model/circuit";
import { analyze } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { geometry } from "../src/ui/symbols";
import { line, port, rect, text } from "../src/symbol-editor/model";
import {
  SYMBOL_LIBRARY_KEY, componentSymbol, libraryFile, mergeLibrary, parseLibrary, readLibrary, upsertSymbol, writeLibrary, type SavedSymbol,
} from "../src/symbol-editor/library";

const withIds = <T extends { id: number }>(items: T[]) => items.map((it, i) => ({ ...it, id: i + 1 }));
/** valvola disegnata a mano: riquadro 4M × 4M con le porte 1 (sotto) e 2 (sopra) */
const valve = (name = "Valvola mia"): SavedSymbol => ({
  name, iso: "", saved: "",
  items: withIds([rect(-2, -2, 4, 4), line([[0, 2], [0, 3]]), line([[0, -2], [0, -3]]), port(0, 3, "1", "down"), port(0, -3, "2", "up"), text(2.5, 0, "X")]),
});
const custom = (id = "X1", sym = valve()): ComponentData => ({ id, type: "custom_symbol", symbol: componentSymbol(sym) });
const source: ComponentData = { id: "P1", type: "pressure_source", params: { pressure: "6 bar" } };

class MemoryStorage {
  data = new Map<string, string>();
  getItem(k: string) { return this.data.get(k) ?? null; }
  setItem(k: string, v: string) { this.data.set(k, v); }
}

describe("archivio dei simboli", () => {
  it("salva, sostituisce per nome e rilegge", () => {
    const st = new MemoryStorage();
    let list = upsertSymbol([], valve("B")).list;
    list = upsertSymbol(list, valve("a")).list;
    const r = upsertSymbol(list, valve("A"));
    expect(r.replaced).toBe(true);
    expect(r.list.map((s) => s.name)).toEqual(["A", "B"]);
    expect(writeLibrary(r.list, st)).toBe(true);
    expect(st.data.has(SYMBOL_LIBRARY_KEY)).toBe(true);
    expect(readLibrary(st)).toEqual(r.list);
  });
  it("esporta e importa l'archivio come file, scartando i simboli non validi", () => {
    const file = JSON.parse(libraryFile([valve("A")]));
    expect(file).toMatchObject({ format: "pneutrack/symbols", version: 1 });
    const bad = { name: "Doppia", items: [port(0, 0, "1"), port(1, 0, "1")] };
    const incoming = parseLibrary({ ...file, symbols: [...file.symbols, bad, { items: [] }] });
    expect(incoming.map((s) => s.name)).toEqual(["A"]);
    const m = mergeLibrary([valve("A"), valve("C")], [...incoming, valve("B")]);
    expect([m.added, m.replaced]).toEqual([1, 1]);
    expect(m.list.map((s) => s.name)).toEqual(["A", "B", "C"]);
  });
  it("memoria illeggibile: archivio vuoto", () => {
    const st = new MemoryStorage();
    st.setItem(SYMBOL_LIBRARY_KEY, "{non json");
    expect(readLibrary(st)).toEqual([]);
  });
});

describe("simbolo personalizzato nello schema", () => {
  it("le porte del componente sono quelle del disegno, tutte libere di restare scollegate", () => {
    const c = buildComponent(custom());
    expect(c.ports).toEqual([
      { name: "1", kind: "supply", mayBeOpen: true },
      { name: "2", kind: "work", mayBeOpen: true },
    ]);
    expect(c.symbol!.name).toBe("Valvola mia");
  });
  it("senza disegno o con porte doppie non si costruisce", () => {
    expect(() => buildComponent({ id: "X1", type: "custom_symbol" })).toThrow(/manca il disegno/);
    expect(() => buildComponent({ id: "X1", type: "custom_symbol", symbol: { items: [port(0, 0, "1"), port(1, 0, "1")] } }))
      .toThrow(/compare 2 volte/);
  });
  it("geometria: 10 unità per M, porte sulla griglia dello schema, riquadro centrato sull'origine", () => {
    const g = geometry(custom());
    expect(g.ports["1"]).toEqual({ x: 0, y: 30, dir: [0, 1] });
    expect(g.ports["2"]).toEqual({ x: 0, y: -30, dir: [0, -1] });
    expect(g.w).toBeGreaterThanOrEqual(40);
    expect(g.h).toBe(60);
    expect(g.svg).toContain('<rect x="-20" y="-20" width="40" height="40"/>');
    expect(g.svg).toContain(">X</text>");
    expect(g.svg).not.toContain("port");
  });
  it("con una linea collegata la simulazione non parte e l'errore nomina il simbolo", () => {
    const doc = { components: [source, custom()], connections: [{ from: "P1.1", to: "X1.1" }] };
    const a = analyze(doc);
    const e = a.issues.find((i) => i.code === "NOT_SIMULATED");
    expect(e?.severity).toBe("error");
    expect(e?.message).toMatch(/X1 \(«Valvola mia»\)/);
    const r = compileSim(doc);
    expect(r.ok).toBe(false);
  });
  it("senza linee è solo un disegno: lo schema si simula", () => {
    const plug: ComponentData = { id: "T1", type: "plug" };
    const doc = { components: [source, plug, custom()], connections: [{ from: "P1.1", to: "T1.1" }] };
    expect(analyze(doc).issues.filter((i) => i.severity === "error")).toEqual([]);
    const r = compileSim(doc);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.warnings).toEqual([]);
  });
  it("il file dello schema conserva il disegno, e gli schemi senza simboli si aprono come prima", () => {
    const data = { format: "pneutrack/circuit", version: 1, name: "s", components: [custom()], connections: [], layout: { X1: { x: 0, y: 0, rot: 1 } } };
    const back = normalizeCircuit(JSON.parse(JSON.stringify(data)));
    expect(buildComponent(back.components[0]!).symbol).toEqual(buildComponent(custom()).symbol);
    const old = normalizeCircuit({ format: "pneutrack/circuit", version: 1, name: "v", components: [source], connections: [], layout: {} });
    expect(old.components).toEqual([source]);
  });
});

describe("distinta componenti", () => {
  it("il simbolo personalizzato compare con il suo nome, una riga per simbolo", async () => {
    const { billOfMaterials } = await import("../src/model/bom");
    const rows = billOfMaterials({ components: [custom("X1"), custom("X2"), custom("X3", valve("Altra"))] });
    expect(rows.map((r) => [r.description, r.qty])).toEqual([["Valvola mia", 2], ["Altra", 1]]);
  });
});
