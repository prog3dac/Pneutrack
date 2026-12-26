import { describe, expect, it } from "vitest";
import type { ComponentData } from "../src/model/components";
import { converterLinks, converterWarning, linkConverter, setConverterSetting } from "../src/model/cylinderConverters";

const conv = (id: string, extra: Partial<ComponentData> = {}): ComponentData => ({ id, type: "converter", converter_input: "G", ...extra });

describe("convertitori nella scheda del cilindro", () => {
  it("elenca solo quelli che si leggono da un cilindro, con i dati della loro uscita", () => {
    const l = converterLinks([
      conv("B1", { converter_output: "switch", cylinder: "C1", params: { threshold: "50 mm" } }),
      conv("B2", { converter_input: "W" }), conv("B3", { converter_input: "S", converter_output: "digital" }),
      conv("B4", { converter_input: "P" }), { id: "B5", type: "converter" }, { id: "S1", type: "limit_switch" },
    ]);
    expect(l.map((c) => c.id)).toEqual(["B1", "B2", "B3"]);
    expect(l[0]).toMatchObject({ cylinder: "C1", at: 0.05, unit: "mm" });
    expect(l[0]!.settings.map((s) => [s.name, s.text])).toEqual([["threshold", "50 mm"], ["hysteresis", ""]]);
    expect(l[1]!.settings.map((s) => s.name)).toEqual(["scale_min", "scale_max"]);
    expect(l[1]!.at).toBeUndefined();
    expect(l[2]!.label).toBe("B3 · velocità, uscita digitale");
  });

  it("collega, scollega e scrive i dati con l'unità della grandezza", () => {
    const c = conv("B1", { converter_input: "W", converter_output: "switch" });
    linkConverter(c, "C2");
    setConverterSetting(c, "threshold", "250");
    expect(c).toMatchObject({ cylinder: "C2", params: { threshold: "250 N" } });
    setConverterSetting(c, "threshold", "");
    linkConverter(c, null);
    expect(c.params).toEqual({});
    expect(c).not.toHaveProperty("cylinder");
  });

  it("segnala i dati sbagliati e una posizione che non copre la corsa", () => {
    const warn = (c: ComponentData, stroke: number) => converterWarning(converterLinks([c])[0]!, c, stroke);
    const sw = conv("B1", { converter_output: "switch", params: { threshold: "150 mm" } });
    expect(warn(sw, 0.1)).toMatch(/oltre la corsa/);
    expect(warn(sw, 0.2)).toBeNull();
    // fondo scala predefinito 100 mm su una corsa di 200 mm
    expect(warn(conv("B2"), 0.2)).toMatch(/fondo scala 100 mm è minore della corsa/);
    expect(warn(conv("B2"), 0.1)).toBeNull();
    expect(converterLinks([conv("B3", { params: { scale_max: "10 bar" } })])[0]!.error).toBeTruthy();
  });
});
