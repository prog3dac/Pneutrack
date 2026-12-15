import { describe, expect, it } from "vitest";
import {
  type Item, type SymbolDoc, addItems, bboxAll, circle, emptyDoc, line, loadDoc, mapItem, mergeItems, port, rect, regroup, rotateItem, saveDoc,
  snapItems, splitItems, translate, unitKey, unitsOf, wholeGroups, withGroups,
} from "../src/symbol-editor/model";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";
import { makeSymbolClip, pasteItems } from "../src/symbol-editor/clipboard";
import { BAR_LAYOUT, commandForKey, type Command, ICON } from "../src/symbol-editor/commands";

/** primo elemento ISO fatto di più forme (diventa un elemento unico) */
const isoMulti = ISO_ELEMENTS.find((e) => buildElement(e).filter((i) => i.g).length > 1)!;

/** disegno con: un elemento ISO, un rettangolo, un cerchio e una porta */
function sample(): SymbolDoc {
  const doc = emptyDoc();
  addItems(doc, buildElement(isoMulti, 0, 0, doc.items));
  addItems(doc, [rect(10, 0, 4, 4), circle(20, 2, 1), port(10, 6, "1")]);
  return doc;
}
const idsOf = (doc: SymbolDoc, f: (i: Item) => boolean) => doc.items.filter(f).map((i) => i.id);
const geom = (items: readonly Item[]) => JSON.stringify(items.map(({ g: _g, u: _u, ...r }) => r));

describe("editor dei simboli: Unisci e Dividi", () => {
  it("Unisci crea un'unione senza spostare né cambiare le forme; le porte restano fuori", () => {
    const doc = sample(), all = doc.items.map((i) => i.id);
    expect(unitsOf(doc.items, all)).toEqual({ units: 3, unions: 0, elements: 1 });
    const r = mergeItems(doc.items, all)!;
    expect(r.units).toBe(3);
    expect(geom(r.items)).toBe(geom(doc.items));
    for (const i of r.items) {
      if (i.t === "port") expect(i.u).toBeUndefined();
      else expect(i.u).toEqual([r.union]);
    }
    // gli elementi ISO restano elementi unici anche dentro l'unione
    expect(r.items.filter((i) => i.g).length).toBe(doc.items.filter((i) => i.g).length);
    expect(unitsOf(r.items, all)).toEqual({ units: 1, unions: 1, elements: 0 });
  });

  it("servono almeno due parti: un elemento ISO da solo non si unisce", () => {
    const doc = sample();
    expect(mergeItems(doc.items, idsOf(doc, (i) => !!i.g).slice(0, 1))).toBeNull();
    expect(mergeItems(doc.items, idsOf(doc, (i) => i.t === "port"))).toBeNull();
  });

  it("un clic su una parte seleziona tutta l'unione; il riquadro la prende solo intera", () => {
    const doc = sample();
    doc.items = mergeItems(doc.items, idsOf(doc, (i) => i.t === "rect" || i.t === "circle"))!.items;
    const r = doc.items.find((i) => i.t === "rect")!, c = doc.items.find((i) => i.t === "circle")!;
    expect([...withGroups(doc.items, [r.id])].sort()).toEqual([r.id, c.id].sort());
    expect(wholeGroups(doc.items, new Set([r.id])).size).toBe(0);
    expect([...wholeGroups(doc.items, new Set([r.id, c.id]))].sort()).toEqual([r.id, c.id].sort());
    expect(unitKey(r)).toBe(unitKey(c));
  });

  it("Dividi scioglie solo l'ultima unione e lascia interi gli elementi ISO", () => {
    const doc = sample(), before = structuredClone(doc.items);
    const shapes = idsOf(doc, (i) => i.t !== "port");
    doc.items = mergeItems(doc.items, shapes)!.items;
    const s = splitItems(doc.items, shapes)!;
    expect(s.unions).toBe(1);
    expect(s.items).toEqual(before);
    // un elemento ISO da solo non si divide
    expect(splitItems(before, idsOf(doc, (i) => !!i.g))).toBeNull();
  });

  it("le unioni si annidano: Dividi riporta alle unioni di prima", () => {
    const doc = sample();
    const isoIds = idsOf(doc, (i) => !!i.g), r = idsOf(doc, (i) => i.t === "rect"), c = idsOf(doc, (i) => i.t === "circle");
    doc.items = mergeItems(doc.items, [...isoIds, ...r])!.items; // unione A: ISO + rettangolo
    const inner = structuredClone(doc.items);
    doc.items = mergeItems(doc.items, [...r, ...c])!.items; // unione B: A + cerchio
    expect(unitsOf(doc.items, c)).toEqual({ units: 1, unions: 1, elements: 0 });
    expect(withGroups(doc.items, c).size).toBe(isoIds.length + 2);
    doc.items = splitItems(doc.items, c)!.items;
    expect(doc.items).toEqual(inner);
    expect(unitsOf(doc.items, [...isoIds, ...r, ...c]).units).toBe(2);
    doc.items = splitItems(doc.items, r)!.items;
    expect(unitsOf(doc.items, [...isoIds, ...r, ...c])).toEqual({ units: 3, unions: 0, elements: 1 });
  });

  it("si salva e si riapre senza perdite; i file senza unioni si aprono come prima", () => {
    const doc = sample();
    const old = loadDoc(JSON.parse(saveDoc(doc)));
    expect(old.items).toEqual(doc.items);
    doc.items = mergeItems(doc.items, doc.items.map((i) => i.id))!.items;
    const back = loadDoc(JSON.parse(saveDoc(doc)));
    expect(back.items).toEqual(doc.items);
    // valori non validi si scartano; le porte non entrano in unioni nemmeno da file
    const bad = loadDoc({ editor: { items: [{ ...rect(0, 0, 1, 1), id: 1, u: [0, -1, "x", 2.5] }, { ...port(0, 2, "1"), id: 2, u: [3] }] } });
    expect(bad.items.every((i) => i.u === undefined)).toBe(true);
  });

  it("rotazioni, specchi e griglia tengono l'unione e la muovono tutta insieme", () => {
    const doc = sample(), shapes = idsOf(doc, (i) => i.t !== "port");
    doc.items = mergeItems(doc.items, shapes)!.items;
    const u = doc.items.find((i) => i.t === "rect")!.u;
    for (const i of doc.items.filter((x) => x.t !== "port")) {
      expect(rotateItem(i, 45, 0, 0).u).toEqual(u); // rettangoli e archi cambiano tipo: l'unione resta
      expect(mapItem(i, (x, y) => [2 - x, y]).u).toEqual(u);
    }
    const moved = doc.items.map((i) => (i.t === "port" ? i : translate(i, 0.3, 0.2)));
    const snapped = snapItems(moved, 1, new Set(shapes));
    // tutta l'unione si sposta dello stesso passo: le distanze tra le parti (le quote) non cambiano
    const b0 = bboxAll(doc.items.filter((i) => i.t !== "port")), b1 = bboxAll(snapped.filter((i) => i.t !== "port"));
    expect(b1[2] - b1[0]).toBeCloseTo(b0[2] - b0[0], 6);
    expect(b1[0] - b0[0]).toBeCloseTo(Math.round(b1[0] - b0[0]), 6);
    expect(geom(snapped.filter((i) => i.t !== "port").map((i) => translate(i, b0[0] - b1[0], b0[1] - b1[1])))).toBe(geom(doc.items.filter((i) => i.t !== "port")));
  });

  it("copia, incolla e duplica: l'unione resta un'unione nuova, distinta dall'originale", () => {
    const doc = sample(), shapes = idsOf(doc, (i) => i.t !== "port");
    doc.items = mergeItems(doc.items, shapes)!.items;
    const clip = makeSymbolClip(doc.items.filter((i) => i.t !== "port"))!;
    const pasted = pasteItems(clip, doc.items).items;
    const old = new Set(doc.items.flatMap((i) => i.u ?? [])), now = new Set(pasted.flatMap((i) => i.u ?? []));
    expect(now.size).toBe(1);
    expect([...now].some((u) => old.has(u))).toBe(false);
    expect(new Set(pasted.map(unitKey)).size).toBe(1);
    const dup = regroup(doc.items, doc.items);
    expect(new Set(dup.filter((i) => i.t !== "port").map(unitKey)).size).toBe(1);
    expect(dup.some((i) => i.u && old.has(i.u[0]!))).toBe(false);
  });

  it("i tasti Ctrl+G e Ctrl+Maiusc+G e il gruppo Unione nella barra", () => {
    const cmd = (id: string, keys: Command["keys"]): Command => ({ id, label: id, title: id, icon: ICON.merge, keys, run: () => {} });
    const cmds = [cmd("merge", [{ key: "g", mod: true }]), cmd("split", [{ key: "g", mod: true, shift: true }]), cmd("snap-grid", [{ key: "g", shift: true }])];
    expect(commandForKey(cmds, { key: "g", ctrlKey: true })?.id).toBe("merge");
    expect(commandForKey(cmds, { key: "G", ctrlKey: true, shiftKey: true })?.id).toBe("split");
    expect(commandForKey(cmds, { key: "G", shiftKey: true })?.id).toBe("snap-grid");
    expect(BAR_LAYOUT.find((g) => g.name === "Unione")?.ids).toEqual(["merge", "split"]);
    expect(ICON.split).toBeTruthy();
  });

  it("una linea fatta a mano entra e esce dall'unione senza cambiare", () => {
    const doc = emptyDoc();
    addItems(doc, [line([[0, 0], [3, 0]]), line([[0, 1], [3, 1]], true)]);
    const before = structuredClone(doc.items), ids = doc.items.map((i) => i.id);
    const m = mergeItems(doc.items, ids)!.items;
    expect(splitItems(m, ids)!.items).toEqual(before);
  });
});
