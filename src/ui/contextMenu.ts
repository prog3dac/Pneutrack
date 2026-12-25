// Menu del tasto destro: quali comandi offrire per l'oggetto sotto il puntatore.
// Qui solo la scelta delle voci (senza DOM, per i test); app.ts le collega alle funzioni dell'editor,
// le stesse di tastiera, barra mobile e pannello.

/** Comandi del menu; app.ts li esegue. */
export type MenuAct =
  | "props" | "configure-valve" | "configure-cylinder" | "configure-air" | "configure-measure" | "sensors" | "select-block"
  | "rotate" | "mirror-h" | "mirror-v" | "straighten-linked"
  | "cut" | "copy" | "duplicate" | "delete"
  | "split-here" | "straighten-line" | "clear-bends" | "side-from" | "side-to" | "select-same-tube"
  | "straighten-lines" | "clear-bends-lines"
  | "merge" | "select-lines-between"
  | "align-left" | "align-center-x" | "align-right" | "align-top" | "align-center-y" | "align-bottom"
  | "align-dist-h" | "align-dist-v"
  | "split-block" | "save-block"
  | "leader-add" | "leader-remove" | "lock" | "front" | "back"
  | "snap-grid"
  | "paste-here" | "select-all" | "fit" | "schema" | "undo" | "redo"
  | "tune";

export type MenuEntry =
  | { act: MenuAct; label: string; key?: string; disabled?: boolean; danger?: boolean; checked?: boolean; title?: string }
  | { sep: true }
  | { heading: string }
  | { submenu: string; items: MenuEntry[] };

/** Asse del tratto iniziale o finale di una linea: quello attuale e se si può cambiare. */
export interface LineEnd { vertical: boolean; side: boolean; locked: boolean }

export type MenuTarget =
  | { kind: "component"; configure: "valve" | "cylinder" | "air" | "measure" | null; sensors: boolean; inBlock: boolean; linked: boolean }
  | { kind: "connection"; wire: boolean; direct: boolean; bends: boolean; from: LineEnd | null; to: LineEnd | null;
      sameTube: number; tube: boolean }
  | { kind: "lines"; bends: boolean; count: number }
  | { kind: "multi"; components: number; annotations: number; linesBetween: number; linked: boolean }
  | { kind: "block"; linked: boolean }
  | { kind: "annotation"; text: boolean; leader: boolean; locked: boolean; first: boolean; last: boolean }
  | { kind: "empty"; canPaste: boolean; canUndo: boolean; canRedo: boolean; hasComponents: boolean }
  | { kind: "sim"; name: string | null; tunable: boolean };

const SEP: MenuEntry = { sep: true };

const clipboard = (): MenuEntry[] => [
  { act: "cut", label: "Taglia", key: "Ctrl+X" },
  { act: "copy", label: "Copia", key: "Ctrl+C" },
  { act: "duplicate", label: "Duplica", key: "Ctrl+D" },
];

const mirror = (): MenuEntry[] => [
  { act: "mirror-h", label: "Specchia ↔", key: "H" },
  { act: "mirror-v", label: "Specchia ↕", key: "V" },
];

const snapGrid = (label = "Allinea alla griglia"): MenuEntry => ({
  act: "snap-grid", label, key: "G",
  title: "Porta il centro sul nodo più vicino della griglia: le porte cadono sui nodi e le linee si raddrizzano",
});

const straightenLinked = (linked: boolean): MenuEntry => ({
  act: "straighten-linked", label: "Raddrizza le linee collegate", disabled: !linked,
  title: "Toglie i gradini delle linee che arrivano ai componenti selezionati",
});

/** Voce che cambia l'asse del tratto iniziale (o finale) di una linea: dice dove andrà. */
function sideEntry(act: "side-from" | "side-to", end: LineEnd): MenuEntry {
  const label = act === "side-from" ? "Partenza" : "Arrivo";
  if (end.locked) {
    return { act, label: `${label}: nella direzione della linea`, disabled: true,
      title: "Sul punto di connessione la linea esce già nella sua direzione" };
  }
  return { act, label: `${label}: passa a ${end.vertical ? "↔ orizzontale" : "↕ verticale"}`, key: "X", checked: end.side,
    title: `Tratto ${act === "side-from" ? "iniziale" : "finale"} sulla retta della porta o di lato` };
}

export const ALIGN_ENTRIES: [MenuAct, string][] = [
  ["align-left", "A sinistra"], ["align-center-x", "Centri in verticale"], ["align-right", "A destra"],
  ["align-top", "In alto"], ["align-center-y", "Centri in orizzontale"], ["align-bottom", "In basso"],
  ["align-dist-h", "Distribuisci in orizzontale"], ["align-dist-v", "Distribuisci in verticale"],
];

/** Voci del menu per l'oggetto (o la selezione) su cui si è fatto clic destro. */
export function contextMenuItems(t: MenuTarget): MenuEntry[] {
  switch (t.kind) {
    case "component": {
      const out: MenuEntry[] = [{ act: "props", label: "Dati del componente…", key: "Invio" }];
      if (t.configure === "valve") out.push({ act: "configure-valve", label: "Configura valvola…" });
      if (t.configure === "cylinder") out.push({ act: "configure-cylinder", label: "Configura cilindro…" });
      if (t.configure === "air") out.push({ act: "configure-air", label: "Configura trattamento aria…" });
      if (t.configure === "measure") out.push({ act: "configure-measure", label: "Configura strumento…" });
      if (t.sensors) out.push({ act: "sensors", label: "Sensori e finecorsa…" });
      out.push(SEP, { act: "rotate", label: "Ruota", key: "R" }, ...mirror(), snapGrid(), straightenLinked(t.linked), SEP, ...clipboard(), SEP);
      if (t.inBlock) out.push({ act: "select-block", label: "Seleziona il blocco" });
      out.push({ act: "delete", label: "Elimina", key: "Canc", danger: true });
      return out;
    }
    case "connection": {
      if (t.direct) {
        return [{ heading: "Collegamento diretto" }, { act: "delete", label: "Elimina collegamento", key: "Canc", danger: true }];
      }
      const out: MenuEntry[] = [
        { act: "split-here", label: "Aggiungi punto di connessione qui", title: "Spezza la linea nel punto del clic" },
        { act: "straighten-line", label: "Raddrizza linea", disabled: !t.bends },
        { act: "clear-bends", label: "Togli le pieghe", disabled: !t.bends },
      ];
      if (t.from || t.to) {
        out.push(SEP);
        if (t.from) out.push(sideEntry("side-from", t.from));
        if (t.to) out.push(sideEntry("side-to", t.to));
      }
      if (!t.wire) {
        out.push(SEP, { act: "select-same-tube", label: t.tube ? "Seleziona le linee con questo tubo" : "Seleziona le linee senza tubo",
          disabled: t.sameTube < 2 });
      }
      out.push(SEP, { act: "delete", label: t.wire ? "Elimina filo" : "Elimina collegamento", key: "Canc", danger: true });
      return out;
    }
    case "lines":
      return [
        { heading: `${t.count} linee selezionate` },
        { act: "straighten-lines", label: "Raddrizza le linee", disabled: !t.bends },
        { act: "clear-bends-lines", label: "Togli le pieghe", disabled: !t.bends },
        SEP,
        { act: "delete", label: "Elimina le linee", key: "Canc", danger: true },
      ];
    case "multi": {
      const comps = t.components > 0;
      return [
        { act: "merge", label: "Unisci in un blocco", key: "Ctrl+G", disabled: !comps },
        { act: "select-lines-between", label: "Seleziona le linee tra questi", disabled: !t.linesBetween },
        { submenu: "Allinea", items: [{ ...snapGrid("Alla griglia"), disabled: !comps }, SEP,
          ...ALIGN_ENTRIES.map(([act, label]): MenuEntry => ({
            act, label, disabled: t.components < (act.startsWith("align-dist") ? 3 : 2) }))] },
        SEP,
        ...mirror().map((e) => ({ ...e, disabled: !comps })),
        straightenLinked(t.linked),
        SEP, ...clipboard(), SEP,
        { act: "delete", label: "Elimina", key: "Canc", danger: true },
      ];
    }
    case "block":
      return [
        { act: "split-block", label: "Dividi", key: "Ctrl+Maiusc+G" },
        { act: "save-block", label: "Salva nella libreria" },
        SEP, ...mirror(), snapGrid(), straightenLinked(t.linked), SEP, ...clipboard(), SEP,
        { act: "delete", label: "Elimina", key: "Canc", danger: true },
      ];
    case "annotation": {
      const out: MenuEntry[] = [];
      if (t.text) {
        out.push(t.leader ? { act: "leader-remove", label: "Togli il richiamo" } : { act: "leader-add", label: "Aggiungi richiamo" },
          { act: "rotate", label: "Ruota", key: "R" });
      }
      out.push({ act: "lock", label: "Blocca posizione", checked: t.locked }, SEP,
        { act: "front", label: "Porta in primo piano", disabled: t.last },
        { act: "back", label: "Porta sullo sfondo", disabled: t.first },
        SEP, ...clipboard(), SEP,
        { act: "delete", label: "Elimina", key: "Canc", danger: true });
      return out;
    }
    case "empty":
      return [
        { act: "paste-here", label: "Incolla qui", key: "Ctrl+V", disabled: !t.canPaste },
        { act: "select-all", label: "Seleziona tutto", key: "Ctrl+A" },
        { ...snapGrid("Allinea tutto alla griglia"), disabled: !t.hasComponents,
          title: "Porta tutti i simboli del foglio sul nodo più vicino della griglia" },
        SEP,
        { act: "fit", label: "Adatta la vista", key: "F" },
        { act: "schema", label: "Dati dello schema e del foglio…" },
        SEP,
        { act: "undo", label: "Annulla", key: "Ctrl+Z", disabled: !t.canUndo },
        { act: "redo", label: "Ripeti", key: "Ctrl+Y", disabled: !t.canRedo },
      ];
    case "sim": {
      const out: MenuEntry[] = [];
      if (t.name) out.push({ heading: t.name });
      if (t.tunable) out.push({ act: "tune", label: "Regola…", key: "rotella" }, SEP);
      out.push({ act: "fit", label: "Adatta la vista", key: "F" });
      return out;
    }
  }
}

/**
 * Posizione del menu (in px dell'area di lavoro): accanto al puntatore, girato a sinistra o in alto
 * se non ci sta, sempre dentro l'area con un margine.
 */
export function placeMenu(x: number, y: number, w: number, h: number, areaW: number, areaH: number, margin = 8): { left: number; top: number } {
  let left = x + 2, top = y + 2;
  if (left + w > areaW - margin) left = x - w - 2;
  if (top + h > areaH - margin) top = y - h - 2;
  left = Math.max(margin, Math.min(areaW - w - margin, left));
  top = Math.max(margin, Math.min(areaH - h - margin, top));
  return { left, top };
}

