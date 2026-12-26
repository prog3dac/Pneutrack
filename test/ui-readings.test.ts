// Testi e dati che l'editor mostra o conserva: letture in simulazione, regolazioni, appunti, librerie del browser.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { compileSim } from "../src/sim/network";
import { Simulator } from "../src/sim/simulator";
import type { ComponentData } from "../src/model/components";
import { CLIP_FORMAT, CLIP_KEY, parseClip, storedClip } from "../src/ui/clipboard";
import { converterReading, fmtBar, fmtFlow, gaugeScale, hasIntegratedGauge, rotaryAngle } from "../src/ui/readings";
import { blockLibrary, LIBRARY_KEY, saveLibrary, VALVE_LIBRARY_KEY, valveLibrary } from "../src/ui/savedItems";
import { tuneKey, tuneParam, tuneText } from "../src/ui/tuning";
import { show, VIEW_OPTIONS } from "../src/ui/viewOptions";

let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) });
});

describe("letture accanto ai componenti", () => {
  it("pressioni e portate con la virgola, senza «−0»", () => {
    expect(fmtBar(6)).toBe("6,00 bar");
    expect(fmtBar(12.34)).toBe("12,3 bar");
    expect(fmtFlow(-0.01)).toBe("0,0 Nl/min");
    expect(fmtFlow(-12.34)).toBe("−12,3 Nl/min");
    expect(fmtFlow(1234.5)).toMatch(/^123[45] Nl\/min$/);
  });
  it("fondo scala del manometro sul corpo e angolo dell'attuatore rotante", () => {
    const reg = (extra: Partial<ComponentData>): ComponentData => ({ id: "R", type: "pressure_regulator", ...extra });
    expect(hasIntegratedGauge(reg({}))).toBe(false);
    expect(hasIntegratedGauge(reg({ gauge_fitted: "yes" }))).toBe(true);
    expect(gaugeScale(reg({ params: { setpoint_max: "10 bar" } }))).toBe(10);
    expect(gaugeScale(reg({ params: { setpoint_max: "16 bar" } }))).toBe(16);
    expect(gaugeScale(reg({ params: { setpoint_max: "boh" } }))).toBe(10);
    expect(rotaryAngle({ id: "A", type: "rotary_actuator", params: { angle: "180 deg" } }, 0.25, 1)).toBe("45,0°");
  });
  it("un convertitore di pressione dice cosa legge e che segnale dà", () => {
    const comp: ComponentData = { id: "B1", type: "converter", converter_input: "P", converter_output: "analog" };
    const r = compileSim({ components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } }, comp], connections: [{ from: "P.1", to: "B1.1" }] });
    if (!r.ok) throw new Error(r.errors.join("; "));
    const s = new Simulator(r.network);
    s.advance(0.01);
    const read = converterReading(s, comp);
    expect(read).toHaveLength(2);
    expect(read[0]).toContain("6");
    expect(converterReading(s, { id: "ALTRO", type: "converter" })).toEqual([]);
  });
});

it("una regolazione si legge con la sua unità e torna nello schema come testo valido", () => {
  const r = compileSim({ components: [{ id: "P", type: "pressure_source", params: { pressure: "6.5 bar" } }, { id: "M", type: "pressure_gauge" }],
    connections: [{ from: "P.1", to: "M.1" }] });
  if (!r.ok) throw new Error(r.errors.join("; "));
  const t = r.network.tunables.find((x) => x.id === "P")!;
  expect(tuneText(t)).toBe("6,5 bar");
  expect(tuneText(t, 7e5)).toBe("7,0 bar");
  expect(tuneParam(t)).toBe("6.5 bar");
  expect(tuneKey(t)).toBe("P|pressure");
});

describe("appunti e librerie nel browser", () => {
  const fragment = { name: "B", components: [{ id: "M1", type: "pressure_gauge" }], connections: [], layout: { M1: { x: 0, y: 0, rot: 0 } } };
  it("negli appunti entra solo una copia di Pneutrack", () => {
    for (const bad of [null, "", "ciao", "{}", "null", JSON.stringify({ format: CLIP_FORMAT })]) expect(parseClip(bad)).toBeNull();
    const clip = parseClip(JSON.stringify({ format: CLIP_FORMAT, block: true, origin: [10, 20], fragment }))!;
    expect(clip.origin).toEqual([10, 20]);
    expect(clip.block).toBe(true);
    expect(clip.fragment!.components.map((c) => c.id)).toEqual(["M1"]);
    expect(storedClip()).toBeNull();
    stored.set(CLIP_KEY, JSON.stringify({ format: CLIP_FORMAT, fragment }));
    expect(storedClip()!.origin).toEqual([0, 0]);
  });
  it("blocchi salvati: si rileggono, e i dati rovinati si ignorano", () => {
    expect(blockLibrary()).toEqual([]);
    expect(saveLibrary([fragment as never])).toBe(true);
    expect(blockLibrary().map((b) => b.name)).toEqual(["B"]);
    stored.set(LIBRARY_KEY, "{rotto");
    expect(blockLibrary()).toEqual([]);
  });
  it("valvole salvate: restano solo quelle valide", () => {
    stored.set(VALVE_LIBRARY_KEY, JSON.stringify([
      { name: "ok", data: { function: "5/2", actuation_14: "solenoid", actuation_12: "spring" } },
      { name: "no", data: { function: "9/9" } }, null, { data: {} }]));
    expect(valveLibrary().map((v) => v.name)).toEqual(["ok"]);
  });
  it("ogni voce del menu Vista ha il suo valore predefinito", () => {
    for (const o of VIEW_OPTIONS) expect(show[o.key]).toBe(o.def);
  });
});
