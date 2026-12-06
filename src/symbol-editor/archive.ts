/**
 * Archivio dei segni base (pagina segni-base.html): gli elementi della ISO 1219-1, sezione 8, con il
 * disegno, la clausola, il codice di registro, le quote, il punto di inserimento e il significato.
 * Sola consultazione: si genera dalle stesse voci della scheda «Elementi ISO» dell'editor dei simboli.
 */
import { ISO_ELEMENTS, ISO_SECTIONS, type IsoElement, buildElement } from "./iso-elements";
import { ISO_MEANING, ISO_SECTION_INTRO } from "./iso-meanings";
import { type Item, R2, bboxAll, esc, shapeSvg } from "./model";

/** chiave del significato: «clausola codice» */
export const meaningKey = (e: Pick<IsoElement, "cl" | "id">): string => `${e.cl} ${e.id}`;
/** sezione dell'elemento, es. 8.4 */
export const sectionOf = (e: Pick<IsoElement, "cl">): string => e.cl.split(".").slice(0, 2).join(".");

/** lato minimo del riquadro del disegno, in M: i segni piccoli restano piccoli e si confrontano tra loro */
export const MIN_VIEW = 8;

/**
 * Disegno di un segno nella scheda: centrato in un riquadro di almeno MIN_VIEW x MIN_VIEW M, così tutti
 * i segni fino a 8M hanno la stessa scala; i più grandi si rimpiccioliscono quanto basta. Linea 0,1M.
 */
export function archiveSvg(items: readonly Item[]): string {
  const b = bboxAll(items), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2, pad = 0.6;
  const w = Math.max(MIN_VIEW, b[2] - b[0] + 2 * pad), h = Math.max(MIN_VIEW * 0.6, b[3] - b[1] + 2 * pad);
  const sw = Math.max(0.1, Math.max(w / MIN_VIEW, h / (MIN_VIEW * 0.6)) * 0.1);
  return `<svg viewBox="${R2(cx - w / 2)} ${R2(cy - h / 2)} ${R2(w)} ${R2(h)}" preserveAspectRatio="xMidYMid meet" role="img">` +
    items.map((i) => shapeSvg(i, R2(sw), "currentColor")).join("") + "</svg>";
}

/** testo su cui lavora la ricerca: clausola, codice, nome, significato e nota */
export function searchText(e: IsoElement): string {
  return [e.cl, e.id, e.n, ISO_MEANING[meaningKey(e)] ?? "", e.note ?? ""].join(" ").toLowerCase();
}

/** la scheda di un elemento */
export function archiveCard(e: IsoElement): string {
  const meaning = ISO_MEANING[meaningKey(e)] ?? "";
  return `<article class="seg-card" id="seg-${esc(e.cl)}-${esc(e.id)}" data-key="${esc(meaningKey(e))}" data-q="${esc(searchText(e))}">` +
    `<div class="seg-symbol">${archiveSvg(buildElement(e))}</div>` +
    `<h3>${esc(e.n)}</h3>` +
    `<p class="seg-ref">ISO 1219-1 <b>${esc(e.cl)}</b> · codice <b>${esc(e.id)}</b></p>` +
    (meaning ? `<p class="seg-meaning">${esc(meaning)}</p>` : "") +
    (e.note ? `<p class="seg-note">${esc(e.note)}</p>` : "") +
    `</article>`;
}

/** tutta la pagina: indice delle sezioni e una griglia di schede per sezione */
export function renderArchive(elements: readonly IsoElement[] = ISO_ELEMENTS): string {
  const secs = Object.keys(ISO_SECTIONS).filter((s) => elements.some((e) => sectionOf(e) === s));
  const toc = `<nav class="cat-toc">${secs.map((s) => `<a href="#seg-sec-${s}">${s} ${esc(ISO_SECTIONS[s])}</a>`).join("")}</nav>`;
  const body = secs.map((s) => {
    const items = elements.filter((e) => sectionOf(e) === s);
    return `<section id="seg-sec-${s}" class="seg-sec" data-section="${s}">` +
      `<h2>${s} ${esc(ISO_SECTIONS[s])} <small>(${items.length})</small></h2>` +
      (ISO_SECTION_INTRO[s] ? `<p class="seg-intro">${esc(ISO_SECTION_INTRO[s])}</p>` : "") +
      `<div class="cat-grid">${items.map(archiveCard).join("")}</div></section>`;
  }).join("");
  return toc + body;
}

/** parole della ricerca, in minuscolo */
const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

/** gli elementi che contengono tutte le parole cercate (clausola, codice, nome, significato, nota) */
export function searchElements(query: string, elements: readonly IsoElement[] = ISO_ELEMENTS): IsoElement[] {
  const words = wordsOf(query);
  return elements.filter((e) => { const t = searchText(e); return words.every((w) => t.includes(w)); });
}

/** mostra solo le schede che contengono tutte le parole cercate; restituisce quante sono */
export function filterArchive(root: ParentNode, query: string): number {
  const words = wordsOf(query);
  let shown = 0;
  root.querySelectorAll<HTMLElement>(".seg-sec").forEach((sec) => {
    let n = 0;
    sec.querySelectorAll<HTMLElement>(".seg-card").forEach((c) => {
      const ok = words.every((w) => (c.dataset.q ?? "").includes(w));
      c.hidden = !ok;
      if (ok) n++;
    });
    sec.hidden = n === 0;
    shown += n;
  });
  return shown;
}
