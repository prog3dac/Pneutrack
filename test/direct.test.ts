import { describe, expect, it } from "vitest";
import { normalizeCircuit, type CircuitDoc } from "../src/model/circuit";
import { isDirect, touching, touchingPairs, type PlacedPort } from "../src/model/direct";
import { analyze } from "../src/model/validation";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import { geometry } from "../src/ui/symbols";

const up: [number, number] = [0, -1], down: [number, number] = [0, 1];

/** porte del documento nella loro posizione (solo layout senza rotazione, come nei test) */
function placed(d: CircuitDoc): PlacedPort[] {
  return d.components.flatMap((c) => Object.entries(geometry(c).ports).map(([name, p]) => {
    const l = d.layout[c.id] ?? { x: 0, y: 0, rot: 0 };
    return { ref: `${c.id}.${name}`, x: l.x + p.x, y: l.y + p.y, dir: p.dir, junction: c.type === "junction" };
  }));
}
const pos = (d: CircuitDoc) => (ref: string) => placed(d).find((p) => p.ref === ref) ?? null;

describe("collegamenti diretti tra porte a contatto", () => {
  it("due porte sono a contatto se coincidono e sono rivolte una verso l'altra", () => {
    expect(touching({ x: 10, y: 20, dir: down }, { x: 10, y: 20, dir: up })).toBe(true);
    expect(touching({ x: 10, y: 20, dir: down }, { x: 10.2, y: 19.8, dir: up })).toBe(true);
    // stesso verso: i simboli si sovrappongono, non è un montaggio diretto
    expect(touching({ x: 10, y: 20, dir: down }, { x: 10, y: 20, dir: down })).toBe(false);
    // ad angolo retto
    expect(touching({ x: 10, y: 20, dir: down }, { x: 10, y: 20, dir: [1, 0] })).toBe(false);
    // vicine ma non coincidenti
    expect(touching({ x: 10, y: 20, dir: down }, { x: 10, y: 30, dir: up })).toBe(false);
  });

  it("trova solo le coppie nuove tra componenti diversi dello stesso genere", () => {
    const ports: PlacedPort[] = [
      { ref: "V1.3", x: 50, y: 30, dir: down },
      { ref: "S1.1", x: 50, y: 30, dir: up },
      { ref: "V1.1", x: 30, y: 30, dir: down },
      { ref: "P.1", x: 30, y: 30, dir: up },
      { ref: "K1.13", x: 100, y: 0, dir: down, electric: true },
      { ref: "M.1", x: 100, y: 0, dir: up },
      { ref: "N1.1", x: 0, y: 0, dir: up, junction: true },
      { ref: "X.1", x: 0, y: 0, dir: down },
    ];
    expect(touchingPairs(ports, [])).toEqual([["V1.3", "S1.1"], ["V1.1", "P.1"]]);
    // già collegate (in qualunque verso): non si duplica
    expect(touchingPairs(ports, [{ from: "S1.1", to: "V1.3" }])).toEqual([["V1.1", "P.1"]]);
  });

  it("con i componenti spostati considera solo le coppie tra spostati e fermi", () => {
    const ports: PlacedPort[] = [
      { ref: "A.1", x: 0, y: 0, dir: down }, { ref: "B.1", x: 0, y: 0, dir: up },
      { ref: "C.1", x: 50, y: 0, dir: down }, { ref: "D.1", x: 50, y: 0, dir: up },
    ];
    expect(touchingPairs(ports, [], ["A"])).toEqual([["A.1", "B.1"]]);
    // spostati insieme: la loro posizione relativa non è cambiata
    expect(touchingPairs(ports, [], ["A", "B"])).toEqual([]);
    expect(touchingPairs(ports, [], ["D", "A"])).toEqual([["A.1", "B.1"], ["C.1", "D.1"]]);
  });

  it("strozzatore montato sul cilindro e silenziatore sulla valvola: si simula come una linea ideale", () => {
    // valvola in (0,0): 1 in (30,30)↓, 3 in (50,30)↓, 5 in (10,30)↓, 4 in (10,−30)↑, 2 in (50,−30)↑ (4 sopra 5, 2 sopra 3)
    const d = normalizeCircuit({
      components: [
        { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
        { id: "V1", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" },
        { id: "S1", type: "silencer" },
        { id: "S2", type: "silencer" },
        { id: "R1", type: "flow_control_valve" },
        { id: "C1", type: "double_acting_cylinder", params: { bore: "32 mm", stroke: "50 mm", rod: "12 mm" } },
      ],
      connections: [{ from: "V1.2", to: "C1.B", tube: { inner_diameter: "4 mm", outer_diameter: "6 mm", length: "1 m" } }],
      layout: {
        V1: { x: 0, y: 0, rot: 0 },
        P: { x: 30, y: 50, rot: 0 }, // P.1 in (30,30)↑ su V1.1
        S1: { x: 50, y: 50, rot: 0 }, // S1.1 in (50,30)↑ su V1.3
        S2: { x: 10, y: 50, rot: 0 }, // S2.1 in (10,30)↑ su V1.5
        R1: { x: 10, y: -60, rot: 0 }, // R1.1 in (10,−30)↓ su V1.4, R1.2 in (10,−90)↑
        C1: { x: 60, y: -120, rot: 0 }, // C1.A in (10,−90)↓ su R1.2
      },
    });
    const pairs = touchingPairs(placed(d), d.connections);
    expect(pairs.map((p) => [...p].sort().join("—")).sort()).toEqual(
      ["C1.A—R1.2", "P.1—V1.1", "R1.1—V1.4", "S1.1—V1.3", "S2.1—V1.5"]);
    for (const [from, to] of pairs) d.connections.push({ from, to });
    expect(d.connections.filter((c) => isDirect(c, pos(d)))).toHaveLength(5);
    expect(isDirect(d.connections[0]!, pos(d))).toBe(false); // V1.2 — C1.B resta una linea con il tubo

    expect(analyze(d).issues.filter((i) => i.severity === "error")).toEqual([]);
    const r = compileSim(d);
    if (!r.ok) throw new Error(r.errors.join("; "));
    const s = new Simulator(r.network);
    // le porte unite direttamente sono lo stesso nodo: niente volume né strozzatura in più
    expect(s.net.portNode["V1.1"]).toBe(s.net.portNode["P.1"]);
    expect(s.net.portNode["C1.A"]).toBe(s.net.portNode["R1.2"]);
    expect(s.net.portNode["V1.4"]).not.toBe(s.net.portNode["C1.A"]); // lo strozzatore sta in mezzo
    s.setCommand("V1", "14", true);
    s.advance(2);
    expect(s.cylinder("C1")!.fraction).toBeGreaterThan(0.99);
    s.setCommand("V1", "14", false);
    s.advance(2);
    expect(s.cylinder("C1")!.fraction).toBeLessThan(0.01);
  });

  it("un collegamento diretto si salva come un collegamento normale e si riapre uguale", () => {
    const d = normalizeCircuit({
      components: [{ id: "P", type: "pressure_source" }, { id: "M", type: "pressure_gauge" }],
      connections: [{ from: "P.1", to: "M.1" }],
      layout: { P: { x: 0, y: 0, rot: 0 }, M: { x: 0, y: -40, rot: 0 } }, // M.1 in (0,−20)↓ su P.1 (0,−20)↑
    });
    const again = normalizeCircuit(JSON.parse(JSON.stringify(d)));
    expect(again.connections).toEqual([{ from: "P.1", to: "M.1" }]);
    expect(isDirect(again.connections[0]!, pos(again))).toBe(true);
    // spostato il manometro, lo stesso collegamento torna una linea
    again.layout.M = { x: 100, y: -100, rot: 0 };
    expect(isDirect(again.connections[0]!, pos(again))).toBe(false);
  });
});
