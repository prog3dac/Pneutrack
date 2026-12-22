import { describe, expect, it } from "vitest";
import raw from "../src/assets/simboli/CILINDRI.json";
import { typeList, type ComponentData } from "../src/model/components";
import { bbox, type Item } from "../src/symbol-editor/model";
import { actuatorArt, CYLINDER_ART, usesFileArt } from "../src/ui/cylinderArt";
import { paletteItems } from "../src/ui/palette";
import { geometry } from "../src/ui/symbols";

const cyl = (type: string, o: Partial<ComponentData> = {}): ComponentData => ({ id: "C1", type, look: "file", ...o });
const DE = "double_acting_cylinder", SE = "single_acting_cylinder", TR = "double_rod_cylinder", RL = "rodless_cylinder";

/** ogni nome del foglio e la configurazione che deve ridare lo stesso disegno */
const SHEET: [string, ComponentData][] = [
  ["cilindro semplice effetto avanzamento a molla", cyl(SE, { single_kind: "pull" })],
  ["cilindro semplice effetto ritorno a molla", cyl(SE)],
  ["cilindro doppio effetto", cyl(DE)],
  ["cilindro doppio effetto ammortizzi non regolabili", cyl(DE, { cushioning: "both", cushion_fixed: "both" })],
  ["cilindro doppio effetto ammortizzi non regolabili stelo passante", cyl(TR, { cushioning: "both", cushion_fixed: "both" })],
  ["cilindro doppio effetto ammortizzo regolabile anteriore", cyl(DE, { cushioning: "rod" })],
  ["cilindro doppio effetto ammortizzo regolabile posteriore", cyl(DE, { cushioning: "cap" })],
  ["cilindro doppio effetto ammortizzi regolabili magnetico", cyl(DE, { cushioning: "both", magnet: "yes" })],
  ["cilindro doppio effetto ammortizzi regolabili stelo passante magnetico", cyl(TR, { cushioning: "both", magnet: "yes" })],
  ["cilindro doppio effetto ammortizzi regolabili magnetico corsa regolabile", cyl(DE, { cushioning: "both", magnet: "yes", stroke_adjust: "yes" })],
  ["cilindro lineare doppio effetto ammortizzi non regolabili", cyl(RL, { cushioning: "both", cushion_fixed: "both" })],
  ["cilindro lineare doppio effetto ammortizzi regolabili magnetico", cyl(RL, { cushioning: "both", magnet: "yes" })],
  ["gripper singolo effetto magnetico", cyl("gripper", { gripper_kind: "single", magnet: "yes" })],
  ["gripper singolo effetto magnetico", cyl("gripper", { gripper_kind: "single", magnet: "yes", grip: "internal" })],
  ["gripper doppio effetto magnetico", cyl("gripper", { magnet: "yes" })],
  ["gripper doppio effetto magnetico", cyl("gripper", { magnet: "yes", grip: "internal" })],
  ["attuatore rotante doppio effetto", cyl("rotary_actuator")],
  ["attuatore rotante semplice effetto ritorno a molla", cyl("rotary_actuator", { rotary_kind: "single" })],
  ["motore pneumatico", cyl("air_motor", { motor_kind: "one_way" })],
  ["motore pneumatico doppio senso di rotazione", cyl("air_motor")],
];
/** firma di un disegno, indipendente dall'ordine e dalla posizione */
const signature = (items: Item[]) => {
  const x0 = Math.min(...items.map((i) => bbox(i)[0])), y0 = Math.min(...items.map((i) => bbox(i)[1]));
  return items.map((i) => {
    const b = bbox(i);
    return [i.t, ...[b[0] - x0, b[1] - y0, b[2] - x0, b[3] - y0].map((v) => (v + 1e-9).toFixed(2)), "fill" in i ? i.fill : ""].join(" ");
  }).sort();
};

describe("grafica degli attuatori dal file CILINDRI", () => {
  it("il file si legge senza problemi: 22 esempi, ognuno con il suo nome", () => {
    expect(CYLINDER_ART.issues).toEqual([]);
    expect(CYLINDER_ART.examples).toHaveLength(22);
    expect(CYLINDER_ART.examples.map((e) => e.name).filter((n) => !n)).toEqual([]);
    // tutti i tratti del foglio stanno in un esempio, tranne le cornici e il disegno senza nome in basso a destra
    const drawn = (raw.symbol.items as Item[]).filter((i) => i.t !== "text" && !(i.t === "rect" && i.dash));
    expect(drawn.length - CYLINDER_ART.examples.reduce((n, e) => n + e.items.length, 0)).toBe(8);
  });

  it("ogni esempio si ricompone identico", () => {
    const left = CYLINDER_ART.examples.map((e) => ({ name: e.name, sig: signature(e.items) }));
    for (const [name, c] of SHEET) {
      const sig = signature(actuatorArt(c)!.items);
      const i = left.findIndex((e) => e.name === name && JSON.stringify(e.sig) === JSON.stringify(sig));
      expect(i, `${name} ${JSON.stringify(c)}`).toBeGreaterThanOrEqual(0);
      left.splice(i, 1);
    }
    expect(left.map((e) => e.name).sort()).toEqual(["cilindro telescopico doppio effetto", "cilindro telescopico semlice effetto"]);
  });

  it("gli attacchi stanno sulla griglia, in fondo a un tratto del disegno", () => {
    for (const [, c] of SHEET) {
      const art = actuatorArt(c)!;
      for (const p of art.ports) {
        expect([p.x % 1, p.y % 1].map(Math.abs)).toEqual([0, 0]);
        const hit = art.items.some((i) => i.t === "line" && i.pts.some((q) => Math.hypot(q[0] - p.x, q[1] - p.y) < 1e-6));
        expect(hit, `${c.type} ${p.name}`).toBe(true);
      }
      expect(art.ports.map((p) => p.name).sort()).toEqual(typeList().find((t) => t.type === c.type)!.ports(c as never).map((p) => p.name).sort());
    }
  });

  it("il pistone resta nella camicia per tutta la corsa, anche con molla, tamponi e magnete", () => {
    for (const c of [cyl(SE, { magnet: "yes" }), cyl(SE, { single_kind: "pull", magnet: "yes" }), cyl(TR, { cushioning: "both" }), cyl(RL)]) {
      for (const f of [0, 0.5, 1]) {
        const p = actuatorArt(c, f)!.items.find((i) => i.t === "rect" && i.w === 2 && i.h === 4)!;
        expect(bbox(p)[0]).toBeGreaterThanOrEqual(-4.5);
        expect(bbox(p)[2]).toBeLessThanOrEqual(4.5);
      }
    }
    // dall'esterno le griffe si avvicinano, dall'interno si allontanano
    const gap = (grip: string, f: number) => {
      const j = actuatorArt(cyl("gripper", { grip }), f)!.items.filter((i) => i.t === "line" && i.pts.length === 7).map(bbox).sort((a, b) => a[1] - b[1]);
      return j[1]![1] - j[0]![3];
    };
    expect(gap("external", 1)).toBeLessThan(gap("external", 0));
    expect(gap("internal", 1)).toBeGreaterThan(gap("internal", 0));
  });

  it("gli schemi salvati tengono il simbolo di prima, i componenti nuovi prendono quello del file", () => {
    for (const type of [SE, DE, TR, RL, "gripper", "rotary_actuator", "air_motor"]) {
      const old: ComponentData = { id: "C1", type };
      expect(usesFileArt(old)).toBe(false);
      expect(geometry(old).svg).not.toBe(geometry({ ...old, look: "file" }).svg);
      const items = paletteItems(typeList()).filter((i) => i.data.type === type && i.data.rodless_kind !== "magnetic");
      expect(items.length).toBeGreaterThan(0);
      for (const i of items) expect(usesFileArt(i.data)).toBe(true);
    }
    expect(geometry({ id: "C1", type: DE }).ports.A).toEqual({ x: -50, y: 30, dir: [0, 1] });
    // accoppiamento magnetico: il file non ha il disegno
    expect(usesFileArt(cyl(RL, { rodless_kind: "magnetic" }))).toBe(false);
    // varianti che il simbolo di prima non sa mostrare
    expect(usesFileArt({ id: "C1", type: DE, stroke_adjust: "yes" })).toBe(true);
  });
});
