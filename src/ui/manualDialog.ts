/** Finestra del manuale d'uso, con le sue parti e i collegamenti tra una e l'altra. */
import { $, NOT_LOADED, target } from "./dom";
import { MANUAL_PARTS, renderManual } from "./manual";

/** parte aperta (o l'ultima letta) */
let current = MANUAL_PARTS[0]!.file;
const html = new Map<string, string>();

/** Apre il manuale sulla parte `file` (se manca, l'ultima letta) e scorre fino all'ancora. */
export async function openManual(file = current, anchor = "") {
  const part = MANUAL_PARTS.find((p) => p.file === file) ?? MANUAL_PARTS[0]!;
  current = part.file;
  $("#manual-tabs").replaceChildren(...MANUAL_PARTS.map((p) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = p.title;
    b.dataset.manualPart = p.file;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(p.file === part.file));
    return b;
  }));
  $("#manual-dialog").hidden = false;
  if (!html.has(part.file)) {
    const text = await import("./manualText").catch(() => null);
    if (!text) { $("#manual-body").textContent = NOT_LOADED; return; }
    html.set(part.file, renderManual(text.MANUAL_TEXT[part.file]!));
  }
  if (current !== part.file) return; // nel frattempo è stata scelta un'altra parte
  const body = $("#manual-body");
  body.innerHTML = html.get(part.file)!;
  const el = anchor ? body.querySelector<HTMLElement>(`[id="${CSS.escape(anchor)}"]`) : null;
  if (el) el.scrollIntoView({ block: "start" }); else body.scrollTop = 0;
}

export function closeManual() { $("#manual-dialog").hidden = true; }

export function initManual() {
  $("#manual-dialog").addEventListener("click", (e) => {
    const t = target(e);
    if (t.id === "manual-dialog" || t.closest("[data-mact=close]")) { closeManual(); return; }
    const link = t.closest<HTMLElement>("[data-manual-part], [data-manual-anchor]");
    if (!link) return;
    e.preventDefault();
    void openManual(link.dataset.manualPart || current, link.dataset.manualAnchor ?? "");
  });
}
