import { VALVE_ART } from "../src/ui/valveArt";
import { describe, expect, it } from "vitest";
import { ACTUATIONS, buildComponent, type ComponentData } from "../src/model/components";
import { CELLS, parseBox, WAYS } from "../src/model/valveBody";
import { actuatorReach, boxContent, geometry } from "../src/ui/symbols";
import { compileSim } from "../src/sim/network";
import type { CircuitDoc } from "../src/model/circuit";

const M = 10;
const valve = (extra: Partial<ComponentData>): ComponentData =>
  ({ id: "V1", type: "directional_valve", function: "5/2", ...extra } as ComponentData);
// porte di una casella 4 vie: 4 e 2 sopra, 1 e 3 sotto
const px4 = (p: string) => ({ 4: 10, 1: 10, 2: 30, 3: 30 } as Record<string, number>)[p]!;
const top4 = (p: string) => p === "4" || p === "2";
const dots = (svg: string) => (svg.match(/<circle [^>]*class="fill"/g) ?? []).length;

describe("caselle disegnate come le caselle di base del file «valvole»", () => {
  it("giunzioni: il punto solo dove si incontrano tre tratti", () => {
    expect(dots(boxContent(parseBox("2-3-4 x1"), px4, top4))).toBe(1);
    expect(dots(boxContent(parseBox("1-2-3-4"), px4, top4))).toBe(2);
    // a U sullo stesso lato: nessun punto
    expect(dots(boxContent(parseBox("2-4 1-3"), px4, top4))).toBe(0);
    // cinque vie, tutte collegate: tre punti (5, 1 e 3 sotto; 4 e 2 sopra)
    const px5 = (p: string) => ({ 4: 20, 2: 40, 5: 10, 1: 30, 3: 50 } as Record<string, number>)[p]!;
    expect(dots(boxContent(parseBox("1-2-3-4-5"), px5, (p) => p === "4" || p === "2"))).toBeGreaterThanOrEqual(3);
  });

  it("porta chiusa: tratto e traversa di 1M", () => {
    const svg = boxContent(parseBox("x1"), px4, top4);
    expect(svg).toContain(`<line x1="10" y1="20" x2="10" y2="${20 - M}"/>`);
    expect(svg).toContain(`<line x1="${10 - M / 2}" y1="${20 - M}" x2="${10 + M / 2}" y2="${20 - M}"/>`);
  });

  it("ogni casella dell'elenco si disegna in una valvola", () => {
    for (const w of WAYS) {
      for (const c of CELLS[w]) {
        const fn = `${w}/2`;
        const text = `${c.items.map((it) => (it[0] === "a" ? `${it[1]}>${it[2]}` : it[0] === "c" ? it.slice(1).join("-") : `x${it[1]}`)).join(" ")}`;
        const comp = buildComponent(valve({ function: fn, boxes: `${text} | ${text}`, actuation_14: "solenoid", actuation_12: "spring" }));
        expect(geometry(comp as unknown as ComponentData).svg, c.label).toContain('class="box"');
      }
    }
  });
});

describe("comandi disegnati come i simboli di base del file «valvole»", () => {
  it("ogni comando ha un disegno e un ingombro", () => {
    for (const a of ACTUATIONS) {
      expect(actuatorReach(a), a).toBeGreaterThan(0);
      const g = geometry(valve({ actuation_14: a, actuation_12: a === "spring" ? "solenoid" : "spring" }));
      expect(g.svg, a).toMatch(/data-side="14" transform="translate\(/);
    }
  });

  it("i comandi con arresto hanno una tacca per posizione", () => {
    const notches = (fn: string, act: string) => {
      const svg = geometry(valve({ function: fn, actuation_14: act, actuation_12: act })).svg;
      const side = svg.slice(svg.indexOf('data-side="14"'), svg.indexOf('data-side="12"'));
      // tacca: la «V» del file, una spezzata di 5 punti profonda 0,65M
      return [...side.matchAll(/<polyline points="([^"]+)"/g)].filter(([, pts]) => {
        const p = pts!.trim().split(/\s+/).map((q) => q.split(",").map(Number));
        return p.length === 5 && Math.abs(p[2]![1]! - p[0]![1]!) > 4 && p[0]![1] === p[4]![1];
      }).length;
    };
    // la leva ha nel file le varianti con 2 e 3 tacche
    expect(notches("5/2", "lever_detent")).toBe(2);
    expect(notches("5/3", "lever_detent")).toBe(3);
    expect(notches("5/2", "lever")).toBe(0);
    // gli altri comandi con arresto usano la variante del file con le tacche più vicine
    const most = (key: string) => Math.max(...VALVE_ART.controls.get(key)!.variants.map((v) => v.notches));
    for (const [act, key] of [["key", "key"], ["rotary_knob", "rotary"], ["pushpull_detent", "pushpull"]] as const) {
      expect(notches("5/3", act), act).toBe(Math.min(3, most(key)));
    }
  });

  it("pilotaggio: porta in fondo alla linea, 5M dal corpo valvola e sul reticolo", () => {
    const g = geometry(valve({ actuation_14: "pilot", actuation_12: "pilot" }));
    // 5/2: due caselle da 6M, la valvola va da −60 a +60
    expect(g.ports["14"]!.x).toBe(-60 - 5 * M);
    expect(g.ports["12"]!.x).toBe(60 + 5 * M);
    expect(g.ports["14"]!.x % M).toBe(-0);
    // l'ingombro contiene i comandi
    expect(g.w / 2).toBeGreaterThanOrEqual(60 + 5 * M);
  });

  it("nuovi comandi manuali: si simulano come il pulsante", () => {
    for (const a of ["pull", "pushpull", "rotary", "grip"]) {
      const doc: CircuitDoc = {
        components: [
          { id: "P", type: "pressure_source", params: { pressure: "6 bar" } } as ComponentData,
          valve({ function: "3/2", actuation_14: a as ComponentData["actuation_14"], actuation_12: "spring" }),
        ],
        connections: [{ from: "P.1", to: "V1.1" }],
      } as CircuitDoc;
      expect(() => compileSim(doc), a).not.toThrow();
    }
  });
});
