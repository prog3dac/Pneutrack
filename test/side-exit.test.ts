import { describe, expect, it } from "vitest";
import { lineEnds, routePoints, sideExit, type PortPoint } from "../src/model/route";
import { dissolveJunction, splitConnection } from "../src/model/junctions";
import { emptyCircuit, type CircuitDoc } from "../src/model/circuit";

const down: PortPoint = { x: 0, y: 0, dir: [0, 1] };
const up: PortPoint = { x: 100, y: 200, dir: [0, -1] };

describe("uscita di lato dalle porte", () => {
  it("di base la linea prosegue sulla retta della porta (schemi salvati invariati)", () => {
    const e = lineEnds(down, up);
    expect(e.a).toEqual(down);
    expect(e.b).toEqual(up);
    const { pts } = routePoints(e.a, e.b);
    expect(pts[1]).toEqual([0, 10]);
    expect(pts[pts.length - 2]).toEqual([100, 190]);
  });

  it("di lato il primo tratto è perpendicolare alla porta, verso l'altro capo", () => {
    const e = lineEnds(down, up, [], { side: true });
    expect(e.a.dir).toEqual([1, 0]);
    expect(routePoints(e.a, e.b).pts.slice(0, 2)).toEqual([[0, 0], [10, 0]]);
    // l'altro capo a sinistra: si esce a sinistra
    expect(lineEnds(down, { ...up, x: -100 }, [], { side: true }).a.dir).toEqual([-1, 0]);
  });

  it("il capo d'arrivo entra di lato, verso la piega più vicina", () => {
    const e = lineEnds(down, up, [[200, 100]], {}, { side: true });
    expect(e.b.dir).toEqual([1, 0]);
    const { pts } = routePoints(e.a, e.b, [[200, 100]]);
    expect(pts.slice(-2)).toEqual([[110, 200], [100, 200]]);
  });

  it("ogni tratto del percorso resta orizzontale o verticale", () => {
    for (const sa of [false, true]) for (const sb of [false, true]) for (const bends of [[], [[60, 80]]] as [number, number][][]) {
      const e = lineEnds(down, up, bends, { side: sa }, { side: sb });
      const { pts } = routePoints(e.a, e.b, bends);
      for (let i = 0; i + 1 < pts.length; i++) {
        const [p, q] = [pts[i]!, pts[i + 1]!];
        expect(p[0] === q[0] || p[1] === q[1]).toBe(true);
      }
    }
  });

  it("la direzione è relativa alla porta: ruotata, l'uscita di lato ruota con lei", () => {
    const right: PortPoint = { x: 0, y: 0, dir: [1, 0] };
    expect(sideExit(right, [0, 50]).dir).toEqual([0, 1]);
    expect(sideExit(right, [0, -50]).dir).toEqual([0, -1]);
    // nessuno zero negativo
    expect(Object.is(sideExit(down, [50, 0]).dir[1], 0)).toBe(true);
  });

  it("spezzando e riunendo la linea l'uscita di lato resta con la sua porta", () => {
    const doc: CircuitDoc = emptyCircuit("t");
    doc.connections.push({ from: "A.1", to: "B.1", sideFrom: true, sideTo: true, points: [[50, 0]] });
    const ref = splitConnection(doc, 0, [50, 50], "J1", 1);
    expect(doc.connections[0]).toEqual({ from: "A.1", to: ref, sideFrom: true, points: [[50, 0]] });
    expect(doc.connections[1]).toEqual({ from: ref, to: "B.1", sideTo: true });
    expect(dissolveJunction(doc, "J1")).toBe(true);
    expect(doc.connections[0]).toMatchObject({ from: "A.1", to: "B.1", sideFrom: true, sideTo: true });
  });
});
