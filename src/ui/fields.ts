/** Campi e pulsanti delle finestre dei dati. */
import { MAIN_UNIT, type Dimension, fmtG } from "../model/units";
import { STANDARD_BORES, STANDARD_RODS, STANDARD_STROKES } from "../model/cylinders";
import { buildComponent, typeList, type ComponentData } from "../model/components";
import { paletteItems } from "./palette";

/** cilindri senza le misure ISO 15552 di alesaggio e stelo */
export const NO_ISO_SIZES = new Set(["rodless_cylinder", "bellows_cylinder", "diaphragm_cylinder"]);
/** unità aggiunta quando si scrive solo un numero */
export const PREF_UNIT = MAIN_UNIT;
export const EXAMPLE_VALUE: Partial<Record<Dimension, string>> = {
  pressure: "6 bar", length: "32 mm", flow: "500 Nl/min", angle: "90 deg", force: "10 N",
  mass: "1 kg", conductance: "1 dm3/(s·bar)", dimensionless: "0.35",
};
/** Campo con etichetta; `help` è la descrizione mostrata al passaggio del mouse. */
export function field(label: string, input: HTMLElement, help = "") {
  const wrap = document.createElement("label");
  wrap.className = "field";
  const span = document.createElement("span");
  span.textContent = label;
  if (help) {
    wrap.title = help;
    wrap.classList.add("has-help");
    const i = document.createElement("i");
    i.className = "help-mark"; i.textContent = "?"; i.setAttribute("aria-hidden", "true");
    span.append(" ", i);
    input.setAttribute("aria-description", help);
  }
  wrap.append(span, input);
  return wrap;
}
export function heading(panel: HTMLElement, text: string, level: "h2" | "h3" | "h4" = "h3") {
  const h = document.createElement(level);
  h.textContent = text;
  panel.append(h);
  return h;
}
export function button(text: string, onClick: () => void, key = "", act = "", cls = "") {
  const b = document.createElement("button");
  b.textContent = text;
  if (key) b.title = key;
  if (act) b.dataset.blockAct = act;
  if (cls) b.className = cls;
  b.addEventListener("click", onClick);
  return b;
}
/** Pulsanti a scelta singola (segmentati). */
export function segmented<T>(options: [T, string, string?][], current: T, onPick: (v: T) => void, name = "") {
  const box = document.createElement("div");
  box.className = "seg";
  box.setAttribute("role", "group");
  if (name) box.dataset.name = name;
  for (const [value, text, tip] of options) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    if (tip) b.title = tip;
    b.setAttribute("aria-pressed", String(value === current));
    b.addEventListener("click", () => onPick(value));
    box.append(b);
  }
  return box;
}
/** Campo con etichetta che non è un <label> (per gruppi di pulsanti). */
export function fieldBox(label: string, content: HTMLElement, help = "") {
  const wrap = document.createElement("div");
  wrap.className = "field";
  const span = document.createElement("span");
  span.textContent = label;
  if (help) wrap.title = help;
  wrap.append(span, content);
  return wrap;
}
export const fmtMm = (v: number) => String(v).replace(".", ",");
/** Suggerimenti per i campi di alesaggio, stelo e corsa (si può sempre scrivere un altro valore). */
export const STANDARD_LISTS: Record<string, number[]> = { bore: STANDARD_BORES, rod: STANDARD_RODS, stroke: STANDARD_STROKES };
export function standardList(name: string): string | null {
  const values = STANDARD_LISTS[name];
  if (!values) return null;
  const id = `std-${name}`;
  if (!document.getElementById(id)) {
    const dl = document.createElement("datalist");
    dl.id = id;
    for (const v of values) {
      const o = document.createElement("option");
      o.value = `${v} mm`;
      dl.append(o);
    }
    document.body.append(dl);
  }
  return id;
}
/** Un'apertura scritta nel file come frazione (0.3) si mostra in percentuale (30 %). */
export function percentText(raw: string | undefined): string {
  if (raw == null || raw === "") return "";
  const t = raw.trim();
  return /^[-+]?[\d.,]+$/.test(t) ? `${fmtG(parseFloat(t.replace(",", ".")) * 100)} %` : raw;
}
/** Dati di un componente: sigla, descrizione, opzioni, configuratori, parametri, porte e valori teorici. */
/** `more` riceve i parametri da catalogo e di simulazione (nella finestra è la colonna di destra). */
/**
 * Voci della palette che un simbolo personalizzato può imitare: componenti pneumatici con esattamente le porte
 * del disegno (stessi numeri). Il simbolo prende la simulazione del componente scelto («si comporta come»).
 */
export function behaviourChoices(comp: ComponentData) {
  const drawn = (comp.symbol?.items ?? []).filter((i): i is { t: "port"; name: string } =>
    !!i && typeof i === "object" && (i as { t?: unknown }).t === "port").map((p) => String(p.name)).sort().join();
  return paletteItems(typeList()).filter((it) => {
    if (it.type.domain === "electric" || it.type.type === "custom_symbol") return false;
    try { return buildComponent({ ...it.data, id: "X" }).ports.map((p) => p.name).sort().join() === drawn; } catch { return false; }
  });
}
