import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { ComponentData } from "../src/model/components";
import { archiveSvg } from "../src/symbol-editor/archive";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";
import { addItems, arrow, circle, emptyDoc, poly, rect, shapeSvg, svgString, thumbSvg } from "../src/symbol-editor/model";
import { geometry } from "../src/ui/symbols";

const M = 10; // unità dello schema per 1M
const dot = (cl: string) => buildElement(ISO_ELEMENTS.find((e) => e.cl === cl)!);
/** diametro esterno del solo cerchio del disegno: 2r più lo spessore del contorno, se c'è */
function outer(svg: string, cssStroke = 0): number {
  const tags = svg.match(/<circle [^>]*>/g) ?? [];
  expect(tags).toHaveLength(1);
  const t = tags[0]!, r = Number(/ r="([\d.]+)"/.exec(t)![1]);
  const none = /stroke="none"|stroke: none/.test(t);
  return 2 * r + (none ? 0 : Number(/stroke-width="([\d.]+)"/.exec(t)?.[1] ?? cssStroke));
}

describe("punti di giunzione: diametro esterno della ISO 1219-1", () => {
  it.each([["8.2.1", 0.75], ["8.2.2", 0.5]])("%s misura %f M in editor, archivio, miniatura, SVG e schema", (cl, d) => {
    const items = dot(cl), doc = emptyDoc();
    addItems(doc, items);
    expect(outer(shapeSvg(items[0]!, 0.1, "#000"))).toBeCloseTo(d);
    expect(outer(archiveSvg(items))).toBeCloseTo(d);
    expect(outer(thumbSvg(items))).toBeCloseTo(d);
    expect(outer(svgString(doc))).toBeCloseTo(d);
    const comp = { id: "S1", type: "custom_symbol", symbol: { items: doc.items } } as unknown as ComponentData;
    expect(outer(geometry(comp).svg, 1)).toBeCloseTo(d * M, 1);
  });

  it("il punto di connessione tra le linee dello schema è Ø 0,75M", () => {
    for (const type of ["junction", "wire_junction"]) {
      const { svg } = geometry({ id: "J1", type } as ComponentData);
      // la classe junction-dot non ha contorno (style.css)
      expect(svg).toContain('class="junction-dot"');
      expect(outer(svg)).toBeCloseTo(0.75 * M);
    }
  });

  it("i cerchi vuoti tengono il contorno e l'area del clic resta larga 0,7M", () => {
    expect(shapeSvg(circle(0, 0, 1), 0.1, "#000")).toContain('stroke-width="0.1"');
    expect(shapeSvg(circle(0, 0, 0.25, { fill: "solid" }), 0, "", true)).toContain('stroke-width="0.7"');
  });
});

describe("forme piene e linee: misure della ISO 1219-1", () => {
  const solids = [poly([[0, 0], [1, 0], [0, 1]], "solid"), rect(0, 0, 1, 1, { fill: "solid" }), circle(0, 0, 1, { fill: "solid" })];
  const schema = (items: unknown[]) => geometry({ id: "S1", type: "custom_symbol", symbol: { items } } as unknown as ComponentData).svg;

  it("le forme piene non hanno contorno, quelle vuote sì", () => {
    for (const it of solids) {
      expect(shapeSvg(it, 0.1, "#000")).toContain('stroke="none"');
      expect(shapeSvg(it, 0.1, "#000")).not.toContain("stroke-width");
      expect(schema([it])).toContain("fill: var(--ink); stroke: none");
      const empty = { ...it, fill: "none" as const };
      expect(shapeSvg(empty, 0.1, "#000")).toContain('stroke-width="0.1"');
      expect(schema([empty])).not.toContain("stroke: none");
    }
  });

  it("freccia: la punta piena non ha contorno, l'asta sì; la punta vuota tiene il contorno", () => {
    const tag = (svg: string, t: string) => new RegExp(`<${t} [^>]*>`).exec(svg)![0];
    const full = arrow([0, 0], [4, 0]), hollow = arrow([0, 0], [4, 0], { hollow: true });
    expect(tag(shapeSvg(full, 0.1, "#000"), "polygon")).toContain('stroke="none"');
    expect(tag(shapeSvg(full, 0.1, "#000"), "polyline")).toContain('stroke-width="0.1"');
    expect(tag(shapeSvg(hollow, 0.1, "#000"), "polygon")).toContain('stroke-width="0.1"');
    expect(tag(schema([full]), "polygon")).toContain("stroke: none");
  });

  it("8.3.7: il punto dentro il simbolo è Ø 0,5M (8.2.2)", () => {
    expect(dot("8.3.7").find((i) => i.t === "circle")).toMatchObject({ r: 0.25, fill: "solid" });
  });

  it("simboli e collegamenti dello schema: linea 0,1M (8.1.1)", () => {
    const css = readFileSync(new URL("../src/ui/style.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const width = (sel: string) => {
      const rule = css.split("}").find((r) => r.split("{")[0]!.split(",").some((s) => s.trim() === sel));
      return Number(/stroke-width:\s*([\d.]+)/.exec(rule ?? "")?.[1]);
    };
    for (const sel of [".symbol line", ".symbol path", ".symbol polygon.custom-poly", ".line .stroke", ".line.wire .stroke",
      ":root[data-print] .line.pressurized .stroke"]) expect(width(sel), sel).toBe(0.1 * M);
  });

  it("comando manuale ausiliario e leve hanno un'area per il clic, non solo linee sottili", () => {
    const g = (d: object) => geometry({ id: "V1", ...d } as ComponentData).svg;
    const valve = { type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "spring" };
    expect(g({ ...valve, override: "detent" })).toMatch(/data-override="1"[^>]*><rect class="act-hit"/);
    expect(g({ ...valve, aux_14: "lever" })).toMatch(/data-override="1"[^>]*><rect class="act-hit"/);
    for (const type of ["shutoff_valve", "three_way_cock"]) expect(g({ type })).toMatch(/data-side="14"><rect [^>]*class="act-hit"/);
  });
});
