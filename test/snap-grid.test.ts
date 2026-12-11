import { describe, expect, it } from "vitest";
import { normalizeCircuit, type CircuitDoc } from "../src/model/circuit";
import { offGrid, snapToGrid } from "../src/model/align";
import { mirrorComponents } from "../src/model/mirror";
import { geometry, rotate } from "../src/ui/symbols";

const GRID = 10;

/** Schema con componenti fuori griglia, come da un file vecchio o importato. */
const doc = (): CircuitDoc => normalizeCircuit({
  components: [
    { id: "V1", type: "directional_valve" },
    { id: "C1", type: "double_acting_cylinder" },
    { id: "P1", type: "pressure_source", params: { pressure: "6 bar" } },
  ],
  connections: [
    // linea tra V1 e C1 con due pieghe allineate alla porta 4 di V1
    { from: "V1.4", to: "C1.1", points: [[0, 0], [0, 0]] },
    { from: "P1.1", to: "V1.1", points: [[33, 77]] },
  ],
  layout: { V1: { x: 103, y: 207, rot: 0 }, C1: { x: 96, y: 54, rot: 1 }, P1: { x: 300, y: 300, rot: 0 } },
});

/** Porta nel disegno: centro + porta ruotata/specchiata. */
function portAt(d: CircuitDoc, ref: string): [number, number] {
  const [id, name] = [ref.slice(0, ref.lastIndexOf(".")), ref.slice(ref.lastIndexOf(".") + 1)];
  const comp = d.components.find((c) => c.id === id)!;
  const l = d.layout[id]!;
  const p = geometry(comp).ports[name]!;
  const [x, y] = rotate([(l.mirror ? -1 : 1) * p.x, p.y], l.rot || 0);
  return [l.x + x, l.y + y];
}
const onGrid = ([x, y]: [number, number]) => x % GRID === 0 && y % GRID === 0;
const allPorts = (d: CircuitDoc, id: string) =>
  Object.keys(geometry(d.components.find((c) => c.id === id)!).ports).map((n) => portAt(d, `${id}.${n}`));

describe("allinea alla griglia", () => {
  it("porta i centri sul nodo più vicino e, con loro, tutte le porte", () => {
    const d = doc();
    expect(offGrid(d, ["V1", "C1", "P1"])).toBe(2);
    expect(allPorts(d, "V1").every(onGrid)).toBe(false);
    expect(snapToGrid(d, ["V1", "C1"], GRID)).toBe(2);
    expect([d.layout.V1!.x, d.layout.V1!.y, d.layout.C1!.x, d.layout.C1!.y]).toEqual([100, 210, 100, 50]);
    expect(offGrid(d, ["V1", "C1", "P1"])).toBe(0);
    for (const id of ["V1", "C1"]) expect(allPorts(d, id).every(onGrid), id).toBe(true);
  });

  it("le pieghe delle linee tra i simboli mossi seguono: un tratto dritto resta dritto", () => {
    const d = doc();
    const [px] = portAt(d, "V1.4");
    // piega sulla verticale della porta 4: stessa x prima e dopo
    d.connections[0]!.points = [[px, 130], [200, 130]];
    snapToGrid(d, ["V1", "C1"], GRID);
    const [nx] = portAt(d, "V1.4");
    expect(d.connections[0]!.points![0]![0]).toBe(nx);
    expect(d.connections[0]!.points!.flat().every((v) => v % GRID === 0)).toBe(true);
  });

  it("le pieghe delle linee verso simboli non mossi restano dove sono", () => {
    const d = doc();
    snapToGrid(d, ["V1", "C1"], GRID);
    expect(d.connections[1]!.points).toEqual([[33, 77]]);
  });

  it("componenti già sulla griglia: niente cambia", () => {
    const d = doc();
    expect(snapToGrid(d, ["P1"], GRID)).toBe(0);
    expect(d.layout.P1).toEqual({ x: 300, y: 300, rot: 0 });
    // id inesistenti ignorati
    expect(snapToGrid(d, ["X9"], GRID)).toBe(0);
  });

  it("nessuna coordinata -0 (il file resta pulito)", () => {
    const d = doc();
    d.layout.V1 = { x: -3, y: -4, rot: 0 };
    snapToGrid(d, ["V1"], GRID);
    expect(Object.is(d.layout.V1!.x, -0)).toBe(false);
    expect(Object.is(d.layout.V1!.y, -0)).toBe(false);
  });
});

describe("rotazione e specchiatura sulla griglia", () => {
  it("in ogni rotazione e specchiatura le porte restano sui nodi se il centro è sulla griglia", () => {
    const d = doc();
    snapToGrid(d, ["V1", "C1", "P1"], GRID);
    for (const id of ["V1", "C1", "P1"]) {
      for (let r = 0; r < 4; r++) {
        d.layout[id]!.rot = r;
        expect(allPorts(d, id).every(onGrid), `${id} rot ${r}`).toBe(true);
      }
    }
  });

  it("specchiare un gruppo fuori griglia e poi allineare: porte sui nodi, distanze tra i simboli invariate", () => {
    const d = doc();
    d.layout.C1 = { x: 53, y: 47, rot: 1 }; // stesso scarto di V1: il gruppo è coerente, ma fuori griglia
    const dx = d.layout.V1!.x - d.layout.C1!.x, dy = d.layout.V1!.y - d.layout.C1!.y;
    mirrorComponents(d, ["V1", "C1"], "h");
    snapToGrid(d, ["V1", "C1"], GRID);
    expect(d.layout.V1!.x - d.layout.C1!.x).toBe(-dx);
    expect(d.layout.V1!.y - d.layout.C1!.y).toBe(dy);
    for (const id of ["V1", "C1"]) expect(allPorts(d, id).every(onGrid), id).toBe(true);
  });

  it("specchiare un gruppo già sulla griglia lo lascia sulla griglia", () => {
    const d = doc();
    snapToGrid(d, ["V1", "C1", "P1"], GRID);
    d.layout.P1!.x = 310; // centro del gruppo a metà passo
    mirrorComponents(d, ["V1", "C1", "P1"], "h");
    expect(offGrid(d, ["V1", "C1", "P1"])).toBe(0);
    mirrorComponents(d, ["V1", "P1"], "v");
    expect(offGrid(d, ["V1", "C1", "P1"])).toBe(0);
  });
});
