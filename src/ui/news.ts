/** Finestra «Novità»: versione in uso e registro delle modifiche. */
import { APP_VERSION, noteParts, parseChangelog } from "./changelog";
import { $, NOT_LOADED, target } from "./dom";

/** ultima versione di cui l'utente ha visto le novità */
const VERSION_KEY = "pneutrack.version.v1";

export async function openNews() {
  const body = $("#news-body");
  $("#news-dialog").hidden = false;
  const text = await import("./changelogText").catch(() => null);
  if (!text) { body.textContent = NOT_LOADED; return; }
  body.replaceChildren();
  for (const r of parseChangelog(text.CHANGELOG)) {
    const h = document.createElement("h3");
    h.textContent = `Versione ${r.version}` + (r.version === APP_VERSION ? " (in uso)" : "");
    const d = document.createElement("span");
    d.className = "news-date";
    d.textContent = r.date;
    h.append(" ", d);
    const ul = document.createElement("ul");
    for (const n of r.notes) {
      const li = document.createElement("li");
      for (const { tag, text } of noteParts(n)) {
        if (!tag) { li.append(text); continue; }
        const part = document.createElement(tag);
        part.textContent = text;
        li.append(part);
      }
      ul.append(li);
    }
    body.append(h, ul);
  }
  try { localStorage.setItem(VERSION_KEY, APP_VERSION); } catch { /* nessuna memoria */ }
}

export function closeNews() { $("#news-dialog").hidden = true; }

/** Collega la finestra e, dopo un aggiornamento, mostra le novità una volta (al primo avvio no). */
export function initNews() {
  $("#news-dialog").addEventListener("click", (e) => {
    if (target(e).id === "news-dialog" || target(e).closest("[data-nact=close]")) closeNews();
  });
  $("#app-version").textContent = `v${APP_VERSION}`;
  try {
    const seen = localStorage.getItem(VERSION_KEY);
    if (seen && seen !== APP_VERSION) void openNews();
    else if (!seen) localStorage.setItem(VERSION_KEY, APP_VERSION);
  } catch { /* nessuna memoria */ }
}
