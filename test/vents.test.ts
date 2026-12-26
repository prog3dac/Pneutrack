// Silenziatori e scarichi con la loro resistenza, e le versioni con lo strozzatore regolabile.
import { describe, expect, it } from "vitest";
import type { CircuitDoc } from "../src/model/circuit";
import { buildComponent, LEGACY_TYPES, upgradeComponent, type ComponentData } from "../src/model/components";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { P_ATM } from "../src/solver/constants";
import { orificeConductance } from "../src/solver/flow";
import { geometry } from "../src/ui/symbols";

type Data = Pick<CircuitDoc, "components" | "connections">;
const sim = (data: Data) => {
  const r = compileSim(data);
  if (!r.ok) throw new Error(r.errors.join("; "));
  return new Simulator(r.network);
};

/** cilindro comandato da una 5/2 con l'elemento `vent` sullo scarico 5 (quello della camera A) */
const cylinder = (vent?: ComponentData): Data => ({
  components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
    { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" },
    { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } },
    ...(vent ? [vent] : [])],
  connections: [{ from: "P.1", to: "V1.1" }, { from: "V1.4", to: "C1.A" }, { from: "V1.2", to: "C1.B" },
    ...(vent ? [{ from: "V1.5", to: `${vent.id}.1` }] : [])],
});
/** tempo di rientro [s]: la camera A scarica dalla porta 5 della valvola */
const retract = (data: Data) => {
  const s = sim(data);
  s.setCommand("V1", "14", true);
  s.advance(1.5);
  s.setCommand("V1", "14", false);
  const t0 = s.t;
  while (s.cylinder("C1")!.fraction > 0.01 && s.t - t0 < 10) s.advance(0.002);
  return { s, t: s.t - t0 };
};
/** portata a regime di `id` collegato direttamente all'alimentazione a 6 bar */
const steady = (c: ComponentData) => {
  const s = sim({ components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } }, c],
                  connections: [{ from: "P.1", to: `${c.id}.1` }] });
  s.advance(0.1);
  return s;
};
const nlmin = (C: number) => C * (P_ATM + 6e5) * 1000 * 60;

describe("silenziatore e scarico senza dati", () => {
  it("sono scarichi liberi, come prima della 0.46.0", () => {
    const free = retract(cylinder());
    for (const type of ["silencer", "exhaust"]) {
      const r = retract(cylinder({ id: "S1", type }));
      expect(r.s.net.vents).toEqual([]);
      expect(r.s.ventFlow("S1")).toBeUndefined();
      expect(r.t).toBeCloseTo(free.t, 6);
    }
  });
});

describe("silenziatore e scarico con la loro resistenza", () => {
  it("il silenziatore con la portata nominale ha C = Qn / 7,013 bar", () => {
    const s = steady({ id: "S1", type: "silencer", params: { flow: "300 l/min" } });
    expect(s.net.vents).toEqual(["S1"]);
    // con 6 bar a monte e scarico libero il flusso è sonico: esce proprio la portata nominale
    expect(s.ventFlow("S1")!).toBeCloseTo(300, 0);
  });

  it("la conduttanza vale al posto della portata nominale e del diametro", () => {
    const a = steady({ id: "S1", type: "silencer", params: { flow: "300 l/min", conductance: "0.1 dm3/(s·bar)" } });
    const b = steady({ id: "S2", type: "exhaust", params: { diameter: "3 mm", conductance: "0.1 dm3/(s·bar)" } });
    expect(a.ventFlow("S1")!).toBeCloseTo(nlmin(0.1e-8), 0);
    expect(b.ventFlow("S2")!).toBeCloseTo(nlmin(0.1e-8), 0);
  });

  it("lo scarico con il diametro è un foro: C ≈ 0,128 · d²", () => {
    const s = steady({ id: "S1", type: "exhaust", params: { diameter: "1 mm" } });
    expect(s.ventFlow("S1")!).toBeCloseTo(nlmin(orificeConductance(1e-3)), 0);
  });

  it("un silenziatore stretto sullo scarico rallenta il rientro, uno largo quasi no", () => {
    const free = retract(cylinder()).t;
    const big = retract(cylinder({ id: "S1", type: "silencer", params: { flow: "2000 l/min" } }));
    const small = retract(cylinder({ id: "S1", type: "silencer", params: { flow: "20 l/min" } }));
    expect(big.t).toBeLessThan(free * 1.2);
    expect(small.t).toBeGreaterThan(free * 2);
    // l'aria della camera A esce tutta dal silenziatore
    expect(small.s.ventVolume("S1")!).toBeGreaterThan(0.3);
  });
});

describe("silenziatore e scarico con strozzatore regolabile", () => {
  for (const type of ["throttle_silencer", "throttle_exhaust"]) {
    it(`${type}: C = C a tutta apertura × apertura, regolabile in simulazione`, () => {
      const full = steady({ id: "X1", type, params: { diameter: "1 mm" } });
      const half = steady({ id: "X1", type, params: { diameter: "1 mm", opening: "50 %" } });
      expect(full.ventFlow("X1")!).toBeCloseTo(nlmin(orificeConductance(1e-3)), 0);
      expect(half.ventFlow("X1")! / full.ventFlow("X1")!).toBeCloseTo(0.5, 2);
      expect(full.setTunable("X1", "opening", 0.25)).toBe(0.25);
      full.advance(0.05);
      expect(full.ventFlow("X1")!).toBeCloseTo(nlmin(orificeConductance(1e-3)) / 4, 0);
      full.setTunable("X1", "opening", 0);
      full.advance(0.05);
      expect(full.ventFlow("X1")!).toBeCloseTo(0, 6);
    });
  }

  it("il diametro è obbligatorio, la conduttanza vale al posto del diametro", () => {
    expect(() => buildComponent({ id: "X1", type: "throttle_exhaust" })).toThrow(/diameter/);
    const s = steady({ id: "X1", type: "throttle_silencer", params: { diameter: "1 mm", conductance: "0.2 dm3/(s·bar)" } });
    expect(s.ventFlow("X1")!).toBeCloseTo(nlmin(0.2e-8), 0);
  });
});

describe("schemi della 0.45.0 con il componente Perdita", () => {
  it("la Perdita diventa un silenziatore con strozzatore regolabile, stessi parametri", () => {
    expect(LEGACY_TYPES.leak).toBe("throttle_silencer");
    const raw: ComponentData = { id: "PD1", type: "leak", params: { diameter: "0.5 mm", critical_ratio: "0.4" } };
    expect(buildComponent(raw).type).toBe("throttle_silencer");
    expect(raw.type).toBe("leak"); // la lettura non tocca l'originale
    expect(upgradeComponent(raw)).toBe(true);
    expect(raw).toEqual({ id: "PD1", type: "throttle_silencer", params: { diameter: "0.5 mm", critical_ratio: "0.4" } });
    expect(upgradeComponent(raw)).toBe(false);
  });
});

describe("simboli", () => {
  it("le porte restano dove erano: silenziatore e scarico si aprono uguali negli schemi vecchi", () => {
    expect(geometry({ id: "S", type: "silencer" }).ports["1"]).toMatchObject({ x: 0, y: -20 });
    expect(geometry({ id: "S", type: "exhaust" }).ports["1"]).toMatchObject({ x: 0, y: -10 });
  });

  it("usano i tratti del foglio dell'editor, in misura ISO", () => {
    const svg = (type: string) => geometry({ id: "X", type }).svg;
    // silenziatore 4M × 2M con tre setti; scarico: triangolo con il lato di 1M e la base sulla linea
    expect(svg("silencer")).toContain('<rect x="-10" y="0" width="20" height="40"/>');
    expect(svg("exhaust")).toContain('points="0,8.66 5,0 -5,0"');
    // con lo strozzatore: cornice solo dove i componenti sono due
    expect(svg("throttle_silencer")).toContain('stroke-dasharray="24 3 1 3"');
    expect(svg("throttle_exhaust")).not.toContain("stroke-dasharray");
    expect(geometry({ id: "X", type: "throttle_silencer" }).ports["1"]).toMatchObject({ x: 0, y: -60 });
    expect(geometry({ id: "X", type: "throttle_exhaust" }).ports["1"]).toMatchObject({ x: 0, y: -40 });
    // il silenziatore inserito con il simbolo del file resta orizzontale
    expect(geometry({ id: "X", type: "silencer", look: "file" }).ports["1"]).toMatchObject({ x: -20, y: 0 });
  });
});
