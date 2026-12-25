import { describe, expect, it } from "vitest";
import { contextMenuItems, placeMenu, type MenuEntry, type MenuTarget } from "../src/ui/contextMenu";
import { reorderAnns, type AnnotationData } from "../src/model/annotations";

/** voci con un comando, per nome; i sottomenu sono aperti */
type Item = Extract<MenuEntry, { act: unknown }>;
function acts(items: MenuEntry[]): Record<string, Item> {
  const out: Record<string, Item> = {};
  for (const e of items) {
    if ("act" in e) out[e.act] = e;
    if ("submenu" in e) Object.assign(out, acts(e.items));
  }
  return out;
}
const names = (items: MenuEntry[]) => Object.keys(acts(items));

const valve: MenuTarget = { kind: "component", configure: "valve", sensors: false, inBlock: false, linked: true };
const line: MenuTarget = {
  kind: "connection", wire: false, direct: false, bends: true, tube: true, sameTube: 3,
  from: { vertical: true, side: false, locked: false }, to: { vertical: false, side: true, locked: false },
};

describe("menu del tasto destro: voci per tipo di oggetto", () => {
  it("componente: dati, configuratore, disposizione, appunti ed elimina in fondo", () => {
    const items = contextMenuItems(valve);
    expect(names(items)).toEqual(["props", "configure-valve", "rotate", "mirror-h", "mirror-v", "snap-grid", "straighten-linked",
      "cut", "copy", "duplicate", "delete"]);
    const last = items[items.length - 1]!;
    expect("act" in last && last.act === "delete" && last.danger).toBe(true);
  });

  it("cilindro: configuratore e sensori; nel blocco si può selezionare il blocco", () => {
    const air = acts(contextMenuItems({ kind: "component", configure: "air", sensors: false, inBlock: false, linked: false }));
    expect([!!air["configure-air"], !!air["configure-cylinder"]]).toEqual([true, false]);
    const measure = acts(contextMenuItems({ kind: "component", configure: "measure", sensors: false, inBlock: false, linked: false }));
    expect([!!measure["configure-measure"], !!measure["configure-air"]]).toEqual([true, false]);
    const m = acts(contextMenuItems({ kind: "component", configure: "cylinder", sensors: true, inBlock: true, linked: false }));
    expect(m["configure-cylinder"]).toBeTruthy();
    expect(m.sensors).toBeTruthy();
    expect(m["select-block"]).toBeTruthy();
    expect(m["configure-valve"]).toBeUndefined();
    expect(m["straighten-linked"]!.disabled).toBe(true); // nessuna linea collegata
  });

  it("linea: punto di connessione qui, pieghe, partenza e arrivo, tubo", () => {
    const m = acts(contextMenuItems(line));
    expect(Object.keys(m)).toEqual(["split-here", "straighten-line", "clear-bends", "side-from", "side-to", "select-same-tube", "delete"]);
    // la voce dice dove andrà il tratto: dalla verticale all'orizzontale e viceversa
    expect(m["side-from"]!.label).toBe("Partenza: passa a ↔ orizzontale");
    expect(m["side-from"]!.checked).toBe(false);
    expect(m["side-to"]!.label).toBe("Arrivo: passa a ↕ verticale");
    expect(m["side-to"]!.checked).toBe(true);
    expect(m["select-same-tube"]!.label).toBe("Seleziona le linee con questo tubo");
  });

  it("linea senza pieghe, capo su un punto di connessione, unica col suo tubo: voci grigie", () => {
    const m = acts(contextMenuItems({ ...line, bends: false, sameTube: 1, from: { vertical: true, side: false, locked: true } } as MenuTarget));
    expect(m["straighten-line"]!.disabled).toBe(true);
    expect(m["clear-bends"]!.disabled).toBe(true);
    expect(m["side-from"]!.disabled).toBe(true);
    expect(m["select-same-tube"]!.disabled).toBe(true);
    expect(m["split-here"]!.disabled).toBeFalsy();
  });

  it("filo elettrico: niente tubo; collegamento diretto: solo elimina", () => {
    const wire = acts(contextMenuItems({ ...line, wire: true } as MenuTarget));
    expect(wire["select-same-tube"]).toBeUndefined();
    expect(wire.delete!.label).toBe("Elimina filo");
    expect(names(contextMenuItems({ ...line, direct: true } as MenuTarget))).toEqual(["delete"]);
  });

  it("più linee: raddrizza e togli le pieghe valgono per tutte", () => {
    const items = contextMenuItems({ kind: "lines", count: 3, bends: false });
    expect(items[0]).toEqual({ heading: "3 linee selezionate" });
    const m = acts(items);
    expect(Object.keys(m)).toEqual(["straighten-lines", "clear-bends-lines", "delete"]);
    expect(m["straighten-lines"]!.disabled).toBe(true);
  });

  it("più oggetti: allinea in un sottomenu, distribuisci solo da 3 componenti", () => {
    const items = contextMenuItems({ kind: "multi", components: 2, annotations: 0, linesBetween: 1, linked: true });
    const sub = items.find((e) => "submenu" in e);
    expect(sub && "submenu" in sub && sub.submenu).toBe("Allinea");
    const m = acts(items);
    expect(m["align-left"]!.disabled).toBe(false);
    expect(m["align-dist-h"]!.disabled).toBe(true);
    expect(acts(contextMenuItems({ kind: "multi", components: 3, annotations: 0, linesBetween: 0, linked: true }))["align-dist-v"]!.disabled).toBe(false);
    // solo annotazioni: niente blocco né specchia
    const anns = acts(contextMenuItems({ kind: "multi", components: 0, annotations: 2, linesBetween: 0, linked: false }));
    expect(anns.merge!.disabled).toBe(true);
    expect(anns["mirror-h"]!.disabled).toBe(true);
    expect(anns["select-lines-between"]!.disabled).toBe(true);
  });

  it("allinea alla griglia: componente, più oggetti (sottomenu), blocco; foglio vuoto senza simboli: grigia", () => {
    expect(acts(contextMenuItems(valve))["snap-grid"]!.key).toBe("G");
    const multi = acts(contextMenuItems({ kind: "multi", components: 2, annotations: 0, linesBetween: 0, linked: false }));
    expect(multi["snap-grid"]!.label).toBe("Alla griglia");
    expect(multi["snap-grid"]!.disabled).toBe(false);
    expect(acts(contextMenuItems({ kind: "multi", components: 0, annotations: 2, linesBetween: 0, linked: false }))["snap-grid"]!.disabled).toBe(true);
    expect(acts(contextMenuItems({ kind: "block", linked: false }))["snap-grid"]).toBeTruthy();
    expect(acts(contextMenuItems({ kind: "empty", canPaste: false, canUndo: false, canRedo: false, hasComponents: false }))["snap-grid"]!.disabled).toBe(true);
  });

  it("blocco: dividi e salva nella libreria", () => {
    expect(names(contextMenuItems({ kind: "block", linked: true })).slice(0, 2)).toEqual(["split-block", "save-block"]);
  });

  it("annotazione: richiamo e ruota solo per i testi; blocca con la spunta; ordine", () => {
    const text = acts(contextMenuItems({ kind: "annotation", text: true, leader: false, locked: true, first: true, last: false }));
    expect(text["leader-add"]).toBeTruthy();
    expect(text.rotate).toBeTruthy();
    expect(text.lock!.checked).toBe(true);
    expect(text.back!.disabled).toBe(true);
    expect(text.front!.disabled).toBe(false);
    const rect = acts(contextMenuItems({ kind: "annotation", text: false, leader: false, locked: false, first: false, last: true }));
    expect(rect["leader-add"]).toBeUndefined();
    expect(rect.rotate).toBeUndefined();
    expect(rect.front!.disabled).toBe(true);
    expect(acts(contextMenuItems({ kind: "annotation", text: true, leader: true, locked: false, first: false, last: false }))["leader-remove"]).toBeTruthy();
  });

  it("foglio vuoto: incolla qui solo con qualcosa negli appunti, annulla e ripeti secondo la storia", () => {
    const m = acts(contextMenuItems({ kind: "empty", canPaste: false, canUndo: true, canRedo: false, hasComponents: true }));
    expect(Object.keys(m)).toEqual(["paste-here", "select-all", "snap-grid", "fit", "schema", "undo", "redo"]);
    expect(m["snap-grid"]!.label).toBe("Allinea tutto alla griglia");
    expect(m["snap-grid"]!.disabled).toBe(false);
    expect(m["paste-here"]!.disabled).toBe(true);
    expect(m.undo!.disabled).toBe(false);
    expect(m.redo!.disabled).toBe(true);
  });

  it("in simulazione: niente modifiche, solo regolazioni e vista", () => {
    const items = contextMenuItems({ kind: "sim", name: "1V1 · Comando", tunable: true });
    expect(items[0]).toEqual({ heading: "1V1 · Comando" });
    expect(names(items)).toEqual(["tune", "fit"]);
    expect(names(contextMenuItems({ kind: "sim", name: null, tunable: false }))).toEqual(["fit"]);
  });

  it("nessun separatore all'inizio, alla fine o due di fila", () => {
    const targets: MenuTarget[] = [valve, line, { kind: "lines", count: 2, bends: true },
      { kind: "multi", components: 2, annotations: 1, linesBetween: 0, linked: false }, { kind: "block", linked: false },
      { kind: "annotation", text: false, leader: false, locked: false, first: true, last: true },
      { kind: "empty", canPaste: true, canUndo: false, canRedo: false, hasComponents: false }, { kind: "sim", name: null, tunable: false },
      { kind: "connection", wire: true, direct: false, bends: false, tube: false, sameTube: 0, from: null, to: null }];
    for (const t of targets) {
      const items = contextMenuItems(t);
      const seps = items.map((e) => "sep" in e);
      expect(seps[0], t.kind).toBe(false);
      expect(seps[seps.length - 1], t.kind).toBe(false);
      expect(seps.some((s, i) => s && seps[i + 1]), t.kind).toBe(false);
    }
  });
});

describe("posizione del menu", () => {
  it("accanto al puntatore quando ci sta", () => {
    expect(placeMenu(100, 100, 200, 300, 1000, 800)).toEqual({ left: 102, top: 102 });
  });
  it("si gira a sinistra e in alto vicino ai bordi, senza uscire dall'area", () => {
    expect(placeMenu(950, 700, 200, 300, 1000, 800)).toEqual({ left: 748, top: 398 });
    // area più bassa del menu: resta attaccato al margine alto
    expect(placeMenu(50, 100, 200, 300, 1000, 250)).toEqual({ left: 52, top: 8 });
  });
});

describe("ordine delle annotazioni", () => {
  const list = (): AnnotationData[] => ["A1", "A2", "A3", "A4"].map((id, i) => ({ id, kind: "rect", x: i, y: 0, w: 20, h: 20 }));
  it("primo piano: in fondo all'elenco, tenendo l'ordine tra le spostate", () => {
    const a = list();
    expect(reorderAnns(a, ["A1", "A3"], "front")).toBe(true);
    expect(a.map((x) => x.id)).toEqual(["A2", "A4", "A1", "A3"]);
  });
  it("sfondo: in testa all'elenco", () => {
    const a = list();
    expect(reorderAnns(a, ["A4"], "back")).toBe(true);
    expect(a.map((x) => x.id)).toEqual(["A4", "A1", "A2", "A3"]);
  });
  it("già in primo piano: niente cambia", () => {
    const a = list();
    expect(reorderAnns(a, ["A4"], "front")).toBe(false);
    expect(a.map((x) => x.id)).toEqual(["A1", "A2", "A3", "A4"]);
  });
});
