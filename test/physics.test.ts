// Modello fisico: consumo d'aria isotermo, volume morto e tempo di commutazione.
import { describe, expect, it } from "vitest";
import type { CircuitDoc } from "../src/model/circuit";
import { build } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { DT, Simulator } from "../src/sim/simulator";
import { P_ATM, R_AIR, RHO_ANR } from "../src/solver/constants";

type Raw = CircuitDoc["components"][number];
const network = (components: Raw[], links: [string, string][]) => {
  const r = compileSim({ components, connections: links.map(([from, to]) => ({ from, to })) });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.network;
};
const sim = (components: Raw[], links: [string, string][]) => new Simulator(network(components, links));
const P: Raw = { id: "P", type: "pressure_source", params: { pressure: "6 bar" } };
const valve = (extra: Partial<Raw> = {}): Raw =>
  ({ id: "V", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring", ...extra });
const cylinder = (params: Record<string, string> = {}): Raw =>
  ({ id: "C", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm", ...params } });
const links: [string, string][] = [["P.1", "V.1"], ["V.4", "C.A"], ["V.2", "C.B"]];
/** aria [Nl] per riempire `volume` [m³] di 6 bar a 20 °C */
const normalLitres = (volume: number) => (6e5 * volume) / (R_AIR * 293.15) / RHO_ANR * 1000;

describe("consumo d'aria", () => {
  it("un serbatoio prende l'aria che contiene a 20 °C", () => {
    const s = sim([P, { id: "S", type: "air_reservoir", params: { volume: "1 l" } }], [["P.1", "S.1"]]);
    s.advance(1);
    expect(s.airUsed()).toBeCloseTo(0, 6); // collegato senza orifizi sta già alla pressione di rete
    const t = sim([P, valve({ function: "3/2" }), { id: "S", type: "air_reservoir", params: { volume: "1 l" } }],
                  [["P.1", "V.1"], ["V.2", "S.1"]]);
    t.setCommand("V", "14", true);
    t.advance(5);
    // un litro più il nodo di raccordo da 1 cm³
    expect(t.airUsed() / normalLitres(1.001e-3)).toBeCloseTo(1, 3);
  });

  it("un ciclo consuma l'aria delle due camere, volumi morti compresi", () => {
    const s = sim([P, valve(), cylinder({ dead_volume: "8 cm3" })], links);
    s.advance(1);
    const start = s.airUsed();
    s.setCommand("V", "14", true); s.advance(1.5);
    s.setCommand("V", "14", false); s.advance(1.5);
    const A1 = (Math.PI * 0.032 ** 2) / 4, A2 = A1 - (Math.PI * 0.012 ** 2) / 4;
    // il volume spazzato si riempie da zero a 7 bar assoluti, quello morto (con il nodo da 1 cm³) sale di 6 bar
    const swept = (A1 + A2) * 0.1 * (6e5 + P_ATM) / 6e5, dead = 2 * (8e-6 + 1e-6);
    expect((s.airUsed() - start) / normalLitres(swept + dead)).toBeCloseTo(1, 2);
  });
});

describe("volume morto", () => {
  it("cresce con l'area della camera e si può scrivere", () => {
    const dead = (params: Record<string, string>) => network([P, valve(), cylinder(params)], links).cylinders[0]!;
    const small = dead({ bore: "16 mm", rod: "6 mm" }), large = dead({ bore: "160 mm", rod: "40 mm" });
    expect(large.Vcap0 / small.Vcap0).toBeCloseTo(100, 6);
    expect(large.Vrod0 / large.Vcap0).toBeCloseTo(large.A2 / large.A1, 9);
    expect(dead({}).Vcap0 * 1e6).toBeCloseTo(4.83, 1);
    expect(dead({ dead_volume: "12 cm3" }).Vrod0).toBeCloseTo(12e-6, 12);
  });
});

describe("tempo di commutazione", () => {
  /** tempo tra comando e cambio di casella [s] */
  const delay = (extra: Partial<Raw>) => {
    const s = sim([P, valve(extra), cylinder()], links);
    s.setCommand("V", "14", true);
    const t = s.t;
    while (s.valvePosition("V") !== "14" && s.t < 1) s.advance(DT);
    return s.t - t;
  };
  it("vale 10 ms con un solenoide, zero con un comando manuale, o il valore scritto", () => {
    expect(delay({})).toBeCloseTo(0.01, 3);
    expect(delay({ actuation_14: "manual" })).toBe(0);
    expect(delay({ params: { switching_time: "25 ms" } })).toBeCloseTo(0.025, 3);
    expect(delay({ params: { switching_time: "0 ms" } })).toBe(0);
  });

  it("un impulso più breve non fa commutare la bistabile, uno più lungo sì", () => {
    const after = (pulse: number) => {
      const s = sim([P, valve({ actuation_12: "solenoid" }), cylinder()], links);
      s.setCommand("V", "14", true); s.advance(pulse);
      s.setCommand("V", "14", false); s.advance(0.1);
      return s.valvePosition("V");
    };
    expect(after(0.005)).toBe("12");
    expect(after(0.02)).toBe("14");
  });

  it("una valvola che toglie aria al proprio pilotaggio oscilla ai suoi tempi, non a ogni passo", () => {
    // a riposo l'uscita 2 è in pressione: pilota il lato 14 e si toglie l'aria da sola
    const s = sim([P, valve({ actuation_14: "pilot", params: { min_pressure: "3 bar" } }), { id: "T", type: "plug" }], [["P.1", "V.1"], ["V.2", "V.14"], ["V.4", "T.1"]]);
    let changes = 0, last = s.valvePosition("V");
    while (s.t < 1) { s.advance(DT); const p = s.valvePosition("V"); if (p !== last) changes++; last = p; }
    expect(changes).toBeGreaterThan(2);
    expect(changes).toBeLessThanOrEqual(100); // al più una ogni 10 ms
  });
});

it("un tempo di commutazione zero è valido, uno negativo no", () => {
  const errors = (time: string) => {
    const r = build({ components: [P, valve({ params: { switching_time: time } })], connections: [{ from: "P.1", to: "V.1" }] });
    return JSON.stringify(r);
  };
  expect(errors("0 ms")).not.toContain("switching_time: deve");
  expect(errors("-1 ms")).toContain("switching_time: deve");
});
