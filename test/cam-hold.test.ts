// Finecorsa e sensori con la commutazione mantenuta oltre il punto (`cam_hold`, `cam_14_hold`, `cam_12_hold`).
import { describe, expect, it } from "vitest";
import { camHeld, camLabel, formatHold, holdProblem, newLatch, parseHold, type Cam, type CamKind } from "../src/model/cams";
import { buildComponent, type ComponentData } from "../src/model/components";
import { applyLinkChanges, linkChanges, linkSummary, linkTargets, rowHold, rowOf, rowWarning } from "../src/model/cylinderLinks";
import { analyze } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { geometry } from "../src/ui/symbols";

type C = ComponentData;
const src = (): C => ({ id: "P", type: "pressure_source", params: { pressure: "6 bar" } });
const valve = (): C => ({ id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" });
const cyl = (): C => ({ id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } });
const roller = (cam: string, hold?: string, act = "mechanical"): C =>
  ({ id: "S1", type: "directional_valve", function: "3/2", actuation_14: act, actuation_12: "spring", cam_14: cam, ...(hold ? { cam_14_hold: hold } : {}) });
const pneu: [string, string][] = [["P.1", "V1.1"], ["V1.4", "C1.A"], ["V1.2", "C1.B"]];

function sim(components: C[], wires: [string, string][]) {
  const r = compileSim({ components, connections: wires.map(([from, to]) => ({ from, to })) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
}
/** Andata, sosta e ritorno: posizioni [mm] in cui `on` passa da falso a vero e da vero a falso, con il verso. */
function edges(s: Simulator, on: () => boolean) {
  const out: string[] = [];
  let was = on();
  for (const go of [true, false]) {
    s.setCommand("V1", "14", go);
    for (let i = 0; i < 4000; i++) {
      s.advance(0.0002);
      if (on() !== was) { was = !was; out.push(`${was ? "on" : "off"} ${go ? "uscita" : "rientro"} ${(s.cylinder("C1")!.x * 1000).toFixed(1)}`); }
    }
  }
  return out;
}
const near = (e: string | undefined, what: string, x: number, tol = 1) => {
  expect(e?.startsWith(what), `${e} / ${what}`).toBe(true);
  expect(Math.abs(Number(e!.split(" ")[2]) - x), e).toBeLessThanOrEqual(tol);
};
/** Stato lungo una sequenza di quote in mm. */
const path = (cam: Cam, kind: CamKind, xs: number[]) => {
  const l = newLatch();
  return xs.map((x) => (camHeld(cam, kind, x / 1000, l) ? 1 : 0)).join("");
};

describe("testo della commutazione mantenuta", () => {
  it("lato e rilascio", () => {
    expect(parseHold("+")).toEqual({ side: "+", release: 0.001 });
    expect(parseHold("- 2 mm")).toEqual({ side: "-", release: 0.002 });
    expect(parseHold("+0,5")!.release).toBeCloseTo(0.0005, 12);
    for (const bad of ["", "2 mm", "+ 0 mm", "+ 3 bar", "++", "+ x"]) expect(parseHold(bad), bad).toBeNull();
    expect(formatHold("+")).toBe("+");
    expect(formatHold("-", "2")).toBe("- 2 mm");
  });
  it("sigla accanto al simbolo", () => {
    expect(camLabel("C1@60 mm", "+")).toBe("C1@60>");
    expect(camLabel("C1-@60 mm", "-")).toBe("C1-@60<");
    expect(camLabel("C1+", "+")).toBe("C1+");
    expect(geometry(roller("C1@60 mm", "+")).svg).toContain(">C1@60&#62;<");
    expect(geometry({ id: "B1", type: "proximity_sensor", cam: "C1@60 mm", cam_hold: "+" }).svg, "reed").toContain(">C1@60<");
  });
  it("il componente la legge; a fine corsa e nel reed non ha effetto", () => {
    expect(buildComponent(roller("C1@60 mm", "- 2 mm")).cam_14!.hold).toEqual({ side: "-", release: 0.002 });
    expect(buildComponent(roller("C1+", "+")).cam_14!.hold).toBeUndefined();
    expect(buildComponent({ id: "B1", type: "proximity_sensor", cam: "C1@60 mm", cam_hold: "+" }).cam!.hold).toBeUndefined();
    expect(() => buildComponent(roller("C1@60 mm", "boh"))).toThrow(/commutazione mantenuta/);
  });
});

describe("regola", () => {
  const at = (side: "+" | "-", dir?: "+" | "-"): Cam => ({ cylinder: "C1", at: 0.06, hold: { side, release: 0.001 }, ...(dir ? { dir } : {}) });
  it("rullo: livello con isteresi, nei due lati", () => {
    expect(path(at("+"), "roller", [0, 59, 60, 80, 100, 60, 59.5, 59, 60])).toBe("001111101");
    expect(path(at("-"), "roller", [0, 60, 60.5, 61, 100, 60.5, 60])).toBe("1110001");
  });
  it("leva: scatta solo passando il punto nel suo verso, tiene da ferma, si rilascia all'inversione", () => {
    expect(path(at("+", "+"), "oneway", [0, 60, 80, 80, 79.5, 80, 100, 100, 99, 100, 60, 0, 60])).toBe("0111111100001");
    expect(path(at("-", "-"), "oneway", [0, 60, 100, 60, 0, 0, 1])).toBe("0001110");
    expect(path(at("+", "+"), "oneway", [80, 90, 100]), "già oltre il punto alla partenza").toBe("000");
  });
  it("segnala i punti in cui non può commutare o rilasciarsi", () => {
    const p = (x: number, side: "+" | "-", kind: CamKind) => holdProblem({ cylinder: "C1", at: x, hold: { side, release: 0.001 } }, kind, 0.1);
    expect(p(0.0005, "+", "roller")).toMatch(/sempre commutato/);
    expect(p(0.1, "-", "roller")).toMatch(/sempre commutato/);
    expect(p(0.001, "+", "roller")).toBeNull();
    expect(p(0.1, "+", "roller")).toBeNull();
    expect(p(0, "+", "oneway")).toMatch(/non scatta/);
    expect(p(0.0005, "+", "oneway")).toBeNull();
  });
});

describe("simulazione", () => {
  const withGauge = (c: C) => sim([src(), valve(), cyl(), c, { id: "M", type: "pressure_gauge" }], [...pneu, ["P.1", "S1.1"], ["S1.2", "M.1"]]);
  const s1 = (s: Simulator) => () => s.valvePosition("S1") === "14";

  it("valvola a rullo: commutata dal punto fino al ritorno", () => {
    const s = withGauge(roller("C1@60 mm", "+")), e = edges(s, s1(s));
    expect(e).toHaveLength(2);
    near(e[0], "on uscita", 60);
    near(e[1], "off rientro", 59);
  });
  it("leva in uscita e in rientro", () => {
    const a = withGauge(roller("C1+@60 mm", "+", "roller_oneway")), e = edges(a, s1(a));
    expect(e).toHaveLength(2);
    near(e[0], "on uscita", 60);
    near(e[1], "off rientro", 99);
    const b = withGauge(roller("C1-@60 mm", "-", "roller_oneway")), f = edges(b, s1(b));
    expect(f).toHaveLength(1);
    near(f[0], "on rientro", 60);
    expect(s1(b)(), "resta commutata con lo stelo rientrato").toBe(true);
  });
  it("la leva vede il passaggio anche se il lato è già comandato a mano", () => {
    const s = withGauge({ ...roller("C1+@60 mm", "+", "manual"), aux_14: "roller_oneway" });
    s.setCommand("S1", "14", true);
    s.setCommand("V1", "14", true);
    s.advance(1);
    s.setCommand("S1", "14", false);
    s.advance(0.1);
    expect(s.valvePosition("S1")).toBe("14");
  });
  it("finecorsa elettrico, leva elettrica e sensori", () => {
    const loads = ["H1", "H2", "H3", "H4"];
    const s = sim([src(), valve(), cyl(), { id: "G", type: "electric_supply", params: { voltage: "24 V" } },
      { id: "S2", type: "limit_switch", contact: "no", cam: "C1@60 mm", cam_hold: "+" },
      { id: "S3", type: "limit_switch", contact: "no", switch_actuation: "roller_oneway", cam: "C1+@60 mm", cam_hold: "+" },
      { id: "B1", type: "proximity_sensor", sensor_kind: "inductive", cam: "C1@60 mm", cam_hold: "+" },
      { id: "B2", type: "proximity_sensor", sensor_kind: "reed", cam: "C1@60 mm", cam_hold: "+" },
      ...loads.map((id) => ({ id, type: "signal_lamp" }))],
    [...pneu, ["G.+", "S2.13"], ["S2.14", "H1.X1"], ["G.+", "S3.13"], ["S3.14", "H2.X1"],
     ["G.+", "B1.BN"], ["B1.BU", "G.0V"], ["B1.BK", "H3.X1"], ["G.+", "B2.BN"], ["B2.BU", "G.0V"], ["B2.BK", "H4.X1"],
     ...loads.map((h): [string, string] => [`${h}.X2`, "G.0V"])]);
    const lit = () => loads.map((h) => (s.electricState()!.energized.has(h) ? 1 : 0)).join("");
    expect(lit()).toBe("0000");
    s.setCommand("V1", "14", true);
    s.advance(1);
    expect(lit(), "a fine corsa").toBe("1110");
    s.setCommand("V1", "14", false);
    while (s.cylinder("C1")!.x > 0.08) s.advance(0.001);
    expect(lit(), "in rientro a 80 mm").toBe("1010");
    s.advance(1);
    expect(lit()).toBe("0000");
  });
  it("strozzatore a rullo: mantenuto frena fino a fine corsa", () => {
    const arrival = (hold?: string) => {
      const s = sim([src(), valve(), cyl(), { id: "RF", type: "roller_flow_control", cam_14: "C1@60 mm", ...(hold ? { cam_14_hold: hold } : {}),
        params: { conductance: "0.2 dm3/(s·bar)" } }], [["P.1", "V1.1"], ["V1.4", "C1.A"], ["C1.B", "RF.1"], ["RF.2", "V1.2"]]);
      s.advance(2);
      s.setCommand("V1", "14", true);
      let v = 0;
      for (let i = 0; i < 20000 && s.cylinder("C1")!.fraction < 1; i++) { v = s.cylinder("C1")!.v; s.advance(0.0005); }
      expect(s.cylinder("C1")!.fraction).toBe(1);
      return v;
    };
    expect(arrival("+")).toBeLessThan(arrival() / 3);
  });
});

describe("validazione e scheda del cilindro", () => {
  it("avvisi", () => {
    const codes = (c: C) => analyze({ components: [cyl(), c], connections: [] }).issues.map((i) => i.code).filter((c) => c.startsWith("CAM_"));
    expect(codes(roller("C1@60 mm", "+"))).toEqual([]);
    expect(codes(roller("C1@0.5 mm", "+"))).toEqual(["CAM_HOLD"]);
    expect(codes(roller("C1@60 mm", undefined, "roller_oneway"))).toEqual(["CAM_NO_DIRECTION"]);
    expect(codes(roller("C1+@60 mm", undefined, "roller_oneway"))).toEqual([]);
    expect(codes({ id: "S2", type: "limit_switch", switch_actuation: "roller_oneway", cam: "C1@60 mm" })).toEqual(["CAM_NO_DIRECTION"]);
  });
  it("legge, cambia e toglie la commutazione mantenuta senza toccare il resto", () => {
    const c = roller("C1@60 mm", "+ 2 mm"), t = linkTargets([c])[0]!, row = rowOf(t);
    expect([row.hold, row.release]).toEqual(["+", "2"]);
    expect(linkSummary(t, 0.1)).toMatch(/60 mm dal fondello \(60 %\), mantenuto oltre il punto in uscita/);
    expect(linkChanges("C1", [t], [row], [{ ...row }])).toEqual([]);
    const apply = (after: Partial<typeof row>) => applyLinkChanges(() => c, linkChanges("C1", [t], [row], [{ ...row, ...after }]));
    apply({ hold: "-", release: "" });
    expect([c.cam_14, c.cam_14_hold]).toEqual(["C1@60 mm", "-"]);
    apply({ mode: "+" });
    expect([c.cam_14, c.cam_14_hold]).toEqual(["C1+", undefined]);
    c.cam_14_hold = "+";
    applyLinkChanges(() => c, linkChanges("C1", [t], [row], []));
    expect([c.cam_14, c.cam_14_hold]).toEqual([undefined, undefined]);
  });
  it("leva: una riga nuova ha il verso, il mantenuto lo segue; il reed non si mantiene", () => {
    const t = linkTargets([{ ...roller("", undefined, "roller_oneway"), cam_14: undefined }])[0]!, row = rowOf(t);
    expect(row.dir).toBe("+");
    expect(rowHold({ ...row, mode: "at", at: "60", dir: "-", hold: "+" }, "oneway")).toBe("-");
    expect(rowWarning({ ...row, mode: "at", at: "60", dir: "" }, t, 0.1)).toMatch(/direzione/);
    const sensor = (sensor_kind?: string) => linkTargets([{ id: "B1", type: "proximity_sensor", ...(sensor_kind ? { sensor_kind } : {}) }])[0]!.holdable;
    expect([sensor(), sensor("reed"), sensor("inductive"), sensor("capacitive"), sensor("optical")]).toEqual([false, false, true, true, true]);
  });
});
