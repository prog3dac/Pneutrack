// Testi su più righe: editor dei simboli, simboli personalizzati nello schema e titolo del contorno di gruppo.
import { describe, expect, it } from "vitest";
import {
  TEXT_LINE, TEXT_SIZE, addItems, bbox, cleanText, emptyDoc, loadDoc, rotateItem, saveDoc, shapeSvg, svgString, text, textLines,
  withAlign, type TextItem,
} from "../src/symbol-editor/model";
import { geometry } from "../src/ui/symbols";
import { componentSymbol } from "../src/symbol-editor/library";
import { normalizeAnnotations } from "../src/model/annotations";
import { line, port, rect } from "../src/symbol-editor/model";
import type { ComponentData } from "../src/model/components";

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);

describe("editor dei simboli: testo su più righe", () => {
  it("le righe si separano con \\n, anche da a capo Windows", () => {
    expect(textLines("A\r\nB\rC\nD")).toEqual(["A", "B", "C", "D"]);
    expect(textLines("solo")).toEqual(["solo"]);
  });

  it("pulizia: via spazi in coda e righe vuote in testa e in coda, restano quelle in mezzo", () => {
    expect(cleanText("\n  P1  \n\nP2 \n\n")).toBe("P1\n\nP2");
    expect(cleanText(" \n \n")).toBe("");
  });

  it("ogni riga è un <text> a sé, a passo 1,4 volte l'altezza (ISO 3098 tipo B)", () => {
    const t = { ...text(1, 2, "P1\nP2\nP3"), id: 1 };
    const svg = shapeSvg(t, 0.1, "#000");
    expect(texts(svg)).toEqual(["P1", "P2", "P3"]);
    const ys = [...svg.matchAll(/<text[^>]* y="([\d.-]+)"/g)].map((m) => Number(m[1]));
    expect(ys[0]).toBeCloseTo(2);
    expect(ys[1]! - ys[0]!).toBeCloseTo(TEXT_LINE * TEXT_SIZE);
    expect(ys[2]! - ys[1]!).toBeCloseTo(TEXT_LINE * TEXT_SIZE);
  });

  it("il riquadro comprende tutte le righe ed è largo come la più lunga", () => {
    const one = bbox({ ...text(0, 0, "AB"), id: 1 }), two = bbox({ ...text(0, 0, "AB\nABCD"), id: 1 });
    expect(two[1]).toBeCloseTo(one[1]);
    expect(two[3] - one[3]).toBeCloseTo(TEXT_LINE * TEXT_SIZE);
    expect(two[2] - two[0]).toBeCloseTo(2 * (one[2] - one[0]));
    // l'area per il clic copre le stesse righe
    const hit = shapeSvg({ ...text(0, 0, "AB\nABCD"), id: 1 }, 0.1, "#000", true);
    expect(Number(/height="([\d.]+)"/.exec(hit)![1])).toBeCloseTo(two[3] - two[1]);
  });

  it("allineamento a sinistra, al centro e a destra rispetto a x", () => {
    const base: TextItem = { ...text(10, 0, "ABCD\nAB"), id: 1 };
    const w = bbox(base)[2] - bbox(base)[0];
    const mid = withAlign(base, "middle"), end = withAlign(base, "end");
    expect(bbox(mid)[0]).toBeCloseTo(10 - w / 2);
    expect(bbox(end)[2]).toBeCloseTo(10);
    expect(shapeSvg(mid, 0.1, "#000")).toContain('text-anchor="middle"');
    expect(shapeSvg(end, 0.1, "#000")).toContain('text-anchor="end"');
    // "a sinistra" non si salva: il file resta come prima
    expect("al" in withAlign(end, "start")).toBe(false);
    expect(shapeSvg(base, 0.1, "#000")).not.toContain("text-anchor");
  });

  it("si salva e si rilegge senza perdere righe né allineamento", () => {
    const d = emptyDoc();
    addItems(d, [withAlign(text(0, 0, "Riga 1\nRiga 2"), "middle")]);
    const back = loadDoc(JSON.parse(saveDoc(d)));
    expect(back.items[0]).toMatchObject({ t: "text", s: "Riga 1\nRiga 2", al: "middle" });
    expect(texts(svgString(back))).toEqual(["Riga 1", "Riga 2"]);
  });

  it("i file delle versioni precedenti (testo a riga singola, senza allineamento) si aprono uguali", () => {
    const old = { v: 2, name: "Vecchio", M: 2, nid: 2, meta: { iso: "", note: "" }, items: [{ t: "text", id: 1, x: 1, y: 2, s: "P", size: 1.25 }] };
    const d = loadDoc(old);
    expect(d.items[0]).toEqual({ t: "text", id: 1, x: 1, y: 2, s: "P", size: 1.25 });
    // un allineamento sconosciuto si ignora
    expect(loadDoc({ items: [{ t: "text", id: 1, x: 0, y: 0, s: "P", al: "boh" }] }).items[0]).not.toHaveProperty("al");
  });

  it("ruotando o specchiando il disegno il testo si sposta con il suo punto e resta orizzontale", () => {
    const t: TextItem = { ...text(2, 0, "A\nB"), id: 1 };
    const r = rotateItem(t, 90, 0, 0) as TextItem;
    expect(r).toMatchObject({ x: 0, y: 2, s: "A\nB" });
  });
});

describe("simbolo personalizzato nello schema con testo su più righe", () => {
  it("ogni riga diventa un <text> del simbolo, con il suo allineamento", () => {
    const items = [rect(-2, -2, 4, 4), line([[0, 2], [0, 3]]), port(0, 3, "1", "down"), withAlign(text(0, -3, "Riga A\nRiga B"), "middle")]
      .map((it, i) => ({ ...it, id: i + 1 }));
    const comp: ComponentData = { id: "X1", type: "custom_symbol", symbol: componentSymbol({ name: "T", iso: "", saved: "", items }) } as ComponentData;
    const svg = geometry(comp).svg;
    expect(texts(svg)).toEqual(["Riga A", "Riga B"]);
    expect(svg).toContain("text-anchor: middle");
  });
});

describe("schema: titolo del contorno di gruppo su più righe", () => {
  it("il titolo con a capo si legge dal file senza perdite", () => {
    const [a] = normalizeAnnotations([{ id: "A1", kind: "rect", x: 0, y: 0, w: 100, h: 50, title: "Gruppo 1\nAlimentazione" }]);
    expect(a).toMatchObject({ kind: "rect", title: "Gruppo 1\nAlimentazione" });
  });
});
