/**
 * Comandi dell'editor dei simboli: azioni riutilizzabili dalla barra in alto, dalle scorciatoie
 * da tastiera e dai pulsanti dei pannelli. Ogni comando dice cosa fa, quando si può usare e
 * con quale tasto; la barra e la tastiera leggono lo stesso elenco.
 *
 * Punto di estensione: per aggiungere un comando basta mettere un `Command` nell'elenco passato a
 * `startSymbolEditor` (vedi `editorCommands` in app.ts) e il suo id in un gruppo di `BAR_LAYOUT`.
 * Il gruppo «appunti» è già previsto per Taglia, Copia e Incolla: gli id che non hanno un comando
 * si saltano, quindi la barra funziona anche prima che quei comandi esistano.
 */

/** stato dell'editor che serve a decidere se un comando si può usare */
export interface CmdState {
  /** forme selezionate */
  sel: number;
  /** forme nel disegno */
  items: number;
  canUndo: boolean;
  canRedo: boolean;
  /** appunti pieni (per Incolla) */
  clip?: boolean;
  /** parti distinte nella selezione: forme sole, elementi e unioni (per Unisci) */
  units?: number;
  /** unioni nella selezione (per Dividi) */
  unions?: number;
}

/** tasto di un comando: `key` è `KeyboardEvent.key` in minuscolo */
export interface KeySpec { key: string; mod?: boolean; shift?: boolean }

export interface Command<S = CmdState> {
  id: string;
  /** nome breve, scritto sotto l'icona */
  label: string;
  /** descrizione per il suggerimento */
  title: string;
  /** icona SVG 20×20 (solo il contenuto, tracciato con currentColor) */
  icon: string;
  keys?: KeySpec[];
  /** il comando si può usare in questo stato (senza: sempre) */
  enabled?: (s: S) => boolean;
  danger?: boolean;
  /** id dell'elemento, quando altri pezzi dell'app lo cercano per nome (es. «btn-undo») */
  domId?: string;
  run: () => void;
}

/** gruppi della barra, da sinistra a destra; gli id senza comando si saltano */
export const BAR_LAYOUT: { name: string; ids: string[] }[] = [
  { name: "Cronologia", ids: ["undo", "redo"] },
  { name: "Appunti", ids: ["cut", "copy", "paste", "duplicate", "delete"] },
  { name: "Selezione", ids: ["select-all"] },
  { name: "Unione", ids: ["merge", "split"] },
  { name: "Trasforma", ids: ["rotate90", "rotate45", "mirror-h", "mirror-v"] },
  { name: "Griglia", ids: ["snap-grid"] },
  { name: "Vista", ids: ["zoom-out", "zoom-in", "fit"] },
];

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform ?? "");

/** il tasto scritto come si legge sulla tastiera italiana: «Ctrl+Z», «Maiusc+G», «Canc» */
export function keyLabel(k: KeySpec): string {
  const names: Record<string, string> = { delete: "Canc", enter: "Invio", backspace: "⌫", "+": "+", "-": "−", "0": "0" };
  const key = names[k.key] ?? k.key.toUpperCase();
  return [k.mod ? (isMac ? "⌘" : "Ctrl") : "", k.shift ? "Maiusc" : "", key].filter(Boolean).join("+");
}

/** il comando che risponde al tasto premuto, se c'è */
export function commandForKey<S>(cmds: Command<S>[], e: { key: string; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean; altKey?: boolean }): Command<S> | undefined {
  if (e.altKey) return undefined;
  const key = e.key.toLowerCase(), mod = !!(e.ctrlKey || e.metaKey), shift = !!e.shiftKey;
  return cmds.find((c) => c.keys?.some((k) => k.key === key && !!k.mod === mod &&
    // con i tasti come «+» la Maiusc serve per scriverli: non conta
    (/^[a-z0-9]$|^(delete|backspace)$/.test(key) ? !!k.shift === shift : true)));
}

export const canRun = <S>(c: Command<S>, s: S) => !c.enabled || c.enabled(s);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** titolo del pulsante: descrizione e, se c'è, il tasto tra parentesi */
export const cmdTitle = <S>(c: Command<S>, title = c.title) => title + (c.keys?.[0] ? ` (${keyLabel(c.keys[0])})` : "");

/**
 * HTML della barra: un gruppo per volta, con un separatore tra i gruppi. `attr` è l'attributo che
 * porta l'id del comando (l'editor dei simboli usa `data-cmd`, l'editor degli schemi `data-act`).
 */
export function barHtml<S>(cmds: Command<S>[], layout = BAR_LAYOUT, attr = "data-cmd"): string {
  const byId = new Map(cmds.map((c) => [c.id, c]));
  return layout.map((g) => {
    const btns = g.ids.map((id) => byId.get(id)).filter((c): c is Command<S> => !!c).map((c) => {
      const title = cmdTitle(c);
      return `<button type="button" ${attr}="${c.id}"${c.domId ? ` id="${c.domId}"` : ""} title="${esc(title)}" aria-label="${esc(c.label)}"${c.danger ? ` class="danger"` : ""}>` +
        `<svg viewBox="0 0 20 20" aria-hidden="true">${c.icon}</svg><span>${esc(c.label)}</span></button>`;
    }).join("");
    return btns ? `<div class="se-cmd-group" role="group" aria-label="${esc(g.name)}">${btns}</div>` : "";
  }).filter(Boolean).join(`<span class="se-cmd-sep" aria-hidden="true"></span>`);
}

/** icone 20×20 della barra */
export const ICON = {
  undo: `<path d="M7 5 3 9l4 4M3 9h9a5 5 0 0 1 0 10h-2"/>`,
  redo: `<path d="m13 5 4 4-4 4M17 9H8a5 5 0 0 0 0 10h2"/>`,
  cut: `<circle cx="5.5" cy="15" r="2.5"/><circle cx="14.5" cy="15" r="2.5"/><path d="M7 13 15 2M13 13 5 2"/>`,
  copy: `<rect x="7" y="7" width="10" height="11" rx="1"/><path d="M4 13V3a1 1 0 0 1 1-1h8"/>`,
  paste: `<rect x="4" y="4" width="12" height="14" rx="1"/><path d="M7.5 4V2.5h5V4M7 9h6M7 12h6M7 15h4"/>`,
  duplicate: `<rect x="3" y="3" width="10" height="10" rx="1"/><rect x="7" y="7" width="10" height="10" rx="1" stroke-dasharray="2 1.5"/>`,
  delete: `<path d="M3 5h14M8 5V3h4v2M5 5l1 13h8l1-13M8.5 8v7M11.5 8v7"/>`,
  selectAll: `<rect x="2.5" y="2.5" width="15" height="15" stroke-dasharray="2.5 2"/><path d="M6 10l3 3 5-6"/>`,
  rotate90: `<path d="M15.5 10A5.5 5.5 0 1 1 10 4.5h3"/><path d="m11 2 2.5 2.5L11 7"/>`,
  rotate45: `<path d="M15.5 10A5.5 5.5 0 0 1 10 15.5M10 15.5A5.5 5.5 0 0 1 4.5 10" stroke-dasharray="1.5 1.5"/><path d="M4.5 10A5.5 5.5 0 0 1 14 6.1"/><path d="m14.6 3 .1 3.4-3.4.1"/>`,
  mirrorH: `<path d="M10 2v16" stroke-dasharray="2 1.5"/><path d="M7.5 5 2 15h5.5zM12.5 5 18 15h-5.5z"/>`,
  mirrorV: `<path d="M2 10h16" stroke-dasharray="2 1.5"/><path d="M5 7.5 15 2v5.5zM5 12.5 15 18v-5.5z"/>`,
  merge: `<path d="M5 3H2.5v14H5M15 3h2.5v14H15"/><rect x="5" y="7" width="5" height="6"/><circle cx="12.5" cy="10" r="2.5"/>`,
  split: `<rect x="1" y="7" width="4" height="6"/><circle cx="16.5" cy="10" r="2.5"/><path d="M10 3v14" stroke-dasharray="2 1.5"/><path d="m8.5 8-2 2 2 2M11.5 8l2 2-2 2"/>`,
  snap: `<path d="M3 3h.01M10 3h.01M17 3h.01M3 10h.01M17 10h.01M3 17h.01M10 17h.01M17 17h.01" stroke-width="2.4"/><rect x="7" y="7" width="6" height="6"/>`,
  zoomOut: `<circle cx="8.5" cy="8.5" r="5.5"/><path d="m12.5 12.5 5 5M6 8.5h5"/>`,
  zoomIn: `<circle cx="8.5" cy="8.5" r="5.5"/><path d="m12.5 12.5 5 5M6 8.5h5M8.5 6v5"/>`,
  fit: `<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/><rect x="7" y="7" width="6" height="6"/>`,
  // usate dall'editor degli schemi (Pneutrack)
  props: `<path d="M4 16l1-4 8-8 3 3-8 8zM11 6l3 3"/>`,
  alignLeft: `<path d="M3 2v16"/><rect x="5" y="4" width="11" height="4"/><rect x="5" y="12" width="6" height="4"/>`,
  alignCenterX: `<path d="M10 2v16" stroke-dasharray="2 1.5"/><rect x="4" y="4" width="12" height="4"/><rect x="6.5" y="12" width="7" height="4"/>`,
  alignRight: `<path d="M17 2v16"/><rect x="4" y="4" width="11" height="4"/><rect x="9" y="12" width="6" height="4"/>`,
  alignTop: `<path d="M2 3h16"/><rect x="4" y="5" width="4" height="11"/><rect x="12" y="5" width="4" height="6"/>`,
  alignCenterY: `<path d="M2 10h16" stroke-dasharray="2 1.5"/><rect x="4" y="4" width="4" height="12"/><rect x="12" y="6.5" width="4" height="7"/>`,
  alignBottom: `<path d="M2 17h16"/><rect x="4" y="4" width="4" height="11"/><rect x="12" y="9" width="4" height="6"/>`,
  distH: `<path d="M2 3v14M18 3v14"/><rect x="7.5" y="5" width="5" height="10"/><path d="M3.5 10h3M13.5 10h3" stroke-dasharray="1 1"/>`,
  distV: `<path d="M3 2h14M3 18h14"/><rect x="5" y="7.5" width="10" height="5"/><path d="M10 3.5v3M10 13.5v3" stroke-dasharray="1 1"/>`,
};
