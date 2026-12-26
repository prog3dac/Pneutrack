/**
 * Finestra del configuratore di cilindri e attuatori, organizzata come quella delle valvole: ai lati il fondello e
 * la testata (ammortizzo, molla, stelo passante, corsa regolabile), al centro la famiglia, il funzionamento e il
 * pistone magnetico, sotto l'anteprima del simbolo, disegnato con i pezzi del file CILINDRI (cylinderArt). Misure,
 * carichi, profilo di forza, sensori e finecorsa stanno nei dati del componente. La finestra non tocca lo schema:
 * restituisce il componente configurato a `onApply`.
 */
import { buildComponent, TYPES, type ComponentData, type CushionEnd } from "../model/components";
import {
  applyCylinderConfig, CYLINDER_FAMILIES, cylinderConfigOf, FAMILY_KINDS, familyOf, hasCushions, isSingleKind,
  type CylinderConfig, type CylinderKind,
} from "../model/cylinderConfig";
import { drawnBox, geometry } from "./symbols";

export interface CylinderDialogOptions {
  comp: ComponentData;
  onApply(data: ComponentData): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
function row(label: string, control: HTMLElement): HTMLLabelElement {
  const l = el("label", { class: "vc-row" });
  l.append(el("span", {}, label), control);
  return l;
}
function select(name: string, choices: readonly (readonly [string, string])[], value: string): HTMLSelectElement {
  const s = el("select", { name });
  for (const [v, t] of choices) s.append(el("option", { value: v }, t));
  s.value = value;
  return s;
}
const CUSHIONS: [CushionEnd, string][] = [["none", "Nessuno"], ["fixed", "Non regolabile"], ["adjustable", "Regolabile"]];

/** Anteprima di un attuatore, centrata sul disegno. */
function previewSvg(data: ComponentData, minW: number, minH: number, label = ""): string {
  const g = geometry(data), [x0, y0, x1, y1] = drawnBox(g), pad = 8;
  const w = Math.max(minW, x1 - x0 + 2 * pad), h = Math.max(minH, y1 - y0 + 2 * pad);
  return `<svg class="symbol" viewBox="${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}" ` +
    `${label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`}>${g.svg}</svg>`;
}

/** Apre la finestra. Restituisce la funzione che la chiude. */
export function openCylinderDialog(opts: CylinderDialogOptions): () => void {
  const cfg: CylinderConfig = cylinderConfigOf(opts.comp);
  const overlay = el("div", { class: "overlay vc-overlay" });
  const dialog = el("div", { class: "dialog wide vc-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "cc-title" });
  overlay.append(dialog);
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });

  const isCyl = opts.comp.type.endsWith("_cylinder");
  const header = el("header");
  const closeBtn = el("button", { class: "icon", "aria-label": "Chiudi" }, "✕");
  closeBtn.addEventListener("click", close);
  header.append(el("h2", { id: "cc-title" }, `Configura ${isCyl ? "cilindro" : "attuatore"} ${opts.comp.id}`), closeBtn);
  const body = el("div", { class: "vd-body cc-body" });
  const footer = el("div", { class: "vc-footer" });
  dialog.append(header, body, footer);
  const left = el("fieldset", { class: "vd-side vd-side-14" });
  const mid = el("fieldset", { class: "vd-side vd-mid cc-mid" });
  const right = el("fieldset", { class: "vd-side vd-side-12" });
  const bottom = el("div", { class: "vd-bottom" });
  const info = el("div", { class: "vd-info" });
  const msgs = el("ul", { class: "vc-msgs" });
  const box = el("div", { class: "vd-previewbox" });
  const preview = el("div", { class: "vc-preview vd-preview" });
  info.append(msgs, el("p", { class: "help" }, "Misure, carico, profilo di forza, sensori e finecorsa sono nei dati del componente."));
  box.append(preview);
  bottom.append(info, box);
  body.append(left, mid, right, bottom);

  const cancel = el("button", {}, "Annulla");
  cancel.addEventListener("click", close);
  const apply = el("button", { class: "primary" }, "Applica");
  footer.append(el("span", { class: "vc-spacer" }), cancel, apply);

  function check(name: string, label: string, checked: boolean, off: string, set: (v: boolean) => void): HTMLLabelElement {
    const i = el("input", { type: "checkbox", name }) as HTMLInputElement;
    i.checked = checked && !off;
    i.disabled = !!off;
    i.addEventListener("change", () => { set(i.checked); render(); });
    const l = el("label", { class: `vd-check${off ? " off" : ""}` });
    if (off) l.title = off;
    l.append(i, ` ${label}`);
    return l;
  }
  function cushion(name: string, key: "cap" | "rod"): HTMLLabelElement {
    const on = hasCushions(cfg.kind);
    const s = select(name, CUSHIONS, on ? cfg[key] : "none");
    s.disabled = !on;
    s.addEventListener("change", () => { cfg[key] = s.value as CushionEnd; render(); });
    const l = row("Ammortizzo", s);
    if (!on) l.title = "Gli ammortizzi ci sono solo nei cilindri a doppio effetto";
    return l;
  }

  function renderSides() {
    const rod = familyOf(cfg.kind) === "rod", single = isSingleKind(cfg.kind);
    const onlyDouble = rod && !single ? "" : "Solo per i cilindri con stelo a doppio effetto";
    left.replaceChildren(el("legend", {}, "Lato posteriore (fondello)"), cushion("cc-cap", "cap"),
      check("cc-spring-rear", "Avanzamento a molla", cfg.spring, cfg.kind === "single_pull" ? "" : "Solo per il semplice effetto in trazione", (v) => { cfg.spring = v; }),
      check("cc-through", "Stelo passante", cfg.kind === "double_rod", onlyDouble, (v) => { cfg.kind = v ? "double_rod" : "double"; }),
      check("cc-adjust", "Corsa regolabile", cfg.strokeAdjust,
        onlyDouble || (cfg.kind === "double_rod" ? "Lo stelo passante occupa lo stesso lato della regolazione" : ""), (v) => { cfg.strokeAdjust = v; }));
    right.replaceChildren(el("legend", {}, "Lato anteriore (testata)"), cushion("cc-rod", "rod"),
      check("cc-spring-front", "Ritorno a molla", cfg.spring, cfg.kind === "single_push" ? "" : "Solo per il semplice effetto in spinta", (v) => { cfg.spring = v; }));
  }

  function renderMid() {
    const fam = familyOf(cfg.kind);
    const grid = el("div", { class: "cc-families" });
    for (const f of CYLINDER_FAMILIES) {
      const b = el("button", { type: "button", "data-family": f.id, "aria-pressed": String(f.id === fam) });
      b.innerHTML = previewSvg(applyCylinderConfig({ id: "X", type: "" },
        { ...cfg, kind: f.first, cap: "none", rod: "none", strokeAdjust: false, coupling: "slide", grip: "external", magnet: false, look: "file" }), 150, 90);
      b.append(el("span", {}, f.label));
      b.addEventListener("click", () => {
        if (familyOf(cfg.kind) !== f.id) cfg.kind = f.first;
        render();
        mid.querySelector<HTMLElement>(`[data-family="${f.id}"]`)?.focus();
      });
      grid.append(b);
    }
    mid.replaceChildren(el("legend", {}, "Famiglia e funzionamento"), grid);
    const kinds = FAMILY_KINDS[fam];
    const act = select("cc-kind", kinds, cfg.kind === "double_rod" ? "double" : cfg.kind);
    act.disabled = kinds.length < 2;
    act.addEventListener("change", () => { cfg.kind = act.value as CylinderKind; render(); });
    mid.append(row("Funzionamento", act));
    if (fam === "rodless") {
      const c = select("cc-coupling", [["slide", "Carrello meccanico"], ["magnetic", "Accoppiamento magnetico"]], cfg.coupling);
      c.addEventListener("change", () => { cfg.coupling = c.value as CylinderConfig["coupling"]; render(); });
      mid.append(row("Accoppiamento del carrello", c));
    }
    if (fam === "gripper") {
      const g = select("cc-grip", [["external", "Dall'esterno (chiude le griffe)"], ["internal", "Dall'interno (apre le griffe)"]], cfg.grip);
      g.addEventListener("change", () => { cfg.grip = g.value as CylinderConfig["grip"]; render(); });
      mid.append(row("Presa", g));
    }
    const magnet = TYPES.get(result().type)!.options?.some((o) => o.name === "magnet");
    mid.append(check("cc-magnet", "Pistone magnetico (per i sensori)", cfg.magnet, magnet ? "" : "Solo per cilindri e pinze", (v) => { cfg.magnet = v; }));
  }

  /** il componente con le scelte fatte finora */
  const result = (): ComponentData => applyCylinderConfig(opts.comp, cfg);

  function refresh() {
    const data = result();
    const notes: [string, string][] = [];
    if (opts.comp.symbol) notes.push(["", "Il componente ha un disegno personalizzato: nello schema resta quello."]);
    if (isSingleKind(cfg.kind) && !cfg.spring) notes.push(["warn", "Senza molla torna indietro solo se lo spinge il carico o la gravità."]);
    if (cfg.kind === "single_pull" && cfg.spring) notes.push(["", "A riposo lo stelo è fuori: la molla lo spinge, l'aria in A lo fa rientrare."]);
    if (data.stroke_adjust === "yes") notes.push(["", "La riduzione della corsa si scrive nei dati del componente."]);
    // le misure si correggono nei dati: un errore si segnala ma non blocca la scelta
    try { buildComponent({ ...data, id: data.id || "C" }); } catch (e) {
      notes.push(["error", `Da correggere nei dati del componente: ${(e as Error).message.replace(/^[^:]+: /, "")}`]);
    }
    preview.innerHTML = previewSvg(data, 260, 110, "Anteprima del simbolo");
    msgs.replaceChildren(...notes.map(([cls, t]) => el("li", cls ? { class: cls } : {}, t)));
  }

  function render() { renderSides(); renderMid(); refresh(); }

  apply.addEventListener("click", () => {
    const out = result();
    close();
    opts.onApply(out);
  });

  document.body.append(overlay);
  render();
  mid.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  return close;
}
