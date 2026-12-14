// Segni base ISO 1219-1 sez. 8 riverificati sulle figure della norma (0.55.0) e rotazione di 45° nell'editor dei simboli.
import { describe, expect, it } from "vitest";
import { type Item, type Pt, bboxAll, circle, line, lineLength, port, rect, rotateItem, setLineField, text } from "../src/symbol-editor/model";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";

const el = (cl: string, id: string) => {
  const e = ISO_ELEMENTS.find((x) => x.cl === cl && x.id === id);
  if (!e) throw new Error(`manca ${cl} ${id}`);
  return buildElement(e);
};
const R = (v: number) => Math.round(v * 1000) / 1000;
const box = (items: Item[]) => bboxAll(items).map(R);
const ptsOf = (i: Item): Pt[] => ("pts" in i ? i.pts : []);
const segLen = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1]);

describe("segni base corretti sulla norma", () => {
  it("8.5.15 chiave: toppa chiusa, testa Ø 1M, gambo largo 0,75M in basso, alta 2M", () => {
    const its = el("8.5.15", "687V1");
    expect(its).toHaveLength(1);
    expect(its[0]!.t).toBe("poly");
    bboxAll(its).forEach((v, k) => expect(v).toBeCloseTo([-1, -1, 0, 1][k]!, 2));
    const p = ptsOf(its[0]!), bottom = p.filter((q) => R(q[1]) === 1);
    expect(bottom.map((q) => R(q[0])).sort((a, b) => a - b)).toEqual([-0.875, -0.125]);
    // cuneo di 20°: i lati del gambo convergono verso la sommità della testa
    const neck = p.filter((q) => q[1] > -0.1 && q[1] < 0.5);
    expect(neck.length).toBeGreaterThanOrEqual(2);
  });
  it("8.5.17 pedale e 8.5.18 bilanciere: pedana 2M a 75°, piede 0,5M; il bilanciere ha due piedi", () => {
    const ped = ptsOf(el("8.5.17", "689V1")[0]!), bil = ptsOf(el("8.5.18", "690V1")[0]!);
    expect(ped).toHaveLength(3);
    expect(bil).toHaveLength(4);
    expect(segLen(ped[0]!, ped[1]!)).toBeCloseTo(2, 2);
    expect(Math.atan2(ped[1]![1] - ped[0]![1], ped[0]![0] - ped[1]![0]) * 180 / Math.PI).toBeCloseTo(75, 1);
    expect(segLen(ped[1]!, ped[2]!)).toBeCloseTo(0.5, 2);
    expect(R(ped[1]![1])).toBe(1); // estremo basso sul bordo basso della valvola, 1M sotto l'asse
    expect(segLen(bil[0]!, bil[1]!)).toBeCloseTo(0.5, 2);
    expect(segLen(bil[2]!, bil[3]!)).toBeCloseTo(0.5, 2);
  });
  it("8.5.19: staffa sola (barra 2M, gradini 0,5M), senza le linee orizzontali lunghe", () => {
    const its = el("8.5.19", "692V1");
    expect(its).toHaveLength(1);
    expect(box(its)).toEqual([-1, -1.5, -0.5, 1.5]);
    expect(ptsOf(its[0]!).map((q) => [R(q[0]), R(q[1])])).toEqual([[-0.5, -1.5], [-0.5, -1], [-1, -1], [-1, 1], [-0.5, 1], [-0.5, 1.5]]);
  });
  it("8.5.7 e 8.5.8: solo il trattino, senza linea orizzontale", () => {
    expect(ptsOf(el("8.5.7", "F041V1")[0]!)).toEqual([[0, -0.5], [0, -1.5]]);
    expect(ptsOf(el("8.5.8", "658V1")[0]!)).toEqual([[0, 0], [0, 0.5]]);
  });
  it("8.4.55 limitatore di corsa: barra 2,5M e stelo 2,5M, senza pareti", () => {
    expect(box(el("8.4.55", "F020V1"))).toEqual([0, 0, 2.5, 2.5]);
  });
  it("8.4.44: coperchio rettangolo 6M x 1M; 8.4.46: apertura di 4M nel lato basso", () => {
    expect(el("8.4.44", "F014V1")[0]).toMatchObject({ t: "rect", w: 6, h: 1 });
    expect(ptsOf(el("8.4.46", "F016V1")[0]!)).toEqual([[14, 4], [0, 4], [0, 0], [32, 0], [32, 4], [18, 4]]);
  });
  it("8.4.32: griffe chiuse 3M x 1M, interasse 2M", () => {
    expect(box(el("8.4.32", "F009V1"))).toEqual([0, -1, 3, 3]);
  });
  it("8.7.27 e 8.7.28: triangoli con i lati a 45°", () => {
    expect(ptsOf(el("8.7.27", "F064V1")[0]!)).toEqual([[-1, 0], [1, 0], [0, 1]]);
    expect(ptsOf(el("8.7.28", "F074V1")[0]!)).toEqual([[-2.5, 0], [2.5, 0], [0, 2.5]]);
  });
  it("8.4.60 e 8.5.23: molle della misura della figura", () => {
    expect(box(el("8.4.60", "2002V2"))).toEqual([-0.5, 0, 0.5, 2.5]);
    expect(ptsOf(el("8.4.60", "2002V2")[0]!)).toHaveLength(10);
    const m = ptsOf(el("8.5.23", "2002V1")[0]!);
    expect(box(el("8.5.23", "2002V1"))).toEqual([-2.5, -1, 0, 1]);
    expect(R(m[1]![0] - m[0]![0])).toBe(R(2.5 / 12)); // primo tratto: metà passo
    expect(R(m[2]![0] - m[1]![0])).toBe(R(2.5 / 6));
  });
});

describe("rotazione di 45°", () => {
  it("una linea gira attorno al centro dato", () => {
    const l = rotateItem(line([[0, 0], [2, 0]]), 45, 0, 0);
    expect(ptsOf(l).map((q) => q.map(R))).toEqual([[0, 0], [R(Math.SQRT2), R(Math.SQRT2)]]);
  });
  it("un rettangolo diventa un poligono con la stessa campitura e lo stesso tratteggio", () => {
    const r = { ...rect(-1, -1, 2, 2, { fill: "solid", dash: true }), id: 7, g: 3 };
    const p = rotateItem(r, 45, 0, 0);
    expect(p).toMatchObject({ t: "poly", id: 7, g: 3, fill: "solid", dash: true });
    expect(box([p])).toEqual([-R(Math.SQRT2), -R(Math.SQRT2), R(Math.SQRT2), R(Math.SQRT2)]);
  });
  it("a 90° il rettangolo resta rettangolo, come prima", () => {
    expect(rotateItem(rect(0, 0, 4, 2), 90, 0, 0)).toMatchObject({ t: "rect", x: -2, y: 0, w: 2, h: 4 });
  });
  it("cerchio e testo si spostano senza cambiare forma; la porta prende il lato più vicino", () => {
    expect(rotateItem(circle(2, 0, 0.5), 45, 0, 0)).toMatchObject({ t: "circle", r: 0.5, x: R(Math.SQRT2), y: R(Math.SQRT2) });
    expect(rotateItem(text(2, 0, "P"), 90, 0, 0)).toMatchObject({ t: "text", x: 0, y: 2, s: "P" });
    expect(rotateItem(port(0, 2, "1", "down"), 45, 0, 0)).toMatchObject({ t: "port", dir: "left", x: -1.414, y: 1.414 });
    expect(rotateItem(port(0, 2, "1", "down"), 90, 0, 0)).toMatchObject({ t: "port", dir: "left", x: -2, y: 0 });
    expect(rotateItem(port(2, 0, "2", "right"), 45, 0, 0)).toMatchObject({ dir: "down" });
  });
  it("otto rotazioni di 45° riportano una linea al punto di partenza", () => {
    let l: Item = line([[1, 0], [3, 1]]);
    for (let k = 0; k < 8; k++) l = rotateItem(l, 45, 0, 0);
    expect(ptsOf(l).map((q) => q.map((v) => Math.round(v * 100) / 100 + 0))).toEqual([[1, 0], [3, 1]]);
  });
});

describe("lunghezza delle linee (8.1.1, 8.1.2, 8.1.3)", () => {
  const ln = (cl: string) => {
    const it = buildElement(ISO_ELEMENTS.find((x) => x.cl === cl)!)[0]!;
    if (it.t !== "line") throw new Error(cl);
    return it;
  };
  it("la lunghezza sposta la fine lungo la linea; tratteggio e inizio restano", () => {
    for (const cl of ["8.1.1", "8.1.2", "8.1.3"]) {
      const l = ln(cl), m = setLineField(l, "len", 12);
      expect(lineLength(m), cl).toBe(12);
      expect(m.pts[0]).toEqual(l.pts[0]);
      expect(m.pts[1]).toEqual([12, 0]);
      expect(m.dash).toEqual(l.dash);
    }
  });
  it("estremi modificabili; lunghezze non valide ignorate", () => {
    const l = line([[0, 0], [3, 4]]);
    expect(lineLength(l)).toBe(5);
    expect(setLineField(l, "len", 10).pts[1]).toEqual([6, 8]);
    expect(setLineField(l, "bx", 0).pts[1]).toEqual([0, 4]);
    expect(setLineField(l, "ay", -1).pts[0]).toEqual([0, -1]);
    expect(setLineField(l, "len", 0)).toBe(l);
    expect(setLineField(l, "len", Number.NaN)).toBe(l);
  });
  it("su una polilinea cambia solo l'ultimo tratto", () => {
    const p = line([[0, 0], [2, 0], [2, 2]]), m = setLineField(p, "len", 7);
    expect(lineLength(m)).toBe(7);
    expect(m.pts.slice(0, 2)).toEqual([[0, 0], [2, 0]]);
    expect(m.pts[2]).toEqual([2, 5]);
    expect(setLineField(p, "len", 2)).toBe(p); // l'ultimo tratto si annullerebbe
  });
});

// 0.58.1: i contatti elettrici avevano le linee di quota disegnate come gambi verticali
describe("contatti elettrici 8.7.7, 8.7.10, 8.7.11, 8.7.12", () => {
  const pts = (cl: string, id: string) => el(cl, id).map((i) => ptsOf(i).map((q) => q.map(R)));
  const BLADE = [[0, 0], [0.5, 0], [1.75, -0.5]];
  it("nessun tratto scende sotto la linea del tratto sinistro", () => {
    for (const [cl, id] of [["8.7.7", "F048V1"], ["8.7.10", "F049V1"], ["8.7.11", "F050V1"], ["8.7.12", "F051V1"]] as const) {
      expect(box(el(cl, id))[3], cl).toBe(0);
    }
  });
  it("8.7.7: lama 0,35M + salita 0,35M, contatto fisso di 0,35M sulla linea", () => {
    expect(pts("8.7.7", "F048V1")).toEqual([[[0, 0], [0.35, 0], [1.25, -0.35]], [[1.1, 0], [1.45, 0]]]);
  });
  it("8.7.10 NC: dente di 0,75M a 1,35M e barra fino a 1,85M", () => {
    expect(pts("8.7.10", "F049V1")).toEqual([BLADE, [[1.35, -0.75], [1.35, 0], [1.85, 0]]]);
  });
  it("8.7.11 NO: solo la barra fissa di 0,5M sotto la punta", () => {
    expect(pts("8.7.11", "F050V1")).toEqual([BLADE, [[1.35, 0], [1.85, 0]]]);
  });
  it("8.7.12 scambio: contatto NC più la barra alta a 1M, 0,25M sopra il dente", () => {
    const p = pts("8.7.12", "F051V1");
    expect(p).toEqual([BLADE, [[1.35, -0.75], [1.35, 0], [1.85, 0]], [[1.35, -1], [1.85, -1]]]);
    expect(R(p[2]![0]![1]! - p[1]![0]![1]!)).toBe(-0.25);
  });
});
