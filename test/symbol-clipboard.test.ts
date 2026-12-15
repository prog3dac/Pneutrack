import { describe, expect, it } from "vitest";
import { type Item, addItems, checks, circle, emptyDoc, line, loadDoc, port, rect, saveDoc } from "../src/symbol-editor/model";
import {
  SYMBOL_CLIP_FORMAT, SYMBOL_CLIP_KEY, makeSymbolClip, parseSymbolClip, pasteItems, storeSymbolClip, storedSymbolClip,
} from "../src/symbol-editor/clipboard";

const withIds = (items: Item[]): Item[] => { const d = emptyDoc(); addItems(d, items); return d.items; };
const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };

describe("editor dei simboli: copia e incolla tra simboli", () => {
  it("la copia è staccata dal disegno e torna uguale dal testo degli appunti", () => {
    const src = withIds([rect(0, 0, 4, 4, { fill: "solid" }), { ...line([[0, 0], [2, 2]], true), mv: "spool" } as Item]);
    const clip = makeSymbolClip(src, "Valvola 5/2")!;
    (src[0] as { w: number }).w = 9; // cambiare il disegno dopo la copia non cambia gli appunti
    expect(clip.items[0]).toMatchObject({ t: "rect", w: 4 });
    const back = parseSymbolClip(JSON.stringify(clip))!;
    expect(back.from).toBe("Valvola 5/2");
    expect(back.items.map((i) => i.t)).toEqual(["rect", "line"]);
    expect(back.items[1]).toMatchObject({ dash: true, mv: "spool" });
    expect(makeSymbolClip([])).toBeNull();
  });

  it("testo che non è degli appunti dei simboli non si incolla", () => {
    expect(parseSymbolClip("ciao")).toBeNull();
    expect(parseSymbolClip(JSON.stringify({ format: "pneutrack/clipboard", items: [] }))).toBeNull(); // appunti dello schema
    expect(parseSymbolClip(JSON.stringify({ format: SYMBOL_CLIP_FORMAT, items: [{ t: "boh" }] }))).toBeNull();
    expect(parseSymbolClip(null)).toBeNull();
  });

  it("in un altro simbolo le forme vanno nello stesso punto, con id nuovi", () => {
    const clip = makeSymbolClip(withIds([circle(2, 3, 1)]))!;
    const target = emptyDoc();
    addItems(target, [rect(10, 10, 2, 2)]);
    const r = pasteItems(clip, target.items);
    expect(r.dx).toBe(0);
    const ids = addItems(target, r.items);
    expect(target.items[1]).toMatchObject({ t: "circle", x: 2, y: 3, r: 1 });
    expect(new Set(target.items.map((i) => i.id)).size).toBe(2);
    expect(ids).toEqual([2]);
  });

  it("incollando dove c'è già la stessa copia si scala di 1M per volta (le porte restano sui nodi)", () => {
    const d = emptyDoc();
    addItems(d, [rect(0, 0, 4, 2)]);
    const clip = makeSymbolClip(d.items)!;
    const a = pasteItems(clip, d.items);
    expect(a.dx).toBe(1);
    addItems(d, a.items);
    const b = pasteItems(clip, d.items);
    expect(b.dx).toBe(2);
    expect(b.items[0]).toMatchObject({ x: 2, y: 2 });
  });

  it("gli elementi unici restano interi, con un gruppo nuovo distinto da quelli del simbolo", () => {
    const src = withIds([{ ...line([[0, 0], [0, 1]]), g: 1 } as Item, { ...line([[-0.5, 1], [0.5, 1]]), g: 1 } as Item]);
    const target = withIds([{ ...rect(5, 5, 1, 1), g: 1 } as Item]);
    const r = pasteItems(makeSymbolClip(src)!, target);
    expect(r.items.map((i) => i.g)).toEqual([2, 2]);
  });

  it("una porta con un numero già usato prende il primo libero, così il simbolo resta valido", () => {
    const src = withIds([line([[0, 0], [0, 2]]), port(0, 2, "1", "down"), port(0, 0, "2", "up")]);
    const target = emptyDoc();
    addItems(target, [line([[4, 0], [4, 2]]), port(4, 2, "1", "down")]);
    const r = pasteItems(makeSymbolClip(src)!, target.items);
    expect(r.renamed).toEqual([["1", "4"]]); // la 2 non c'era: resta 2
    const ports = r.items.filter((i) => i.t === "port");
    expect(ports).toMatchObject([{ name: "4", kind: "work", x: 0, y: 2 }, { name: "2", kind: "work", x: 0, y: 0 }]);
    addItems(target, r.items);
    expect(checks(target).err).toEqual([]);
  });

  it("il simbolo con le forme incollate si salva e si riapre uguale", () => {
    const target = emptyDoc();
    addItems(target, pasteItems(makeSymbolClip(withIds([rect(0, 0, 4, 4), port(0, 4, "1")]))!, []).items);
    expect(loadDoc(JSON.parse(saveDoc(target))).items).toEqual(target.items);
  });

  it("gli appunti restano nella memoria del browser (anche aprendo un altro simbolo)", () => {
    const st = memory();
    const clip = makeSymbolClip(withIds([circle(0, 0, 0.5)]), "A")!;
    const text = storeSymbolClip(clip, st);
    expect(st.m.get(SYMBOL_CLIP_KEY)).toBe(text);
    expect(storedSymbolClip(st)?.items[0]).toMatchObject({ t: "circle", r: 0.5 });
    expect(storedSymbolClip(memory())).toBeNull();
  });
});
