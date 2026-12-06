import { describe, expect, it } from "vitest";
import { normalizeCircuit } from "../src/model/circuit";
import { fontUnits, textBox } from "../src/model/annotations";
import { joinPages, splitPages } from "../src/model/sheets";
import {
  centeredOrigin, drawingArea, parseSheet, parseSheetScale, scaleRatio, sheetRect, sheetScale, smallestFormat,
  textFactor, UNITS_PER_MM, unitsPerMm,
} from "../src/model/sheet";

describe("scala del foglio", () => {
  it("senza campo `scale` la scala è 1 e il foglio è quello di sempre", () => {
    expect(sheetScale({})).toBe(1);
    expect(sheetScale(null)).toBe(1);
    expect(unitsPerMm({})).toBe(UNITS_PER_MM);
    expect(sheetRect({ format: "A3" })).toEqual({ x: 0, y: 0, w: 420 * UNITS_PER_MM, h: 297 * UNITS_PER_MM });
  });

  it("la scala cambia le unità per mm di carta, non le misure in mm del foglio", () => {
    // 50 %: i simboli escono a metà, nel foglio entra il doppio di schema per lato
    const half = sheetRect({ format: "A3", scale: 0.5 });
    expect(half).toEqual({ x: 0, y: 0, w: 420 * UNITS_PER_MM * 2, h: 297 * UNITS_PER_MM * 2 });
    expect(unitsPerMm({ scale: 0.5 })).toBe(UNITS_PER_MM * 2);
    // 200 %: metà schema per lato
    const dbl = sheetRect({ format: "A4", scale: 2 });
    expect([dbl.w, dbl.h]).toEqual([297 * UNITS_PER_MM / 2, 210 * UNITS_PER_MM / 2]);
    // un simbolo di modulo M = 10 unità misura 10/3 mm a 100 %, 5/3 mm a 50 %
    expect(10 / unitsPerMm({ scale: 0.5 })).toBeCloseTo(10 / 3 / 2);
  });

  it("cornice e cartiglio restano a 10 mm e 32 mm sulla carta, in ogni formato e anche negli allungati", () => {
    for (const format of ["A4", "A3", "A4x3", "A4x5", "A0"] as const) {
      for (const scale of [0.5, 1, 1.5, 2]) {
        const r = sheetRect({ format, scale }), a = drawingArea({ format, scale }), u = unitsPerMm({ scale });
        expect((a.x - r.x) / u).toBeCloseTo(10);
        expect((r.y + r.h - (a.y + a.h)) / u).toBeCloseTo(10 + 32);
      }
    }
    const a = drawingArea({ format: "A4x5", scale: 0.5 }), u = unitsPerMm({ scale: 0.5 });
    expect([a.w / u, a.h / u]).toEqual([1030, 245]);
  });

  it("formato adatto al disegno e centratura tengono conto della scala", () => {
    // 500 × 240 mm di schema a 100 %: A4x3; a 50 % entra in un A4
    const box = { x: 0, y: 0, w: 500 * UNITS_PER_MM, h: 240 * UNITS_PER_MM };
    expect(smallestFormat(box)).toBe("A4x3");
    expect(smallestFormat(box, "landscape", 0.5)).toBe("A4");
    // 600 × 400 mm: A1 a 100 %, A3 a 50 %, A4 a 25 %
    const big = { x: 0, y: 0, w: 600 * UNITS_PER_MM, h: 400 * UNITS_PER_MM };
    expect(smallestFormat(big)).toBe("A1");
    expect(smallestFormat(big, "landscape", 0.5)).toBe("A3");
    expect(smallestFormat(big, "landscape", 0.25)).toBe("A4");
    const s = { format: "A3" as const, scale: 0.5 };
    const o = centeredOrigin(s, box);
    const a = drawingArea({ ...s, origin: o });
    expect(Math.abs(a.x + a.w / 2 - (box.x + box.w / 2))).toBeLessThanOrEqual(10);
  });

  it("testi a misura fissa: il fattore è 1 / scala", () => {
    expect(textFactor({})).toBe(1);
    expect(textFactor({ scale: 0.5 })).toBe(2);
    expect(textFactor({ scale: 2 })).toBe(0.5);
    // un testo di 3,5 mm resta di 3,5 mm sulla carta: in unità dello schema raddoppia a 50 %
    expect(fontUnits(3.5, 2) / unitsPerMm({ scale: 0.5 })).toBeCloseTo(fontUnits(3.5) / UNITS_PER_MM);
    const t = { id: "T1", kind: "text" as const, x: 0, y: 0, text: "Ciao" };
    expect(textBox(t, 2).w).toBeCloseTo(textBox(t).w * 2);
  });

  it("lettura dal file: valori validi, 1 non scritto, valori fuori campo scartati", () => {
    expect(parseSheet({ format: "A3", scale: 0.5 })).toEqual({ format: "A3", scale: 0.5 });
    expect(parseSheet({ format: "A3", scale: 1 })).toEqual({ format: "A3" });
    expect(parseSheet({ format: "A3" })).toEqual({ format: "A3" });
    for (const bad of [0, -1, 0.01, 100, "0.5", null, NaN, Infinity]) {
      expect(parseSheet({ format: "A3", scale: bad })).toEqual({ format: "A3" });
    }
  });

  it("si salva e si riapre senza perdite, a foglio singolo e su più fogli", () => {
    const d = normalizeCircuit({ version: 1, name: "s", components: [], connections: [], layout: {},
                                 sheet: { format: "A4x3", scale: 1.5 } });
    expect(d.sheet).toEqual({ format: "A4x3", scale: 1.5 });
    const pages = splitPages({ name: "p", components: [], connections: [], layout: {},
      sheets: [{ id: "F1", name: "Uno", sheet: { format: "A4x5", scale: 0.5 } }, { id: "F2", name: "Due", sheet: { format: "A3" } }] });
    expect(pages[0]!.doc.sheet?.scale).toBe(0.5);
    expect(pages[1]!.doc.sheet?.scale).toBeUndefined();
    const back = joinPages("p", pages);
    expect(back.sheets![0]!.sheet).toEqual({ format: "A4x5", scale: 0.5 });
    expect(back.sheets![1]!.sheet).toEqual({ format: "A3" });
  });

  it("un file vecchio senza scala si riapre identico", () => {
    const old = { version: 1, name: "v", components: [], connections: [], layout: {},
                  sheet: { format: "A3", orientation: "portrait", origin: [20, 40], author: "A" } };
    const d = normalizeCircuit(old);
    expect(d.sheet).toEqual(old.sheet);
    expect("scale" in d.sheet!).toBe(false);
  });

  it("scala scritta dall'utente: percentuali e rapporti", () => {
    expect(parseSheetScale("50")).toBe(0.5);
    expect(parseSheetScale("50 %")).toBe(0.5);
    expect(parseSheetScale("12,5%")).toBe(0.125);
    expect(parseSheetScale("150")).toBe(1.5);
    expect(parseSheetScale("1:2")).toBe(0.5);
    expect(parseSheetScale("2:1")).toBe(2);
    for (const bad of ["", "abc", "0", "5", "2000", "1:0", "-50"]) expect(parseSheetScale(bad)).toBeNull();
    expect(scaleRatio(1)).toBe("1:1");
    expect(scaleRatio(0.5)).toBe("1:2");
    expect(scaleRatio(2)).toBe("2:1");
    expect(scaleRatio(1.5)).toBe("1,5:1");
    expect(scaleRatio(0.75)).toBe("1:1,33");
  });
});
