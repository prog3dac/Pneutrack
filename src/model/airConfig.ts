/**
 * Configuratore del trattamento dell'aria: filtri, separatori, essiccatore, scambiatori di calore, lubrificatore e
 * gruppi FRL, con i simboli del file TRATTAMENTO ARIA. Una finestra sola sceglie la variante e compila i dati;
 * cambiando variante cambia anche il tipo del componente, che resta valido: i dati obbligatori che mancano prendono
 * il valore della palette.
 */
import { P_ATM } from "../solver/constants";
import {
  conductanceOf, hasGroupGauge, hasLubricator, paramApplies, paramUnit, purgeConductance, simParam, TYPES,
  type Component, type ComponentData, type ParamSpec,
} from "./components";

export type AirFamily = "filter" | "separator" | "dryer" | "heat" | "lubricator" | "group";
export type AirKind = "particles" | "coalescing" | "oil" | "absorbing" | "condensate" | "centrifugal"
  | "dryer" | "cool" | "heat" | "lubricator" | "group";
export type AirDrain = "none" | "manual" | "auto";

export const AIR_FAMILIES: { id: AirFamily; label: string }[] = [
  { id: "filter", label: "Filtro" }, { id: "separator", label: "Separatore" }, { id: "dryer", label: "Essiccatore" },
  { id: "heat", label: "Scambiatore di calore" }, { id: "lubricator", label: "Lubrificatore" }, { id: "group", label: "Gruppo (FRL)" },
];
/** Tipi di ogni famiglia: il primo è quello che si propone scegliendola. */
export const AIR_KINDS: Record<AirFamily, [AirKind, string][]> = {
  filter: [["particles", "Particelle"], ["coalescing", "A coalescenza"], ["oil", "Disoleatore"], ["absorbing", "Assorbente (carboni attivi)"]],
  separator: [["condensate", "Separatore di condensa"], ["centrifugal", "Separatore centrifugo"]],
  dryer: [["dryer", "Essiccatore (deumidificatore)"]],
  heat: [["cool", "Raffreddatore"], ["heat", "Riscaldatore"]],
  lubricator: [["lubricator", "Lubrificatore"]],
  group: [["group", "Gruppo"]],
};
/** Scarichi possibili di ogni tipo (nel lubrificatore è il drenaggio della tazza). */
export const AIR_DRAINS: Record<AirKind, AirDrain[]> = {
  particles: ["manual", "auto", "none"], coalescing: ["manual", "auto"], oil: ["manual"], absorbing: ["manual"],
  condensate: ["manual", "auto"], centrifugal: ["none"], dryer: ["none"], cool: ["none"], heat: ["none"],
  lubricator: ["none", "manual"], group: ["manual", "auto"],
};
export const airFamilyOf = (k: AirKind): AirFamily =>
  AIR_FAMILIES.find((f) => AIR_KINDS[f.id].some(([x]) => x === k))!.id;

/** Tipi di componente che il configuratore sa aprire. */
export const CONFIGURABLE_AIR = new Set(["air_filter", "lubricator", "air_dryer", "heat_exchanger", "frl_unit", "filter_regulator"]);

/** Dati scelti da un elenco, uguali per più varianti. */
export type AirChoice = "port_size" | "dryer_kind" | "lub_oil";

export interface AirConfig {
  label: string;
  kind: AirKind;
  drain: AirDrain;
  /** gruppo: valvola 3/2 d'ingresso, manometro e lubrificatore */
  inlet: boolean;
  gauge: boolean;
  lubricator: boolean;
  choices: Partial<Record<AirChoice, string>>;
  /** parametri come scritti nel file ("540 Nl/min") */
  params: Record<string, string>;
}

const FILTERS: Record<string, [AirKind, AirDrain]> = {
  none: ["particles", "none"], manual: ["particles", "manual"], auto: ["particles", "auto"], oil: ["oil", "manual"],
  absorbing: ["absorbing", "manual"], coalescing: ["coalescing", "manual"], coalescing_auto: ["coalescing", "auto"],
  separator: ["condensate", "manual"], separator_auto: ["condensate", "auto"], centrifugal: ["centrifugal", "none"],
  // varianti che il configuratore non ha: la più vicina
  carbon: ["absorbing", "manual"], indicator: ["particles", "manual"], double: ["particles", "manual"],
};

export function airConfigOf(c: ComponentData): AirConfig {
  const cfg: AirConfig = {
    label: c.label ?? "", kind: "group", drain: "manual", inlet: false, gauge: false, lubricator: false,
    choices: {}, params: { ...c.params },
  };
  for (const k of ["port_size", "dryer_kind", "lub_oil"] as const) if (c[k]) cfg.choices[k] = c[k];
  switch (c.type) {
    case "air_filter": [cfg.kind, cfg.drain] = FILTERS[c.filter_kind ?? "manual"] ?? FILTERS.manual!; break;
    case "lubricator": cfg.kind = "lubricator"; cfg.drain = c.lub_drain === "yes" ? "manual" : "none"; break;
    case "air_dryer": cfg.kind = "dryer"; cfg.drain = "none"; break;
    case "heat_exchanger": cfg.kind = c.exchange_kind === "heat" ? "heat" : "cool"; cfg.drain = "none"; break;
    default: {
      const composed = !!c.frl_parts && c.frl_parts !== "standard";
      cfg.inlet = c.type === "frl_unit" && c.frl_inlet === "yes";
      // il gruppo fisso con la valvola d'ingresso ha sempre lo scarico manuale
      cfg.drain = c.filter_drain === "auto" && (composed || !cfg.inlet) ? "auto" : "manual";
      cfg.gauge = c.type === "frl_unit" ? hasGroupGauge(c) : c.gauge_fitted === "yes" && c.filter_drain !== "auto";
      cfg.lubricator = c.type === "frl_unit" && hasLubricator(c);
    }
  }
  return cfg;
}

/** Perché la variante del componente cambia aprendo il configuratore; vuoto se la finestra la sa rappresentare. */
export function airConfigLoss(c: ComponentData): string {
  if (c.type === "air_filter" && c.filter_kind === "indicator") return "Il configuratore non ha il filtro con l'indicatore di intasamento: con Applica diventa un filtro normale.";
  if (c.type === "air_filter" && c.filter_kind === "double") return "Il configuratore non ha il filtro doppio: con Applica diventa un filtro normale.";
  if (c.type === "frl_unit" && c.frl_style === "simplified" && c.frl_inlet !== "yes") return "Il configuratore non ha il simbolo semplificato: con Applica si disegna il gruppo completo.";
  return "";
}
/** Il riduttore del componente è senza scarico: quello del configuratore ce l'ha, quindi con Applica cambia anche la simulazione. */
export function gainsRelief(c: ComponentData): boolean {
  if (c.type === "filter_regulator") return c.relief !== "yes" && c.filter_drain !== "auto";
  return c.type === "frl_unit" && c.frl_relief !== "yes" && c.frl_inlet !== "yes" && (c.frl_parts ?? "standard") === "standard";
}

const isFilter = (k: AirKind) => ["filter", "separator"].includes(airFamilyOf(k));
/** Filtro riduttore: un gruppo senza altro. */
const isFilterRegulator = (c: AirConfig) => c.kind === "group" && !c.inlet && !c.gauge && !c.lubricator;

function airTypeOf(cfg: AirConfig): string {
  if (isFilter(cfg.kind)) return "air_filter";
  if (cfg.kind === "lubricator") return "lubricator";
  if (cfg.kind === "dryer") return "air_dryer";
  if (cfg.kind === "group") return isFilterRegulator(cfg) ? "filter_regulator" : "frl_unit";
  return "heat_exchanger";
}

/** Un numero scritto da solo prende l'unità principale del parametro (nei convertitori, quella dell'ingresso di `c`). */
export function withUnit(spec: ParamSpec, text: string, c: { converter_input?: string } = {}): string {
  const v = text.trim(), unit = paramUnit(spec, c);
  return /^[-+]?[\d.,]+$/.test(v) && unit ? `${v} ${unit}` : v;
}

/** Il componente con le scelte del configuratore (stessa sigla; il tipo può cambiare). */
export function applyAirConfig(c: ComponentData, cfg: AirConfig): ComponentData {
  const type = airTypeOf(cfg), def = TYPES.get(type)!;
  const out: ComponentData = { id: c.id, type };
  if (c.code !== undefined) out.code = c.code;
  if (cfg.label.trim()) out.label = cfg.label.trim();
  const drain = AIR_DRAINS[cfg.kind].includes(cfg.drain) ? cfg.drain : AIR_DRAINS[cfg.kind][0]!;
  if (type === "air_filter") {
    out.filter_kind = Object.entries(FILTERS).find(([, [k, d]]) => k === cfg.kind && d === drain)![0];
  } else if (type === "lubricator") out.lub_drain = drain === "manual" ? "yes" : "no";
  else if (type === "heat_exchanger") out.exchange_kind = cfg.kind;
  else if (type === "filter_regulator") Object.assign(out, { gauge_fitted: "no", relief: "yes", filter_drain: drain });
  else if (type === "frl_unit") {
    Object.assign(out, { frl_inlet: cfg.inlet ? "yes" : "no", frl_style: "detailed", filter_drain: drain, frl_relief: "yes",
      frl_parts: cfg.gauge ? (cfg.lubricator ? "full" : "gauge") : cfg.lubricator ? "lub" : "base" });
  }
  for (const o of def.options ?? []) {
    if (o.name === "look" && (type !== c.type || c.look === "file")) out.look = "file";
    const v = cfg.choices[o.name as AirChoice];
    if (v && v !== "none" && (o.name !== "lub_oil" || type === "lubricator" || hasLubricator(out))) out[o.name] = v;
  }
  const params: Record<string, string> = {};
  for (const spec of def.params) {
    if (!paramApplies(out, spec.name)) continue;
    const v = (cfg.params[spec.name] ?? "").trim() || (type !== c.type && spec.required ? def.defaults[spec.name] ?? "" : "");
    if (v) params[spec.name] = withUnit(spec, v);
  }
  out.params = params;
  return out;
}

/** Dati che valgono anche per la variante nuova: gli altri (portata, grado di filtrazione…) sono di quella di prima. */
const COMMON = ["max_pressure", "setpoint", "setpoint_min", "setpoint_max"];
export const commonParams = (p: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(p).filter(([k]) => COMMON.includes(k)));

/** Portata di catalogo da usare come esempio: attacchi, grado di filtrazione [µm], Qn [Nl/min] e caduta della prova [bar]. */
export interface AirExample { size: string; grade?: string; flow: number; drop: number }
const SIZES = ["1/4", "3/8", "1/2"];
const sizes = (flows: number[], drop: number, grade?: string): AirExample[] =>
  flows.map((flow, i) => ({ size: SIZES[i]!, flow, drop, ...(grade ? { grade } : {}) }));
/** Schede Festo MS6N (filtri, filtri fini, carboni attivi, lubrificatori, filtri riduttori), 6 bar in ingresso. */
export const AIR_EXAMPLES: Partial<Record<AirKind, AirExample[]>> = {
  particles: [...sizes([2000, 3000, 3200], 1, "5"), ...sizes([2500, 3800, 4100], 1, "40")],
  coalescing: sizes([550, 700, 850], 0.07, "1"),
  oil: sizes([380, 430, 480], 0.07, "0.01"),
  absorbing: sizes([700, 1000, 1200], 0.07),
  lubricator: sizes([2500, 5300, 7200], 1),
  group: [...sizes([2200, 3500, 4000], 1, "5"), ...sizes([2500, 4000, 4500], 1, "40")],
};
/** Scrive nella configurazione un esempio: la portata decide la conduttanza, quindi una C già scritta si toglie. */
export function useExample(cfg: AirConfig, e: AirExample): void {
  cfg.choices.port_size = e.size;
  Object.assign(cfg.params, { flow: `${e.flow} Nl/min`, flow_drop: `${e.drop} bar` });
  if (e.grade) cfg.params.filtration = `${e.grade} µm`;
  delete cfg.params.conductance;
}

/** Prova del componente a pressione [Pa rel.] e portata [Nm³/s] date, come in simulazione. */
export interface AirTrial {
  /** conduttanza con l'intasamento e da pulito [m³/(s·Pa)] */
  C: number;
  clean: number;
  /** caduta di pressione [Pa], null se la portata non passa */
  drop: number | null;
  /** portata massima che passa a quella pressione [Nm³/s] */
  max: number;
  /** pressione in uscita [Pa rel.]: nei gruppi non supera la taratura */
  out: number | null;
  /** aria di rigenerazione persa a quella pressione [Nm³/s] */
  purge: number;
}
export function tryAir(c: Component, pressure: number, flow: number): AirTrial {
  const C = conductanceOf(c), b = simParam(c, "critical_ratio").si, p1 = pressure + P_ATM;
  const { clogging: _clogging, ...cleanParams } = c.params;
  const clean = conductanceOf({ ...c, params: cleanParams });
  const m = C > 0 ? flow / (C * p1) : Infinity;
  const drop = m >= 1 ? null : p1 * (1 - (b + (1 - b) * Math.sqrt(1 - m * m)));
  const real = drop === null ? null : flow > 0 ? drop : 0;
  const set = c.params.setpoint?.si;
  return {
    C, clean, drop: real, max: C * p1,
    out: real === null ? null : Math.min(set ?? Infinity, pressure - real),
    purge: c.type === "air_dryer" ? purgeConductance(c) * p1 : 0,
  };
}
