// Perdite del circuito: componente «Perdita» e linee con la perdita dei raccordi (orifizio ISO 6358 verso l'atmosfera).
import { describe, expect, it } from "vitest";
import type { CircuitDoc, ConnectionData } from "../src/model/circuit";
import { dissolveJunction, splitConnection } from "../src/model/junctions";
import { combineLeaks, parseLeak } from "../src/model/tubes";
import { analyze } from "../src/model/validation";
import { cycles } from "../src/sim/measures";
import { Recorder } from "../src/sim/recorder";
import { compileSim, lineLeakKey } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { orificeConductance } from "../src/solver/flow";
import { P_ATM } from "../src/solver/constants";

type Data = Pick<CircuitDoc, "components" | "connections">;
const sim = (data: Data) => {
  const r = compileSim(data);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
};
/** portata sonica attesa [Nl/min] di un foro `dmm` a monte della pressione relativa `bar` */
const choked = (dmm: number, bar: number) => orificeConductance(dmm / 1000) * (P_ATM + bar * 1e5) * 1000 * 60;

/** serbatoio alimentato attraverso un tubo, con la perdita sul serbatoio */
const tank = (leak: string, extra: Partial<ConnectionData> = {}): Data => ({
  components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "SB", type: "air_reservoir", params: { volume: "1 l" } },
    { id: "L1", type: "leak", params: { diameter: leak } }],
  connections: [{ from: "P.1", to: "SB.1", tube: { inner_diameter: "6 mm", length: "1 m" }, ...extra },
    { from: "SB.2", to: "L1.1" }],
});

/** cilindro comandato da una 5/2, con la linea della camera A che perde */
const cylinder = (leak?: string): Data => ({
  components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" },
    { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "50 mm" } }],
  connections: [{ from: "P.1", to: "V1.1" }, { from: "V1.4", to: "C1.A", ...(leak ? { leak } : {}) },
    { from: "V1.2", to: "C1.B" }],
});

describe("conduttanza di un foro", () => {
  it("C ≈ 0,128 · d² dm³/(s·bar) con d in mm, come gli ugelli", () => {
    expect(orificeConductance(1e-3) / 1e-8).toBeCloseTo(0.128, 6);
    expect(orificeConductance(2e-3) / orificeConductance(1e-3)).toBeCloseTo(4, 9);
  });
});

describe("componente Perdita", () => {
  it("a regime perde la portata sonica del suo foro e la pressione resta sotto l'alimentazione", () => {
    const s = sim(tank("1 mm"));
    s.advance(3);
    const q = s.leakFlow("L1")!;
    // la perdita a valle del tubo: la pressione è di poco sotto i 6 bar, la portata vicina a quella sonica
    expect(q).toBeGreaterThan(0.9 * choked(1, 6));
    expect(q).toBeLessThan(choked(1, 6) + 0.5);
    expect(q).toBeGreaterThan(40);
    expect(s.gauge("SB.1")).toBeLessThan(6);
    // tutta l'aria che esce dall'alimentazione a regime va nella perdita
    expect(s.airFlow()).toBeCloseTo(q, 0);
    expect(s.leakFlow()).toBeCloseTo(q, 9);
  });

  it("la portata scala con l'area del foro", () => {
    const a = sim(tank("0.5 mm")), b = sim(tank("1 mm"));
    a.advance(3); b.advance(3);
    expect(b.leakFlow("L1")! / a.leakFlow("L1")!).toBeCloseTo(4, 1);
  });

  it("l'aria persa è l'integrale della portata persa", () => {
    const s = sim(tank("1 mm"));
    s.advance(2);
    const v0 = s.leakVolume("L1")!;
    s.advance(1);
    expect(s.leakVolume("L1")! - v0).toBeCloseTo(s.leakFlow("L1")! / 60, 1);
  });

  it("le perdite non sono misuratori di portata", () => {
    const s = sim(tank("1 mm"));
    expect(s.meters()).toEqual([]);
    expect(s.meterFlow("L1")).toBeUndefined();
    expect(s.leakFlow("SB")).toBeUndefined();
    expect(s.net.leaks).toEqual([{ key: "L1", kind: "component", ref: "L1" }]);
  });

  it("su una linea in vuoto l'aria entra: la perdita conta positiva", () => {
    const s = sim({
      components: [{ id: "PV", type: "vacuum_pump", params: { vacuum: "0.8 bar" } },
        { id: "L1", type: "leak", params: { diameter: "0.5 mm" } }],
      connections: [{ from: "PV.1", to: "L1.1" }],
    });
    s.advance(0.5);
    expect(s.leakFlow("L1")!).toBeGreaterThan(1);
    expect(s.leakVolume("L1")!).toBeGreaterThan(0);
  });

  it("la porta della perdita va collegata", () => {
    const a = analyze({ format: "pneutrack", version: 1, name: "", layout: {},
      components: [{ id: "L1", type: "leak", params: { diameter: "1 mm" } }], connections: [] } as unknown as CircuitDoc);
    expect(a.issues.some((i) => i.code === "UNCONNECTED_PORT" && i.ports.includes("L1.1"))).toBe(true);
  });
});

describe("perdita di una linea", () => {
  it("perde come un componente Perdita dello stesso diametro", () => {
    const line = sim({ components: tank("1 mm").components.slice(0, 2),
      connections: [{ from: "P.1", to: "SB.1", tube: { inner_diameter: "6 mm", length: "1 m" } },
        { from: "SB.2", to: "P.1", leak: "1 mm" }] });
    line.advance(1);
    const key = lineLeakKey("SB.2", "P.1");
    expect(line.net.leaks).toEqual([{ key, kind: "line", ref: ["P.1", "SB.2"] }]);
    // la linea è ideale e tocca l'alimentazione: tutta alla pressione di alimentazione
    expect(line.leakFlow(key)!).toBeCloseTo(choked(1, 6), 0);
    expect(line.leakFlow()).toBeCloseTo(choked(1, 6), 0);
  });

  it("con il tubo il foro si divide sui due raccordi", () => {
    const s = sim(tank("0.0001 mm", { leak: "1 mm" }));
    s.advance(3);
    const q = s.leakFlow(lineLeakKey("P.1", "SB.1"))!;
    expect(q).toBeGreaterThan(0.9 * choked(1, 6));
    expect(q).toBeLessThanOrEqual(choked(1, 6) + 0.5);
  });

  it("senza perdita (assente, vuota o zero) la linea è a tenuta e la simulazione non cambia", () => {
    for (const leak of [undefined, "", "0 mm"]) {
      const s = sim(cylinder(leak));
      s.setCommand("V1", "14", true);
      s.advance(1);
      expect(s.net.leaks).toEqual([]);
      expect(s.leakFlow()).toBe(0);
    }
    const ref = sim(cylinder()), zero = sim(cylinder("0 mm"));
    for (const s of [ref, zero]) { s.setCommand("V1", "14", true); s.advance(0.4); }
    expect(zero.cylinder("C1")!.x).toBe(ref.cylinder("C1")!.x);
    expect(zero.airUsed()).toBe(ref.airUsed());
  });

  it("la camera che perde consuma aria anche a fine corsa", () => {
    const tight = sim(cylinder()), leaky = sim(cylinder("0.5 mm"));
    for (const s of [tight, leaky]) { s.setCommand("V1", "14", true); s.advance(1.5); }
    expect(tight.airFlow()).toBeLessThan(0.5);
    expect(leaky.airFlow()).toBeGreaterThan(10);
    expect(leaky.airFlow()).toBeCloseTo(leaky.leakFlow()!, 0);
    // il cilindro arriva lo stesso a fine corsa
    expect(leaky.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
  });

  it("valori non validi e fili con la perdita sono errori", () => {
    expect(() => parseLeak("6 bar", "linea")).toThrow(/diametro/);
    expect(() => parseLeak("-1 mm", "linea")).toThrow(/negativa/);
    expect(() => parseLeak("abc", "linea")).toThrow();
    expect(parseLeak("0.3 mm", "linea")).toBeCloseTo(0.3e-3, 12);
    const doc = { format: "pneutrack", version: 1, name: "", layout: {}, ...cylinder("tanto") } as unknown as CircuitDoc;
    expect(analyze(doc).issues.some((i) => i.code === "INVALID_LEAK")).toBe(true);
    const wire = { format: "pneutrack", version: 1, name: "", layout: {},
      components: [{ id: "G", type: "electric_supply", params: { voltage: "24 V" } }, { id: "H1", type: "signal_lamp" }],
      connections: [{ from: "G.+", to: "H1.X1", leak: "1 mm" }, { from: "H1.X2", to: "G.0V" }] } as unknown as CircuitDoc;
    expect(analyze(wire).issues.some((i) => i.code === "INVALID_LEAK")).toBe(true);
  });
});

describe("linee divise e unite", () => {
  const doc = (): CircuitDoc => ({ format: "pneutrack", version: 1, name: "", layout: {}, ...cylinder("1 mm") } as unknown as CircuitDoc);

  it("dividendo una linea la perdita resta su un tratto solo", () => {
    const d = doc();
    splitConnection(d, 1, [0, 0], "N1");
    expect(d.connections.filter((c) => c.leak)).toHaveLength(1);
  });

  it("unendo due linee che perdono i fori si sommano come aree", () => {
    const d = doc();
    splitConnection(d, 1, [0, 0], "N1");
    d.connections.find((c) => !c.leak && (c.from === "N1.1" || c.to === "N1.1"))!.leak = "1 mm";
    expect(dissolveJunction(d, "N1")).toBe(true);
    expect(parseLeak(d.connections[1]!.leak, "l")! * 1000).toBeCloseTo(Math.SQRT2, 3);
    expect(combineLeaks(undefined, "0.5 mm")).toBe("0.5 mm");
    expect(combineLeaks(undefined, undefined)).toBeUndefined();
  });
});

describe("misure con le perdite", () => {
  it("il consumo del ciclo parte da quando l'impianto è fermo, anche se le perdite continuano", () => {
    const run = (leak?: string) => {
      const s = sim(cylinder(leak));
      const rec = new Recorder(s);
      const go = (t: number) => { const end = s.t + t; while (s.t < end - 1e-9) { s.advance(0.005); rec.record(s.t); } };
      go(0.5);
      s.setCommand("V1", "14", true); go(1);
      s.setCommand("V1", "14", false); go(1);
      s.setCommand("V1", "14", true); go(1);
      s.setCommand("V1", "14", false); go(1);
      return { s, list: cycles(rec.channels, rec.samples), rec };
    };
    const tight = run(), leaky = run("0.3 mm");
    expect(tight.list).toHaveLength(2);
    expect(leaky.list).toHaveLength(2);
    expect(Math.max(...leaky.rec.samples.map((x) => x.leak!))).toBeGreaterThan(1);
    // il ciclo con la perdita consuma di più, ma non tutta l'aria persa dall'inizio della simulazione
    const c = leaky.list[1]!;
    expect(c.air).toBeGreaterThan(tight.list[1]!.air);
    expect(c.air).toBeLessThan(leaky.s.airUsed() - tight.list[0]!.air);
    expect(tight.rec.samples.at(-1)!.leak).toBeUndefined();
  });
});

describe("consumo a riposo", () => {
  it("c'è solo con i cilindri fermi, ed è la portata delle perdite", () => {
    const s = sim(cylinder("0.5 mm"));
    s.setCommand("V1", "14", true);
    s.advance(0.02);
    expect(s.restFlow()).toBeUndefined();
    s.advance(2);
    expect(s.restFlow()!).toBeGreaterThan(5);
    expect(s.restFlow()!).toBeCloseTo(s.leakFlow()!, 0);
    const tight = sim(cylinder());
    tight.setCommand("V1", "14", true);
    tight.advance(2);
    expect(tight.restFlow()!).toBeLessThan(0.5);
  });
});
