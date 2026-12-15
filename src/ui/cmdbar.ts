/**
 * Barra dei comandi dell'editor degli schemi: gli stessi pulsanti con icona dell'editor dei simboli
 * (icone e disegno della barra in `symbol-editor/commands.ts`), con i comandi dello schema.
 * I tasti scritti nei suggerimenti sono quelli già gestiti dalla tastiera in app.ts.
 */
import { ALIGN_LABELS, type AlignMode } from "../model/align";
import { barHtml, canRun, cmdTitle, ICON, type Command } from "../symbol-editor/commands";

/** stato dell'editor che decide quali comandi si possono usare */
export interface SchemaCmdState {
  /** simulazione in corso: lo schema non si modifica */
  sim: boolean;
  /** componenti selezionati */
  sel: number;
  /** qualcosa di selezionato (componenti, linee, testi, forme, blocchi) */
  any: boolean;
  /** componenti nel foglio */
  comps: number;
  /** selezionato un solo componente */
  component: boolean;
  /** selezione che si può ruotare (un componente o un testo) */
  rotatable: boolean;
  canUndo: boolean;
  canRedo: boolean;
  /** appunti pieni */
  clip: boolean;
}

export const SCHEMA_BAR_LAYOUT: { name: string; ids: string[] }[] = [
  { name: "Cronologia", ids: ["undo", "redo"] },
  { name: "Appunti", ids: ["cut", "copy", "paste", "duplicate", "delete"] },
  { name: "Selezione", ids: ["select-all", "props"] },
  { name: "Trasforma", ids: ["rotate", "mirror-h", "mirror-v"] },
  { name: "Allinea", ids: ["snap-grid", "align-left", "align-center-x", "align-right", "align-top", "align-center-y", "align-bottom", "align-dist-h", "align-dist-v"] },
];

const ALIGN_ICON: Record<AlignMode, string> = {
  "left": ICON.alignLeft, "center-x": ICON.alignCenterX, "right": ICON.alignRight,
  "top": ICON.alignTop, "center-y": ICON.alignCenterY, "bottom": ICON.alignBottom,
  "dist-h": ICON.distH, "dist-v": ICON.distV,
};
/** nomi brevi sotto le icone (il suggerimento dice il resto) */
const ALIGN_SHORT: Record<AlignMode, string> = {
  "left": "Sinistra", "center-x": "Centri ↕", "right": "Destra",
  "top": "Alto", "center-y": "Centri ↔", "bottom": "Basso",
  "dist-h": "Distribuisci ↔", "dist-v": "Distribuisci ↕",
};

const editing = (s: SchemaCmdState) => !s.sim;
const withSel = (s: SchemaCmdState) => !s.sim && s.any;

/** i comandi della barra; `run(id)` esegue il comando con l'id dato */
export function schemaCommands(run: (id: string) => void): Command<SchemaCmdState>[] {
  const c = (id: string, label: string, title: string, icon: string, extra: Partial<Command<SchemaCmdState>> = {}): Command<SchemaCmdState> =>
    ({ id, label, title, icon, run: () => run(id), ...extra });
  return [
    c("undo", "Annulla", "Annulla", ICON.undo, { domId: "btn-undo", keys: [{ key: "z", mod: true }], enabled: (s) => !s.sim && s.canUndo }),
    c("redo", "Ripeti", "Ripeti", ICON.redo, { domId: "btn-redo", keys: [{ key: "y", mod: true }], enabled: (s) => !s.sim && s.canRedo }),
    c("cut", "Taglia", "Taglia la selezione", ICON.cut, { domId: "btn-cut", keys: [{ key: "x", mod: true }], enabled: (s) => !s.sim && s.sel > 0 }),
    c("copy", "Copia", "Copia la selezione", ICON.copy, { domId: "btn-copy", keys: [{ key: "c", mod: true }], enabled: (s) => s.sel > 0 }),
    c("paste", "Incolla", "Incolla sotto il puntatore, o accanto all'originale", ICON.paste, { domId: "btn-paste", keys: [{ key: "v", mod: true }], enabled: (s) => !s.sim && s.clip }),
    c("duplicate", "Duplica", "Duplica la selezione", ICON.duplicate, { keys: [{ key: "d", mod: true }], enabled: withSel }),
    c("delete", "Elimina", "Elimina la selezione", ICON.delete, { keys: [{ key: "delete" }], enabled: withSel, danger: true }),
    c("select-all", "Seleziona tutto", "Seleziona tutto il foglio", ICON.selectAll, { keys: [{ key: "a", mod: true }], enabled: editing }),
    c("props", "Dati", "Dati del componente (anche doppio clic)", ICON.props, { keys: [{ key: "enter" }], enabled: (s) => !s.sim && s.component }),
    c("rotate", "Ruota", "Ruota di 90°", ICON.rotate90, { keys: [{ key: "r" }], enabled: (s) => !s.sim && s.rotatable }),
    c("mirror-h", "Specchia ↔", "Specchia sinistra ↔ destra", ICON.mirrorH, { keys: [{ key: "h" }], enabled: (s) => !s.sim && s.sel > 0 }),
    c("mirror-v", "Specchia ↕", "Specchia alto ↕ basso", ICON.mirrorV, { keys: [{ key: "v" }], enabled: (s) => !s.sim && s.sel > 0 }),
    c("snap-grid", "Su griglia", "Porta i simboli selezionati (senza selezione: tutti quelli del foglio) sul nodo più vicino della griglia, con le porte e le linee collegate",
      ICON.snap, { keys: [{ key: "g" }], enabled: (s) => !s.sim && (s.any ? s.sel > 0 : s.comps > 0) }),
    ...(Object.keys(ALIGN_LABELS) as AlignMode[]).map((m) => c(`align-${m}`, ALIGN_SHORT[m], ALIGN_LABELS[m].title, ALIGN_ICON[m],
      { enabled: (s) => !s.sim && s.sel >= (m.startsWith("dist") ? 3 : 2) })),
  ];
}

export const schemaBarHtml = (cmds: Command<SchemaCmdState>[]) => barHtml(cmds, SCHEMA_BAR_LAYOUT, "data-act");

/** accende e spegne i pulsanti della barra; il suggerimento di «Su griglia» dice se vale per tutto il foglio */
export function updateSchemaBar(root: ParentNode, cmds: Command<SchemaCmdState>[], s: SchemaCmdState) {
  for (const c of cmds) {
    const b = root.querySelector<HTMLButtonElement>(`[data-act="${c.id}"]`);
    if (!b) continue;
    b.disabled = !canRun(c, s);
    if (c.id === "snap-grid") b.title = cmdTitle(c, s.any ? "Allinea alla griglia i simboli selezionati" : "Allinea tutto alla griglia");
  }
}

/** icone dei pulsanti sul foglio (barra della selezione e vista), dal loro `data-act` */
export const FLOAT_ICONS: Record<string, string> = {
  "props": ICON.props, "rotate": ICON.rotate90, "mirror-h": ICON.mirrorH, "mirror-v": ICON.mirrorV,
  "snap-grid": ICON.snap, "duplicate": ICON.duplicate, "delete": ICON.delete,
  "zoom-out": ICON.zoomOut, "zoom-in": ICON.zoomIn, "fit": ICON.fit,
};

/** mette le icone al posto dei caratteri nei pulsanti dentro `root` */
export function applyFloatIcons(root: ParentNode) {
  for (const b of root.querySelectorAll<HTMLButtonElement>("button[data-act]")) {
    const icon = FLOAT_ICONS[b.dataset.act!];
    if (!icon) continue;
    if (!b.getAttribute("aria-label")) b.setAttribute("aria-label", b.textContent!.trim());
    b.classList.add("ic");
    b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg>`;
  }
}
