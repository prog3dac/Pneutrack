/**
 * Finestra del configuratore del trattamento dell'aria: a sinistra la famiglia e la variante, a destra l'anteprima
 * del simbolo (disegnato con i pezzi del file TRATTAMENTO ARIA), sotto i dati del componente e una prova con la
 * stessa formula della simulazione. La finestra non tocca lo schema: restituisce il componente a `onApply`.
 */
import {
  AIR_DRAINS, AIR_EXAMPLES, AIR_FAMILIES, AIR_KINDS, airConfigLoss, airConfigOf, airFamilyOf, applyAirConfig,
  commonParams, gainsRelief, tryAir, useExample, withUnit,
  type AirChoice, type AirConfig, type AirDrain, type AirFamily, type AirKind,
} from "../model/airConfig";
import { buildComponent, paramApplies, TYPES, type Component, type ComponentData, type ParamSpec } from "../model/components";
import { usesAirArt } from "./airArt";
import { optionHelp, paramHelp } from "./help";
import { drawnBox, geometry } from "./symbols";

export interface AirDialogOptions {
  comp: ComponentData;
  onApply(data: ComponentData): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
function row(label: string, control: HTMLElement, title = ""): HTMLLabelElement {
  const l = el("label", { class: "vc-row", ...(title ? { title } : {}) });
  l.append(el("span", {}, label), control);
  return l;
}
function select(name: string, choices: readonly (readonly [string, string])[], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = el("select", { name });
  for (const [v, t] of choices) s.append(el("option", { value: v }, t));
  s.value = value;
  s.addEventListener("change", () => on(s.value));
  return s;
}
const num = (v: number, digits = 2) => v.toLocaleString("it-IT", { maximumFractionDigits: digits });
const NLMIN = 60 * 1000, BAR = 1e5, C_UNIT = 1e-8;

function previewSvg(data: ComponentData, minW: number, minH: number, label = ""): string {
  const g = geometry(data), [x0, y0, x1, y1] = drawnBox(g), pad = 8;
  const w = Math.max(minW, x1 - x0 + 2 * pad), h = Math.max(minH, y1 - y0 + 2 * pad);
  return `<svg class="symbol" viewBox="${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}" ` +
    `${label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`}>${g.svg}</svg>`;
}

const DRAIN_LABEL: Record<AirDrain, string> = { none: "Senza scarico", manual: "Manuale", auto: "Automatico" };
/** Dati che entrano nel calcolo della simulazione; gli altri sono per la distinta e gli avvisi. */
const SIMULATED = new Set(["setpoint", "flow", "flow_drop", "conductance", "critical_ratio", "clogging", "purge"]);
const CHOICES: AirChoice[] = ["port_size", "dryer_kind", "lub_oil"];

/** Apre la finestra. Restituisce la funzione che la chiude. */
export function openAirDialog(opts: AirDialogOptions): () => void {
  const cfg: AirConfig = airConfigOf(opts.comp);
  /** dati già scritti per le varianti da cui si è passati, da ritrovare tornando indietro */
  const stash = new Map<AirKind, Record<string, string>>();
  const trial = { pressure: 6, flow: 500 };

  const overlay = el("div", { class: "overlay vc-overlay" });
  const dialog = el("div", { class: "dialog wide vc-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "ac-title" });
  overlay.append(dialog);
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });

  const header = el("header");
  const closeBtn = el("button", { class: "icon", "aria-label": "Chiudi" }, "✕");
  closeBtn.addEventListener("click", close);
  header.append(el("h2", { id: "ac-title" }, `Configura trattamento aria ${opts.comp.id}`), closeBtn);

  const variant = el("fieldset", { class: "vd-side" });
  const view = el("div", { class: "ac-view" });
  const preview = el("div", { class: "vc-preview ac-preview" });
  const msgs = el("ul", { class: "vc-msgs" });
  view.append(preview, msgs);
  const simulated = el("fieldset", { class: "vd-side ac-data" });
  const catalog = el("fieldset", { class: "vd-side ac-data" });
  const test = el("fieldset", { class: "vd-side ac-test" });
  const body = el("div", { class: "ac-body" });
  body.append(variant, view, simulated, test, catalog);
  const footer = el("div", { class: "vc-footer" });
  const cancel = el("button", {}, "Annulla");
  cancel.addEventListener("click", close);
  const apply = el("button", { class: "primary" }, "Applica");
  footer.append(el("span", { class: "vc-spacer" }), cancel, apply);
  dialog.append(header, body, footer);

  /** il componente con le scelte fatte finora */
  const result = (): ComponentData => applyAirConfig(opts.comp, cfg);

  /** Ridisegna tutto tenendo il fuoco sul campo da cui è partita la modifica. */
  function render() {
    const active = document.activeElement as HTMLElement | null;
    const key = active && dialog.contains(active) ? active.getAttribute("name") ?? active.getAttribute("data-family") : null;
    renderVariant();
    renderData();
    refresh();
    if (key) dialog.querySelector<HTMLElement>(`[name="${key}"], [data-family="${key}"]`)?.focus();
  }

  function setKind(kind: AirKind) {
    if (kind === cfg.kind) return;
    stash.set(cfg.kind, cfg.params);
    // pressione massima e taratura restano; portata e filtrazione sono della variante di prima
    cfg.params = { ...stash.get(kind), ...commonParams(cfg.params) };
    if (kind === "group" && airFamilyOf(cfg.kind) !== "group") Object.assign(cfg, { inlet: false, gauge: true, lubricator: true });
    // un gruppo nuovo parte dalla taratura della palette, che si vede e si può cambiare
    if (kind === "group") cfg.params.setpoint ??= TYPES.get("frl_unit")!.defaults.setpoint!;
    cfg.kind = kind;
    if (!AIR_DRAINS[kind].includes(cfg.drain)) cfg.drain = AIR_DRAINS[kind][0]!;
    render();
  }

  function renderVariant() {
    const fam = airFamilyOf(cfg.kind);
    const grid = el("div", { class: "cc-families ac-families" });
    for (const f of AIR_FAMILIES) {
      const kind: AirKind = AIR_KINDS[f.id][0]![0];
      const b = el("button", { type: "button", "data-family": f.id, "aria-pressed": String(f.id === fam) });
      const sample = applyAirConfig({ id: "X", type: "" },
        { label: "", kind, drain: AIR_DRAINS[kind][0]!, inlet: false, gauge: false, lubricator: false, choices: {}, params: {} });
      b.innerHTML = previewSvg(sample, 110, 80);
      b.append(el("span", {}, f.label));
      b.addEventListener("click", () => { if (airFamilyOf(cfg.kind) !== f.id) setKind(AIR_KINDS[f.id as AirFamily][0]![0]); });
      grid.append(b);
    }
    variant.replaceChildren(el("legend", {}, "Famiglia e variante"), grid);
    const kinds = AIR_KINDS[fam];
    if (kinds.length > 1) variant.append(row("Tipo", select("ac-kind", kinds, cfg.kind, (v) => setKind(v as AirKind))));
    const drains = AIR_DRAINS[cfg.kind];
    if (drains.length > 1 || drains[0] !== "none") {
      const lub = cfg.kind === "lubricator";
      const s = select("ac-drain", drains.map((d) => [d, lub && d === "none" ? "Senza drenaggio" : DRAIN_LABEL[d]]), cfg.drain,
        (v) => { cfg.drain = v as AirDrain; render(); });
      s.disabled = drains.length < 2;
      variant.append(row(lub ? "Drenaggio" : "Scarico della condensa", s));
    }
    if (cfg.kind === "group") {
      for (const [key, name, label] of [["inlet", "ac-inlet", "Valvola d'ingresso 3/2 manuale con arresto"],
        ["gauge", "ac-gauge", "Manometro"], ["lubricator", "ac-lubricator", "Lubrificatore"]] as const) {
        const i = el("input", { type: "checkbox", name });
        i.checked = cfg[key];
        i.addEventListener("change", () => { cfg[key] = i.checked; render(); });
        const l = el("label", { class: "vd-check" });
        l.append(i, ` ${label}`);
        variant.append(l);
      }
    }
  }

  function paramField(spec: ParamSpec): HTMLElement {
    const i = el("input", { name: `ac-${spec.name}`, autocomplete: "off", spellcheck: "false" });
    i.value = cfg.params[spec.name] ?? "";
    i.placeholder = spec.simDefault ? `predefinito ${spec.simDefault}` : spec.required ? "obbligatorio" : "non indicato";
    i.addEventListener("input", () => {
      const v = i.value.trim();
      if (v) cfg.params[spec.name] = withUnit(spec, v); else delete cfg.params[spec.name];
      refresh();
    });
    i.addEventListener("change", () => { i.value = cfg.params[spec.name] ?? ""; });
    return row(spec.label + (spec.required ? " *" : ""), i, paramHelp(result().type, spec));
  }

  function renderData() {
    const data = result(), def = TYPES.get(data.type)!;
    const a = el("div", { class: "ac-grid" }), b = el("div", { class: "ac-grid" });
    for (const spec of def.params) {
      if (paramApplies(data, spec.name)) (SIMULATED.has(spec.name) ? a : b).append(paramField(spec));
    }
    for (const name of CHOICES) {
      const o = def.options?.find((x) => x.name === name);
      if (!o || (name === "lub_oil" && cfg.kind === "group" && !cfg.lubricator)) continue;
      b.append(row(o.label, select(`ac-${name}`, o.choices, cfg.choices[name] ?? o.default, (v) => {
        cfg.choices[name] = v;
        // chi rigenera con l'aria ne perde di solito circa il 15 %: si propone, e resta da verificare a catalogo
        if (name === "dryer_kind") { if (v === "adsorption") cfg.params.purge ??= "15 %"; else delete cfg.params.purge; }
        render();
      }), optionHelp(data.type, o)));
    }
    simulated.replaceChildren(el("legend", {}, "Dati che entrano nel calcolo"), a);
    catalog.replaceChildren(el("legend", {}, "Dati per distinta e avvisi"), b);
    const examples = AIR_EXAMPLES[cfg.kind];
    if (examples) {
      const s = select("ac-example", [["", "Scegli per compilare i dati…"], ...examples.map((e, i): [string, string] =>
        [String(i), `${e.size}${e.grade ? `, ${e.grade.replace(".", ",")} µm` : ""}: ${num(e.flow)} Nl/min con ${num(e.drop)} bar di caduta`])], "",
        (v) => { if (v) { useExample(cfg, examples[Number(v)]!); render(); } });
      simulated.append(row("Portate d'esempio (Festo MS6N)", s,
        "Compila attacchi, grado di filtrazione, portata nominale e caduta della prova. Sostituisce la conduttanza, se c'è."));
    }
    renderTest();
  }

  const out = { pressure: el("span"), flow: el("span"), value: el("output"), notes: el("div") };
  function renderTest() {
    const slider = (name: "pressure" | "flow", label: string, min: number, max: number, step: number) => {
      const i = el("input", { type: "range", name: `ac-test-${name}`, min: String(min), max: String(max), step: String(step) });
      i.value = String(trial[name]);
      i.addEventListener("input", () => { trial[name] = Number(i.value); refresh(); });
      const l = el("label", { class: "vc-row" }), t = el("span", {}, `${label}: `);
      t.append(out[name]);
      l.append(t, i);
      return l;
    };
    test.replaceChildren(el("legend", {}, "Prova con questi dati"), slider("pressure", "Pressione in ingresso", 1, 16, 0.5),
      slider("flow", "Portata richiesta", 50, 8000, 50), out.value, out.notes);
  }

  function runTrial(c: Component): [string, string][] {
    const t = tryAir(c, trial.pressure * BAR, trial.flow / NLMIN);
    const notes: string[] = [], warn: [string, string][] = [];
    const P = c.params;
    if (t.drop === null) {
      out.value.textContent = "Portata non raggiungibile";
      notes.push(`A ${num(trial.pressure)} bar passano al massimo ${num(t.max * NLMIN, 0)} Nl/min.`);
    } else if (cfg.kind === "group") {
      out.value.textContent = `Uscita a ${num(Math.max(0, t.out!) / BAR)} bar`;
      if (t.out! < P.setpoint!.si - 500) notes.push("Il riduttore è tutto aperto e non arriva alla pressione regolata.");
      else notes.push("Vicino alla taratura l'uscita reale scende fino a 0,1 bar in più, perché il riduttore si chiude gradualmente.");
    } else out.value.textContent = `Caduta di ${num(t.drop / BAR, t.drop < 1e4 ? 3 : 2)} bar`;
    notes.push(`Conduttanza C: ${num(t.C / C_UNIT)} dm³/(s·bar)${t.C < t.clean * 0.9999 ? `, da pulito ${num(t.clean / C_UNIT)}` : ""}.`);
    if (t.purge > 0) notes.push(`Aria di rigenerazione persa: ${num(t.purge * NLMIN, 0)} Nl/min, sempre.`);
    if (P.temp_in && P.temp_out) {
      // aria a 20 °C e 1 bar: 1,185 kg/m³, 1005 J/(kg·K)
      const w = 1.185 * (trial.flow / NLMIN) * 1005 * Math.abs(P.temp_in.si - P.temp_out.si);
      notes.push(`Potenza termica da scambiare: circa ${num(w, 0)} W, senza contare l'umidità.`);
    }
    out.notes.replaceChildren(...notes.map((n) => el("p", { class: "help" }, n)));
    const p = trial.pressure * BAR;
    if (P.max_pressure && p > P.max_pressure.si) warn.push(["warn", "Nella prova la pressione in ingresso supera la massima del componente."]);
    if (P.drain_min_pressure && p < P.drain_min_pressure.si) warn.push(["warn", "Nella prova la pressione è sotto la minima dello scarico automatico."]);
    if (P.lub_min_flow && trial.flow / NLMIN < P.lub_min_flow.si) warn.push(["warn", "Nella prova la portata è sotto la minima: il lubrificatore non nebulizza olio."]);
    if (P.setpoint && ((P.setpoint_min && P.setpoint.si < P.setpoint_min.si) || (P.setpoint_max && P.setpoint.si > P.setpoint_max.si))) {
      warn.push(["warn", "La pressione regolata è fuori dal campo di regolazione."]);
    }
    return warn;
  }

  function refresh() {
    const data = result();
    const notes: [string, string][] = [];
    out.pressure.textContent = `${num(trial.pressure)} bar`;
    out.flow.textContent = `${num(trial.flow)} Nl/min`;
    const loss = airConfigLoss(opts.comp);
    if (loss) notes.push(["warn", loss]);
    if (opts.comp.symbol) notes.push(["", "Il componente ha un disegno personalizzato: nello schema resta quello."]);
    else if (!usesAirArt(opts.comp)) notes.push(["warn", "Con il simbolo del file gli attacchi si spostano: dopo Applica controlla i tubi collegati."]);
    if (cfg.kind === "group") {
      if (gainsRelief(opts.comp)) notes.push(["warn", "Il riduttore del file ha lo scarico: con Applica l'eccesso di pressione a valle esce in atmosfera."]);
      if (cfg.inlet) notes.push(["", "Nel simbolo la valvola d'ingresso è chiusa; in simulazione parte aperta."]);
    }
    if (cfg.kind === "cool" || cfg.kind === "heat") notes.push(["", "In simulazione la temperatura non cambia: conta solo la caduta di pressione."]);
    if (cfg.kind === "absorbing") notes.push(["", "Va montato dopo un filtro da 0,01 µm, con aria non lubrificata."]);
    if (cfg.kind === "dryer" && cfg.params.purge) notes.push(["", "L'aria di rigenerazione proposta (15 %) è un valore tipico: verificala sul catalogo."]);
    if (cfg.kind === "oil" && !cfg.params.flow) notes.push(["", "Senza portata nominale si usa la conduttanza predefinita: un filtro fine di solito ne ha una sua."]);
    try {
      const c = buildComponent({ ...data, id: data.id || "X" });
      notes.push(...runTrial(c));
    } catch (e) {
      out.value.textContent = "Dati da correggere";
      out.notes.replaceChildren();
      notes.push(["error", (e as Error).message.replace(/^[^:]+: /, "")]);
    }
    preview.innerHTML = previewSvg(data, 260, 130, "Anteprima del simbolo");
    msgs.replaceChildren(...notes.map(([cls, t]) => el("li", cls ? { class: cls } : {}, t)));
  }

  apply.addEventListener("click", () => { const data = result(); close(); opts.onApply(data); });

  document.body.append(overlay);
  render();
  variant.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  return close;
}
