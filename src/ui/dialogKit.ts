/** Pezzi comuni alle finestre dei configuratori del trattamento aria e degli strumenti. */
import type { ComponentData } from "../model/components";
import { drawnBox, geometry } from "./symbols";

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
export function row(label: string, control: HTMLElement, title = ""): HTMLLabelElement {
  const l = el("label", { class: "vc-row", ...(title ? { title } : {}) });
  l.append(el("span", {}, label), control);
  return l;
}
export function select(name: string, choices: readonly (readonly [string, string])[], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = el("select", { name });
  for (const [v, t] of choices) s.append(el("option", { value: v }, t));
  s.value = value;
  s.addEventListener("change", () => on(s.value));
  return s;
}
export function checkbox(name: string, label: string, checked: boolean, on: (v: boolean) => void): HTMLLabelElement {
  const i = el("input", { type: "checkbox", name });
  i.checked = checked;
  i.addEventListener("change", () => on(i.checked));
  const l = el("label", { class: "vd-check" });
  l.append(i, ` ${label}`);
  return l;
}
export const num = (v: number, digits = 2) => v.toLocaleString("it-IT", { maximumFractionDigits: digits });

/** Anteprima di un componente, centrata sul disegno. */
export function previewSvg(data: ComponentData, minW: number, minH: number, label = ""): string {
  const g = geometry(data), [x0, y0, x1, y1] = drawnBox(g), pad = 8;
  const w = Math.max(minW, x1 - x0 + 2 * pad), h = Math.max(minH, y1 - y0 + 2 * pad);
  return `<svg class="symbol" viewBox="${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}" ` +
    `${label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`}>${g.svg}</svg>`;
}

/** Finestra con le cinque parti dei configuratori: variante, anteprima e avvisi, dati del calcolo, prova, altri dati. */
export function configWindow(titleId: string, title: string, onApply: () => void) {
  const overlay = el("div", { class: "overlay vc-overlay" });
  const dialog = el("div", { class: "dialog wide vc-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": titleId });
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
  header.append(el("h2", { id: titleId }, title), closeBtn);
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
  apply.addEventListener("click", () => { close(); onApply(); });
  footer.append(el("span", { class: "vc-spacer" }), cancel, apply);
  dialog.append(header, body, footer);

  /** Ridisegna con `draw` tenendo il fuoco sul campo da cui è partita la modifica. */
  function keepFocus(draw: () => void) {
    const active = document.activeElement as HTMLElement | null;
    const key = active && dialog.contains(active) ? active.getAttribute("name") ?? active.getAttribute("data-family") : null;
    draw();
    if (key) dialog.querySelector<HTMLElement>(`[name="${key}"], [data-family="${key}"]`)?.focus();
  }
  function showMessages(notes: [string, string][]) {
    msgs.replaceChildren(...notes.map(([cls, t]) => el("li", cls ? { class: cls } : {}, t)));
  }
  function open() {
    document.body.append(overlay);
    variant.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  }
  return { variant, preview, simulated, catalog, test, close, keepFocus, showMessages, open };
}
