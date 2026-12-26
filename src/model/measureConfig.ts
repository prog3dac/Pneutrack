/**
 * Configuratore di misura, segnalazione e convertitori, con i simboli del file TRATTAMENTO ARIA. Il pressostato
 * elettronico e il sensore di pressione degli schemi precedenti si aprono come convertitori di pressione.
 */
import { withUnit } from "./airConfig";
import {
  optionApplies, paramApplies, TYPES, type ComponentData, type OptionName,
} from "./components";
import { CONVERTER_SETTINGS, isConverterInput, readsCylinder, type ConverterInput, type ConverterOutput } from "./converter";

export type MeasureFamily = "converter" | "switch" | "pressure" | "flow" | "temperature" | "indicator";
export type MeasureKind = "converter" | "switch" | "gauge" | "differential" | "meter" | "flow_indicator" | "thermometer"
  | "optical" | "acoustic" | "digital";

export const MEASURE_FAMILIES: { id: MeasureFamily; label: string }[] = [
  { id: "converter", label: "Convertitore" }, { id: "switch", label: "Pressostato" }, { id: "pressure", label: "Pressione" },
  { id: "flow", label: "Portata" }, { id: "temperature", label: "Temperatura" }, { id: "indicator", label: "Indicatore" },
];
export const MEASURE_KINDS: Record<MeasureFamily, [MeasureKind, string][]> = {
  converter: [["converter", "Convertitore"]], switch: [["switch", "Pressostato regolabile"]],
  pressure: [["gauge", "Manometro"], ["differential", "Manometro differenziale"]],
  flow: [["meter", "Misuratore (due attacchi)"], ["flow_indicator", "Indicatore (un attacco)"]],
  temperature: [["thermometer", "Termometro"]],
  indicator: [["optical", "Ottico"], ["acoustic", "Acustico"], ["digital", "Digitale"]],
};
export const measureFamilyOf = (k: MeasureKind): MeasureFamily =>
  MEASURE_FAMILIES.find((f) => MEASURE_KINDS[f.id].some(([x]) => x === k))!.id;

/** Tipo del componente e opzione che lo distingue. */
const SPEC: Record<MeasureKind, { type: string; set?: Partial<ComponentData> }> = {
  converter: { type: "converter" }, switch: { type: "pressure_switch", set: { switch_kind: "mechanical" } },
  gauge: { type: "pressure_gauge" }, differential: { type: "differential_gauge" }, thermometer: { type: "thermometer" },
  meter: { type: "flow_meter", set: { meter_kind: "meter" } }, flow_indicator: { type: "flow_meter", set: { meter_kind: "indicator" } },
  optical: { type: "pressure_indicator", set: { indicator_kind: "optical" } },
  acoustic: { type: "pressure_indicator", set: { indicator_kind: "acoustic" } },
  digital: { type: "pressure_indicator", set: { indicator_kind: "digital" } },
};
const TYPES_HERE = new Set([...Object.values(SPEC).map((s) => s.type), "pressure_sensor"]);
/** Il vacuostato non è nel file: tiene il suo simbolo e le sue scelte nei dati. */
export const isMeasureConfigurable = (c: ComponentData): boolean =>
  TYPES_HERE.has(c.type) && !(c.type === "pressure_switch" && c.switch_kind === "vacuum");

/** Scelte da un elenco che non sono la variante. */
export const MEASURE_CHOICES = ["switch_logic", "analog_signal", "resolution", "output_type", "bus", "display_unit"] as const satisfies readonly OptionName[];
export type MeasureChoice = (typeof MEASURE_CHOICES)[number];

export interface MeasureConfig {
  label: string;
  kind: MeasureKind;
  input: ConverterInput;
  output: ConverterOutput;
  electronics: boolean;
  /** cilindro letto da un convertitore di posizione, velocità o forza */
  cylinder: string;
  choices: Partial<Record<MeasureChoice, string>>;
  params: Record<string, string>;
}

export function measureConfigOf(c: ComponentData): MeasureConfig {
  const cfg: MeasureConfig = {
    label: c.label ?? "", kind: "converter", input: isConverterInput(c.converter_input) ? c.converter_input : "P",
    output: (c.converter_output as ConverterOutput | undefined) ?? "analog", electronics: c.electronics === "yes",
    cylinder: c.cylinder ?? "", choices: {}, params: { ...c.params },
  };
  for (const k of MEASURE_CHOICES) if (c[k]) cfg.choices[k] = c[k];
  switch (c.type) {
    case "pressure_sensor": {
      const { range_max, ...rest } = cfg.params;
      cfg.params = { ...rest, ...(range_max ? { scale_max: range_max } : {}) };
      break;
    }
    case "pressure_switch":
      if (c.switch_kind === "electronic") {
        // stessa soglia e stessa isteresi, anche quella predefinita dei pressostati
        cfg.output = "switch";
        const { setpoint, setpoint_min: _min, setpoint_max: _max, ...rest } = cfg.params;
        cfg.params = { ...rest, ...(setpoint ? { threshold: setpoint } : {}), hysteresis: rest.hysteresis || "0.5 bar" };
      } else cfg.kind = "switch";
      break;
    case "pressure_gauge": cfg.kind = "gauge"; break;
    case "differential_gauge": cfg.kind = "differential"; break;
    case "thermometer": cfg.kind = "thermometer"; break;
    case "flow_meter": cfg.kind = c.meter_kind === "indicator" ? "flow_indicator" : "meter"; break;
    case "pressure_indicator": cfg.kind = (c.indicator_kind as MeasureKind | undefined) ?? "optical"; break;
  }
  return cfg;
}

/** Il componente con le scelte del configuratore (stessa sigla; il tipo può cambiare). */
export function applyMeasureConfig(c: ComponentData, cfg: MeasureConfig): ComponentData {
  const { type, set } = SPEC[cfg.kind], def = TYPES.get(type)!;
  const out: ComponentData = { id: c.id, type, ...set };
  if (c.code !== undefined) out.code = c.code;
  if (cfg.label.trim()) out.label = cfg.label.trim();
  if (type === "converter") {
    Object.assign(out, { converter_input: cfg.input, converter_output: cfg.output });
    if (cfg.electronics) out.electronics = "yes";
    if (readsCylinder(cfg.input) && cfg.cylinder) out.cylinder = cfg.cylinder;
  }
  for (const o of def.options ?? []) {
    if (o.name === "look" && (type !== c.type || c.look === "file")) out.look = "file";
    const v = cfg.choices[o.name as MeasureChoice];
    if (v && v !== o.default && optionApplies(out, o.name)) out[o.name] = v;
  }
  const params: Record<string, string> = {};
  for (const spec of def.params) {
    if (!paramApplies(out, spec.name)) continue;
    const v = (cfg.params[spec.name] ?? "").trim() || (type !== c.type && spec.required ? def.defaults[spec.name] ?? "" : "");
    if (v) params[spec.name] = withUnit(spec, v, out);
  }
  out.params = params;
  return out;
}

/** Cambiando ingresso, soglia e scala non valgono più: erano in un'altra grandezza. */
export const withoutSettings = (p: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(p).filter(([k]) => !(CONVERTER_SETTINGS as string[]).includes(k)));
