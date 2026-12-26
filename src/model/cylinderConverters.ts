/**
 * Convertitori che leggono un cilindro (posizione, velocità, forza) nella scheda «Sensori e finecorsa»: a differenza
 * di un finecorsa non intervengono a una quota, misurano sempre. Il dato resta nel convertitore (`cylinder` e i suoi
 * parametri): la scheda lo legge e lo riscrive, quindi il formato del file non cambia.
 */
import { buildComponent, type ComponentData } from "./components";
import { converterSetting, isConverterInput, QUANTITIES, readsCylinder, type ConverterInput, type ConverterOutput, type ConverterSetting } from "./converter";
import { fmtMm } from "./cams";

export interface ConverterLink {
  id: string;
  input: ConverterInput;
  output: ConverterOutput;
  /** testo per il menu: "B1 · posizione, uscita a scambio" */
  label: string;
  cylinder?: string;
  /** i due dati dell'uscita (soglia e isteresi, o inizio e fondo scala) come scritti; vuoto = predefinito */
  settings: { name: ConverterSetting; label: string; text: string; placeholder: string }[];
  unit: string;
  /** quota della soglia [m], per un convertitore di posizione con l'uscita a scambio */
  at?: number;
  /** dati da correggere, se il convertitore non è valido */
  error?: string;
}

const OUTPUTS: Record<ConverterOutput, string> = { switch: "a scambio", analog: "analogica", digital: "digitale" };
const INPUTS: Partial<Record<ConverterInput, string>> = { G: "posizione", S: "velocità", W: "forza" };
const LABELS: Record<ConverterSetting, string> = { threshold: "Soglia", hysteresis: "Isteresi", scale_min: "Inizio scala", scale_max: "Fondo scala" };
export const inputName = (i: ConverterInput): string => INPUTS[i] ?? QUANTITIES[i].label.toLowerCase();
export const outputName = (o: ConverterOutput): string => OUTPUTS[o];

/** Convertitori dello schema che si leggono da un cilindro, nell'ordine dei componenti. */
export function converterLinks(components: ComponentData[]): ConverterLink[] {
  const out: ConverterLink[] = [];
  for (const c of components) {
    if (c.type !== "converter" || !isConverterInput(c.converter_input) || !readsCylinder(c.converter_input)) continue;
    const input = c.converter_input, output = (c.converter_output ?? "analog") as ConverterOutput, q = QUANTITIES[input];
    const names: ConverterSetting[] = output === "switch" ? ["threshold", "hysteresis"] : ["scale_min", "scale_max"];
    const link: ConverterLink = {
      id: c.id, input, output, unit: q.unit, cylinder: c.cylinder || undefined,
      label: `${c.id} · ${inputName(input)}, uscita ${OUTPUTS[output] ?? output}${c.label ? ` (${c.label})` : ""}`,
      settings: names.map((name) => ({ name, label: LABELS[name], text: c.params?.[name] ?? "", placeholder: q[name] })),
    };
    try {
      const built = buildComponent(c);
      if (input === "G" && output === "switch") link.at = converterSetting(built, "threshold");
    } catch (e) { link.error = (e as Error).message.replace(new RegExp(`^${c.id}(\\.\\w+)?: `), ""); }
    out.push(link);
  }
  return out;
}

/** Avviso su un convertitore di posizione che non copre la corsa [m], o `null`. */
export function converterWarning(l: ConverterLink, comp: ComponentData, stroke: number | undefined): string | null {
  if (l.error || !stroke || l.input !== "G") return null;
  if (l.output === "switch") return l.at! > stroke * (1 + 1e-9) ? `la soglia ${fmtMm(l.at!)} è oltre la corsa (${fmtMm(stroke)}): l'uscita non cambia` : null;
  const hi = converterSetting(buildComponent(comp), "scale_max");
  return hi < stroke * (1 - 1e-9) ? `il fondo scala ${fmtMm(hi)} è minore della corsa (${fmtMm(stroke)}): oltre, il segnale resta fermo` : null;
}

/** Collega il convertitore al cilindro, o lo scollega con `null`. */
export function linkConverter(c: ComponentData, cylinder: string | null): void {
  if (cylinder) c.cylinder = cylinder; else delete c.cylinder;
}

/** Scrive un dato dell'uscita: un numero da solo prende l'unità della grandezza, vuoto torna al predefinito. */
export function setConverterSetting(c: ComponentData, name: ConverterSetting, text: string): void {
  const t = text.trim(), unit = QUANTITIES[(c.converter_input ?? "P") as ConverterInput].unit;
  c.params ??= {};
  if (t) c.params[name] = /^[-+]?[\d.,]+$/.test(t) ? `${t} ${unit}` : t; else delete c.params[name];
}
