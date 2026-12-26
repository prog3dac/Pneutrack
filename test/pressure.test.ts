// Pressioni implicite: nodi piccoli tra passaggi grandi, bilancio di massa, attrito da fermo.
import { describe, expect, it } from "vitest";
import type { CircuitDoc } from "../src/model/circuit";
import { compileSim } from "../src/sim/network";
import { DT, Simulator } from "../src/sim/simulator";
import { P_ATM, RHO_ANR } from "../src/solver/constants";
import { iso6358MassFlow } from "../src/solver/flow";

type Raw = CircuitDoc["components"][number];
const comp = (id: string, type: string, params: Record<string, string> = {}, options: Partial<Raw> = {}): Raw => ({ id, type, params, ...options });
const sim = (components: Raw[], links: [string, string][]) => {
  const r = compileSim({ components, connections: links.map(([from, to]) => ({ from, to })) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
};
const hole = (id: string, C: number) => comp(id, "fixed_orifice", { diameter: "1 mm", conductance: `${C} dm3/(s·bar)` });
const cylinder = (params: Record<string, string> = {}) => comp("C", "double_acting_cylinder", { bore: "32 mm", rod: "12 mm", stroke: "100 mm", ...params });
const valve = (params: Record<string, string> = {}) => comp("V", "directional_valve", params, { function: "5/2", actuation_14: "solenoid", actuation_12: "spring" });

describe("nodi piccoli tra passaggi grandi", () => {
  it.each([2, 20, 60, 1000])("una linea chiusa dopo un orifizio da C = %i arriva alla pressione di rete, senza portata", (C) => {
    const s = sim([comp("P", "pressure_source", { pressure: "6 bar" }), hole("R", C), comp("M", "pressure_gauge")], [["P.1", "R.1"], ["R.2", "M.1"]]);
    s.advance(0.1);
    expect(s.gauge("M.1")).toBeCloseTo(6, 4);
    expect(s.airFlow()).toBeCloseTo(0, 3);
    expect(s.unresolved).toBe(0);
  });

  it("filtro da 4100 Nl/min, riduttore e valvola chiusa: 8 bar a monte, 6 a valle, consumo a riposo zero", () => {
    const s = sim([comp("P", "pressure_source", { pressure: "8 bar" }), comp("F", "air_filter", { flow: "4100 Nl/min" }),
      comp("R", "frl_unit", { setpoint: "6 bar", flow: "4500 Nl/min" }), valve({ conductance: "4.5 dm3/(s·bar)" }), cylinder()],
      [["P.1", "F.1"], ["F.2", "R.1"], ["R.2", "V.1"], ["V.4", "C.A"], ["V.2", "C.B"]]);
    s.advance(0.8);
    expect(s.gauge("F.2")).toBeCloseTo(8, 3);
    expect(s.gauge("R.2")).toBeCloseTo(6, 2);
    expect(s.restFlow()!).toBeLessThan(0.01);
  });

  it("due orifizi grandi in serie: stessa portata ISO 6358 in entrambi", () => {
    const s = sim([comp("P", "pressure_source", { pressure: "6 bar" }), hole("A", 100), hole("B", 60), comp("S", "exhaust")],
                  [["P.1", "A.1"], ["A.2", "B.1"], ["B.2", "S.1"]]);
    s.advance(0.05);
    const p = s.pressures()[s.net.portNode["A.2"]!]!, b = s.net.orifices[0]!.bcrit;
    const q = (m: number) => (m / RHO_ANR) * 60000;
    const qa = q(iso6358MassFlow(P_ATM + 6e5, p, 100e-8, b)), qb = q(iso6358MassFlow(p, P_ATM, 60e-8, b));
    expect(qa / qb).toBeCloseTo(1, 4);
    expect(s.airFlow() / qa).toBeCloseTo(1, 4);
  });
});

it("l'aria contata è la portata sommata nel tempo", () => {
  const s = sim([comp("P", "pressure_source", { pressure: "6 bar" }), valve(), cylinder()], [["P.1", "V.1"], ["V.4", "C.A"], ["V.2", "C.B"]]);
  s.setCommand("V", "14", true);
  let sum = 0;
  for (let i = 0; i < 2000; i++) { s.advance(DT); sum += (s.airFlow() / 60) * DT; }
  expect(s.cylinder("C")!.fraction).toBe(1);
  expect(sum).toBeCloseTo(s.airUsed(), 9);
});

it("sotto l'attrito lo stelo resta fermo, senza scivolare", () => {
  const still = (mass: string) => {
    const s = sim([comp("P", "pressure_source", { pressure: "6 bar" }), valve(),
      cylinder({ mass, friction: "50 N", mounting_angle: "90 deg" })], [["P.1", "V.1"], ["V.4", "C.A"], ["V.2", "C.B"]]);
    s.setCommand("V", "14", true);
    while (s.cylinder("C")!.fraction < 0.5) s.advance(1e-3);
    // tolta l'aria a metà corsa: le due camere si svuotano e resta solo il peso
    s.setTunable("P", "pressure", 0);
    s.advance(3);
    const x = s.cylinder("C")!.x;
    s.advance(5);
    return x - s.cylinder("C")!.x;
  };
  expect(still("2 kg")).toBe(0); // 20 N contro 50 N di attrito
});
