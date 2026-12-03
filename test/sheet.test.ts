import { describe, expect, it } from "vitest";
import { normalizeCircuit } from "../src/model/circuit";
import { centeredOrigin, drawingArea, parseSheet, SHEET_FORMATS, SHEET_SIZES, sheetRect, sheetSizeMm, smallestFormat, UNITS_PER_MM } from "../src/model/sheet";

describe("fogli di disegno", () => {
  it("dimensioni ISO 216 e orientamento", () => {
    expect(sheetSizeMm({ format: "A4" })).toEqual([297, 210]);
    expect(sheetSizeMm({ format: "A4", orientation: "portrait" })).toEqual([210, 297]);
    expect(sheetSizeMm({ format: "A0" })).toEqual([1189, 841]);
    expect(sheetRect({ format: "A3", origin: [10, 20] })).toEqual({ x: 10, y: 20, w: 420 * UNITS_PER_MM, h: 297 * UNITS_PER_MM });
  });

  it("formato allungato A4x3: 297 × 630 mm, orizzontale e verticale", () => {
    expect(sheetSizeMm({ format: "A4x3" })).toEqual([630, 297]);
    expect(sheetSizeMm({ format: "A4x3", orientation: "portrait" })).toEqual([297, 630]);
    expect(sheetRect({ format: "A4x3" })).toEqual({ x: 0, y: 0, w: 630 * UNITS_PER_MM, h: 297 * UNITS_PER_MM });
    // area utile: 630 − 10 − 10 mm di larghezza, 297 − 10 − 10 − 32 mm di altezza (cornice a 10 mm, cartiglio come gli altri)
    const a = drawingArea({ format: "A4x3" });
    expect([a.w / UNITS_PER_MM, a.h / UNITS_PER_MM]).toEqual([610, 245]);
  });

  it("formato allungato A4x5: 297 × 1050 mm", () => {
    expect(sheetSizeMm({ format: "A4x5" })).toEqual([1050, 297]);
    expect(sheetSizeMm({ format: "A4x5", orientation: "portrait" })).toEqual([297, 1050]);
    const a = drawingArea({ format: "A4x5" });
    expect([a.w / UNITS_PER_MM, a.h / UNITS_PER_MM]).toEqual([1030, 245]);
  });

  it("la cornice sta a 10 mm dal bordo su tutti i lati", () => {
    for (const f of SHEET_FORMATS) {
      const r = sheetRect({ format: f }), a = drawingArea({ format: f });
      expect([a.x - r.x, a.y - r.y, r.x + r.w - (a.x + a.w)]).toEqual([10 * UNITS_PER_MM, 10 * UNITS_PER_MM, 10 * UNITS_PER_MM]);
    }
  });

  it("l'elenco dei formati è per area crescente e A4x3 sta tra A3 e A2", () => {
    const areas = SHEET_FORMATS.map((f) => SHEET_SIZES[f][0] * SHEET_SIZES[f][1]);
    expect(areas).toEqual([...areas].sort((x, y) => x - y));
    expect(SHEET_FORMATS).toEqual(["A4", "A3", "A4x3", "A2", "A4x5", "A1", "A0"]);
  });

  it("smallestFormat sceglie A4x3 per un disegno lungo ma basso", () => {
    // 500 × 240 mm: non entra in A3 (area utile 390 × 245 mm), entra in A4x3 (600 × 245 mm)
    const long = { x: 0, y: 0, w: 500 * UNITS_PER_MM, h: 240 * UNITS_PER_MM };
    expect(smallestFormat(long)).toBe("A4x3");
    // più alto di 245 mm: non entra in A4x3, passa ad A2 (area utile 564 × 378 mm)
    expect(smallestFormat({ ...long, h: 300 * UNITS_PER_MM })).toBe("A2");
    // 700 × 240 mm: non entra in A4x3 (610 mm) né in A2 (574 × 378 mm), entra in A4x5 (1030 × 245 mm)
    expect(smallestFormat({ x: 0, y: 0, w: 700 * UNITS_PER_MM, h: 240 * UNITS_PER_MM })).toBe("A4x5");
    // in verticale l'area utile di A4x3 è 267 × 578 mm; A3 verticale arriva a 267 × 368 mm
    expect(smallestFormat({ x: 0, y: 0, w: 250 * UNITS_PER_MM, h: 500 * UNITS_PER_MM }, "portrait")).toBe("A4x3");
  });

  it("sceglie il formato più piccolo che contiene il disegno e lo centra", () => {
    const small = { x: 0, y: 0, w: 300, h: 200 };
    expect(smallestFormat(small)).toBe("A4");
    const big = { x: 0, y: 0, w: 2000, h: 1200 };
    const f = smallestFormat(big);
    expect(f).toBe("A1"); // in A2 l'area utile è alta 368 mm (1104 unità)
    const origin = centeredOrigin({ format: f }, big);
    const area = drawingArea({ format: f, origin });
    expect(area.x).toBeLessThanOrEqual(0);
    expect(area.x + area.w).toBeGreaterThanOrEqual(2000);
    expect(smallestFormat({ x: 0, y: 0, w: 1e6, h: 1e6 })).toBe("A0");
  });

  it("legge la chiave sheet dei file e ignora valori non validi", () => {
    expect(parseSheet({ format: "A2", orientation: "portrait", origin: [1, 2], author: "AR", bad: 1 }))
      .toEqual({ format: "A2", orientation: "portrait", origin: [1, 2], author: "AR" });
    expect(parseSheet({ format: "B5" })).toBeNull();
    expect(parseSheet({ format: "A4x3", orientation: "portrait" })).toEqual({ format: "A4x3", orientation: "portrait" });
    expect(parseSheet({ format: "a4x3" })).toBeNull();
    expect(parseSheet({ format: "A4x5" })).toEqual({ format: "A4x5" });
    const doc = normalizeCircuit({ components: [], sheet: { format: "A1" } });
    expect(doc.sheet).toEqual({ format: "A1" });
    expect(normalizeCircuit({ components: [] }).sheet).toBeUndefined();
  });
});
