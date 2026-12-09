// Editor dei simboli: frecce e segni base ISO come oggetti unici (indivisibili), e apertura dei file vecchi.
import { describe, expect, it } from "vitest";
import {
  type ArrowItem, type Item, type Pt, arrow, arrowLength, arrowParts, bbox, bboxAll, line, loadDoc, mapItem, mergeArrows, poly, rect,
  regroup, saveDoc, setArrowField, shapeSvg, translate, wholeGroups, withGroups,
} from "../src/symbol-editor/model";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";
import { geometry } from "../src/ui/symbols";

const el = (id: string) => {
  const e = ISO_ELEMENTS.find((x) => x.id === id);
  if (!e) throw new Error(`manca ${id}`);
  return e;
};
const R = (v: number) => Math.round(v * 1000) / 1000;
/** la freccia come la scriveva l'editor fino alla 0.52.0: linea più triangolo, due forme */
function legacyArrow(a: Pt, b: Pt, o: { hl?: number; hw?: number; hollow?: boolean } = {}): Item[] {
  const dx = b[0] - a[0], dy = b[1] - a[1], n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n;
  const hl = o.hl ?? 1, hw = o.hw ?? Math.tan(15 * Math.PI / 180);
  return [
    line([[a[0], a[1]], [b[0] - ux * hl * 0.5, b[1] - uy * hl * 0.5]]),
    poly([[b[0], b[1]], [b[0] - ux * hl - uy * hw, b[1] - uy * hl + ux * hw], [b[0] - ux * hl + uy * hw, b[1] - uy * hl - ux * hw]], o.hollow ? "none" : "solid"),
  ];
}
const flat = (items: readonly Item[]) => items.flatMap((i) => (i.t === "arrow" ? arrowParts(i) : [i]));
const closePts = (p: Item[], q: Item[]) => {
  expect(p.length).toBe(q.length);
  p.forEach((it, k) => {
    const a = (it as { pts: Pt[] }).pts, b = (q[k] as { pts: Pt[] }).pts;
    a.forEach((v, j) => { expect(v[0]).toBeCloseTo(b[j]![0], 2); expect(v[1]).toBeCloseTo(b[j]![1], 2); });
  });
};

describe("freccia: un solo oggetto", () => {
  it("lo strumento e gli elementi ISO danno una forma sola, disegnata come linea più punta", () => {
    const a = arrow([0, 0], [4, 0]);
    expect(a).toMatchObject({ t: "arrow", a: [0, 0], b: [4, 0], head: "solid", both: false, hl: 1 });
    const parts = arrowParts(a);
    expect(parts.map((p) => p.t)).toEqual(["line", "poly"]);
    expect(parts[0]).toMatchObject({ pts: [[0, 0], [3.5, 0]] });
    expect(bbox(a)).toEqual([0, -0.268, 4, 0.268]);
    expect(buildElement(el("F026V1"))).toHaveLength(1); // 8.3.1 percorso del flusso
    expect(buildElement(el("201V1"))[0]!.t).toBe("arrow"); // 8.6.1 regolabilità
  });
  it("le frecce nei due versi sono una freccia con doppia punta", () => {
    for (const id of ["F028V1", "F029V1", "245V1"]) {
      const it = buildElement(el(id));
      expect(it, id).toHaveLength(1);
      expect(it[0], id).toMatchObject({ t: "arrow", both: true });
      expect(arrowParts(it[0] as ArrowItem), id).toHaveLength(3);
    }
    // 8.3.3: stessa figura di prima (4M, punte alle due estremità)
    expect(bboxAll(buildElement(el("F028V1"))).map(R)).toEqual([-0.268, 0, 0.268, 4]);
  });
  it("si modifica dai campi: lunghezza, estremi, punta vuota, doppia, altezza della punta", () => {
    let a = arrow([1, 1], [4, 5]);
    expect(arrowLength(a)).toBe(5);
    a = setArrowField(a, "len", 10);
    expect(a.a).toEqual([1, 1]);
    expect(a.b).toEqual([7, 9]);
    a = setArrowField(a, "head", "none");
    expect(arrowParts(a)[1]).toMatchObject({ fill: "none" });
    a = setArrowField(setArrowField(a, "both", true), "hl", 2);
    expect(a).toMatchObject({ both: true, hl: 2, hw: 0.536 });
    expect(setArrowField(a, "len", -1)).toBe(a);
    expect(setArrowField(a, "bx", 0).b).toEqual([0, 9]);
  });
  it("si sposta, ruota e specchia restando freccia", () => {
    const a = arrow([0, 0], [3, 0]);
    expect(translate(a, 1, 2)).toMatchObject({ t: "arrow", a: [1, 2], b: [4, 2] });
    expect(mapItem(a, (x, y) => [y === 0 ? 0 : -y, x])).toMatchObject({ t: "arrow", a: [0, 0], b: [0, 3] });
    expect(mapItem(a, (x, y) => [-x, y])).toMatchObject({ t: "arrow", b: [-3, 0] });
  });
  it("nel file si salva e si rilegge uguale; nell'editor si clicca su tutta la freccia", () => {
    const a = { ...arrow([0, 0], [2, 2], { hollow: true, both: true, dash: true }), id: 1, mv: "spool" as const, g: 3 };
    const d = loadDoc(JSON.parse(saveDoc({ v: 2, name: "x", M: 2, items: [a], nid: 2, meta: { iso: "", note: "" } })));
    expect(d.items).toEqual([a]);
    expect(shapeSvg(a, 0.1, "#000")).toMatch(/^<g><polyline.*<polygon.*<polygon.*<\/g>$/);
    expect(shapeSvg(a, 0, "", true)).toContain('points="0,0 2,2"');
  });
  it("nello schema un simbolo personalizzato con una freccia si disegna con linea e punta", () => {
    const g = geometry({ id: "X1", type: "custom_symbol", symbol: { name: "F", items: [{ ...arrow([-2, 0], [2, 0]), id: 1 }] } });
    expect(g.svg).toContain("<polyline");
    expect(g.svg).toContain("<polygon");
  });
});

describe("segni base ISO: un elemento unico", () => {
  it("gli elementi con più forme diventano un gruppo, quelli con una forma no", () => {
    let multi = 0;
    for (const e of ISO_ELEMENTS) {
      const items = buildElement(e);
      const gs = new Set(items.map((i) => i.g));
      if (e.free) expect(gs, e.id).toEqual(new Set([undefined]));
      else if (items.length > 1) { multi++; expect(gs, e.id).toEqual(new Set([1])); }
      else expect(items[0]!.g, e.id).toBeUndefined();
    }
    expect(multi).toBeGreaterThan(40);
    // 8.3.21 coppia: asse e due frecce, un elemento solo
    const c = buildElement(el("F024V1"));
    expect(c.map((i) => i.t)).toEqual(["line", "arrow", "arrow"]);
  });
  it("8.5.25: i due rettangoli sono forme separate, per spostarli secondo la larghezza della valvola", () => {
    const e = el("2177V1");
    expect(e.free).toBe(true);
    const items = buildElement(e);
    expect(items.map((i) => i.t)).toEqual(["rect", "rect"]);
    expect(items.every((i) => i.g === undefined)).toBe(true);
    const ids = items.map((i, k) => ({ ...i, id: k + 1 }));
    expect([...withGroups(ids, [1])]).toEqual([1]);
    expect(ISO_ELEMENTS.filter((x) => x.free).map((x) => x.id)).toEqual(["2177V1"]);
  });
  it("8.5.25 inserito con la 0.54.0 (elemento unico) si apre con i rettangoli separati, stesse quote", () => {
    const old = [{ ...rect(-1, -3, 1, 3), id: 1, g: 4 }, { ...rect(8, -1.5, 1, 1.5), id: 2, g: 4 }, { ...line([[0, 0], [1, 0]]), id: 3, g: 5 }, { ...rect(0, 0, 1, 3), id: 4, g: 5 }];
    const d = loadDoc({ items: old });
    expect(d.items.map((i) => i.g)).toEqual([undefined, undefined, 5, 5]);
    expect(d.items[1]).toMatchObject({ x: 8, y: -1.5, w: 1, h: 1.5 });
  });
  it("il gruppo di un elemento nuovo è diverso da quelli già nel disegno", () => {
    const first = buildElement(el("F024V1")).map((i, k) => ({ ...i, id: k + 1 }));
    const second = buildElement(el("F024V1"), 5, 0, first);
    expect(second.every((i) => i.g === 2)).toBe(true);
  });
  it("un clic su una forma seleziona tutto l'elemento; il riquadro lo prende solo se è dentro tutto", () => {
    const items: Item[] = [
      { ...line([[0, 0], [1, 0]]), id: 1, g: 1 }, { ...arrow([0, 1], [1, 1]), id: 2, g: 1 }, { ...rect(5, 5, 1, 1), id: 3 },
    ];
    expect([...withGroups(items, [2])].sort()).toEqual([1, 2]);
    expect([...withGroups(items, [3])]).toEqual([3]);
    expect([...wholeGroups(items, new Set([1, 3]))]).toEqual([3]);
    expect([...wholeGroups(items, new Set([1, 2, 3]))].sort()).toEqual([1, 2, 3]);
  });
  it("una copia ha gruppi nuovi: l'originale e la copia restano due elementi", () => {
    const items: Item[] = [{ ...line([[0, 0], [1, 0]]), id: 1, g: 1 }, { ...line([[0, 1], [1, 1]]), id: 2, g: 1 }, { ...rect(0, 0, 1, 1), id: 3 }];
    const copy = regroup(items.map((i) => translate(i, 1, 1)), items);
    expect(copy.map((i) => i.g)).toEqual([2, 2, undefined]);
  });
});

describe("file salvati prima della 0.54.0", () => {
  it("linea + punta della vecchia freccia diventano una freccia sola, con la stessa geometria", () => {
    const old = [...legacyArrow([0, 0], [4, 0]), ...legacyArrow([1, 3], [2.5, -1], { hollow: true }), ...legacyArrow([0, 0], [0.884, -0.884], { hl: 0.75, hw: 0.2 })];
    const merged = mergeArrows(old);
    expect(merged.map((i) => i.t)).toEqual(["arrow", "arrow", "arrow"]);
    expect(merged[0]).toMatchObject({ a: [0, 0], b: [4, 0], hl: 1, head: "solid" });
    expect(merged[1]).toMatchObject({ head: "none" });
    expect(merged[2]).toMatchObject({ hl: 0.75, hw: 0.2 });
    closePts(flat(merged), old);
  });
  it("le frecce corte sugli archi di rotazione (8.3.17) si riconoscono", () => {
    const p = [[4.33, -2.25], [4.4, -1.9], [4.47, -1.55]] as Pt[];
    const old = [line(p), ...legacyArrow(p[0]!, p[2]!)];
    const m = mergeArrows(old);
    expect(m.map((i) => i.t)).toEqual(["line", "arrow"]);
    closePts(flat(m), old);
  });
  it("linee e triangoli che non sono una freccia restano come sono", () => {
    const tri = poly([[0, 0], [1, 0], [0.5, 1]]);
    const items = [line([[0, 0], [3, 3]]), tri, line([[0, 0], [1, 0], [2, 0]]), poly([[2, 0], [1, 0.3], [1, -0.3]])];
    expect(mergeArrows(items)).toEqual(items);
    // linea e punta con movimenti diversi: non si uniscono
    const [l, h] = legacyArrow([0, 0], [4, 0]);
    expect(mergeArrows([{ ...l!, mv: "rod" }, h!])).toHaveLength(2);
  });
  it("un simbolo vecchio si apre senza perdite: stesse forme visibili, porte e movimento intatti", () => {
    const raw = { editor: { name: "Vecchio", nid: 9, meta: { iso: "", note: "" }, items: [
      { t: "rect", id: 1, x: 0, y: 0, w: 4, h: 4, rx: 0, fill: "none", dash: false, mv: "spool" },
      ...legacyArrow([1, 4], [1, 0]).map((i, k) => ({ ...i, id: 2 + k, mv: "spool" })),
      { t: "port", id: 4, x: 1, y: 5, name: "1", kind: "supply", dir: "down" },
    ] } };
    const d = loadDoc(JSON.parse(JSON.stringify(raw)));
    expect(d.items.map((i) => i.t)).toEqual(["rect", "arrow", "port"]);
    expect(d.items[1]).toMatchObject({ id: 2, mv: "spool" });
    closePts(flat(d.items).filter((i) => i.t === "line" || i.t === "poly"), raw.editor.items.filter((i) => i.t === "line" || i.t === "poly") as Item[]);
  });
});
