import { describe, expect, it } from "vitest";
import {
  type Item, TEXT_SIZE, addItems, port, portDirWarnings, rotateItem, portErrors, poly, circle, arc, bbox, bboxAll, checks, emptyDoc, line, loadDoc, mapItem, rect, saveDoc, svgString, text, translate,
} from "../src/symbol-editor/model";
import { ISO_ELEMENTS, ISO_SECTIONS, buildElement } from "../src/symbol-editor/iso-elements";

const el = (id: string) => {
  const e = ISO_ELEMENTS.find((x) => x.id === id);
  if (!e) throw new Error(`manca ${id}`);
  return e;
};
const finite = (it: Item) => bbox(it).every(Number.isFinite);
const clauseKey = (cl: string) => cl.split(".").map(Number);
const cmp = (a: number[], b: number[]) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? -1) - (b[i] ?? -1); if (d) return d; } return 0; };

describe("editor dei simboli: elementi della ISO 1219-1, sezione 8", () => {
  it("ci sono tutte le 178 figure, in ordine di clausola e senza doppioni", () => {
    expect(ISO_ELEMENTS).toHaveLength(178);
    // 8.5.26 ha due elementi (211V1 e F019V2); F019V2 compare anche in 8.4.51, con altre quote
    expect(new Set(ISO_ELEMENTS.map((e) => `${e.cl} ${e.id}`)).size).toBe(178);
    expect(new Set(ISO_ELEMENTS.map((e) => e.cl)).size).toBe(177);
    for (let i = 1; i < ISO_ELEMENTS.length; i++) expect(cmp(clauseKey(ISO_ELEMENTS[i - 1]!.cl), clauseKey(ISO_ELEMENTS[i]!.cl))).toBeLessThanOrEqual(0);
    for (const e of ISO_ELEMENTS) expect(ISO_SECTIONS[e.cl.split(".").slice(0, 2).join(".")], e.cl).toBeTruthy();
  });
  it("ogni elemento disegna forme con quote finite, e si sposta col punto di inserimento", () => {
    for (const e of ISO_ELEMENTS) {
      const a = buildElement(e), b = buildElement(e, 3, -2);
      expect(a.length, e.id).toBeGreaterThan(0);
      expect(a.every(finite), e.id).toBe(true);
      const ba = bboxAll(a), bb = bboxAll(b);
      expect(bb[0] - ba[0], e.id).toBeCloseTo(3, 6);
      expect(bb[1] - ba[1], e.id).toBeCloseTo(-2, 6);
    }
  });
  it("8.2.9 via chiusa: linea 1M e barra 1M", () => {
    const [l, bar] = buildElement(el("2172V1"));
    expect(l).toMatchObject({ t: "line", pts: [[0, 0], [0, 1]] });
    expect(bar).toMatchObject({ t: "line", pts: [[-0.5, 1], [0.5, 1]] });
  });
  it("8.4.34 scarico senza raccordo: V di 1M × 1M", () => {
    const b = bboxAll(buildElement(el("2174V1")));
    expect(b[2] - b[0]).toBeCloseTo(1, 6);
    expect(b[3] - b[1]).toBeCloseTo(1, 6);
  });
  it("8.5.25 aree contrapposte: rettangoli chiusi 1M × 3M e 1M × 1,5M, fuori dalla valvola e allineati in basso", () => {
    const items = buildElement(el("2177V1"));
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ t: "rect", x: -1, y: -3, w: 1, h: 3 });
    expect(items[1]).toMatchObject({ t: "rect", x: 8, y: -1.5, w: 1, h: 1.5 });
  });
  it("8.7.16 indicazione di flusso: due archi di raggio 1,5M a 1M di distanza", () => {
    const items = buildElement(el("F054V1"));
    expect(items).toHaveLength(2);
    const [top, bot] = items.map(bbox);
    expect(top![3]).toBeCloseTo(0, 6); // punto basso dell'arco superiore sul punto di inserimento
    expect(bot![1]).toBeCloseTo(1, 6); // punto alto dell'arco inferiore 1M più in basso
  });
});

describe("editor dei simboli: tratteggio letto da file", () => {
  const read = (dash: unknown) => loadDoc({ items: [{ t: "line", id: 1, pts: [[0, 0], [3, 3]], dash }] });
  it("tiene i tratteggi numerici", () => {
    for (const d of ["1.2 0.3", "2.4 0.3 0.1 0.3", "1,0.5", ".5 .2", true, false]) expect(read(d).items[0]).toMatchObject({ dash: d });
  });
  it("un testo qualsiasi diventa il tratteggio predefinito e non arriva nella pagina", () => {
    const d = read('1"/><image href="x" onerror="alert(1)"/>');
    expect(d.items[0]).toMatchObject({ dash: true });
    expect(svgString(d)).not.toContain("onerror");
    expect(read("").items[0]).toMatchObject({ dash: false });
  });
});

describe("editor dei simboli: modello", () => {
  it("aggiunge forme con id nuovi, anche i testi", () => {
    const d = emptyDoc();
    const ids = addItems(d, [line([[0, 0], [2, 0]]), text(1, 1, "P")]);
    expect(ids).toEqual([1, 2]);
    expect(d.items[1]).toMatchObject({ t: "text", s: "P", size: TEXT_SIZE });
    expect(addItems(d, [rect(0, 0, 1, 1)])).toEqual([3]);
  });
  it("sposta, specchia e ruota le forme senza modificarle in place", () => {
    const r = rect(0, 0, 2, 1);
    const t = translate(r, 1, 1);
    expect(r).toMatchObject({ x: 0, y: 0 });
    expect(t).toMatchObject({ x: 1, y: 1, w: 2, h: 1 });
    const rot = mapItem(r, (x, y) => [-y, x]);
    expect(bbox(rot).map((v) => Math.round(v * 1000) / 1000)).toEqual([-1, 0, 0, 2]);
    // un arco ruotato diventa una spezzata con gli stessi estremi
    const a = mapItem(arc(0, 0, 1, 0, 90), (x, y) => [-y, x]);
    expect(a.t).toBe("line");
  });
  it("l'SVG esportato è in millimetri e protegge i testi", () => {
    const d = emptyDoc();
    d.name = "a<b>&";
    addItems(d, [rect(0, 0, 4, 2)]);
    // 4M + 1M di margine per lato = 6M = 12 mm
    expect(svgString(d)).toContain('width="12mm" height="8mm"');
    addItems(d, [text(0, 3, "<x & y>")]);
    const s = svgString(d);
    expect(s).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(s).toContain("&lt;x &amp; y&gt;");
    expect(s).not.toContain("<x & y>");
    expect(s).toContain("a&lt;b&gt;&amp;");
  });
  it("i controlli segnalano quote fuori griglia e testi di altezza non ISO", () => {
    const d = emptyDoc();
    addItems(d, [rect(0, 0, 4, 2), port(2, 2, "1")]);
    expect(checks(d).warn).toHaveLength(0);
    addItems(d, [line([[0, 0], [0.3, 0]]), { ...text(0, 0, "A"), size: 2 }]);
    expect(checks(d).warn).toHaveLength(2);
    expect(checks(d).err).toHaveLength(0);
  });
});

describe("editor dei simboli: file", () => {
  it("salva e riapre lo stesso disegno", () => {
    const d = emptyDoc();
    d.name = "Valvola";
    d.meta.iso = "8.5.29";
    addItems(d, [rect(0, 0, 3, 2, { fill: "solid" }), arc(1, 1, 1, 0, 180, true), text(0, 4, "12")]);
    expect(loadDoc(JSON.parse(saveDoc(d)))).toEqual(d);
  });
  it("apre i file del prototipo: porte tenute con tipo e lato predefiniti, id doppi rinumerati", () => {
    const proto = {
      editor: {
        v: 1, name: "vecchio", M: 2, nid: 3,
        items: [
          { t: "line", id: 1, pts: [[0, 0], [1, 0]] },
          { t: "port", id: 2, x: 0, y: 0, name: "1" },
          { t: "text", id: 1, x: 0, y: 1, s: "A" },
          { t: "circle", x: 0, y: 0, r: 1 },
          { t: "line", id: 5, pts: [[0, 0]] },
        ],
      },
      sim: { kind: "valve" },
    };
    const d = loadDoc(proto);
    expect(d.items.map((i) => i.t)).toEqual(["line", "port", "text", "circle"]);
    expect(d.items[1]).toMatchObject({ name: "1", kind: "supply", dir: "down" });
    const ids = d.items.map((i) => i.id);
    expect(new Set(ids).size).toBe(4);
    expect(d.nid).toBeGreaterThan(Math.max(...ids));
    expect(d.name).toBe("vecchio");
  });
  it("rifiuta un file senza forme", () => {
    expect(() => loadDoc({ foo: 1 })).toThrow(/non valido/);
    expect(() => loadDoc(null)).toThrow();
  });
});

describe("editor dei simboli: porte", () => {
  it("ogni porta ha un numero ISO 5599 unico, su un nodo di 1M", () => {
    expect(portErrors([port(0, 2, "1"), port(-1, -2, "4"), port(1, -2, "2")])).toEqual([]);
    expect(portErrors([port(0, 2, "1"), port(1, 2, "1")]).join()).toMatch(/1 compare 2 volte/);
    expect(portErrors([port(0, 2, "7")]).join()).toMatch(/numero non previsto/);
    expect(portErrors([port(0.5, 2, "1")]).join()).toMatch(/griglia di 1M/);
  });
  it("il tipo predefinito viene dal numero", () => {
    expect(["1", "2", "3", "4", "5", "12", "14", "A"].map((n) => port(0, 0, n).kind))
      .toEqual(["supply", "work", "exhaust", "work", "exhaust", "pilot", "pilot", "work"]);
  });
  it("specchiando o ruotando, la porta cambia anche il lato da cui esce la linea", () => {
    const p = port(0, 2, "1", "down");
    expect(mapItem(p, (x, y) => [x, -y])).toMatchObject({ x: 0, y: -2, dir: "up" });
    expect(mapItem(p, (x, y) => [-y, x])).toMatchObject({ x: -2, y: 0, dir: "left" });
  });
  it("controlli: porta che non tocca il disegno, porte doppie", () => {
    const d = emptyDoc();
    addItems(d, [line([[0, 0], [0, 2]]), port(0, 2, "1"), port(3, 3, "2")]);
    const c = checks(d);
    expect(c.err).toEqual([]);
    expect(c.warn.join()).toMatch(/porta 2 non tocca/);
    addItems(d, [port(0, 0, "2")]);
    expect(checks(d).err.join()).toMatch(/2 compare 2 volte/);
  });
  it("controlli: la porta esce verso l'esterno, in prosecuzione del tratto", () => {
    const box = rect(-2, -1, 4, 2);
    // tratti di 1M sopra e sotto la casella, porte alla fine del tratto: coerenti
    const ok = [box, line([[0, -1], [0, -2]]), line([[0, 1], [0, 2]]), port(0, -2, "2", "up"), port(0, 2, "1", "down")];
    expect(portDirWarnings(ok)).toEqual([]);
    // porta sul bordo della casella, rivolta fuori: coerente; rivolta dentro: avviso
    expect(portDirWarnings([box, port(2, 0, "12", "right")])).toEqual([]);
    expect(portDirWarnings([box, port(2, 0, "12", "left")]).join()).toMatch(/porta 12 esce a sinistra, cioè dentro il disegno/);
    // porta in fondo al tratto ma rivolta indietro: la linea correrebbe sul tratto
    expect(portDirWarnings([line([[0, 1], [0, 2]]), port(0, 2, "1", "up")]).join()).toMatch(/porta 1 esce verso l'alto lungo un tratto/);
    // porta a metà di una linea orizzontale, rivolta in basso (derivazione): va bene
    expect(portDirWarnings([line([[-2, 2], [2, 2]]), port(0, 2, "3", "down")])).toEqual([]);
    // porta in fondo a una linea orizzontale ma rivolta in basso: di traverso
    expect(portDirWarnings([line([[-2, 2], [0, 2]]), port(0, 2, "3", "down")]).join()).toMatch(/porta 3 esce verso il basso, di traverso/);
    // poligono e cerchio: dentro la forma è un avviso, fuori no
    const tri = poly([[0, 0], [2, 0], [1, 2]]);
    expect(portDirWarnings([tri, port(1, 0, "1", "down")]).join()).toMatch(/dentro il disegno/);
    expect(portDirWarnings([tri, port(1, 0, "1", "up")])).toEqual([]);
    expect(portDirWarnings([circle(0, 0, 1), port(0, 1, "A", "up")]).join()).toMatch(/dentro il disegno/);
    expect(portDirWarnings([circle(0, 0, 1), port(0, 1, "A", "down")])).toEqual([]);
    // la porta che non tocca il disegno ha già il suo avviso: niente doppioni
    expect(portDirWarnings([box, port(5, 5, "4", "left")])).toEqual([]);
  });
  it("controlli: una porta girata male da due rotazioni di 45° viene segnalata", () => {
    const d = emptyDoc();
    addItems(d, [line([[0, 0], [2, 0]]), port(2, 0, "2", "right")]);
    expect(checks(d).warn.join()).not.toMatch(/porta 2 esce/);
    d.items = d.items.map((i) => rotateItem(rotateItem(i, 45, 0, 0), 45, 0, 0));
    // il disegno ha girato di 90° (tratto verticale verso il basso), la porta di 180°: esce a sinistra, di traverso
    expect(d.items.find((i) => i.t === "port")).toMatchObject({ x: 0, y: 2, dir: "left" });
    expect(checks(d).warn.join()).toMatch(/porta 2 esce a sinistra, di traverso/);
    // ruotata di 90° in un colpo solo resta coerente
    const e = emptyDoc();
    addItems(e, [line([[0, 0], [2, 0]]), port(2, 0, "2", "right")]);
    e.items = e.items.map((i) => rotateItem(i, 90, 0, 0));
    expect(checks(e).warn.join()).not.toMatch(/porta 2 esce/);
  });
  it("nell'SVG esportato c'è il numero della porta", () => {
    const d = emptyDoc();
    addItems(d, [line([[0, 0], [0, 2]]), port(0, 2, "12")]);
    expect(svgString(d)).toMatch(/<text[^>]*>12<\/text>/);
  });
});

describe("editor dei simboli: parti mobili", () => {
  it("il movimento resta nel file e nelle trasformazioni", async () => {
    const { animIn, defaultStep, motionOffset, arc } = await import("../src/symbol-editor/model");
    const d = emptyDoc();
    d.anim = { step: 6, stroke: 3, dir: "up" };
    addItems(d, [{ ...rect(0, 0, 6, 4), mv: "spool" }, { ...line([[0, 0], [0, 2]]), mv: "rod" }]);
    const back = loadDoc(JSON.parse(saveDoc(d)));
    expect(back.items.map((i) => i.mv)).toEqual(["spool", "rod"]);
    expect(back.anim).toEqual({ step: 6, stroke: 3, dir: "up" });
    expect(animIn({ step: -1, stroke: "x", dir: "boh" })).toBeUndefined();
    // un arco ruotato diventa una linea ma resta mobile
    expect(mapItem({ ...arc(0, 0, 1, 0, 90), mv: "rod" }, (x, y) => [-y, x]).mv).toBe("rod");
    expect(defaultStep(d.items)).toBe(6);
    expect(motionOffset(d.anim, d.items, "spool", -1, 0)).toEqual([-6, 0]);
    expect(motionOffset(d.anim, d.items, "rod", 0, 0.5)).toEqual([0, -1.5]);
  });
  it("controlli: parti del pistone senza corsa", () => {
    const d = emptyDoc();
    addItems(d, [rect(0, 0, 4, 2), { ...line([[0, 1], [3, 1]]), mv: "rod" }]);
    expect(checks(d).warn.join()).toMatch(/corsa disegnata è zero/);
    d.anim = { stroke: 2 };
    expect(checks(d).warn.join()).not.toMatch(/corsa disegnata/);
  });
});
