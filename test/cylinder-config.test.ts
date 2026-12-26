import { describe, expect, it } from "vitest";
import type { CircuitDoc } from "../src/model/circuit";
import { describeComponent } from "../src/model/bom";
import { buildComponent, parseLoadProfile, profileForce, workingStroke, type ComponentData } from "../src/model/components";
import { applyCylinderConfig, CYLINDER_FAMILIES, cylinderConfigOf, FAMILY_KINDS, fitProfile, profileRows, profileText } from "../src/model/cylinderConfig";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { netThrust, stallPoint } from "../src/sim/thrust";
import { geometry } from "../src/ui/symbols";

const doc = (components: CircuitDoc["components"], connections: [string, string][]) =>
  ({ components, connections: connections.map(([from, to]) => ({ from, to })) });
function sim(d: Parameters<typeof compileSim>[0]) {
  const r = compileSim(d);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
}
/** alimentazione, 3/2 a pulsante e il cilindro dato sulla porta A */
const withValve = (cyl: ComponentData) => doc(
  [
    { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "V1", type: "directional_valve", function: "3/2", actuation_14: "manual", actuation_12: "spring" },
    cyl,
  ],
  [["P.1", "V1.1"], ["V1.2", `${cyl.id}.A`]],
);
/** alimentazione, 5/2 a pulsante e l'attuatore a doppio effetto dato */
const withValve52 = (c: ComponentData) => doc(
  [
    { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "manual", actuation_12: "spring" },
    c,
  ],
  [["P.1", "V1.1"], ["V1.4", `${c.id}.A`], ["V1.2", `${c.id}.B`]],
);
const single = (extra: Partial<ComponentData>): ComponentData => ({
  id: "C1", type: "single_acting_cylinder", params: { bore: "20 mm", rod: "8 mm", stroke: "50 mm" }, ...extra,
});

describe("cilindri a semplice effetto", () => {
  it("in trazione parte con lo stelo fuori e l'aria lo fa rientrare", () => {
    const s = sim(withValve(single({ single_kind: "pull" })));
    expect(s.cylinder("C1")!.fraction).toBe(1);
    s.advance(0.2);
    expect(s.cylinder("C1")!.fraction).toBe(1);
    s.setCommand("V1", "14", true);
    s.advance(1);
    expect(s.cylinder("C1")!.fraction).toBe(0);
    s.setCommand("V1", "14", false);
    s.advance(1.5);
    expect(s.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
  });

  it("senza molla resta fuori finché un carico non lo riporta", () => {
    const s = sim(withValve(single({ spring_return: "no" })));
    s.setCommand("V1", "14", true);
    s.advance(0.6);
    expect(s.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
    s.setCommand("V1", "14", false);
    s.advance(0.6);
    expect(s.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
    // montato in verticale, stelo in alto: il peso lo riporta giù
    const g = sim(withValve(single({ spring_return: "no",
      params: { bore: "20 mm", rod: "8 mm", stroke: "50 mm", mass: "2 kg", mounting_angle: "90 deg" } })));
    g.setCommand("V1", "14", true);
    g.advance(0.8);
    expect(g.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
    g.setCommand("V1", "14", false);
    g.advance(1.5);
    expect(g.cylinder("C1")!.fraction).toBe(0);
  });

  it("simbolo: in trazione la porta è sulla camera stelo, lo stelo a riposo è fuori", () => {
    const push = geometry(single({}));
    const pull = geometry(single({ single_kind: "pull" }));
    expect(push.ports.A!.x).toBe(-40);
    expect(pull.ports.A!.x).toBe(40);
    expect(pull.svg).toContain("-45,20 -40,30 -35,20"); // sfiato sotto il fondello
    expect(geometry(single({ spring_return: "no" })).svg).not.toEqual(push.svg);
  });
});

describe("profilo di forza", () => {
  it("si legge, si ordina e si interpola", () => {
    const p = parseLoadProfile("100 mm: 300 N; 0: 0; 50 mm: 100 N", 0.1);
    expect(p).toEqual([[0, 0], [0.05, 100], [0.1, 300]]);
    expect(profileForce(p, 0.025)).toBeCloseTo(50);
    expect(profileForce(p, 0.075)).toBeCloseTo(200);
    expect(profileForce(p, 0.2)).toBe(300);
    expect(() => parseLoadProfile("200 mm: 10 N", 0.1)).toThrow(/fuori dalla corsa/);
    expect(() => parseLoadProfile("50 mm 10 N", 0.1)).toThrow(/non valido/);
    expect(() => parseLoadProfile("50 mm: 10 bar", 0.1)).toThrow(/posizione e una forza/);
    expect(() => buildComponent({ id: "V", type: "directional_valve", load_profile: "0: 0" })).toThrow(/profilo di forza/);
  });

  it("in simulazione il cilindro si ferma dove il profilo supera la sua spinta", () => {
    const cyl: ComponentData = { id: "C1", type: "double_acting_cylinder",
      params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" },
      // circa 480 N di spinta a 6 bar: il carico la raggiunge verso metà corsa
      load_profile: "0 mm: 0 N; 100 mm: 1000 N" };
    const s = sim(doc(
      [
        { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
        { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" },
        cyl,
      ],
      [["P.1", "V1.1"], ["V1.4", "C1.A"], ["V1.2", "C1.B"]],
    ));
    s.setCommand("V1", "14", true);
    s.advance(2);
    const f = s.cylinder("C1")!.fraction;
    expect(f).toBeGreaterThan(0.35);
    expect(f).toBeLessThan(0.6);
  });
});

describe("profilo di forza: verso", () => {
  const cyl = (extra: Partial<ComponentData> = {}): ComponentData => ({ id: "C1", type: "double_acting_cylinder",
    params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm", mass: "2 kg" }, ...extra });
  const press = "0 mm: 0 N; 60 mm: 0 N; 100 mm: 400 N";
  const rig = (c: ComponentData) => sim(doc(
    [
      { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
      { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring", params: { flow: "200 Nl/min" } },
      c,
    ],
    [["P.1", "V1.1"], ["V1.4", "C1.A"], ["V1.2", "C1.B"]],
  ));
  /** tempi di uscita e di rientro [s] */
  const times = (c: ComponentData) => {
    const s = rig(c), out = [0, 0];
    for (const k of [0, 1]) {
      s.setCommand("V1", "14", k === 0);
      while (out[k]! < 4 && (k ? s.cylinder("C1")!.fraction > 0.001 : s.cylinder("C1")!.fraction < 0.999)) { s.advance(0.001); out[k]! += 0.001; }
      s.advance(1);
    }
    return out as [number, number];
  };

  it("solo in uscita frena l'uscita come il profilo nei due versi e lascia il rientro com'è senza carico", () => {
    const free = times(cyl()), both = times(cyl({ load_profile: press })), out = times(cyl({ load_profile: press, load_profile_side: "out" }));
    expect(out[0]).toBeCloseTo(both[0], 2);
    expect(out[0]).toBeGreaterThan(free[0] + 0.02);
    expect(out[1]).toBeCloseTo(free[1], 2);
    expect(both[1]).toBeLessThan(free[1] - 0.01);
  });

  it("solo in rientro frena il rientro e non l'uscita", () => {
    const free = times(cyl()), back = times(cyl({ load_profile: "0 mm: 250 N", load_profile_side: "in" }));
    expect(back[0]).toBeCloseTo(free[0], 2);
    expect(back[1]).toBeGreaterThan(free[1] + 0.02);
  });

  it("la resistenza ferma lo stelo ma non lo spinge indietro quando la pressione scende", () => {
    const run = (side?: string) => {
      const s = sim(doc(
        [
          { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
          { id: "V1", type: "directional_valve", function: "3/2", actuation_14: "solenoid", actuation_12: "spring" },
          { id: "C1", type: "single_acting_cylinder", spring_return: "no", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" },
            load_profile: "0 mm: 0 N; 100 mm: 1000 N", load_profile_side: side },
        ],
        [["P.1", "V1.1"], ["V1.2", "C1.A"]],
      ));
      s.setCommand("V1", "14", true); s.advance(2);
      const stop = s.cylinder("C1")!.fraction;
      s.setCommand("V1", "14", false); s.advance(2);
      return [stop, s.cylinder("C1")!.fraction] as const;
    };
    const [stop, after] = run("out");
    expect(stop).toBeGreaterThan(0.35);
    expect(stop).toBeLessThan(0.6);
    expect(after).toBeCloseTo(stop, 3);
    expect(run()[1]).toBeLessThan(0.05);
  });

  it("si legge dal file, si controlla e si riscrive solo quando serve", () => {
    expect(buildComponent(cyl({ load_profile: press })).loadProfileSide).toBeUndefined();
    expect(buildComponent(cyl({ load_profile: press, load_profile_side: "in" })).loadProfileSide).toBe("in");
    expect(() => buildComponent(cyl({ load_profile: press, load_profile_side: "su" }))).toThrow(/verso/);
    expect(() => buildComponent(cyl({ load_profile: "0: -10", load_profile_side: "out" }))).toThrow(/negativa/);
    expect(() => buildComponent(cyl({ load_profile: "0: -10" }))).not.toThrow();
    const c = cyl({ load_profile: press, load_profile_side: "out" }), cfg = cylinderConfigOf(c);
    expect(applyCylinderConfig(c, cfg)).toMatchObject({ load_profile: press, load_profile_side: "out" });
    expect(applyCylinderConfig(c, { ...cfg, profile: [] }).load_profile_side).toBeUndefined();
    expect(applyCylinderConfig(c, { ...cfg, profileSide: "both" })).not.toHaveProperty("load_profile_side");
    expect(applyCylinderConfig(c, { ...cfg, kind: "rotary_double" })).not.toHaveProperty("load_profile_side");
  });

  it("si adatta a una corsa più corta tenendo la forza a fine corsa", () => {
    expect(fitProfile(profileRows(press), 0.08)).toEqual([["0 mm", "0 N"], ["60 mm", "0 N"], ["80 mm", "200 N"]]);
    expect(fitProfile(profileRows(press), 0.1)).toBeNull();
  });

  it("la spinta di confronto cresce con l'area e il punto di arresto è quello della simulazione", () => {
    const t = netThrust(cyl(), 6e5)!;
    // 6 bar su Ø32: 482,5 N, meno il 3 % delle guarnizioni e 5 N di attrito
    expect(t.out).toBeCloseTo(482.55 * 0.97 - 5, 0);
    expect(t.back).toBeCloseTo(482.55 * (1 - (12 / 32) ** 2) * 0.97 - 5, 0);
    const big = netThrust(cyl({ params: { bore: "64 mm", rod: "24 mm", stroke: "100 mm" } }), 6e5)!;
    expect((big.out + 5) / (t.out + 5)).toBeCloseTo(4, 5);
    const profile = "0 mm: 0 N; 100 mm: 1000 N", pts = parseLoadProfile(profile, 0.1);
    const s = rig(cyl({ load_profile: profile, load_profile_side: "out" }));
    s.setCommand("V1", "14", true); s.advance(4);
    const stop = stallPoint(pts, "out", 0.1, t, "out")!;
    expect(Math.abs(s.cylinder("C1")!.fraction * 0.1 - stop)).toBeLessThan(0.002);
    expect(stallPoint(pts, "out", 0.1, t, "back")).toBeNull();
    expect(stallPoint(parseLoadProfile("0: 100", 0.1), "both", 0.1, t, "out")).toBeNull();
    expect(stallPoint(parseLoadProfile("0: 500", 0.1), "in", 0.1, t, "back")).toBe(0.1);
  });

  it("nel semplice effetto spinge l'aria da un lato e la molla dall'altro", () => {
    const base = { bore: "32 mm", rod: "12 mm", stroke: "50 mm", spring_force: "40 N" };
    const push = netThrust({ id: "C1", type: "single_acting_cylinder", params: base }, 6e5)!;
    expect(push.back).toBeCloseTo(35, 5);
    expect(push.out).toBeCloseTo(482.55 * 0.97 - 45, 0);
    const pull = netThrust({ id: "C1", type: "single_acting_cylinder", single_kind: "pull", params: base }, 6e5)!;
    expect(pull.out).toBeCloseTo(35, 5);
    expect(pull.back).toBeGreaterThan(300);
  });
});

describe("configuratore dei cilindri", () => {
  it("cambia tipo tenendo le misure e togliendo quello che il nuovo tipo non ha", () => {
    const c: ComponentData = { id: "C1", type: "double_acting_cylinder", label: "Spintore", code: "DSBC-32",
      cushioning: "both", magnet: "yes",
      params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm", cushion_length: "20 mm", mass: "2 kg" } };
    const cfg = cylinderConfigOf(c);
    expect(cfg.kind).toBe("double");
    const s = applyCylinderConfig(c, { ...cfg, kind: "single_pull" });
    expect(s.type).toBe("single_acting_cylinder");
    expect(s.single_kind).toBe("pull");
    expect(s.cushioning).toBeUndefined();
    expect(s.params).toEqual({ bore: "32 mm", rod: "12 mm", stroke: "100 mm", mass: "2 kg" });
    expect(s.code).toBe("DSBC-32");
    expect(() => buildComponent(s)).not.toThrow();
    const r = applyCylinderConfig(c, { ...cfg, kind: "rodless", coupling: "magnetic" });
    expect(r.params?.rod).toBeUndefined();
    expect(r.rodless_kind).toBe("magnetic");
    expect(() => buildComponent(r)).not.toThrow();
    expect(geometry({ ...r, cushioning: "none" }).svg.match(/<polygon/g)).toHaveLength(2); // i due magneti, nel pistone e nel carrello
    const back = cylinderConfigOf(applyCylinderConfig(c, { ...cfg, params: { ...cfg.params, stroke: "160" } }));
    expect(back.params.stroke).toBe("160 mm");
  });

  it("scrive e rilegge il profilo, con le unità principali", () => {
    expect(profileText([["0", "0"], ["50", "200 N"], ["", ""]])).toBe("0 mm: 0 N; 50 mm: 200 N");
    expect(profileRows("0 mm: 0 N; 50 mm: 200 N")).toEqual([["0 mm", "0 N"], ["50 mm", "200 N"]]);
  });

  it("ogni variante si applica, si rilegge uguale e si simula", () => {
    const from: ComponentData = { id: "C1", type: "double_acting_cylinder", code: "X-1",
      params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } };
    for (const { id } of CYLINDER_FAMILIES) for (const [kind] of FAMILY_KINDS[id]) {
      const out = applyCylinderConfig(from, { ...cylinderConfigOf(from), kind, look: "file" });
      expect(cylinderConfigOf(out).kind, kind).toBe(kind);
      expect(out.look).toBe("file");
      expect(out.code).toBe("X-1");
      expect(() => buildComponent(out), kind).not.toThrow();
      const r = compileSim(doc([{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } }, out],
        Object.keys(geometry(out).ports).map((p): [string, string] => ["P.1", `C1.${p}`])));
      expect(r.ok, kind).toBe(true);
    }
  });

  it("scrive le opzioni nuove solo quando servono e tiene gli ammortizzi dei due lati", () => {
    const c: ComponentData = { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } };
    const cfg = cylinderConfigOf(c);
    const plain = applyCylinderConfig(c, cfg);
    for (const k of ["look", "cushion_fixed", "stroke_adjust", "grip"] as const) expect(plain[k]).toBeUndefined();
    const mixed = applyCylinderConfig(c, { ...cfg, cap: "fixed", rod: "adjustable", strokeAdjust: true });
    expect(mixed).toMatchObject({ cushioning: "both", cushion_fixed: "cap", stroke_adjust: "yes" });
    expect(cylinderConfigOf(mixed)).toMatchObject({ cap: "fixed", rod: "adjustable", strokeAdjust: true });
    expect(describeComponent(mixed)).toMatch(/ammortizzo posteriore non regolabile/);
    expect(describeComponent(mixed)).toMatch(/corsa regolabile/);
    expect(describeComponent(plain)).toBe("Cilindro doppio effetto");
  });

  it("corsa regolabile: corsa di lavoro più corta, camera A più grande, quota oltre la corsa segnalata", () => {
    const c: ComponentData = { id: "C1", type: "double_acting_cylinder", stroke_adjust: "yes",
      params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm", stroke_reduction: "30 mm" } };
    expect(workingStroke(buildComponent(c))).toBeCloseTo(0.07);
    const run = (x: ComponentData) => {
      const s = sim(withValve52(x)); s.setCommand("V1", "14", true); s.advance(5); return s.cylinder("C1")!;
    };
    expect(run(c).x).toBeCloseTo(0.07, 4);
    expect(run({ ...c, stroke_adjust: "no" }).x).toBeCloseTo(0.1, 4);
    expect(() => buildComponent({ ...c, params: { ...c.params, stroke_reduction: "100 mm" } })).toThrow();
  });

  it("ammortizzo non regolabile: frena come la vite al 30 % e non si regola", () => {
    const c = (extra: Partial<ComponentData>, params = {}): ComponentData => ({ id: "C1", type: "double_acting_cylinder",
      cushioning: "both", ...extra, params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm", mass: "2 kg", ...params } });
    const run = (x: ComponentData) => { const s = sim(withValve52(x)); s.setCommand("V1", "14", true); s.advance(0.25); return s; };
    const fixed = run(c({ cushion_fixed: "both" }, { cushion_opening_rod: "5 %" })), at30 = run(c({}));
    expect(fixed.cylinder("C1")!.x).toBeCloseTo(at30.cylinder("C1")!.x, 9);
    expect(fixed.tunable("C1", "cushion_opening_rod")).toBeFalsy();
    expect(at30.tunable("C1", "cushion_opening_rod")).toBeTruthy();
  });

  it("pinza con presa dall'interno: stessa corsa, disegno del file", () => {
    const g = (grip?: "internal"): ComponentData => ({ id: "C1", type: "gripper", ...(grip ? { grip } : {}), params: { bore: "20 mm", stroke: "10 mm" } });
    const run = (x: ComponentData) => { const s = sim(withValve52(x)); s.setCommand("V1", "14", true); s.advance(2); return s.cylinder("C1")!.x; };
    expect(run(g("internal"))).toBeCloseTo(run(g()), 9);
    expect(geometry(g("internal")).svg).not.toBe(geometry(g()).svg);
  });
});
