import { describe, expect, it } from "vitest";
import type { ComponentData } from "../src/model/components";
import { archiveSvg } from "../src/symbol-editor/archive";
import { ISO_ELEMENTS, buildElement } from "../src/symbol-editor/iso-elements";
import { addItems, circle, emptyDoc, shapeSvg, svgString, thumbSvg } from "../src/symbol-editor/model";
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
    expect(outer(geometry(comp).svg, 1.6)).toBeCloseTo(d * M, 1);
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
