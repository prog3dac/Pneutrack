/**
 * Finestra del configuratore di misura, segnalazione e convertitori: famiglia e variante, anteprima del simbolo del
 * file TRATTAMENTO ARIA, dati e una prova con gli stessi conti della simulazione. Non tocca lo schema: restituisce il
 * componente a `onApply`.
 */
import { tryAir, withUnit } from "../model/airConfig";
import { buildComponent, optionApplies, paramApplies, paramDefault, TYPES, type Component, type ComponentData, type ParamSpec } from "../model/components";
import {
  converterSetting, inputText, QUANTITIES, readsCylinder, signalText, stepText, switchOutput, type ConverterInput, type ConverterOutput,
} from "../model/converter";
import {
  applyMeasureConfig, MEASURE_CHOICES, MEASURE_FAMILIES, MEASURE_KINDS, measureConfigOf, measureFamilyOf, withoutSettings,
  type MeasureConfig, type MeasureKind,
} from "../model/measureConfig";
import { Quantity } from "../model/units";
import { usesAirArt } from "./airArt";
import { checkbox, configWindow, el, num, previewSvg, row, select } from "./dialogKit";
import { optionHelp, paramHelp } from "./help";

export interface MeasureDialogOptions {
  comp: ComponentData;
  /** cilindri dello schema: sigla e testo del menu */
  cylinders: [string, string][];
  onApply(data: ComponentData): void;
}

const BAR = 1e5, NLMIN = 60000;
/** Dati che entrano nel calcolo della simulazione; gli altri sono per la distinta e gli avvisi. */
const SIMULATED = new Set<string>(["threshold", "hysteresis", "scale_min", "scale_max", "setpoint", "conductance", "critical_ratio",
  "switch_logic", "analog_signal", "resolution", "display_unit"]);
/** Cursore della prova: minimo, massimo e passo nell'unità della grandezza. */
const RANGES: Record<ConverterInput, [number, number, number]> = {
  P: [-1, 16, 0.1], F: [0, 2000, 10], T: [20, 20, 1], G: [0, 500, 1], S: [0, 1000, 10], W: [-1000, 3000, 10], L: [0, 100, 1],
};

/** Pressione nell'unità dell'indicatore digitale. */
export function displayText(bar: number, unit = "bar"): string {
  const k = unit === "MPa" ? 0.1 : unit === "kPa" ? 100 : 1;
  return `${(bar * k).toFixed(unit === "MPa" ? 3 : unit === "kPa" ? 0 : 2).replace(".", ",").replace(/^-/, "−")} ${unit}`;
}

/** Apre la finestra. Restituisce la funzione che la chiude. */
export function openMeasureDialog(opts: MeasureDialogOptions): () => void {
  const cfg: MeasureConfig = measureConfigOf(opts.comp);
  /** dati già scritti per le varianti e le grandezze da cui si è passati */
  const stash = new Map<string, Record<string, string>>();
  const key = () => (cfg.kind === "converter" ? `converter ${cfg.input}` : cfg.kind);
  let value = 0, on = false;

  const win = configWindow("mc-title", `Configura strumento ${opts.comp.id}`, () => opts.onApply(result()));
  const { variant, preview, simulated, catalog, test } = win;
  const result = (): ComponentData => applyMeasureConfig(opts.comp, cfg);
  const render = () => win.keepFocus(() => { renderVariant(); renderData(); renderTest(); refresh(); });

  /** Cambia variante o grandezza: i dati comuni restano, quelli dell'altra misura si ritrovano tornando indietro. */
  function change(set: () => void) {
    const from = key(), before = cfg.params;
    set();
    if (key() !== from) {
      stash.set(from, before);
      const { max_pressure, supply_voltage, accuracy } = before;
      const same = Object.fromEntries(Object.entries({ max_pressure, supply_voltage, accuracy }).filter(([, v]) => v)) as Record<string, string>;
      const spec = TYPES.get(applyMeasureConfig({ id: "X", type: "" }, cfg).type)!;
      // un pressostato nuovo parte dalla taratura della palette, che si vede e si può cambiare
      const start: Record<string, string> = cfg.kind === "switch" ? { setpoint: spec.defaults.setpoint! } : {};
      cfg.params = { ...start, ...withoutSettings(same), ...stash.get(key()) };
      value = start0();
      on = false;
    }
    render();
  }
  const quantity = (): ConverterInput => (cfg.kind === "converter" ? cfg.input : cfg.kind === "meter" ? "F" : cfg.kind === "thermometer" ? "T" : "P");
  /** valore da cui parte il cursore della prova */
  const start0 = (): number => ({ P: 3, F: 500, T: 20, G: 50, S: 100, W: 200, L: 50 })[quantity()];
  value = start0();

  function renderVariant() {
    const fam = measureFamilyOf(cfg.kind);
    const grid = el("div", { class: "cc-families ac-families" });
    for (const f of MEASURE_FAMILIES) {
      const kind: MeasureKind = MEASURE_KINDS[f.id][0]![0];
      const b = el("button", { type: "button", "data-family": f.id, "aria-pressed": String(f.id === fam) });
      b.innerHTML = previewSvg(applyMeasureConfig({ id: "X", type: "" },
        { label: "", kind, input: "P", output: "analog", electronics: false, cylinder: "", choices: {}, params: {} }), 110, 80);
      b.append(el("span", {}, f.label));
      b.addEventListener("click", () => { if (measureFamilyOf(cfg.kind) !== f.id) change(() => { cfg.kind = kind; }); });
      grid.append(b);
    }
    variant.replaceChildren(el("legend", {}, "Famiglia e variante"), grid);
    const kinds = MEASURE_KINDS[fam];
    if (kinds.length > 1) variant.append(row("Tipo", select("mc-kind", kinds, cfg.kind, (v) => change(() => { cfg.kind = v as MeasureKind; }))));
    if (cfg.kind !== "converter") return;
    const def = TYPES.get("converter")!, choices = (n: string) => def.options!.find((o) => o.name === n)!.choices;
    variant.append(
      row("Grandezza in ingresso", select("mc-input", choices("converter_input"), cfg.input, (v) => change(() => { cfg.input = v as ConverterInput; }))),
      row("Uscita", select("mc-output", choices("converter_output"), cfg.output, (v) => change(() => { cfg.output = v as ConverterOutput; }))),
      checkbox("mc-electronics", "Elettronica integrata", cfg.electronics, (v) => { cfg.electronics = v; render(); }));
  }

  function paramField(spec: ParamSpec, data: ComponentData): HTMLElement {
    const i = el("input", { name: `mc-${spec.name}`, autocomplete: "off", spellcheck: "false" });
    i.value = cfg.params[spec.name] ?? "";
    const def = paramDefault(spec, data);
    i.placeholder = def ? `predefinito ${def}` : spec.required ? "obbligatorio" : "non indicato";
    i.addEventListener("input", () => {
      const v = i.value.trim();
      if (v) cfg.params[spec.name] = withUnit(spec, v, data); else delete cfg.params[spec.name];
      refresh();
    });
    i.addEventListener("change", () => { i.value = cfg.params[spec.name] ?? ""; });
    return row(spec.label + (spec.required ? " *" : ""), i, paramHelp(data.type, spec));
  }

  function renderData() {
    const data = result(), def = TYPES.get(data.type)!;
    const a = el("div", { class: "ac-grid" }), b = el("div", { class: "ac-grid" });
    if (cfg.kind === "converter" && readsCylinder(cfg.input)) {
      const list: [string, string][] = [["", "nessuno"], ...opts.cylinders];
      if (cfg.cylinder && !list.some(([v]) => v === cfg.cylinder)) list.push([cfg.cylinder, `${cfg.cylinder} (non c'è nello schema)`]);
      a.append(row("Cilindro collegato", select("mc-cylinder", list, cfg.cylinder, (v) => { cfg.cylinder = v; render(); })));
    }
    for (const spec of def.params) if (paramApplies(data, spec.name)) (SIMULATED.has(spec.name) ? a : b).append(paramField(spec, data));
    for (const name of MEASURE_CHOICES) {
      const o = def.options?.find((x) => x.name === name);
      if (!o || !optionApplies(data, name)) continue;
      (SIMULATED.has(name) ? a : b).append(row(o.label, select(`mc-${name}`, o.choices, cfg.choices[name] ?? o.default,
        (v) => { cfg.choices[name] = v; render(); }), optionHelp(data.type, o)));
    }
    simulated.hidden = !a.childElementCount;
    catalog.hidden = !b.childElementCount;
    simulated.replaceChildren(el("legend", {}, "Dati che entrano nel calcolo"), a);
    catalog.replaceChildren(el("legend", {}, "Dati per distinta e avvisi"), b);
  }

  const shown = el("span"), output = el("output"), hints = el("div");
  function renderTest() {
    const q = quantity(), info = QUANTITIES[q], [min, max, step] = RANGES[q];
    // il cursore copre anche la scala o la soglia scritte, se sono oltre
    let top = max;
    try {
      const c = buildComponent({ ...result(), id: "X" });
      const set = cfg.kind === "converter" ? converterSetting(c, cfg.output === "switch" ? "threshold" : "scale_max") : 0;
      top = Math.max(max, 1.2 * new Quantity(set, info.dimension, info.unit).to(info.unit));
    } catch { /* dati da correggere: resta il campo normale */ }
    const i = el("input", { type: "range", name: "mc-test", min: String(min), max: String(top), step: String(step) });
    i.value = String(value);
    i.disabled = min === max;
    i.addEventListener("input", () => { value = Number(i.value); refresh(); });
    const l = el("label", { class: "vc-row" }), t = el("span", {}, `${cfg.kind === "differential" ? "Differenza di pressione" : info.label}: `);
    t.append(shown);
    l.append(t, i);
    test.replaceChildren(el("legend", {}, "Prova con questi dati"), l, output, hints);
  }

  function runTrial(c: Component): [string, string][] {
    const q = quantity(), info = QUANTITIES[q];
    const si = Quantity.of(value, info.unit).si, notes: string[] = [], warn: [string, string][] = [];
    shown.textContent = `${num(value, info.digits)} ${info.unit}`;
    const P = c.params;
    switch (cfg.kind) {
      case "converter":
        if (cfg.output === "switch") {
          on = switchOutput(c, si, on);
          output.textContent = on ? "Uscita attiva" : "Uscita non attiva";
          const s = converterSetting(c, "threshold"), h = converterSetting(c, "hysteresis");
          notes.push(`Commuta a ${inputText(q, s)} e torna indietro sotto ${inputText(q, s - h)}.`);
        } else {
          output.textContent = signalText(c, si);
          if (cfg.output === "digital") notes.push(`Un passo vale ${stepText(c)}.`);
          if (si < converterSetting(c, "scale_min") || si > converterSetting(c, "scale_max")) notes.push("Il valore è fuori scala: l'uscita si ferma al limite.");
        }
        break;
      case "switch": {
        const s = P.setpoint!.si, h = P.hysteresis?.si ?? 0.5 * BAR;
        on = on ? si >= Math.max(0, s - h) : si >= s;
        output.textContent = on ? "Contatti commutati" : "Contatti a riposo";
        break;
      }
      case "gauge":
        output.textContent = `Segna ${displayText(value)}`;
        if (P.range_max && si > P.range_max.si) warn.push(["warn", "Nella prova la pressione supera il fondo scala del manometro."]);
        else if (P.range_max && si > 0.75 * P.range_max.si) notes.push("Per un uso continuo conviene restare sotto tre quarti del fondo scala.");
        break;
      case "differential":
        output.textContent = `Δp ${displayText(value)}`;
        if (P.threshold) notes.push(si >= P.threshold.si ? "Oltre la soglia: cartuccia da cambiare." : "Sotto la soglia: filtro ancora buono.");
        break;
      case "thermometer": output.textContent = "20 °C"; break;
      case "meter": output.textContent = `${num(value, 0)} Nl/min`; break;
      case "flow_indicator": output.textContent = "Non misura"; break;
      case "digital": output.textContent = displayText(value, c.display_unit); break;
      default: {
        const lit = si >= (P.threshold?.si ?? BAR);
        output.textContent = cfg.kind === "optical" ? (lit ? "Acceso" : "Spento") : lit ? "Suona" : "Silenzioso";
      }
    }
    if (cfg.kind === "meter" || (cfg.kind === "converter" && q === "F")) {
      const t = tryAir(c, 6 * BAR, value / NLMIN);
      notes.push(t.drop === null ? `A 6 bar passano al massimo ${num(t.max * NLMIN, 0)} Nl/min.` : `A 6 bar la sua caduta di pressione è ${num(t.drop / BAR, 3)} bar.`);
    }
    if (q === "P" && cfg.kind !== "differential" && P.max_pressure && si > P.max_pressure.si) {
      warn.push(["warn", "Nella prova la pressione supera la massima del componente."]);
    }
    hints.replaceChildren(...notes.map((n) => el("p", { class: "help" }, n)));
    return warn;
  }

  function refresh() {
    const data = result(), notes: [string, string][] = [];
    if (opts.comp.symbol) notes.push(["", "Il componente ha un disegno personalizzato: nello schema resta quello."]);
    else if (!usesAirArt(opts.comp)) notes.push(["warn", "Con il simbolo del file gli attacchi si spostano: dopo Applica controlla i tubi collegati."]);
    if (cfg.kind === "flow_indicator") notes.push(["warn", "Con un solo attacco l'aria non lo attraversa: in simulazione è solo un disegno."]);
    if (quantity() === "T") notes.push(["warn", "In simulazione la temperatura è sempre 20 °C: il valore non cambia."]);
    if (cfg.kind === "converter") {
      if (cfg.input === "L") notes.push(["warn", "In simulazione non ci sono liquidi: il convertitore di livello è solo grafica."]);
      if (readsCylinder(cfg.input) && !cfg.cylinder) notes.push(["warn", "Scegli il cilindro da leggere: senza, l'uscita non cambia."]);
      if (cfg.input === "W") notes.push(["", "Legge la forza delle pressioni nelle camere del cilindro, senza attriti né molla."]);
      if (cfg.output === "switch") notes.push(["", "I contatti si collegano scegliendo questa sigla nel dato «Azionato da»."]);
      else notes.push(["", "L'uscita mostra il segnale ma non comanda il circuito elettrico, che è solo logico."]);
    }
    try {
      notes.push(...runTrial(buildComponent({ ...data, id: data.id || "X" })));
    } catch (e) {
      output.textContent = "Dati da correggere";
      hints.replaceChildren();
      notes.push(["error", (e as Error).message.replace(/^[^:]+: /, "")]);
    }
    preview.innerHTML = previewSvg(data, 180, 110, "Anteprima del simbolo");
    win.showMessages(notes);
  }

  render();
  win.open();
  return win.close;
}
