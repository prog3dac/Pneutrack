/**
 * Distinta componenti: i pezzi dello schema raggruppati per tipo, opzioni, parametri da
 * catalogo e codice articolo, con le sigle e la quantità.
 *
 * Restano fuori i simboli che non sono pezzi da ordinare: punti di connessione, scarico
 * libero in atmosfera, alimentazioni (rete dell'aria, alimentazione elettrica), contatti dei
 * relè (fanno parte del relè) e bobine delle elettrovalvole (fanno parte della valvola).
 */
import type { CircuitDoc } from "./circuit";
import { QUANTITIES } from "./converter";
import { ACTUATION_SHORT, cushionEnd, optionApplies, TYPES, typeList, type Actuation, type ComponentData } from "./components";

export const NOT_PARTS = new Set([
  "junction", "wire_junction", "exhaust", "pressure_source", "electric_supply", "relay_contact", "valve_solenoid",
  "sheet_reference", "wire_reference",
]);

export interface BomRow {
  pos: number;
  ids: string[];
  /** tipo e varianti, per esempio «Valvola distributrice 5/2, solenoide / molla» */
  description: string;
  /** parametri da catalogo, per esempio «Alesaggio 32 mm, Corsa 100 mm» */
  data: string;
  code: string;
  qty: number;
}

/** Sigle in ordine naturale: V2 prima di V10. */
const natural = (a: string, b: string) => a.localeCompare(b, "it", { numeric: true });
/** Testo breve di una scelta: «NA (normalmente aperto)» → «NA». */
const short = (t: string) => t.replace(/\s*\(.*\)\s*$/, "");
/** «A impulso» → «a impulso», ma «NA» resta «NA». */
const lowerFirst = (t: string) => (/^[A-ZÀ-Ý][a-zà-ÿ ]/.test(t) ? t[0]!.toLowerCase() + t.slice(1) : t);

/** Nomi da ordine dove il nome del simbolo non basta. */
const PART_NAMES: Record<string, string> = { relay_coil: "Relè" };
/** Come compaiono in distinta alcune opzioni ("" = non compare: non cambia il pezzo da ordinare). */
const BOM_CHOICES: Record<string, string> = {
  "magnet.no": "", "magnet.yes": "pistone magnetico",
  "coupling_state.coupled": "", "coupling_state.uncoupled": "",
  "coupling.plain": "senza non ritorno", "coupling.check_one": "con non ritorno", "coupling.check_both": "con due non ritorno",
  "check_spring.no": "", "check_spring.yes": "con molla",
  "frl_style.detailed": "", "frl_style.simplified": "",
  "filter_drain.manual": "", "filter_drain.auto": "con scarico automatico della condensa",
  "frl_relief.no": "", "frl_relief.yes": "riduttore con scarico",
  "lub_drain.no": "", "lub_drain.yes": "con drenaggio",
  "frl_parts.standard": "", "frl_parts.full": "", "frl_parts.gauge": "senza lubrificatore",
  "frl_parts.lub": "senza manometro", "frl_parts.base": "senza manometro e lubrificatore",
  "port_size.none": "", "dryer_kind.none": "", "lub_oil.none": "", "lub_oil.vg22": "olio ISO VG 22", "lub_oil.vg32": "olio ISO VG 32", "lub_oil.vg46": "olio ISO VG 46",
  "blowoff.no": "", "blowoff.yes": "con soffio di distacco",
  "cushioning.none": "", "cushioning.both": "ammortizzi regolabili", "cushioning.cap": "ammortizzo posteriore regolabile",
  "cushioning.rod": "ammortizzo anteriore regolabile",
  "cushion_fixed.none": "", "cushion_fixed.both": "ammortizzi non regolabili", "cushion_fixed.cap": "ammortizzo posteriore non regolabile",
  "cushion_fixed.rod": "ammortizzo anteriore non regolabile", "stroke_adjust.no": "", "stroke_adjust.yes": "corsa regolabile",
  "grip.external": "", "grip.internal": "presa dall'interno", "look.classic": "", "look.file": "",
  "relief.no": "", "relief.yes": "con scarico della sovrapressione",
  "frl_inlet.no": "", "frl_inlet.yes": "valvola 3/2 d'ingresso",
  "electronics.no": "", "electronics.yes": "elettronica integrata", "output_type.none": "", "output_type.pnp": "PNP",
  "output_type.npn": "NPN", "output_type.relay": "a relè", "bus.none": "", "bus.io_link": "IO-Link", "bus.other": "altro bus di campo",
  ...Object.fromEntries(Object.entries(QUANTITIES).map(([k, q]) => [`converter_input.${k}`, `di ${q.label.toLowerCase()}`])),
  "converter_output.switch": "uscita a scambio", "converter_output.analog": "uscita analogica", "converter_output.digital": "uscita digitale",
  "meter_kind.meter": "", "meter_kind.indicator": "indicatore con un attacco", "display_unit.bar": "",
  "gauge_fitted.no": "", "gauge_fitted.yes": "con manometro",
};

/** Descrizione del componente con le opzioni che contano: distinta e riassunto nelle proprietà. */
export function describeComponent(c: ComponentData): string {
  const def = TYPES.get(c.type)!;
  const name = PART_NAMES[c.type] ?? def.label;
  const parts: string[] = [];
  if (c.type === "directional_valve") {
    const a14 = (c.actuation_14 ?? "solenoid") as Actuation, a12 = (c.actuation_12 ?? "spring") as Actuation;
    parts.push(`${c.function ?? "5/2"}, ${ACTUATION_SHORT[a14] ?? a14} / ${ACTUATION_SHORT[a12] ?? a12}`);
    if (c.override === "push" || c.override === "detent") {
      parts.push(c.override === "detent" ? "comando manuale ausiliario con arresto" : "comando manuale ausiliario");
    }
    if (c.boxes) parts.push(`caselle ${c.boxes}`);
    for (const side of ["14", "12"] as const) {
      const aux = c[`aux_${side}`] as Actuation | undefined;
      if (aux) parts.push(`più ${ACTUATION_SHORT[aux] ?? aux} sul lato ${side}`);
    }
    if (c.dominant) parts.push(`segnale dominante ${c.dominant}`);
  } else if (c.type === "custom_symbol") {
    // il nome del simbolo dice che pezzo è: due simboli diversi stanno su righe diverse
    return c.symbol?.name?.trim() || name;
  } else {
    for (const opt of def.options ?? []) {
      if (!optionApplies(c, opt.name)) continue;
      let v = (c as unknown as Record<string, string | undefined>)[opt.name] ?? opt.default;
      // «regolabile» solo per i fine corsa che hanno la vite
      if (opt.name === "cushioning") {
        const cap = cushionEnd(c, "cap") === "adjustable", rod = cushionEnd(c, "rod") === "adjustable";
        v = cap && rod ? "both" : cap ? "cap" : rod ? "rod" : "none";
      }
      const fixed = BOM_CHOICES[`${opt.name}.${v}`];
      if (fixed !== undefined) { if (fixed) parts.push(fixed); continue; }
      if (opt.name === "port_size") { parts.push(`attacchi ${v}`); continue; }
      const choice = opt.choices.find(([k]) => k === v);
      if (choice) parts.push(lowerFirst(short(choice[1])));
    }
  }
  return parts.length ? `${name} ${parts.join(", ")}` : name;
}

function catalogData(c: ComponentData): string {
  const def = TYPES.get(c.type)!;
  return def.params.filter((p) => p.group === "catalog" && c.params?.[p.name])
    .map((p) => `${p.label} ${c.params![p.name]!.trim()}`).join(", ");
}

/** Righe della distinta, nell'ordine della palette (alimentazione, valvole, attuatori, elettrico). */
export function billOfMaterials(doc: Pick<CircuitDoc, "components">): BomRow[] {
  const order = new Map(typeList().map((t, i) => [t.type, i]));
  const groups = new Map<string, Omit<BomRow, "pos" | "qty"> & { type: string }>();
  for (const c of doc.components) {
    if (!TYPES.has(c.type) || NOT_PARTS.has(c.type)) continue;
    const row = { description: describeComponent(c), data: catalogData(c), code: (c.code ?? "").trim() };
    const key = [c.type, row.description, row.data, row.code].join("\u0000");
    const g = groups.get(key);
    if (g) g.ids.push(c.id); else groups.set(key, { ...row, ids: [c.id], type: c.type });
  }
  const rows = [...groups.values()];
  for (const r of rows) r.ids.sort(natural);
  rows.sort((a, b) => (order.get(a.type)! - order.get(b.type)!) || natural(a.ids[0]!, b.ids[0]!));
  return rows.map(({ type: _t, ...r }, i) => ({ pos: i + 1, ...r, qty: r.ids.length }));
}

export const BOM_HEADERS = ["Pos.", "Sigle", "Descrizione", "Dati da catalogo", "Codice articolo", "Q.tà"];

/** Foglio (numero da 1) di una sigla, nei progetti su più fogli. */
export type SheetOf = (id: string) => number | undefined;

/** Sigle della riga; con più fogli raggruppate per foglio: «fg. 1: V1, V2 · fg. 3: V5». */
export function bomIds(ids: string[], sheetOf?: SheetOf): string {
  if (!sheetOf) return ids.join(", ");
  const by = new Map<number, string[]>();
  for (const id of ids) {
    const n = sheetOf(id) ?? 0;
    by.set(n, [...(by.get(n) ?? []), id]);
  }
  return [...by.entries()].sort((a, b) => a[0] - b[0])
    .map(([n, list]) => (n ? `fg. ${n}: ${list.join(", ")}` : list.join(", "))).join(" · ");
}

export const bomCells = (r: BomRow, sheetOf?: SheetOf): string[] =>
  [String(r.pos), bomIds(r.ids, sheetOf), r.description, r.data, r.code, String(r.qty)];

/** CSV con il punto e virgola (come lo apre Excel in italiano) e il BOM UTF-8 per gli accenti. */
export function bomCsv(rows: BomRow[], sheetOf?: SheetOf): string {
  const cell = (v: string) => (/[;"\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [BOM_HEADERS, ...rows.map((r) => bomCells(r, sheetOf))].map((r) => r.map(cell).join(";"));
  return "﻿" + lines.join("\r\n") + "\r\n";
}
