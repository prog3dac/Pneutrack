import { describe, expect, it } from "vitest";
import { ACTUATIONS, type ComponentData } from "../src/model/components";
import { applyValveConfig, valveConfigOf } from "../src/model/valveConfig";
import { CELLS, sameBox, WAYS } from "../src/model/valveBody";
import { readCell, VALVE_ART, valveArtSvg } from "../src/ui/valveArt";
import type { Item } from "../src/symbol-editor/model";
import { geometry } from "../src/ui/symbols";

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
    // leva: senza tacche e con 1, 2 e 3 tacche (arresto in 2 o 3 posizioni)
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
    expect(missing.sort()).toEqual(["piezo", "pilot_differential", "plunger_adjustable", "proportional"].sort());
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
    // la molla del file parte a 2,5M dalla casella; in alto il suo asse è il lato alto della casella (y = 0)
    expect(free.svg).toContain("-2.5,0 ");
    expect(held.svg).not.toContain("-2.5,0 ");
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
      expect(r).toEqual({ act: a, aux: "", piloted: "" });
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
    expect(applySideChoice({ ...sideChoiceOf("air_return", ""), manual: "manual" })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("solenoid", ""), manual: "manual", mech: "mechanical" })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), spring: false })).toHaveProperty("error");
    expect(applySideChoice({ ...sideChoiceOf("solenoid", ""), piloted: true, pilotExt: true })).toEqual({ act: "solenoid_pilot_ext", aux: "", piloted: "" });
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), air: true })).toEqual({ act: "spring_air_return", aux: "", piloted: "" });
    expect(applySideChoice({ ...sideChoiceOf("lever", ""), mech: "mechanical" })).toEqual({ act: "lever", aux: "mechanical", piloted: "" });
  });

  it("molla meccanica con un comando: centraggio con tre posizioni, altrimenti disegnata in più", async () => {
    const { applySideChoice, sideChoiceOf } = await import("../src/model/valveConfig");
    const lever3 = sideChoiceOf("lever", "", "", 3);
    expect(lever3.spring).toBe(true);
    expect(applySideChoice(lever3, 3)).toEqual({ act: "lever", aux: "", piloted: "" });
    expect(sideChoiceOf("lever_detent", "", "", 3).spring).toBe(false);
    expect(applySideChoice({ ...lever3, spring: false }, 3)).toMatchObject({ act: "lever", error: expect.stringContaining("centraggio") });
    expect(applySideChoice(lever3, 2)).toEqual({ act: "lever", aux: "", piloted: "", spring: true });
    expect(applySideChoice({ ...sideChoiceOf("lever_detent", ""), spring: true }, 3)).toEqual({ act: "lever_detent", aux: "", piloted: "", spring: true });
    // molla e molla pneumatica: il comando apposta; con l'alimentazione esterna la molla è in più
    const air = sideChoiceOf("air_return", "");
    expect(applySideChoice({ ...air, spring: true })).toEqual({ act: "spring_air_return", aux: "", piloted: "" });
    expect(applySideChoice({ ...air, spring: true, airExt: true })).toEqual({ act: "air_return_ext", aux: "", piloted: "", spring: true });
    expect(sideChoiceOf("air_return_ext", "", "", 2, true)).toMatchObject({ air: true, airExt: true, spring: true });
    expect(applySideChoice({ ...sideChoiceOf("lever", ""), air: true })).toMatchObject({ act: "air_return", error: expect.any(String) });
    expect(applySideChoice({ ...sideChoiceOf("lever", ""), manual: "" })).toEqual({ act: null, aux: "", piloted: "", error: expect.any(String) });
  });

  it("«Pilotato»: solenoide pilotato, stadio pilota sugli altri comandi, da solo pilotaggio pneumatico", async () => {
    const { applySideChoice, sideChoiceOf } = await import("../src/model/valveConfig");
    const none = sideChoiceOf("pilot", "");
    expect(applySideChoice({ ...none, drive: "", piloted: true })).toEqual({ act: "pilot", aux: "", piloted: "int" });
    expect(applySideChoice({ ...none, drive: "", piloted: true, pilotExt: true })).toEqual({ act: "pilot", aux: "", piloted: "ext" });
    expect(applySideChoice({ ...none, drive: "", manual: "lever", piloted: true })).toEqual({ act: "lever", aux: "", piloted: "int" });
    expect(applySideChoice({ ...none, drive: "solenoid", piloted: true })).toEqual({ act: "solenoid_pilot", aux: "", piloted: "" });
    // andata e ritorno con lo stadio pilota salvato nel componente
    expect(applySideChoice(sideChoiceOf("lever", "", "ext"))).toEqual({ act: "lever", aux: "", piloted: "ext" });
    expect(sideChoiceOf("spring", "", "int").piloted).toBe(false);
  });
});

describe("molla meccanica insieme a un altro comando", () => {
  it("con la molla pneumatica la molla meccanica sta nella riga in alto", () => {
    const base = { id: "V", type: "directional_valve", function: "3/2", actuation_14: "pilot" } as const;
    const air = valveArtSvg({ ...base, actuation_12: "air_return" } as never);
    const both = valveArtSvg({ ...base, actuation_12: "spring_air_return" } as never);
    expect(both.x0 + both.w).toBeCloseTo(air.x0 + air.w, 5); // non più largo a destra
    expect(both.svg.length).toBeGreaterThan(air.svg.length); // la molla c'è, sopra la molla pneumatica
  });

  it("la molla sta sopra, centrata sul lato alto della casella, anche con la molla pneumatica esterna", () => {
    const base = { id: "V", type: "directional_valve", function: "3/2", actuation_14: "pilot" } as const;
    const sar = valveArtSvg({ ...base, actuation_12: "spring_air_return" } as never);
    const ext = valveArtSvg({ ...base, actuation_12: "air_return_ext", spring_12: "yes" } as never);
    const extNo = valveArtSvg({ ...base, actuation_12: "air_return_ext" } as never);
    // stessa molla (spostata sul lato 12, a 2,5M dalla casella larga 8M), sul lato alto y = 0
    expect(sar.svg).toMatch(/10\.5,0[ "]/);
    expect(ext.svg).toMatch(/10\.5,0[ "]/);
    expect(extNo.svg).not.toMatch(/10\.5,0[ "]/);
    // la linea dell'alimentazione esterna resta
    expect(ext.svg.match(/stroke-dasharray/g)?.length).toBe(extNo.svg.match(/stroke-dasharray/g)?.length);
  });

  it("molla in più sopra un comando con due posizioni; si salva solo dove ci sta", async () => {
    const { applyValveConfig, valveConfigOf } = await import("../src/model/valveConfig");
    const c = { id: "V", type: "directional_valve", function: "5/2", actuation_14: "solenoid", actuation_12: "solenoid" } as never;
    const out = applyValveConfig(c, { ...valveConfigOf(c), spring14: true, spring12: true, act12: "spring" });
    expect(out.spring_14).toBe("yes");
    expect(out.spring_12).toBeUndefined();
    expect(valveArtSvg(out).svg).toContain("-2.5,0 ");
    expect(valveConfigOf(out).spring14).toBe(true);
  });

  it("un lato senza comando non si disegna (anteprima della finestra)", () => {
    const a = valveArtSvg({ id: "V", type: "directional_valve", function: "3/2", actuation_14: "none", actuation_12: "spring" } as never);
    expect(a.x0).toBeGreaterThanOrEqual(-0.01);
    expect(a.notes).toEqual([]);
  });
});

describe("stadio pilota («pilotato indiretto» negli esempi del file)", () => {
  it("viene dal solenoide pilotato: riquadro 3M × 2M con il triangolo, tratteggio con l'alimentazione esterna", () => {
    const box = VALVE_ART.controls.get("pilot_box")!.variants[0]!.art;
    const ext = VALVE_ART.controls.get("pilot_box_ext")!.variants[0]!.art;
    expect(box.x0).toBeCloseTo(-3, 1);
    expect([box.y0, box.x1, box.y1]).toEqual([-1, 0, 1]);
    expect(box.items.some((i) => i.t === "rect")).toBe(true);
    expect(ext.y1).toBe(3);
    expect(ext.items.some((i) => i.t === "line" && i.dash)).toBe(true);
  });

  it("pilotaggio pneumatico pilotato: il riquadro al posto del triangolo; leva pilotata: riquadro e leva", () => {
    const base = { id: "V", type: "directional_valve", function: "3/2", actuation_12: "spring" } as const;
    const plain = valveArtSvg({ ...base, actuation_14: "pilot" } as never);
    const pil = valveArtSvg({ ...base, actuation_14: "pilot", piloted_14: "int" } as never);
    expect(pil.x0).toBeCloseTo(-3, 1);
    expect(plain.svg).not.toBe(pil.svg);
    const lever = valveArtSvg({ ...base, actuation_14: "lever" } as never);
    const lp = valveArtSvg({ ...base, actuation_14: "lever", piloted_14: "ext" } as never);
    expect(lp.x0).toBeCloseTo(lever.x0 - 3, 5);
    expect(lp.notes).toEqual([]);
  });

  it("si salva solo sui comandi che non sono ritorni né solenoidi", async () => {
    const { applyValveConfig, valveConfigOf } = await import("../src/model/valveConfig");
    const c = { id: "V", type: "directional_valve", function: "3/2", actuation_14: "lever", actuation_12: "spring" } as never;
    const out = applyValveConfig(c, { ...valveConfigOf(c), piloted14: "ext", piloted12: "int" });
    expect(out.piloted_14).toBe("ext");
    expect(out.piloted_12).toBeUndefined();
    const sol = applyValveConfig(c, { ...valveConfigOf(c), act14: "solenoid_pilot", piloted14: "int" });
    expect(sol.piloted_14).toBeUndefined();
    expect(valveConfigOf(out).piloted14).toBe("ext");
  });
});

describe("mantenimento in posizione e posizione iniziale", () => {
  it("il mantenimento dal lato opposto vale come la leva con arresto; la leva si disegna senza tacche", () => {
    const c = { id: "V", type: "directional_valve", function: "5/2", actuation_14: "lever", actuation_12: "spring" } as ComponentData;
    const out = applyValveConfig(c, { ...valveConfigOf(c), hold: "12" });
    expect([out.actuation_14, out.actuation_12, out.detent_at]).toEqual(["lever_detent", "lever_detent", "12"]);
    const plain = valveArtSvg({ ...c, actuation_12: "lever_detent", actuation_14: "lever_detent" });
    const held = valveArtSvg(out);
    expect(held.notes).toEqual([]);
    expect(held.svg).not.toBe(plain.svg);
    // torna nella finestra: il lato 12 ha il mantenimento, il 14 la leva semplice
    const cfg = valveConfigOf(out);
    expect(cfg.hold).toBe("12");
    // senza un comando che abbia l'arresto il mantenimento non si scrive
    const bad = applyValveConfig(c, { ...valveConfigOf(c), act14: "manual", hold: "12" });
    expect(bad.detent_at).toBeUndefined();
  });

  it("finestra: il lato con il mantenimento non ha altri comandi; l'altro lato mostra la leva senza tacche", async () => {
    const { applySideChoice, sideChoiceOf } = await import("../src/model/valveConfig");
    expect(sideChoiceOf("lever_detent", "", "", 2, false, "here")).toMatchObject({ hold: true, manual: "" });
    expect(sideChoiceOf("lever_detent", "", "", 2, false, "opposite")).toMatchObject({ manual: "lever" });
    expect(applySideChoice({ ...sideChoiceOf("spring", ""), hold: true, spring: false })).toEqual({ act: null, aux: "", piloted: "", hold: true });
    expect(applySideChoice({ ...sideChoiceOf("lever", ""), hold: true })).toHaveProperty("error");
  });

  it("la posizione iniziale si sceglie per ogni valvola e si scrive solo se non è quella di riposo", async () => {
    const { restPosition, buildComponent } = await import("../src/model/components");
    expect(restPosition({ function: "3/2", actuation_14: "mechanical", actuation_12: "spring", initial: "14" })).toBe("14");
    expect(restPosition({ function: "5/3", actuation_14: "solenoid", actuation_12: "solenoid", initial: "12" })).toBe("12");
    expect(restPosition({ function: "5/2", actuation_14: "solenoid", actuation_12: "spring", initial: "0" })).toBe("12");
    const c = { id: "V", type: "directional_valve", function: "3/2", actuation_14: "mechanical", actuation_12: "spring" } as ComponentData;
    expect(applyValveConfig(c, { ...valveConfigOf(c), initial: "14" }).initial).toBe("14");
    expect(applyValveConfig(c, { ...valveConfigOf(c), initial: "12" }).initial).toBeUndefined();
    expect(() => buildComponent({ ...c, params: {}, initial: "14" } as never)).not.toThrow();
  });
});

describe("valvola a una posizione", () => {
  it("passaggi fissi, nessun comando: si costruisce, si disegna senza comandi e in simulazione non cambia", async () => {
    const { buildComponent, restPosition } = await import("../src/model/components");
    const { compileSim } = await import("../src/sim/network");
    const { Simulator } = await import("../src/sim/simulator");
    const c = { id: "V", type: "directional_valve", function: "3/2", actuation_14: "lever", actuation_12: "spring" } as ComponentData;
    const out = applyValveConfig(c, { ...valveConfigOf(c), boxes: ["1>2 x3"] });
    expect(out.function).toBe("3/1");
    expect(out.boxes).toBe("1>2 x3");
    expect([out.actuation_14, out.actuation_12]).toEqual(["spring", "spring"]);
    expect(restPosition(out)).toBe("0");
    expect(() => buildComponent({ ...out, params: {} } as never)).not.toThrow();
    const art = valveArtSvg(out);
    expect(art.x0).toBeGreaterThanOrEqual(-0.01); // niente comandi a sinistra
    expect(art.notes).toEqual([]);
    const doc = { components: [
      { id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
      { ...out, id: "V1" },
      { id: "C1", type: "single_acting_cylinder", params: { bore: "32 mm", rod: "12 mm", stroke: "50 mm" } },
    ], connections: [{ from: "P.1", to: "V1.1" }, { from: "V1.2", to: "C1.A" }] };
    const r = compileSim(doc as never);
    if (!r.ok) throw new Error(r.errors.join("; "));
    const s = new Simulator(r.network);
    s.advance(0.5);
    expect(s.valvePosition("V1")).toBe("0");
    expect(s.cylinder("C1")!.fraction).toBeGreaterThan(0.9);
  });
});

describe("esempi del file del 22/12 e simbolo nello schema", () => {
  const v = (o: Record<string, string>) => ({ id: "V", type: "directional_valve", ...o }) as never;
  it("leva uguale sui due lati: disegnata una volta sola, sul lato 14; la molla di centraggio resta sui due lati", async () => {
    const { composeValve } = await import("../src/ui/valveArt");
    const k = composeValve(v({ function: "4/3", actuation_14: "lever", actuation_12: "lever" }));
    expect(k.sides["14"]!.main.length).toBeGreaterThan(0);
    expect(k.sides["12"]!.once).toBe(true);
    expect(k.sides["12"]!.main).toEqual([]);
    expect(k.sides["12"]!.upper.length).toBe(1);
    // un pulsante per lato resta su tutti e due
    const p = composeValve(v({ function: "4/3", actuation_14: "manual", actuation_12: "manual" }));
    expect(p.sides["12"]!.main.length).toBeGreaterThan(0);
  });
  it("sul lato 12 molla e mantenimento sono spostati, non specchiati", async () => {
    const { composeValve, VALVE_ART } = await import("../src/ui/valveArt");
    const k = composeValve(v({ function: "4/2", actuation_14: "lever_detent", actuation_12: "lever_detent", detent_at: "12" }));
    // tratto sopra le tacche: nel file a 1M dal bordo interno del riquadro (x = −1 su −3…0); specchiato dal lato
    // finisce a 1M dal bordo esterno, cioè in x = −2 nelle coordinate del lato
    // tratto: verticale, sopra la linea alta del riquadro (1M sopra l'asse del comando)
    const tick = (items: { t: string; pts?: number[][] }[], axis: number) => items.find((i) => i.t === "line" && i.pts!.length === 2 &&
      i.pts![0]![0] === i.pts![1]![0] && Math.max(i.pts![0]![1]!, i.pts![1]![1]!) < axis - 1);
    const file = VALVE_ART.controls.get("detent_2")!.variants[0]!.art.items;
    expect((tick(file as never, 0) as { pts: number[][] }).pts[0]![0]).toBe(-1);
    expect((tick(k.sides["12"]!.main as never, k.H - 1) as { pts: number[][] }).pts[0]![0]).toBe(-2);
  });
  it("lo schema disegna la valvola con i pezzi del file e tiene le bocche", () => {
    const g = geometry(v({ function: "4/3", actuation_14: "lever", actuation_12: "lever" }));
    // la leva (pomello Ø1M) c'è una volta sola; il lato 12 resta azionabile
    expect(g.svg.match(/<circle[^>]*r="5"/g)?.length).toBe(1);
    expect(g.svg).toMatch(/data-side="12"[^>]*><rect class="act-hit"/);
    // bocche come prima
    expect(g.ports["4"]).toEqual({ x: -10, y: -30, dir: [0, -1] });
    // segnale dominante: riquadro, non più la «D»
    const d = geometry(v({ function: "5/2", actuation_14: "pilot", actuation_12: "pilot", dominant: "14" }));
    expect(d.svg).not.toContain("dominant-label");
    expect(d.svg).toContain(`width="10" height="30"`);
  });
  it("alimentazione esterna: la porta sta sotto la linea tratteggiata del disegno, 1M sotto la casella", () => {
    const g = geometry(v({ function: "5/2", actuation_14: "solenoid_pilot_ext", actuation_12: "spring" }));
    expect(g.ports["14"]).toEqual({ x: -60 - 30, y: 30, dir: [0, 1] });
    expect(g.svg).toContain(`points="-30,20 -30,30"`);
  });
});
