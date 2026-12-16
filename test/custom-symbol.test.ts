// Simboli personalizzati: archivio dell'editor dei simboli e componente `custom_symbol` nello schema.
import { describe, expect, it } from "vitest";
import { buildComponent, type ComponentData } from "../src/model/components";
import { normalizeCircuit } from "../src/model/circuit";
import { analyze } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { readFileSync } from "node:fs";
import { geometry, placedBox } from "../src/ui/symbols";
import { autoLabelSpot } from "../src/ui/labels";
import { line, port, rect, text } from "../src/symbol-editor/model";
import {
  COMPONENT_LIBRARY_KEY, componentSymbol, libraryFile, mergeLibrary, parseLibrary, readLibrary, upsertSymbol, writeLibrary, type SavedSymbol,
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
    expect(st.data.has(COMPONENT_LIBRARY_KEY)).toBe(true);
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
    st.setItem(COMPONENT_LIBRARY_KEY, "{non json");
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

describe("«si comporta come»: un componente del catalogo con il disegno personalizzato", () => {
  /** valvola 3/2 disegnata a mano: porte 1 (sotto a sinistra), 3 (sotto a destra), 2 (sopra) */
  const look32 = (): SavedSymbol => ({
    name: "3/2 mia", iso: "", saved: "",
    items: withIds([rect(-2, -2, 4, 4), line([[-1, 2], [-1, 3]]), line([[1, 2], [1, 3]]), line([[0, -2], [0, -3]]),
      port(-1, 3, "1", "down"), port(1, 3, "3", "down"), port(0, -3, "2", "up")]),
  });
  const valve32 = (extra: Partial<ComponentData> = {}): ComponentData => ({
    id: "V1", type: "directional_valve", function: "3/2", actuation_14: "manual", actuation_12: "spring",
    symbol: componentSymbol(look32()), ...extra,
  });

  it("si costruisce con le porte del componente del catalogo e tiene il disegno", () => {
    const c = buildComponent(valve32());
    expect(c.ports.map((p) => [p.name, p.kind])).toEqual(buildComponent({ ...valve32(), symbol: undefined }).ports.map((p) => [p.name, p.kind]));
    expect(c.symbol?.name).toBe("3/2 mia");
  });
  it("il disegno deve avere le stesse porte: altrimenti un errore chiaro", () => {
    expect(() => buildComponent(valve32({ function: "5/2" }))).toThrow(/ha le porte 1, 2, 3, ma valvola distributrice .* ha le porte 1, 2, 3, 4, 5/);
    expect(() => buildComponent({ id: "S1", type: "pushbutton", symbol: componentSymbol(look32()) })).toThrow(/solo per i componenti pneumatici/);
  });
  it("disegno personalizzato con le zone di comando: solo i lati che si azionano (non la molla)", () => {
    const g = geometry(valve32());
    expect(g.ports["1"]).toEqual({ x: -10, y: 30, dir: [0, 1] });
    expect(g.svg).toContain('<rect x="-20" y="-20" width="40" height="40"/>');
    expect(g.svg.match(/data-side="(\d+)"/g)).toEqual(['data-side="14"']);
    const active = geometry(valve32(), { active14: true }).svg;
    expect(active).toContain('class="active" data-side="14"');
    const bi = geometry(valve32({ actuation_12: "manual" })).svg;
    expect(bi.match(/data-side="(\d+)"/g)).toEqual(['data-side="14"', 'data-side="12"']);
  });
  it("in simulazione si comporta come il componente del catalogo", async () => {
    const { Simulator } = await import("../src/sim/simulator");
    const cyl: ComponentData = { id: "C1", type: "single_acting_cylinder", params: { bore: "20 mm", stroke: "50 mm" } };
    const run = (v: ComponentData) => {
      const r = compileSim({ components: [source, v, cyl], connections: [
        { from: "P1.1", to: "V1.1" }, { from: "V1.2", to: "C1.A" }] });
      if (!r.ok) throw new Error(r.errors.join("; "));
      const s = new Simulator(r.network);
      s.setCommand("V1", "14", true);
      s.advance(1);
      return s.cylinder("C1")!.fraction;
    };
    const custom = run(valve32()), standard = run({ ...valve32(), symbol: undefined });
    expect(custom).toBeGreaterThan(0.5);
    expect(custom).toBe(standard);
  });
});

describe("parti mobili: valvole e cilindri animati", () => {
  /** valvola 3/2 a due caselle 4M × 4M: la casella di destra (riposo) è sotto le porte */
  const animated32 = (): SavedSymbol => ({
    name: "3/2 animata", iso: "", saved: "", anim: { step: 4 },
    items: withIds([
      { ...rect(-6, -2, 4, 4), mv: "spool" as const }, { ...rect(-2, -2, 4, 4), mv: "spool" as const },
      line([[-1, 2], [-1, 3]]), line([[1, 2], [1, 3]]), line([[0, -2], [0, -3]]),
      port(-1, 3, "1", "down"), port(1, 3, "3", "down"), port(0, -3, "2", "up")]),
  });
  const v = (extra: Partial<ComponentData> = {}): ComponentData => ({
    id: "V1", type: "directional_valve", function: "3/2", actuation_14: "manual", actuation_12: "spring",
    symbol: componentSymbol(animated32()), ...extra,
  });
  const moves = (svg: string) => [...svg.matchAll(/translate\(([-\d.]+) ([-\d.]+)\)/g)].map((m) => [Number(m[1]), Number(m[2])]);

  it("l'archivio e il componente tengono il passo e la corsa", () => {
    const back = parseLibrary(JSON.parse(libraryFile([animated32()])));
    expect(back[0]!.anim).toEqual({ step: 4 });
    expect(back[0]!.items.filter((i) => i.mv === "spool")).toHaveLength(2);
    expect(buildComponent(v()).symbol!.anim).toEqual({ step: 4 });
  });
  it("valvola: a riposo come disegnata, con il 14 comandato le caselle scorrono di un passo verso destra", () => {
    expect(moves(geometry(v()).svg)).toEqual([]);
    expect(moves(geometry(v(), { position: "12" }).svg)).toEqual([]);
    expect(moves(geometry(v(), { position: "14" }).svg)).toEqual([[40, 0], [40, 0]]);
  });
  it("valvola a tre posizioni: riposo al centro, 12 comandato verso sinistra", () => {
    const three = v({ function: "3/3", actuation_14: "manual", actuation_12: "manual" });
    // la 3/3 ha le stesse porte della 3/2
    expect(moves(geometry(three, { position: "0" }).svg)).toEqual([]);
    expect(moves(geometry(three, { position: "12" }).svg)).toEqual([[-40, 0], [-40, 0]]);
    expect(moves(geometry(three, { position: "14" }).svg)).toEqual([[40, 0], [40, 0]]);
  });
  it("il riquadro comprende le caselle spostate", () => {
    expect(geometry(v()).w).toBeGreaterThanOrEqual(2 * 60); // caselle da −6M a +2M, spostate fino a +6M
  });
  it("cilindro: pistone e stelo seguono la corsa nel verso scelto, il riquadro comprende lo stelo fuori", () => {
    const sym: SavedSymbol = {
      name: "Cilindro mio", iso: "", saved: "", anim: { stroke: 4, dir: "right" },
      items: withIds([rect(-4, -1, 8, 2), { ...line([[-3, -1], [-3, 1]]), mv: "rod" as const }, { ...line([[-3, 0], [5, 0]]), mv: "rod" as const },
        line([[-3, 1], [-3, 2]]), port(-3, 2, "A", "down")]),
    };
    const c: ComponentData = { id: "C1", type: "single_acting_cylinder", params: { bore: "20 mm", stroke: "50 mm" }, symbol: componentSymbol(sym) };
    expect(buildComponent(c).ports.map((p) => p.name)).toEqual(["A"]);
    expect(moves(geometry(c, { stroke: 0.5 }).svg)).toEqual([[20, 0], [20, 0]]);
    expect(moves(geometry(c, { stroke: 0 }).svg)).toEqual([]);
    expect(geometry(c).w).toBe(2 * 90); // lo stelo arriva a 5M + 4M di corsa
  });
});

describe("contorno e zona cliccabile aderenti al disegno", () => {
  /** valvola 5/2 disegnata con l'origine sulla casella di destra (come capita nell'editor) */
  const offCenter = (): SavedSymbol => ({
    name: "5/2 decentrata", iso: "", saved: "", anim: { step: 4 },
    items: withIds([
      { ...rect(-4, -2, 4, 4), mv: "spool" as const }, { ...rect(0, -2, 4, 4), mv: "spool" as const },
      rect(-7, -1, 3, 2), rect(4, -1, 3, 2),
      line([[1, -2], [1, -3]]), line([[3, -2], [3, -3]]), line([[1, 2], [1, 3]]), line([[2, 2], [2, 3]]), line([[3, 2], [3, 3]]),
      port(1, -3, "4", "up"), port(3, -3, "2", "up"), port(1, 3, "5", "down"), port(2, 3, "1", "down"), port(3, 3, "3", "down"),
    ]),
  });
  const v52 = (): ComponentData => ({
    id: "X1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "solenoid",
    symbol: componentSymbol(offCenter()),
  });

  it("il riquadro del disegno segue il simbolo, non l'ingombro simmetrico di tutte le posizioni", () => {
    const g = geometry(v52());
    expect(g.box).toEqual([-70, -30, 70, 30]);
    // l'ingombro w × h resta quello di prima (allineamento e foglio non cambiano)
    expect(g.w).toBeGreaterThan(140);
  });
  it("le zone di comando coprono solo il disegno", () => {
    const svg = geometry(v52()).svg;
    expect(svg).toContain('data-side="14"><rect class="side-hit" x="-70" y="-30" width="70" height="60"/>');
    expect(svg).toContain('data-side="12"><rect class="side-hit" x="0" y="-30" width="70" height="60"/>');
  });
  it("in simulazione il riquadro segue le caselle spostate", () => {
    // caselle spostate di un passo (4M) verso destra: da 0 a 8M
    expect(geometry(v52(), { position: "14" }).box).toEqual([-70, -30, 80, 30]);
    const drawnOnly: ComponentData = { id: "X2", type: "custom_symbol", symbol: componentSymbol({
      name: "decentrato", iso: "", saved: "", items: withIds([rect(2, 1, 4, 2), port(4, 3, "1", "down")]) }) };
    expect(geometry(drawnOnly).box).toEqual([20, 10, 60, 30]);
  });
  it("riquadro ruotato e specchiato; i simboli del catalogo restano centrati", () => {
    const g = { w: 0, h: 0, ports: {}, svg: "", box: [20, 10, 60, 30] as [number, number, number, number] };
    expect(placedBox(g)).toEqual({ x0: 20, y0: 10, x1: 60, y1: 30 });
    expect(placedBox(g, 0, true)).toEqual({ x0: -60, y0: 10, x1: -20, y1: 30 });
    expect(placedBox(g, 1)).toEqual({ x0: -30, y0: 20, x1: -10, y1: 60 });
    const cat = geometry({ id: "V1", type: "directional_valve", function: "5/2" });
    expect(cat.box).toBeUndefined();
    expect(placedBox(cat)).toEqual({ x0: -cat.w / 2, y0: -cat.h / 2, x1: cat.w / 2, y1: cat.h / 2 });
  });
  it("l'etichetta automatica sta sopra il disegno, non sopra l'ingombro", () => {
    const g = { w: 200, h: 200, ports: {}, svg: "", box: [20, 10, 60, 30] as [number, number, number, number] };
    expect(autoLabelSpot(g, { rot: 0 })).toEqual({ dx: 40, dy: 0, anchor: "middle" });
  });
  it("selezionato ha sempre lo stesso contorno, anche con errori o avvisi", () => {
    const css = readFileSync(new URL("../src/ui/style.css", import.meta.url), "utf8");
    expect(css).toMatch(/\.component\.has-error:not\(\.selected\) \.halo/);
    expect(css).toMatch(/\.component\.has-warning:not\(\.selected\) \.halo/);
    expect(css).toMatch(/#components:focus \{ outline: none; \}/);
  });
});
