import { describe, expect, it } from "vitest";
import raw from "../src/assets/simboli/TRATTAMENTO_ARIA.json";
import { paletteItems } from "../src/ui/palette";
import { buildComponent, typeList, type ComponentData } from "../src/model/components";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { bbox, bboxAll } from "../src/symbol-editor/model";
import { AIR_DRAWINGS, airArt, airDrawing, COMPOSED_DRAWINGS, optionShown, sheetItems, usesAirArt } from "../src/ui/airArt";
import { geometry } from "../src/ui/symbols";

const X = (type: string, o: Partial<ComponentData> = {}): ComponentData => ({ id: "X1", type, look: "file", ...o });
const FRL_IN = X("frl_unit", { params: { setpoint: "4 bar" }, frl_inlet: "yes" });
/** tratti di ogni disegno nel foglio (senza i testi): se cambia il file, si rivede la tabella dei riquadri */
const COUNT: Record<string, number> = {
  air_reservoir: 3, "air_filter manual": 6, "air_filter auto": 7, "air_filter coalescing": 6, "air_filter separator": 5,
  "air_filter none": 4, "air_filter oil": 8, "air_filter absorbing": 7, "air_filter coalescing_auto": 7,
  "heat_exchanger cool": 6, "heat_exchanger heat": 6, "filter_regulator auto": 15,
  "air_filter centrifugal": 4, air_dryer: 5, "lubricator no": 4, "lubricator yes": 6, pressure_gauge: 3, differential_gauge: 4,
  thermometer: 4, flow_meter: 5, "flow_meter indicator": 4, "pressure_indicator optical": 5, "pressure_indicator digital": 6, "pressure_indicator acoustic": 6,
  "pressure_switch mechanical": 6, "check_valve no": 4, "check_valve yes": 5, pilot_check_valve: 10, double_pilot_check: 19,
  flow_control_valve: 4, one_way_flow_control: 15, and_valve: 12, shuttle_valve: 12, quick_exhaust_valve: 21, silencer: 6,
  "quick_coupling check_one": 9, "quick_coupling check_both": 10, "quick_coupling plain": 8, relieving_regulator: 8,
  pressure_regulator: 8, piloted_regulator: 9, relief_valve: 7, filter_regulator: 14, "frl_unit inlet": 42, frl_unit: 21,
};

describe("grafica dal file TRATTAMENTO ARIA", () => {
  it("ogni disegno prende dal foglio tutti i suoi tratti, solo traslati", () => {
    expect(Object.fromEntries(AIR_DRAWINGS.map((d) => [d, sheetItems(d).length]))).toEqual(COUNT);
    for (const d of AIR_DRAWINGS) {
      const src = sheetItems(d), out = airArt(d)!.items;
      const a = bbox(src[0]!), b = bbox(out[0]!), dx = b[0] - a[0], dy = b[1] - a[1];
      src.forEach((it, i) => {
        expect(out[i]!.t).toBe(it.t);
        const p = bbox(it), q = bbox(out[i]!);
        [dx, dy, dx, dy].forEach((v, k) => expect(q[k]! - p[k]!, `${d} ${it.id}`).toBeCloseTo(v, 6));
      });
    }
    // il foglio nell'app è quello dell'editor, con il suo nome
    expect((raw as { symbol: { name: string } }).symbol.name).toBe("TRATTAMENTO ARIA");
  });

  it("gli attacchi stanno sulla griglia e sono quelli del componente", () => {
    const seen = new Set<string>();
    for (const { data } of paletteItems(typeList())) {
      for (const c of [data, { ...data, coupling_state: "uncoupled", relief: "yes", gauge_fitted: "no" }]) {
        const key = airDrawing(c);
        if (!key || !usesAirArt(c)) continue;
        seen.add(key);
        const ports = airArt(key)!.ports;
        for (const p of ports) expect([p.x % 1, p.y % 1].map(Math.abs)).toEqual([0, 0]);
        const def = typeList().find((t) => t.type === c.type)!;
        expect(ports.map((p) => p.name).sort(), key).toEqual(def.ports(c as never).map((p) => p.name).sort());
      }
    }
    expect(AIR_DRAWINGS.filter((d) => !seen.has(d))).toEqual([]);
  });

  it("i componenti nuovi prendono il disegno del file, quelli salvati tengono attacchi e simbolo", () => {
    const old = (type: string, o: Partial<ComponentData> = {}): ComponentData => ({ id: "X1", type, ...o });
    for (const t of ["air_filter", "lubricator", "relief_valve", "shuttle_valve", "quick_exhaust_valve", "pressure_regulator", "filter_regulator", "piloted_regulator"]) {
      expect(usesAirArt(old(t)), t).toBe(false);
    }
    expect(geometry(old("air_filter")).ports["1"]).not.toEqual(geometry(X("air_filter")).ports["1"]);
    expect(Object.keys(geometry(old("quick_exhaust_valve")).ports).sort()).toEqual(["1", "2", "3"]);
    // stessi attacchi: il disegno del file vale per tutti
    for (const [t, ports] of [["pressure_gauge", { 1: [0, 20] }], ["thermometer", { 1: [0, 20] }], ["differential_gauge", { 1: [-10, 20], 2: [10, 20] }],
      ["check_valve", { 1: [0, 30], 2: [0, -30] }], ["flow_control_valve", { 1: [0, 30], 2: [0, -30] }],
      ["silencer", { 1: [0, -20] }], ["exhaust", { 1: [0, -10] }], ["throttle_exhaust", { 1: [0, -40] }], ["throttle_silencer", { 1: [0, -60] }]] as const) {
      expect(usesAirArt(old(t)), t).toBe(true);
      expect(Object.fromEntries(Object.entries(geometry(old(t)).ports).map(([k, p]) => [k, [p.x, p.y]]))).toEqual(ports);
      expect(optionShown(old(t), "look")).toBe(false);
    }
    // varianti che il foglio non ha
    for (const c of [X("air_filter", { filter_kind: "carbon" }), X("quick_coupling"), X("frl_unit", { frl_style: "simplified" }),
      X("pressure_regulator", { relief: "yes", gauge_fitted: "yes" }), X("pressure_switch", { switch_kind: "vacuum" })]) expect(airDrawing(c)).toBeNull();
  });

  it("le composizioni usano solo tratti del foglio, più prolungamenti e cornice, con gli attacchi sulla griglia", () => {
    expect(COMPOSED_DRAWINGS).toHaveLength(17 + 4 + 2 + 42);
    for (const d of COMPOSED_DRAWINGS) {
      const art = airArt(d)!;
      for (const p of art.ports) expect([p.x % 1, p.y % 1].map(Math.abs), d).toEqual([0, 0]);
      // i tratti aggiunti hanno id 0: al più due prolungamenti e una cornice
      expect(art.items.filter((i) => i.id === 0).length, d).toBeLessThanOrEqual(2);
      if (d.startsWith("convertitore")) {
        expect(art.items.every((i) => i.id !== 0), d).toBe(true); // solo tratti del foglio
        continue;
      }
      const b = bboxAll(art.items);
      for (const p of art.ports) expect(p.x === b[0] || p.x === b[2] || p.y === b[1], d).toBe(true);
    }
    // il gruppo intero composto è lo stesso disegno, con gli stessi attacchi, di quello del foglio
    const key = (a: ReturnType<typeof airArt>) => a!.items.filter((i) => i.id && !(i.t === "line" && i.dash === "2.4 0.3 0.1 0.3"))
      .map((i) => `${i.id} ${bbox(i).map((v) => v.toFixed(3))}`).sort();
    for (const [a, b] of [["gruppo manual full inlet", "frl_unit inlet"], ["gruppo manual full", "frl_unit"]] as const) {
      expect(airArt(a)!.ports, a).toEqual(airArt(b)!.ports);
      expect(key(airArt(a)), a).toEqual(key(airArt(b)));
    }
  });

  it("lubrificatori abbinati come da norma, cornice continua del filtro riduttore (X12150)", () => {
    const bottom = (o: string) => bboxAll(airArt(airDrawing(X("lubricator", { lub_drain: o }))!)!.items)[3];
    expect(bottom("yes")).toBeGreaterThan(bottom("no") + 1);
    const frame = airArt("filter_regulator")!.items.filter((i) => i.t === "rect" && i.w === 16);
    expect(frame).toHaveLength(1);
    expect(frame[0]).toMatchObject({ dash: false });
  });

  it("gruppo FRL con la valvola d'ingresso: aperta scorre di una casella e si aziona con un clic", () => {
    const shut = airArt("frl_unit inlet")!, open = airArt("frl_unit inlet", true)!;
    // due caselle, molla, comando e passaggi: tutto si sposta di 4M, il resto sta fermo
    expect(bboxAll(open.valve!)[1] - bboxAll(shut.valve!)[1]).toBeCloseTo(4);
    expect(shut.valve!.filter((i) => i.t === "rect")).toHaveLength(2);
    // aperta: la freccia della casella attiva è sulla linea 1 → 2
    const arrow = open.valve!.find((i) => i.t === "arrow" && i.a[1] === i.b[1])!;
    expect(bbox(arrow)[1]).toBeLessThan(0.01); expect(bbox(arrow)[3]).toBeGreaterThan(-0.01);
    const g = geometry(FRL_IN, { position: "14", active14: true, gauge: 0.4 });
    expect(g.svg).toContain('<g class="active" data-side="14">');
    expect(g.svg).toContain('class="needle"');
    expect(geometry(FRL_IN).ports).toEqual(g.ports);
    expect(geometry(X("frl_unit", { frl_relief: "yes" })).svg).not.toContain("data-side");
    // con la valvola il gruppo è uno solo, qualunque cosa dica il resto dei dati
    expect(buildComponent({ ...FRL_IN, frl_relief: "no", filter_drain: "auto" })).toMatchObject({ frl_relief: "yes", filter_drain: "manual" });
  });
});

describe("scarico dei riduttori e valvola d'ingresso in simulazione", () => {
  const sim = (components: ComponentData[], wires: [string, string][]) => {
    const r = compileSim({ components, connections: wires.map(([from, to]) => ({ from, to })) });
    if (!r.ok) throw new Error(r.errors.join("; "));
    return new Simulator(r.network);
  };
  const P: ComponentData = { id: "P", type: "pressure_source", params: { pressure: "8 bar" } };
  const SB: ComponentData = { id: "SB1", type: "air_reservoir", params: { volume: "0.1 l" } };

  for (const type of ["pressure_regulator", "filter_regulator"]) {
    it(`${type}: abbassando la taratura l'eccesso esce solo con lo scarico`, () => {
      const run = (o: Partial<ComponentData>) => {
        const s = sim([P, { id: "R", type, params: { setpoint: "6 bar" }, ...o }, SB], [["P.1", "R.1"], ["R.2", "SB1.1"]]);
        s.advance(2);
        expect(s.gauge("SB1.1")).toBeGreaterThan(5.8);
        s.setTunable("R", "setpoint", 3e5);
        s.advance(3);
        return s.gauge("SB1.1");
      };
      expect(run({ relief: "yes" })).toBeLessThan(3.25);
      expect(run({ relief: "yes" })).toBeGreaterThan(2.9);
      expect(run({})).toBeGreaterThan(5.8); // schemi salvati: come prima
    });
  }

  it("il riduttore pilotato con scarico segue il pilotaggio anche in discesa", () => {
    const run = (relief?: string) => {
      const s = sim([P, { id: "R0", type: "pressure_regulator", relief: "yes", params: { setpoint: "4 bar" } },
        { id: "R1", type: "piloted_regulator", relief }, SB],
        [["P.1", "R0.1"], ["R0.2", "R1.12"], ["P.1", "R1.1"], ["R1.2", "SB1.1"]]);
      s.advance(2);
      expect(s.gauge("SB1.1")).toBeGreaterThan(3.8);
      s.setTunable("R0", "setpoint", 2e5);
      s.advance(3);
      return s.gauge("SB1.1");
    };
    expect(run("yes")).toBeLessThan(2.5);
    expect(run()).toBeGreaterThan(3.8);
  });

  it("la valvola d'ingresso del gruppo FRL parte aperta; chiusa scarica l'impianto", () => {
    const s = sim([P, { ...FRL_IN, id: "G" }, SB], [["P.1", "G.1"], ["G.2", "SB1.1"]]);
    s.advance(2);
    expect(s.valvePosition("G")).toBe("14");
    expect(s.gauge("SB1.1")).toBeGreaterThan(3.8);
    expect(s.gauge("SB1.1")).toBeLessThan(4.1);
    s.setCommand("G", "14", false);
    s.advance(2);
    expect(s.gauge("SB1.1")).toBeLessThan(0.1);
    s.setCommand("G", "14", true);
    s.advance(2);
    expect(s.gauge("SB1.1")).toBeGreaterThan(3.8);
  });

  it("lo scarico rapido con il silenziatore incorporato scarica come quello con la porta 3 libera", () => {
    const run = (look?: string) => {
      const s = sim([P, { id: "V1", type: "directional_valve", function: "3/2", actuation_14: "lever_detent", actuation_12: "spring" },
        { id: "Q", type: "quick_exhaust_valve", look }, SB], [["P.1", "V1.1"], ["V1.2", "Q.1"], ["Q.2", "SB1.1"]]);
      s.setCommand("V1", "14", true);
      s.advance(1);
      const full = s.gauge("SB1.1");
      s.setCommand("V1", "14", false);
      s.advance(0.1);
      return [full, s.gauge("SB1.1")];
    };
    const [a, b] = [run("file"), run()];
    expect(a[0]).toBeGreaterThan(7.5);
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 2));
  });
});
