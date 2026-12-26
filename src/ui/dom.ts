/** Elementi della pagina e creazione di elementi SVG. */

export const SVGNS = "http://www.w3.org/2000/svg";
export const $ = <T extends Element = HTMLElement>(sel: string) => document.querySelector(sel) as T;
export const svg = $<SVGSVGElement>("#canvas");
export const viewport = $<SVGGElement>("#viewport");
export const target = (e: Event) => e.target as Element;
export function el(tag: string, attrs: Record<string, string | number> = {}, html = "") {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (html) e.innerHTML = html;
  return e;
}
export function svgTitle(text: string) {
  const t = el("title");
  t.textContent = text;
  return t;
}

/** testo al posto di un contenuto che si carica a parte e non è arrivato (rete assente al primo uso) */
export const NOT_LOADED = "Non è stato possibile caricare il testo. Controlla la connessione e ricarica la pagina.";
