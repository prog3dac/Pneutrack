import { describe, expect, it } from "vitest";
import { bboxAll } from "../src/symbol-editor/model";
import { actuatorArt } from "../src/ui/cylinderArt";
import { geometry } from "../src/ui/symbols";
import type { ComponentData } from "../src/model/components";

const cases: [string, string][] = [
  ["single_acting_cylinder", "none"],
  ...["none", "cap", "rod", "both"].flatMap((c): [string, string][] => [["double_acting_cylinder", c], ["double_rod_cylinder", c]]),
];

describe("simbolo del cilindro in simulazione", () => {
  for (const [type, cushioning] of cases) {
    it(`${type} (ammortizzo ${cushioning}): pistone dentro la camicia, stelo sempre sporgente`, () => {
      for (let f = 0; f <= 1.0001; f += 0.05) {
        const comp = { id: "1A", type, params: {}, cushioning } as unknown as ComponentData;
        const items = actuatorArt(comp, f)!.items, boxes = items.filter((i) => i.t === "rect");
        const body = boxes.find((r) => r.w === 9)!, piston = boxes.filter((r) => r.w === 2 && r.h === 4);
        expect(piston).toHaveLength(1);
        // pistone e tamponi degli ammortizzi (0,5M × 2M) dentro la camicia
        const pads = boxes.filter((r) => Math.abs(r.w - 0.5) < 0.01);
        expect(pads).toHaveLength(cushioning === "both" ? 2 : cushioning === "none" ? 0 : 1);
        for (const p of [...piston, ...pads]) {
          expect(p.x).toBeGreaterThanOrEqual(body.x - 1e-6);
          expect(p.x + p.w).toBeLessThanOrEqual(body.x + 9 + 1e-6);
        }
        const all = bboxAll(items);
        expect(all[2]).toBeGreaterThan(body.x + 9);
        if (type === "double_rod_cylinder") expect(all[0]).toBeLessThan(body.x);
      }
    });
  }
});

it("i disegni tenuti in memoria seguono i dati e lo stato, e restano uguali dopo molti altri", () => {
  const valve = (fn: string): ComponentData => ({ id: "V", type: "directional_valve", function: fn, actuation_14: "solenoid", actuation_12: "spring" });
  const rest = geometry(valve("5/2"), { position: "12" }), copy = structuredClone(rest);
  expect(geometry(valve("5/2"), { position: "14" }).svg).not.toBe(rest.svg);
  expect(Object.keys(geometry(valve("3/2")).ports)).not.toEqual(Object.keys(rest.ports));
  const cylinder: ComponentData = { id: "C", type: "double_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "100 mm" } };
  for (let i = 0; i < 1500; i++) geometry(cylinder, { stroke: i / 1500 });
  expect(geometry(cylinder, { stroke: 0 }).svg).not.toBe(geometry(cylinder, { stroke: 1 }).svg);
  expect(geometry(valve("5/2"), { position: "12" })).toEqual(copy);
});
