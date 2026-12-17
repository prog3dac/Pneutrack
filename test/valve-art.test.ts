import { describe, expect, it } from "vitest";
import { ACTUATIONS, type ComponentData } from "../src/model/components";
import { applyValveConfig, valveConfigOf } from "../src/model/valveConfig";
import { CELLS, sameBox, WAYS } from "../src/model/valveBody";
import { readCell, VALVE_ART, valveArtSvg } from "../src/ui/valveArt";
import type { Item } from "../src/symbol-editor/model";

const valve = (o: Partial<ComponentData>): ComponentData => ({ id: "V1", type: "directional_valve", ...o } as ComponentData);

describe("grafica delle valvole dal file VALVOLE", () => {
  it("il file si legge senza problemi", () => {
    expect(VALVE_ART.issues).toEqual([]);
  });

  it("ogni casella dell'elenco ha il suo disegno nel file", () => {
    for (const w of WAYS) {
      const wa = VALVE_ART.ways.get(w)!;
      expect(wa.cells).toHaveLength(CELLS[w].length);
      for (const c of CELLS[w]) expect(wa.cells.some((k) => sameBox(k.box, c.items))).toBe(true);
    }
  });

  it("bocche come nel file: 4 sopra 1 e 2 sopra 3 (4 vie), 4 sopra 5 e 2 sopra 3 (5 vie)", () => {
    const at = (w: 2 | 3 | 4 | 5) => Object.fromEntries(VALVE_ART.ways.get(w)!.ports.map((p) => [p.name, [p.x, p.top]]));
    expect(at(4)).toEqual({ 4: [1, true], 2: [3, true], 1: [1, false], 3: [3, false] });
    expect(at(5)).toEqual({ 4: [1, true], 2: [5, true], 5: [1, false], 1: [3, false], 3: [5, false] });
    expect(at(3)).toEqual({ 2: [1, true], 1: [1, false], 3: [3, false] });
    expect(VALVE_ART.ways.get(5)!.w).toBe(6);
  });

  it("i comandi hanno l'attacco alla casella in x = 0 e stanno all'esterno", () => {
    for (const c of VALVE_ART.controls.values()) {
      for (const v of c.variants) {
        expect(v.art.x1).toBeLessThanOrEqual(0.06);
        expect(v.art.x0).toBeLessThan(0);
      }
    }
    // leva: senza tacche e con 2 e 3 tacche (arresto in 2 o 3 posizioni)
    expect(VALVE_ART.controls.get("lever")!.variants.map((v) => v.notches).sort()).toEqual([0, 1, 2, 3]);
  });

  it("legge il contenuto di una casella dal disegno", () => {
    const ports = VALVE_ART.ways.get(3)!.ports;
    const items: Item[] = [
      { t: "arrow", id: 1, a: [1, 4], b: [1, 0], head: "solid", both: false, hl: 1, hw: 0.268, dash: false },
      { t: "line", id: 2, pts: [[3, 4], [3, 3]], dash: false },
      { t: "line", id: 3, pts: [[2.5, 3], [3.5, 3]], dash: false },
    ];
    expect(readCell(items, 4, 4, ports)).toEqual([["a", "1", "2"], ["x", "3"]]);
  });

  it("compone ogni comando di Pneutrack; quelli senza disegno nel file lo dicono", () => {
    const missing: string[] = [];
    for (const a of ACTUATIONS) {
      const r = valveArtSvg(valve({ function: "5/2", actuation_14: a, actuation_12: "spring" }));
      expect(r.svg).toContain("<");
      if (r.notes.some((n) => n.includes("segnaposto"))) missing.push(a);
    }
    expect(missing.sort()).toEqual(["piezo", "pilot_differential", "plunger_adjustable", "proportional", "stepper"].sort());
  });

  it("il lato 12 è lo specchio del 14", () => {
    const l = valveArtSvg(valve({ function: "3/2", actuation_14: "solenoid", actuation_12: "solenoid" }));
    // stesso ingombro a sinistra e a destra delle due caselle (8M)
    expect(l.x0).toBeCloseTo(-3);
    expect(l.x0 + l.w).toBeCloseTo(8 + 3);
  });

  it("segnale dominante: riquadro alto 3M sul lato che vince, 1,5M sull'altro", () => {
    const r = valveArtSvg(valve({ function: "5/2", actuation_14: "pilot", actuation_12: "pilot", dominant: "14" }));
    expect(r.svg).toContain(`x="-1" y="1" width="1" height="3"`);
    expect(r.svg).toContain(`x="12" y="2.5" width="1" height="1.5"`);
  });

  it("tre posizioni senza arresto: molle di centraggio in alto; con arresto: tacche e niente molle", () => {
    const free = valveArtSvg(valve({ function: "5/3", actuation_14: "lever", actuation_12: "lever" }));
    const held = valveArtSvg(valve({ function: "5/3", actuation_14: "lever_detent", actuation_12: "lever_detent" }));
    // la molla del file parte a 2,5M dalla casella; in alto il suo asse è a 1M dal bordo
    expect(free.svg).toContain("-2.5,1 ");
    expect(held.svg).not.toContain("-2.5,1 ");
    expect(held.notes).toEqual([]);
  });

  it("protezione del comando: solo sui comandi manuali, ricordata nel file", () => {
    const base = valve({ function: "3/2", actuation_14: "manual", actuation_12: "spring" });
    const out = applyValveConfig(base, { ...valveConfigOf(base), guard14: "lock", guard12: "cover" });
    expect(out.guard_14).toBe("lock");
    expect(out.guard_12).toBeUndefined(); // il lato 12 ha la molla
    expect(valveConfigOf(out).guard14).toBe("lock");
    const sol = valve({ function: "3/2", actuation_14: "solenoid", actuation_12: "spring" });
    expect(applyValveConfig(sol, { ...valveConfigOf(sol), guard14: "cover" }).guard_14).toBeUndefined();
    const r = valveArtSvg(out);
    expect(r.notes).toEqual([]);
    expect(r.x0).toBeLessThan(-6); // pulsante 3M + 1M di distacco + protezione con lucchetto 3M
  });
});

describe("comandi di un lato come nella finestra (ritorni, pilotato, tre menu)", () => {
  it("ogni comando, da solo o con un secondo comando, fa andata e ritorno", async () => {
    const { applySideChoice, sideChoiceOf } = await import("../src/model/valveConfig");
    const { AUX_ACTUATIONS, isMechanical, isReturn } = await import("../src/model/components");
    for (const a of ACTUATIONS) {
      const r = applySideChoice(sideChoiceOf(a, ""));
      expect(r).toEqual({ act: a, aux: "" });
      if (isReturn(a)) continue;
      for (const x of AUX_ACTUATIONS) {
        if (isMechanical(x) && isMechanical(a)) continue;
        const s = sideChoiceOf(a, x);
        const back = applySideChoice(s);
        if (!("error" in back)) expect(new Set([back.act, back.aux])).toEqual(new Set([a, x]));
      }
    }
  });

  it("il ritorno esclude gli altri comandi; al massimo due comandi", async () => {
    const { applySideChoice, sideChoiceOf } = await import("../src/model/valveConfig");
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), manual: "manual" })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("solenoid", ""), manual: "manual", mech: "mechanical" })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), spring: false })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("solenoid", ""), piloted: true, pilotExt: true })).toEqual({ act: "solenoid_pilot_ext", aux: "" });
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), air: true })).toEqual({ act: "spring_air_return", aux: "" });
    expect(applySideChoice({ ...sideChoiceOf("lever", ""), mech: "mechanical" })).toEqual({ act: "lever", aux: "mechanical" });
  });
});
