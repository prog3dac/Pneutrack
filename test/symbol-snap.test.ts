import { describe, expect, it } from "vitest";
import { type Item, anchorOf, bbox, circle, gridCenter, line, mapItem, port, rect, rotateItem, snapItems } from "../src/symbol-editor/model";

/** forme con id e gruppo, come nel disegno */
const withId = (it: Item, id: number, g?: number): Item => ({ ...it, id, ...(g ? { g } : {}) } as Item);
const on = (v: number, q: number) => Math.abs(v / q - Math.round(v / q)) < 1e-9;

describe("editor dei simboli: allinea alla griglia", () => {
  it("sposta ogni forma senza deformarla: il punto di riferimento va sul nodo", () => {
    const items = [withId(rect(0.3, 0.6, 4, 2), 1), withId(circle(5.1, 5.2, 1.5), 2), withId(line([[1.2, 1.1], [3.2, 1.1]]), 3)];
    const out = snapItems(items, 0.5);
    expect(out[0]).toMatchObject({ x: 0.5, y: 0.5, w: 4, h: 2 });
    expect(out[1]).toMatchObject({ x: 5, y: 5, r: 1.5 });
    expect((out[2] as { pts: number[][] }).pts).toEqual([[1, 1], [3, 1]]);
  });

  it("un elemento unico (stesso gruppo) si sposta tutto insieme: le quote ISO restano", () => {
    const items = [withId(rect(0.2, 0.2, 4, 4), 1, 7), withId(line([[2.2, 0.2], [2.2, 4.2]]), 2, 7)];
    const out = snapItems(items, 1);
    expect(out[0]).toMatchObject({ x: 0, y: 0, w: 4, h: 4 });
    expect((out[1] as { pts: number[][] }).pts).toEqual([[2, 0], [2, 4]]);
  });

  it("le porte vanno sempre sui nodi di 1M, anche con il passo di 0,5M", () => {
    const out = snapItems([withId(port(2.5, 3.4, "1"), 1)], 0.5);
    expect(out[0]).toMatchObject({ x: 3, y: 3 });
  });

  it("solo la selezione; il resto non cambia (stesso oggetto)", () => {
    const items = [withId(rect(0.3, 0.3, 1, 1), 1), withId(rect(2.3, 2.3, 1, 1), 2)];
    const out = snapItems(items, 1, new Set([2]));
    expect(out[0]).toBe(items[0]);
    expect(out[1]).toMatchObject({ x: 2, y: 2 });
  });

  it("forme già sulla griglia: restano le stesse", () => {
    const items = [withId(rect(1, 1, 3, 2), 1)];
    expect(snapItems(items, 0.5)[0]).toBe(items[0]);
    expect(anchorOf(items[0]!)).toEqual([1, 1]);
  });

  it("rotazione di 90° e specchio attorno al centro sulla griglia: ciò che era sui nodi resta sui nodi", () => {
    // bbox 0..3 × 0..1: il centro (1,5; 0,5) non è un nodo di 1M
    const r = rect(0, 0, 3, 1), p = port(3, 1, "2");
    const cx = gridCenter(1.5, 1, false), cy = gridCenter(0.5, 1, false);
    for (const it of [rotateItem(r, 90, cx, cy), rotateItem(p, 90, cx, cy)]) expect(bbox(it).every((v) => on(v, 1))).toBe(true);
    const mx = gridCenter(1.5, 1, true);
    const m = mapItem(p, (x, y) => [2 * mx - x, y]);
    expect(bbox(m).every((v) => on(v, 1))).toBe(true);
    expect(mx).toBe(1.5); // per lo specchio basta il mezzo passo: il centro non si sposta
  });
});
