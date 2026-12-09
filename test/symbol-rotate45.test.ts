import { describe, expect, it } from "vitest";
import {
  type Item, arc, arrow, bboxAll, circle, line, loadDoc, poly, port, rect, rectPts, rotateItem, rotateItems, saveDoc, emptyDoc, text,
} from "../src/symbol-editor/model";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";

const near = (a: readonly number[], b: readonly number[], tol = 0.002) => a.every((v, i) => Math.abs(v - (b[i] ?? NaN)) <= tol);
const times = (items: Item[], n: number, deg = 45) => { let o = items; for (let k = 0; k < n; k++) o = rotateItems(o, deg); return o; };
const center = (items: readonly Item[]) => { const b = bboxAll(items); return [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; };

describe("editor dei simboli: rotazione di 45°", () => {
  it("una linea ruota in senso orario attorno all'origine (y verso il basso)", () => {
    const l = rotateItem({ ...line([[0, 0], [2, 0]]), id: 1 }, 45, 0, 0);
    expect(l.t).toBe("line");
    if (l.t === "line") expect(near(l.pts[1]!, [1.414, 1.414])).toBe(true);
  });
  it("un rettangolo ruotato di 45° diventa un poligono con lo stesso contorno", () => {
    const r = { ...rect(0, 0, 4, 2, { fill: "solid", dash: true }), id: 7, g: 3, mv: "spool" as const };
    const p = rotateItem(r, 45, 2, 1);
    expect(p).toMatchObject({ t: "poly", id: 7, g: 3, mv: "spool", fill: "solid", dash: true });
    if (p.t === "poly") {
      expect(p.pts).toHaveLength(4);
      // il centro resta fermo, i lati restano lunghi 4M e 2M
      const [a, b, c] = p.pts as unknown as [number[], number[], number[]];
      expect(Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!)).toBeCloseTo(4, 2);
      expect(Math.hypot(c[0]! - b[0]!, c[1]! - b[1]!)).toBeCloseTo(2, 2);
    }
    // riportato dritto resta un poligono, con il contorno ruotato di 90°
    const back = rotateItem(p, 45, 2, 1);
    expect(back).toMatchObject({ t: "poly", id: 7, g: 3, mv: "spool" });
    expect(bboxAll([back])).toEqual([1, -1, 3, 3]);
    // un poligono a farfalla con i punti agli angoli di un rettangolo resta com'è
    const bow = rotateItem(rotateItem({ ...poly([[0, 0], [2, 0], [0, 4], [2, 4]]), id: 2 }, 45, 1, 2), -45, 1, 2);
    expect(bow).toMatchObject({ t: "poly", pts: [[0, 0], [2, 0], [0, 4], [2, 4]] });
  });
  it("un rettangolo ruotato di 90° resta rettangolo", () => {
    expect(rotateItem({ ...rect(0, 0, 4, 2), id: 1 }, 90, 2, 1)).toMatchObject({ t: "rect", x: 1, y: -1, w: 2, h: 4 });
  });
  it("gli angoli arrotondati diventano tratti del poligono", () => {
    const r = { ...rect(0, 0, 4, 2, { rx: 0.5 }), id: 1 };
    expect(rectPts(r)).toHaveLength(28);
    const p = rotateItem(r, 45, 0, 0);
    expect(p.t).toBe("poly");
  });
  it("archi e cerchi restano archi e cerchi, i testi restano orizzontali", () => {
    const a = rotateItem({ ...arc(2, 0, 1, 0, 90), id: 1 }, 45, 0, 0);
    expect(a).toMatchObject({ t: "arc", r: 1, a0: 45, a1: 135 });
    if (a.t === "arc") expect(near([a.x, a.y], [1.414, 1.414])).toBe(true);
    const a2 = rotateItem({ ...arc(0, 0, 1, 330, 380), id: 1 }, 45, 0, 0);
    expect(a2).toMatchObject({ a0: 15, a1: 65 });
    const c = rotateItem({ ...circle(2, 0, 1, { fill: "solid" }), id: 1 }, 45, 0, 0);
    expect(c).toMatchObject({ t: "circle", r: 1, fill: "solid" });
    const t = rotateItem({ ...text(0, 0, "P"), id: 1 }, 45, 0, 0);
    expect(t).toMatchObject({ t: "text", s: "P", size: 1.25 });
  });
  it("le frecce ruotano coda e punta e restano una freccia", () => {
    const f = rotateItem({ ...arrow([0, 0], [4, 0]), id: 1 }, -45, 0, 0);
    expect(f.t).toBe("arrow");
    if (f.t === "arrow") { expect(near(f.b, [2.828, -2.828])).toBe(true); expect(f.hl).toBe(1); }
  });
  it("la selezione resta al suo posto: il centro dell'ingombro non si sposta", () => {
    const items: Item[] = [{ ...rect(0, 0, 4, 2), id: 1 }, { ...line([[4, 2], [6, 2]]), id: 2 }];
    const c0 = center(items);
    for (let n = 1; n <= 8; n++) expect(near(center(times(items, n)), c0, 0.004)).toBe(true);
  });
  it("otto rotazioni di 45° riportano il disegno com'era, due equivalgono a una di 90°", () => {
    const items: Item[] = [
      { ...poly([[0, 0], [4, 0], [4, 2], [0, 2]]), id: 1 }, { ...line([[4, 1], [6, 1], [6, 3]]), id: 2 }, { ...arc(1, 1, 0.5, 0, 180), id: 3 },
      { ...poly([[0, 3], [1, 4], [0, 4]], "solid"), id: 4 }, { ...arrow([0, 5], [3, 5]), id: 5 }, { ...circle(5, 5, 1), id: 6 },
    ];
    expect(times(items, 8)).toEqual(items);
    expect(times(items, 2)).toEqual(times(items, 1, 90));
    expect(times(items, 4)).toEqual(times(items, 1, 180));
    expect(times(times(items, 1, -90), 2)).toEqual(items);
  });
  it("ogni elemento ISO della libreria si ruota di 45° con quote finite e torna al suo posto dopo 8 rotazioni (entro 0,005M)", () => {
    for (const e of ISO_ELEMENTS) {
      const a = buildElement(e).filter((i) => i.t !== "port").map((i, k) => ({ ...i, id: k + 1 }) as Item);
      const r = times(a, 1);
      expect(bboxAll(r).every(Number.isFinite), e.cl).toBe(true);
      const back = times(a, 8);
      expect(bboxAll(back).every((v, k) => Math.abs(v - bboxAll(a)[k]!) <= 0.005), e.cl).toBe(true);
    }
  });
  it("una porta prende il lato più vicino alla direzione ruotata", () => {
    expect(rotateItem({ ...port(0, 2, "1", "down"), id: 1 }, 90, 0, 0)).toMatchObject({ x: -2, y: 0, dir: "left" });
    expect(rotateItem({ ...port(0, 2, "1", "down"), id: 1 }, 60, 0, 0)).toMatchObject({ dir: "left" });
    expect(rotateItem({ ...port(0, 2, "1", "down"), id: 1 }, 30, 0, 0)).toMatchObject({ dir: "down" });
  });
  it("un disegno ruotato si salva e si riapre uguale", () => {
    const d = emptyDoc();
    d.items = rotateItems([{ ...rect(0, 0, 4, 2), id: 1 }, { ...arc(0, 0, 1, 0, 90), id: 2 }], 45);
    d.nid = 3;
    expect(loadDoc(JSON.parse(saveDoc(d))).items).toEqual(d.items);
  });
});
