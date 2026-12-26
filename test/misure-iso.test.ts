import { describe, expect, it } from "vitest";
import { normalizeCircuit } from "../src/model/circuit";
import { buildComponent, typeList, type ComponentData } from "../src/model/components";
import { bbox, type Item } from "../src/symbol-editor/model";
import { componentAirArt } from "../src/ui/airArt";
import { isoArt } from "../src/ui/isoArt";
import { actuatorArt } from "../src/ui/cylinderArt";
import { geometry } from "../src/ui/symbols";

/** Attacchi negli schemi salvati (senza `look`), in moduli: posizione e lato. Cambiarli sposta le linee di chi li ha già disegnati. */
const PORTS: Record<string, string> = {
  pressure_source: "1 0 -2 u",
  compressor: "1 0 -5 u",
  vacuum_pump: "1 0 -5 u",
  air_reservoir: "1 0 -6 u, 2 0 6 d",
  air_filter: "1 -5 0 l, 2 5 0 r",
  lubricator: "1 -5 0 l, 2 5 0 r",
  air_dryer: "1 -5 0 l, 2 5 0 r",
  pressure_regulator: "1 0 4 d, 2 0 -4 u",
  filter_regulator: "1 -9 0 l, 2 9 0 r",
  relieving_regulator: "1 -1 4 d, 2 -1 -4 u, 3 1 3 d",
  piloted_regulator: "1 0 4 d, 2 0 -4 u, 12 6 4 d",
  proportional_regulator: "1 -1 4 d, 2 -1 -4 u, 3 1 3 d",
  relief_valve: "1 0 4 d, 3 0 -4 u",
  pressure_intensifier: "1 -4 4 d, 2 4 4 d",
  check_valve: "1 0 3 d, 2 0 -3 u",
  pilot_check_valve: "1 0 5 d, 2 0 -5 u, 21 2 5 d",
  double_pilot_check: "1 -2 5 d, 2 -2 -5 u, 3 2 5 d, 4 2 -5 u",
  shuttle_valve: "1 -6 0 l, 2 0 -4 u, 3 6 0 r",
  and_valve: "1 -6 0 l, 2 0 -4 u, 3 6 0 r",
  quick_exhaust_valve: "1 -6 0 l, 2 0 -4 u, 3 6 0 r",
  fixed_orifice: "1 0 3 d, 2 0 -3 u",
  one_way_flow_control: "1 0 6 d, 2 0 -6 u",
  flow_control_valve: "1 0 3 d, 2 0 -3 u",
  roller_flow_control: "1 0 4 d, 2 0 -4 u",
  soft_start_valve: "1 0 7 d, 2 0 -8 u",
  sequence_valve: "1 1 3 d, 2 1 -3 u, 3 3 3 d, 12 -9 1 l",
  time_delay_valve: "1 1 3 d, 2 1 -3 u, 3 3 3 d, 12 -16 1 l",
  lockout_valve: "1 1 3 d, 2 1 -3 u, 3 3 3 d",
  shutoff_valve: "1 0 3 d, 2 0 -3 u",
  three_way_cock: "1 0 3 d, 2 -3 0 l, 4 3 0 r",
  quick_coupling: "1 0 5 d, 2 0 -5 u",
  flexible_hose: "1 0 3 d, 2 0 -3 u",
  rotary_joint: "1 0 3 d, 2 0 -3 u",
  single_acting_cylinder: "A -4 4 d",
  double_acting_cylinder: "A -4 4 d, B 4 4 d",
  double_rod_cylinder: "A -4 4 d, B 4 4 d",
  rodless_cylinder: "A -4 4 d, B 4 4 d",
  locking_cylinder: "A -4 4 d, B 4 4 d, L 12 -2 r",
  end_lock_cylinder: "A -4 4 d, B 4 4 d",
  diaphragm_cylinder: "A -4 4 d",
  bellows_cylinder: "A 0 4 d",
  pneumatic_muscle: "A -6 0 l",
  gripper: "A -3 4 d, B 3 4 d",
  rotary_actuator: "A -1 3 d, B 2 3 d",
  air_motor: "1 0 -5 u, 2 0 5 d",
  vacuum_ejector: "1 -6 0 l, 2 0 -4 u, 3 6 0 r",
  suction_cup: "1 0 -2 u",
  pressure_switch: "1 0 4 d",
  pressure_indicator: "1 0 1 d",
  flow_meter: "1 0 4 d, 2 0 -4 u",
  silencer: "1 0 -2 u",
  pressure_gauge: "1 0 2 d",
};
const SIDE: Record<string, string> = { "0,1": "d", "0,-1": "u", "1,0": "r", "-1,0": "l" };
const comp = (type: string, o: Partial<ComponentData> = {}): ComponentData => ({ id: "X1", type, params: {}, ...o });
const itemsOf = (c: ComponentData): Item[] =>
  (componentAirArt(c) ?? isoArt(c) ?? actuatorArt(c, 0))!.items;
/** misure [M] delle forme di un tipo, senza doppioni */
const sizes = (c: ComponentData, t: "rect" | "circle"): string[] => [...new Set(itemsOf(c).flatMap((i) =>
  i.t === "arc" && t === "circle" && Math.abs(i.a1 - i.a0) >= 359 ? [`Ø${+(2 * i.r).toFixed(2)}`]
    : i.t === t ? (i.t === "circle" ? [`Ø${+(2 * i.r).toFixed(2)}`] : i.t === "rect" ? [`${+i.w.toFixed(2)}×${+i.h.toFixed(2)}`] : []) : []))];

describe("misure ISO 1219-1 dei simboli", () => {
  it("gli attacchi degli schemi salvati stanno fermi da una versione all'altra", () => {
    for (const [type, want] of Object.entries(PORTS)) {
      const got = Object.entries(geometry(comp(type)).ports)
        .map(([k, p]) => `${k} ${p.x / 10} ${p.y / 10} ${SIDE[p.dir.map((v) => v + 0).join()]}`).join(", ");
      expect(got, type).toBe(want);
    }
  });

  it("ogni variante ha gli attacchi del suo componente, su un numero intero di moduli", () => {
    let n = 0;
    for (const def of typeList()) for (const look of [undefined, "file"] as const) for (const o of [{}, ...(def.presets ?? []).map((p) => p.options ?? {})]) {
      const c = comp(def.type, { ...def.defaults && { params: def.defaults }, ...o, ...(look && def.options?.some((x) => x.name === "look") ? { look } : {}) });
      if (def.type === "custom_symbol") continue;
      const ports = geometry(c).ports;
      expect(Object.keys(ports).sort(), JSON.stringify(c)).toEqual(def.ports(c as never).map((p) => p.name).sort());
      for (const p of Object.values(ports)) expect([p.x % 10, p.y % 10].map(Math.abs), JSON.stringify(c)).toEqual([0, 0]);
      n++;
    }
    expect(n).toBeGreaterThan(150);
  });

  it("elementi della sezione 8 a grandezza piena", () => {
    for (const type of ["compressor", "vacuum_pump", "air_motor"]) expect(sizes(comp(type), "circle"), type).toContain("Ø6"); // 2065V1
    for (const type of ["pressure_gauge", "flow_meter", "thermometer", "differential_gauge"]) expect(sizes(comp(type), "circle"), type).toContain("Ø4"); // F002V1
    for (const type of ["pressure_regulator", "relief_valve", "relieving_regulator", "piloted_regulator", "proportional_regulator", "roller_flow_control", "soft_start_valve"]) {
      expect(sizes(comp(type), "rect"), type).toContain("4×4"); // 101V7
    }
    for (const type of ["and_valve", "shuttle_valve", "quick_exhaust_valve", "vacuum_ejector"]) expect(sizes(comp(type), "rect"), type).toContain("8×4"); // 101V16, 101V1
    for (const type of ["single_acting_cylinder", "double_acting_cylinder", "double_rod_cylinder", "rodless_cylinder"]) {
      expect(sizes(comp(type), "rect"), type).toEqual(expect.arrayContaining(["9×4", "2×4"])); // 101V13, 101V14
    }
    for (const type of ["locking_cylinder", "end_lock_cylinder"]) expect(isoArt(comp(type))!.items.some((i) => i.t === "rect" && i.w === 9 && i.h === 4), type).toBe(true);
    expect(sizes(comp("air_reservoir"), "rect")).toEqual(["4×8"]); // F069V1, in verticale
    // rombo 101V15: 4M di lato
    for (const type of ["air_filter", "lubricator", "air_dryer"]) {
      const wide = Math.max(...itemsOf(comp(type)).filter((i) => i.t === "rect" || i.t === "poly" || (i.t === "line" && i.pts.length > 3)).map((i) => bbox(i)[2] - bbox(i)[0]));
      expect(wide, type).toBeCloseTo(4 * Math.SQRT2, 1);
    }
  });

  it("parti mobili: soffietto, muscolo, membrana e fermo si muovono e stanno nell'ingombro", () => {
    for (const type of ["bellows_cylinder", "pneumatic_muscle", "diaphragm_cylinder", "locking_cylinder", "end_lock_cylinder"]) {
      const rest = geometry(comp(type), { stroke: 0 }), out = geometry(comp(type), { stroke: 1 });
      expect(out.svg, type).not.toBe(rest.svg);
      expect(out.ports, type).toEqual(rest.ports);
      expect([out.w, out.h], type).toEqual([rest.w, rest.h]);
    }
  });

  it("rubinetti: un clic sul comando, il disegno segue la posizione", () => {
    for (const type of ["shutoff_valve", "three_way_cock"]) {
      const a = geometry(comp(type), { position: "14", active14: true }), b = geometry(comp(type), { position: "12" });
      expect(a.svg, type).toContain('<g class="active" data-side="14">');
      expect(b.svg, type).toContain('data-side="14"');
      expect(a.svg, type).not.toBe(b.svg);
    }
  });

  it("uno schema salvato prima della 0.77 si apre con gli stessi componenti e collegamenti", () => {
    const types = Object.keys(PORTS).filter((t) => t !== "pressure_source");
    const old = { components: [{ id: "P", type: "pressure_source", params: { pressure: "6 bar" } },
      ...types.map((type, i) => ({ id: `K${i}`, type, params: typeList().find((d) => d.type === type)!.defaults }))],
    connections: types.map((type, i) => ({ from: "P.1", to: `K${i}.${PORTS[type]!.split(" ")[0]}`, points: [[10, 20], [30, 20]] })),
    layout: { P: { x: 0, y: 0, rot: 0 } } };
    const d = normalizeCircuit(JSON.parse(JSON.stringify(old)));
    expect(d.connections).toEqual(old.connections);
    expect(d.components).toEqual(old.components);
    for (const c of d.components) expect(() => buildComponent(c), c.type).not.toThrow();
    for (const w of d.connections) {
      const [id, port] = w.to.split(".") as [string, string];
      expect(geometry(d.components.find((c) => c.id === id)!).ports, w.to).toHaveProperty(port);
    }
  });
});
