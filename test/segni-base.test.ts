import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ISO_ELEMENTS, ISO_SECTIONS } from "../src/symbol-editor/iso-elements";
import { ISO_MEANING, ISO_SECTION_INTRO } from "../src/symbol-editor/iso-meanings";
import { meaningKey, searchElements, renderArchive } from "../src/symbol-editor/archive";

describe("archivio dei segni base", () => {
  const html = renderArchive();

  it("ogni elemento ISO ha il suo significato, e non ci sono significati di elementi che non esistono", () => {
    const keys = new Set(ISO_ELEMENTS.map(meaningKey));
    for (const e of ISO_ELEMENTS) expect(ISO_MEANING[meaningKey(e)]?.trim(), meaningKey(e)).toBeTruthy();
    for (const k of Object.keys(ISO_MEANING)) expect(keys.has(k), k).toBe(true);
  });
  it("ogni sezione ha la sua introduzione", () => {
    for (const s of Object.keys(ISO_SECTIONS)) expect(ISO_SECTION_INTRO[s], s).toBeTruthy();
  });
  it("ha una scheda con disegno, clausola e codice per ogni elemento, nelle sezioni in ordine", () => {
    const cards = [...html.matchAll(/<article class="seg-card"[^>]*data-key="([^"]+)"/g)].map((m) => m[1]);
    expect(cards).toEqual(ISO_ELEMENTS.map(meaningKey));
    expect(html.match(/<div class="seg-symbol"><svg /g)).toHaveLength(ISO_ELEMENTS.length);
    const secs = [...html.matchAll(/<section id="seg-sec-([\d.]+)"/g)].map((m) => m[1]);
    expect(secs).toEqual(Object.keys(ISO_SECTIONS));
    expect(html).toContain("ISO 1219-1 <b>8.2.9</b> · codice <b>2172V1</b>");
  });
  it("la ricerca trova per codice, clausola, nome e significato, con più parole", () => {
    const keys = (q: string) => searchElements(q).map(meaningKey);
    expect(keys("2172V1")).toEqual(["8.2.9 2172V1"]);
    expect(keys("8.5.26")).toEqual(["8.5.26 211V1", "8.5.26 F019V2"]);
    expect(keys("intercettazione")).toContain("8.7.23 2101V1");
    expect(keys("molla cilindro")).toContain("8.4.62 2002V3");
    expect(keys("MOLLA   Cilindro")).toEqual(keys("molla cilindro"));
    expect(keys("nessunrisultato")).toEqual([]);
    expect(keys("  ")).toHaveLength(ISO_ELEMENTS.length);
  });
  it("la pagina è nella build e si apre dall'editor e dall'editor dei simboli", () => {
    expect(readFileSync("vite.config.ts", "utf8")).toContain('segniBase: "segni-base.html"');
    expect(readFileSync("segni-base.html", "utf8")).toContain("/src/segni-main.ts");
    expect(readFileSync("index.html", "utf8")).toContain('href="segni-base.html"');
    expect(readFileSync("editor-simboli.html", "utf8")).toContain('href="segni-base.html"');
  });
});

describe("disegno dei segni nell'archivio", () => {
  const vb = (svg: string) => svg.match(/viewBox="([^"]+)"/)![1]!.split(" ").map(Number);
  it("i segni piccoli hanno tutti la stessa scala; i grandi entrano interi", async () => {
    const { archiveSvg, MIN_VIEW } = await import("../src/symbol-editor/archive");
    const { buildElement } = await import("../src/symbol-editor/iso-elements");
    const { bboxAll } = await import("../src/symbol-editor/model");
    const dot = ISO_ELEMENTS.find((e) => e.id === "501V1")!, valve = ISO_ELEMENTS.find((e) => e.id === "101V7")!;
    expect(vb(archiveSvg(buildElement(dot)))[2]).toBe(MIN_VIEW);
    expect(vb(archiveSvg(buildElement(valve)))[2]).toBe(MIN_VIEW);
    for (const e of ISO_ELEMENTS) {
      const it = buildElement(e), b = bboxAll(it), [x, y, w, h] = vb(archiveSvg(it));
      expect(x! <= b[0] && y! <= b[1] && x! + w! >= b[2] && y! + h! >= b[3], meaningKey(e)).toBe(true);
    }
  });
});
