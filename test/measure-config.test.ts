import { describe, expect, it } from "vitest";
import { describeComponent } from "../src/model/bom";
import { buildComponent, typeList, type ComponentData } from "../src/model/components";
import { inputText, QUANTITIES, signalText, switchOutput, type ConverterInput, type ConverterOutput } from "../src/model/converter";
import { applyMeasureConfig, isMeasureConfigurable, MEASURE_KINDS, measureConfigOf, type MeasureConfig, type MeasureKind } from "../src/model/measureConfig";
import { analyze } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { airArt, airDrawing, optionShown, usesAirArt } from "../src/ui/airArt";
import { displayText } from "../src/ui/measureDialog";
import { paletteItems } from "../src/ui/palette";
import { geometry } from "../src/ui/symbols";

const BAR = 1e5;
const INPUTS = Object.keys(QUANTITIES) as ConverterInput[], OUTPUTS: ConverterOutput[] = ["switch", "analog", "digital"];
const cfg = (kind: MeasureKind, o: Partial<MeasureConfig> = {}): MeasureConfig =>
  ({ label: "", kind, input: "P", output: "analog", electronics: false, cylinder: "", choices: {}, params: {}, ...o });
const conv = (input: ConverterInput, output: ConverterOutput, o: Partial<ComponentData> = {}): ComponentData =>
  ({ id: "B1", type: "converter", converter_input: input, converter_output: output, ...o });
const sim = (components: ComponentData[], wires: [string, string][]) => {
  const r = compileSim({ components, connections: wires.map(([from, to]) => ({ from, to })) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
};
const P = (bar = 6): ComponentData => ({ id: "P", type: "pressure_source", params: { pressure: `${bar} bar` } });
const codes = (components: ComponentData[], wires: [string, string][] = []) =>
  analyze({ components, connections: wires.map(([from, to]) => ({ from, to })) }).issues.filter((i) => i.component === "B1").map((i) => i.code);

describe("configuratore di misura, segnalazione e convertitori", () => {
  it("ogni variante dà un componente valido, disegnato con il file, che il configuratore rilegge uguale", () => {
    const all = Object.values(MEASURE_KINDS).flat().flatMap(([kind]) => (kind !== "converter" ? [cfg(kind)]
      : INPUTS.flatMap((input) => OUTPUTS.flatMap((output) => [false, true].map((electronics) => cfg(kind, { input, output, electronics }))))));
    expect(all).toHaveLength(42 + 9);
    const seen = new Set<string>();
    for (const c of all) {
      const data = applyMeasureConfig({ id: "X", type: "" }, c), name = JSON.stringify(c), built = buildComponent(data);
      expect(usesAirArt(data), name).toBe(true);
      const key = airDrawing(data)!;
      seen.add(key);
      expect(airArt(key)!.ports.map((p) => p.name).sort(), name).toEqual(built.ports.map((p) => p.name).sort());
      const { params: _p, ...back } = measureConfigOf(data), { params: _q, ...want } = c;
      expect(back, name).toEqual(want);
    }
    expect(seen.size).toBe(all.length);
  });

  it("pressostato elettronico e sensore di pressione si aprono come convertitori con gli stessi dati", () => {
    const old: ComponentData = { id: "B1", type: "pressure_switch", code: "SPAN", switch_kind: "electronic", params: { setpoint: "5 bar", max_pressure: "10 bar" } };
    expect(applyMeasureConfig(old, measureConfigOf(old))).toEqual({ id: "B1", type: "converter", code: "SPAN", converter_input: "P",
      converter_output: "switch", params: { threshold: "5 bar", hysteresis: "0.5 bar", max_pressure: "10 bar" } });
    const sensor: ComponentData = { id: "B2", type: "pressure_sensor", label: "rete", params: { range_max: "16 bar" } };
    expect(applyMeasureConfig(sensor, measureConfigOf(sensor))).toMatchObject({ type: "converter", label: "rete", converter_output: "analog", params: { scale_max: "16 bar" } });
    // senza passare dal configuratore resta il componente, con il disegno del convertitore (X11760, X11770)
    expect([usesAirArt(old), usesAirArt(sensor)]).toEqual([true, true]);
    expect(Object.keys(geometry(old).ports)).toEqual(["1"]);
    expect(buildComponent(sensor).params.range_max!.to("bar")).toBe(16);
    expect(isMeasureConfigurable({ id: "B", type: "pressure_switch", switch_kind: "vacuum" })).toBe(false);
    expect(isMeasureConfigurable({ id: "R", type: "pressure_regulator" })).toBe(false);
  });

  it("i dati seguono la grandezza: unità, valori fuori posto e scelte che non valgono", () => {
    const g = applyMeasureConfig({ id: "B1", type: "" }, cfg("converter", { input: "G", output: "switch", cylinder: "C1",
      choices: { switch_logic: "nc", resolution: "16" }, params: { threshold: "80", scale_max: "100 mm", max_pressure: "10 bar" } }));
    expect(g).toEqual({ id: "B1", type: "converter", converter_input: "G", converter_output: "switch", cylinder: "C1",
      switch_logic: "nc", params: { threshold: "80 mm" } });
    expect(applyMeasureConfig(g, { ...measureConfigOf(g), input: "P" }).cylinder).toBeUndefined();
    expect(() => buildComponent(conv("G", "switch", { params: { threshold: "5 bar" } }))).toThrow(/threshold/);
    expect(() => buildComponent(conv("P", "analog", { params: { scale_min: "5 bar", scale_max: "2 bar" } }))).toThrow(/fondo scala/);
    // la variante si sceglie solo nella finestra
    expect(optionShown(g, "converter_input")).toBe(false);
    expect(optionShown(g, "analog_signal")).toBe(false);
    expect(optionShown(g, "switch_logic")).toBe(true);
    expect(describeComponent(g)).toMatch(/convertitore/i);
  });

  it("la palette propone i convertitori al posto dei due tipi vecchi", () => {
    const items = paletteItems(typeList()).map((i) => i.data);
    expect(items.some((d) => d.type === "pressure_sensor" || d.switch_kind === "electronic")).toBe(false);
    expect(new Set(items.filter((d) => d.type === "converter").map((d) => d.converter_input ?? "P"))).toEqual(new Set(INPUTS));
  });
});

describe("segnale dei convertitori", () => {
  it("a scambio commuta alla soglia con l'isteresi, anche con la logica NC", () => {
    const c = buildComponent(conv("P", "switch", { params: { threshold: "4 bar", hysteresis: "1 bar" } }));
    expect([3.9, 4, 3.5, 2.9].reduce<boolean[]>((a, p) => [...a, switchOutput(c, p * BAR, a.at(-1) ?? false)], [])).toEqual([false, true, true, false]);
    const nc = buildComponent(conv("P", "switch", { switch_logic: "nc", params: { threshold: "4 bar", hysteresis: "1 bar" } }));
    expect([3.9, 4, 3.5, 2.9].reduce<boolean[]>((a, p) => [...a, switchOutput(nc, p * BAR, a.at(-1) ?? true)], [])).toEqual([true, false, false, true]);
  });

  it("analogica e digitale sono lineari sulla scala e si fermano ai limiti", () => {
    const a = buildComponent(conv("P", "analog"));
    expect([-1, 0, 5, 10, 12].map((p) => signalText(a, p * BAR))).toEqual(["4 mA", "4 mA", "12 mA", "20 mA", "20 mA"]);
    expect(signalText(buildComponent(conv("P", "analog", { analog_signal: "1-5V" })), 5 * BAR)).toBe("3 V");
    const d = buildComponent(conv("P", "digital", { resolution: "8" }));
    expect([0, 10, 20].map((p) => signalText(d, p * BAR))).toEqual(["codice 0", "codice 255", "codice 255"]);
    expect(inputText("S", -1e-9)).toBe("0 mm/s");
    expect([displayText(6), displayText(6, "MPa"), displayText(-0.5, "kPa")]).toEqual(["6,00 bar", "0,600 MPa", "−50 kPa"]);
  });

  it("in simulazione legge pressione, portata e temperatura della linea", () => {
    const s = sim([P(), conv("P", "analog"), conv("T", "analog", { id: "B2" })],
      [["P.1", "B1.1"], ["P.1", "B2.1"]]);
    s.advance(0.1);
    expect(s.converterInput("B1")! / BAR).toBeCloseTo(6, 3);
    expect(s.converterInput("B2")).toBeCloseTo(20, 6);
    const flow = (c: ComponentData) => {
      const r = sim([P(), c, { id: "U", type: "fixed_orifice", params: { diameter: "2 mm" } }, { id: "E", type: "exhaust" }],
        [["P.1", "B1.1"], ["B1.2", "U.1"], ["U.2", "E.1"]]);
      r.advance(1);
      return r;
    };
    const f = flow(conv("F", "analog")), m = flow({ id: "B1", type: "flow_meter" });
    expect(f.converterInput("B1")! * 60000).toBeCloseTo(m.meterFlow("B1")!, 6);
    expect(m.meterFlow("B1")).toBeGreaterThan(100);
  });

  it("legge posizione, velocità e forza del cilindro indicato", () => {
    const s = sim([P(), { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } }, { id: "E", type: "exhaust" },
      conv("G", "analog", { cylinder: "C1" }), conv("S", "analog", { id: "B2", cylinder: "C1" }), conv("W", "analog", { id: "B3", cylinder: "C1" }), conv("G", "switch", { id: "B4" })],
      [["P.1", "C1.A"], ["C1.B", "E.1"]]);
    let top = 0;
    for (let i = 0; i < 300; i++) { s.advance(0.01); top = Math.max(top, s.converterInput("B2")!); }
    expect(s.converterInput("B1")! * 1000).toBeCloseTo(100, 1);
    expect(top).toBeGreaterThan(0.1);
    expect(s.converterInput("B2")).toBeCloseTo(0, 3);
    expect(s.converterInput("B3")).toBeCloseTo(6 * BAR * Math.PI * 0.016 ** 2, 0);
    expect(s.converterInput("B4")).toBeUndefined();
  });

  it("l'uscita a scambio aziona i contatti e la soglia di pressione si regola in simulazione", () => {
    const s = sim([P(3), conv("P", "switch"), { id: "G", type: "electric_supply", params: { voltage: "24 V" } },
      { id: "K1", type: "relay_contact", contact: "no", relay: "B1" }, { id: "H1", type: "signal_lamp" }],
      [["P.1", "B1.1"], ["G.+", "K1.13"], ["K1.14", "H1.X1"], ["H1.X2", "G.0V"]]);
    s.advance(0.1);
    expect(s.electricState()!.energized.has("H1")).toBe(false);
    s.setTunable("B1", "threshold", 2 * BAR);
    s.advance(0.1);
    expect([s.electricState()!.switched.has("B1"), s.electricState()!.energized.has("H1")]).toEqual([true, true]);
  });

  it("i controlli segnalano cilindro mancante, riferimento sbagliato e soglia irraggiungibile", () => {
    expect(codes([conv("G", "analog")])).toContain("UNLINKED_REFERENCE");
    expect(codes([conv("G", "analog", { cylinder: "P" }), P()])).toContain("INVALID_REFERENCE");
    expect(codes([P(3), conv("P", "switch")], [["P.1", "B1.1"]])).toContain("SETPOINT_UNREACHABLE");
    expect(codes([P(6), conv("P", "switch")], [["P.1", "B1.1"]])).not.toContain("SETPOINT_UNREACHABLE");
  });
});
