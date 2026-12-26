import { describe, expect, it } from "vitest";
import {
  AIR_DRAINS, AIR_EXAMPLES, AIR_KINDS, airConfigLoss, airConfigOf, applyAirConfig, commonParams, CONFIGURABLE_AIR,
  gainsRelief, tryAir, useExample, type AirConfig, type AirKind,
} from "../src/model/airConfig";
import { describeComponent } from "../src/model/bom";
import { buildComponent, conductanceFromFlow, conductanceOf, purgeConductance, typeList, type ComponentData } from "../src/model/components";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { airArt, airDrawing, optionShown, usesAirArt } from "../src/ui/airArt";
import { paletteItems } from "../src/ui/palette";
import { geometry } from "../src/ui/symbols";

const BAR = 1e5, NLMIN = 1 / 60000;
const cfg = (kind: AirKind, o: Partial<AirConfig> = {}): AirConfig =>
  ({ label: "", kind, drain: AIR_DRAINS[kind][0]!, inlet: false, gauge: false, lubricator: false, choices: {}, params: {}, ...o });
const all: AirConfig[] = Object.values(AIR_KINDS).flat().flatMap(([kind]) => AIR_DRAINS[kind].flatMap((drain) =>
  kind !== "group" ? [cfg(kind, { drain })] : [0, 1, 2, 3, 4, 5, 6, 7].map((n) =>
    cfg(kind, { drain, inlet: !!(n & 1), gauge: !!(n & 2), lubricator: !!(n & 4) }))));
const sim = (components: ComponentData[], wires: [string, string][]) => {
  const r = compileSim({ components, connections: wires.map(([from, to]) => ({ from, to })) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
};

describe("configuratore del trattamento dell'aria", () => {
  it("ogni variante dà un componente valido, disegnato con il file, che il configuratore rilegge uguale", () => {
    expect(all).toHaveLength(31);
    const seen = new Set<string>();
    for (const c of all) {
      const data = applyAirConfig({ id: "Z1", type: "" }, c), name = JSON.stringify([c.kind, c.drain, c.inlet, c.gauge, c.lubricator]);
      const built = buildComponent(data);
      expect(usesAirArt(data), name).toBe(true);
      const key = airDrawing(data)!;
      seen.add(key);
      expect(airArt(key)!.ports.map((p) => p.name).sort()).toEqual(built.ports.map((p) => p.name).sort());
      const { params: _p, ...back } = airConfigOf(data), { params: _q, ...want } = c;
      expect(back, name).toEqual(want);
      expect(airConfigLoss(data) || gainsRelief(data)).toBe(false);
    }
    expect(seen.size).toBe(all.length);
  });

  it("cambiando tipo tiene sigla, codice, etichetta e i dati che il nuovo tipo conosce", () => {
    const old: ComponentData = { id: "FI1", type: "air_filter", label: "ingresso", code: "ABC", params: { max_pressure: "12 bar", flow: "500 Nl/min" } };
    const c = { ...airConfigOf(old), kind: "group" as const, lubricator: true };
    const out = applyAirConfig(old, c);
    expect(out).toMatchObject({ id: "FI1", type: "frl_unit", label: "ingresso", code: "ABC", frl_parts: "lub",
      params: { max_pressure: "12 bar", flow: "500 Nl/min", setpoint: "6 bar" } });
    expect(() => buildComponent(out)).not.toThrow();
    expect(commonParams(old.params!)).toEqual({ max_pressure: "12 bar" });
    // l'olio solo dove c'è il lubrificatore, lo scarico automatico solo dove c'è
    const g = cfg("group", { choices: { lub_oil: "vg32" }, params: { setpoint: "5", drain_min_pressure: "2" } });
    expect(applyAirConfig(old, g)).toMatchObject({ type: "filter_regulator", params: { setpoint: "5 bar" } });
    expect(applyAirConfig(old, g).lub_oil).toBeUndefined();
    expect(applyAirConfig(old, g).params!.drain_min_pressure).toBeUndefined();
    expect(applyAirConfig(old, { ...g, drain: "auto", lubricator: true })).toMatchObject({ lub_oil: "vg32", params: { drain_min_pressure: "2 bar" } });
  });

  it("gli schemi salvati restano come sono; la finestra avvisa di cosa cambia", () => {
    const before = [
      { id: "A", type: "air_filter", filter_kind: "carbon", look: "file" }, { id: "B", type: "frl_unit", filter_drain: "auto", frl_relief: "yes", look: "file", params: { setpoint: "6 bar" } },
      { id: "C", type: "filter_regulator", params: { setpoint: "6 bar" } }, { id: "D", type: "air_filter", filter_kind: "double", look: "file" },
    ];
    // il gruppo FRL ha sempre il disegno del file; gli altri tengono il simbolo di prima
    for (const c of before) expect(usesAirArt(c), c.id).toBe(c.type === "frl_unit");
    for (const name of ["frl_inlet", "frl_style", "filter_drain", "frl_relief"] as const) expect(optionShown(before[1]!, name), name).toBe(true);
    const b = buildComponent(before[1]!);
    expect([b.frl_parts, b.filter_drain, b.frl_relief]).toEqual(["standard", "auto", "yes"]);
    expect(airConfigOf(before[0]!).kind).toBe("absorbing");
    expect(airConfigOf(before[1]!)).toMatchObject({ kind: "group", drain: "auto", gauge: true, lubricator: true, inlet: false });
    expect(gainsRelief(before[2]!)).toBe(true);
    expect(gainsRelief(before[1]!)).toBe(false);
    expect(airConfigLoss(before[3]!)).toContain("doppio");
    expect(airConfigLoss({ id: "S", type: "frl_unit", frl_style: "simplified" })).toContain("semplificato");
    // vecchi simboli: le scelte restano nei dati; con il disegno del file si passa dal configuratore
    expect(optionShown(before[0]!, "filter_kind")).toBe(true);
    expect(optionShown({ id: "E", type: "air_filter", look: "file" }, "filter_kind")).toBe(false);
    expect(optionShown({ id: "E", type: "air_filter", look: "file" }, "port_size")).toBe(true);
  });

  it("le voci nuove della palette sono varianti del configuratore", () => {
    const items = paletteItems(typeList()).filter((i) => CONFIGURABLE_AIR.has(i.type.type));
    expect(items.filter((i) => !usesAirArt(i.data)).map((i) => i.label))
      .toEqual(["Filtro con indicatore di intasamento", "Filtro doppio", "Gruppo FRL, simbolo semplificato", "Filtro riduttore con manometro"]);
  });

  it("il manometro del gruppo si muove solo dove c'è, e la valvola d'ingresso scorre in ogni composizione", () => {
    const g = (parts: string, frl_inlet = "no") => geometry({ id: "G", type: "frl_unit", frl_parts: parts, frl_inlet }, { gauge: 0.5 }).svg;
    expect(g("full")).toContain('class="needle"');
    expect(g("gauge", "yes")).toContain('class="needle"');
    expect(g("lub")).not.toContain('class="needle"');
    for (const parts of ["full", "gauge", "lub", "base"]) {
      const a = airArt(`gruppo auto ${parts} inlet`)!, b = airArt(`gruppo auto ${parts} inlet`, true)!;
      expect(a.valve, parts).toHaveLength(airArt("frl_unit inlet")!.valve!.length);
      expect(b.items.filter((i, k) => JSON.stringify(i) !== JSON.stringify(a.items[k])), parts).toHaveLength(a.valve!.length);
    }
  });

  it("la distinta dice com'è composto il pezzo", () => {
    const d = (c: AirConfig) => describeComponent(applyAirConfig({ id: "X", type: "" }, c));
    expect(d(cfg("group", { lubricator: true, drain: "auto", choices: { port_size: "1/4" } })))
      .toBe("Gruppo FRL con scarico automatico della condensa, riduttore con scarico, senza manometro, attacchi 1/4");
    expect(d(cfg("dryer", { choices: { dryer_kind: "adsorption" } }))).toBe("Essiccatore ad adsorbimento");
    expect(d(cfg("heat"))).toBe("Scambiatore di calore riscaldatore");
  });
});

describe("modelli fisici del trattamento dell'aria", () => {
  const filter = (params: Record<string, string>, type = "air_filter") => buildComponent({ id: "F", type, params });

  it("la caduta della prova cambia la conduttanza ricavata da Qn; senza, vale la prova a 1 bar di sempre", () => {
    const qn = 550 * NLMIN;
    expect(conductanceOf(filter({ flow: "550 Nl/min" }))).toBeCloseTo(conductanceFromFlow(qn, 0.4), 15);
    const fine = filter({ flow: "550 Nl/min", flow_drop: "0.07 bar" });
    // la formula ISO 6358 rifatta a mano: p1 = 7,01325 bar, p2/p1 = 0,99002, x = 0,98336
    const r = (7.01325 - 0.07) / 7.01325, x = (r - 0.4) / 0.6;
    expect(conductanceOf(fine) / (qn / (7.01325e5 * Math.sqrt(1 - x * x)))).toBeCloseTo(1, 9);
    expect(conductanceOf(fine) / conductanceOf(filter({ flow: "550 Nl/min" }))).toBeCloseTo(3.56, 1);
    // e nella prova ridà la caduta del catalogo
    expect(tryAir(fine, 6 * BAR, qn).drop! / BAR).toBeCloseTo(0.07, 6);
    expect(() => filter({ flow: "550 Nl/min", flow_drop: "6 bar" })).toThrow(/6 bar a monte/);
  });

  it("l'intasamento riduce la conduttanza, anche quella scritta; il lubrificatore non ce l'ha", () => {
    expect(conductanceOf(filter({ conductance: "2 dm3/(s·bar)", clogging: "25 %" })) / 1e-8).toBeCloseTo(1.5, 9);
    expect(conductanceOf(filter({ conductance: "2 dm3/(s·bar)", clogging: "100 %" }))).toBe(0);
    expect(() => filter({ clogging: "120 %" })).toThrow(/da 0 % a 100 %/);
    expect(() => filter({ clogging: "10 %" }, "lubricator")).toThrow(/sconosciuti/);
    const t = tryAir(filter({ clogging: "50 %" }), 6 * BAR, 0);
    expect(t.C / t.clean).toBeCloseTo(0.5, 9);
    expect(t.drop).toBe(0);
    expect(tryAir(filter({ clogging: "100 %" }), 6 * BAR, NLMIN).drop).toBeNull();
  });

  it("in simulazione la caduta sul filtro è quella della prova del configuratore", () => {
    const f: ComponentData = { id: "F", type: "air_filter", params: { flow: "550 Nl/min", flow_drop: "0.07 bar", clogging: "40 %" } };
    const s = sim([{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } }, f, { id: "FM", type: "flow_meter" },
      { id: "S", type: "throttle_exhaust", params: { diameter: "3 mm" } }], [["P.1", "F.1"], ["F.2", "FM.1"], ["FM.2", "S.1"]]);
    s.advance(2);
    const q = s.meterFlow("FM")!;
    expect(q).toBeGreaterThan(300);
    expect(6 - s.gauge("F.2")).toBeCloseTo(tryAir(buildComponent(f), 6 * BAR, q * NLMIN).drop! / BAR, 3);
  });

  it("l'essiccatore perde l'aria di rigenerazione anche a impianto fermo, a 6 bar la parte indicata di Qn", () => {
    const run = (params: Record<string, string>) => sim([{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
      { id: "ES1", type: "air_dryer", params }, { id: "T", type: "plug" }], [["P.1", "ES1.1"], ["ES1.2", "T.1"]]);
    const s = run({ flow: "1000 Nl/min", purge: "15 %" });
    s.advance(1);
    expect(s.ventFlow("ES1")).toBeCloseTo(150, 0);
    expect(s.gauge("ES1.2")).toBeGreaterThan(5.95);
    const old = run({ flow: "1000 Nl/min" });
    old.advance(0.5);
    expect(old.net.vents).toEqual([]);
    // senza Qn la parte è della portata che darebbe la conduttanza nella prova
    expect(purgeConductance(filter({ purge: "10 %" }, "air_dryer")) * 7.01325e5 / NLMIN).toBeCloseTo(54.4, 0);
  });

  it("il gruppo composto regola, sfoga e, con la valvola d'ingresso, scarica l'impianto", () => {
    const G = applyAirConfig({ id: "G", type: "" }, cfg("group", { inlet: true, drain: "auto", params: { setpoint: "4 bar" } }));
    const s = sim([{ id: "P", type: "pressure_source", params: { pressure: "8 bar" } }, G,
      { id: "SB", type: "air_reservoir", params: { volume: "0.1 l" } }], [["P.1", "G.1"], ["G.2", "SB.1"]]);
    s.advance(2);
    expect(s.gauge("SB.1")).toBeGreaterThan(3.8);
    s.setTunable("G", "setpoint", 2 * BAR);
    s.advance(3);
    expect(s.gauge("SB.1")).toBeLessThan(2.25);
    s.setCommand("G", "14", false);
    s.advance(2);
    expect(s.gauge("SB.1")).toBeLessThan(0.1);
  });

  it("gli esempi di catalogo sono coerenti e sostituiscono la conduttanza", () => {
    for (const [kind, list] of Object.entries(AIR_EXAMPLES)) for (const e of list!) {
      const c = cfg(kind as AirKind, { params: { conductance: "9 dm3/(s·bar)", ...(kind === "group" ? { setpoint: "6 bar" } : {}) } });
      useExample(c, e);
      const built = buildComponent(applyAirConfig({ id: "X", type: "" }, c));
      expect(built.params.conductance).toBeUndefined();
      expect(built.port_size).toBe(e.size);
      const t = tryAir({ ...built, params: { ...built.params, setpoint: undefined as never } }, 6 * BAR, e.flow * NLMIN);
      expect(t.drop! / BAR, `${kind} ${e.size}`).toBeCloseTo(e.drop, 6);
      if (e.grade) expect(built.params.filtration!.to("µm")).toBeCloseTo(Number(e.grade), 9);
    }
  });
});
