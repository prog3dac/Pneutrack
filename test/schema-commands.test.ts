import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ALIGN_LABELS } from "../src/model/align";
import { FLOAT_ICONS, SCHEMA_BAR_LAYOUT, schemaBarHtml, schemaCommands, type SchemaCmdState } from "../src/ui/cmdbar";
import { canRun, ICON, keyLabel } from "../src/symbol-editor/commands";

const base: SchemaCmdState = {
  sim: false, sel: 0, any: false, comps: 5, component: false, rotatable: false, canUndo: false, canRedo: false, clip: false,
};
const on = (s: Partial<SchemaCmdState>) => {
  const st = { ...base, ...s };
  return schemaCommands(() => {}).filter((c) => canRun(c, st)).map((c) => c.id);
};

describe("editor degli schemi: barra dei comandi con icone", () => {
  it("ogni id della barra ha il suo comando, con icona, e viceversa", () => {
    const cmds = schemaCommands(() => {});
    const ids = SCHEMA_BAR_LAYOUT.flatMap((g) => g.ids);
    expect(new Set(ids).size).toBe(ids.length);
    expect(cmds.map((c) => c.id).sort()).toEqual([...ids].sort());
    for (const c of cmds) expect(c.icon, c.id).toMatch(/<(path|rect|circle)/);
    for (const m of Object.keys(ALIGN_LABELS)) expect(ids).toContain(`align-${m}`);
  });

  it("l'HTML usa data-act e tiene gli id cercati dal resto dell'app", () => {
    const html = schemaBarHtml(schemaCommands(() => {}));
    const acts = [...html.matchAll(/data-act="([^"]+)"/g)].map((m) => m[1]);
    expect(acts).toEqual(SCHEMA_BAR_LAYOUT.flatMap((g) => g.ids));
    for (const id of ["btn-undo", "btn-redo", "btn-cut", "btn-copy", "btn-paste"]) expect(html).toContain(`id="${id}"`);
    expect(html.match(/se-cmd-group/g)).toHaveLength(SCHEMA_BAR_LAYOUT.length);
    expect(html).toContain('title="Annulla (Ctrl+Z)"');
    expect(html).toContain('title="Dati del componente (anche doppio clic) (Invio)"');
  });

  it("i comandi si accendono secondo la selezione", () => {
    expect(on({})).toEqual(["select-all", "snap-grid"]);
    expect(on({ canUndo: true, clip: true })).toEqual(expect.arrayContaining(["undo", "paste"]));
    const one = on({ sel: 1, any: true, component: true, rotatable: true });
    expect(one).toEqual(expect.arrayContaining(["cut", "copy", "duplicate", "delete", "props", "rotate", "mirror-h", "mirror-v", "snap-grid"]));
    expect(one.filter((id) => id.startsWith("align-"))).toEqual([]);
    const two = on({ sel: 2, any: true });
    expect(two).toContain("align-left");
    expect(two).not.toContain("align-dist-h");
    expect(two).not.toContain("props");
    expect(on({ sel: 3, any: true })).toContain("align-dist-v");
    // una linea selezionata: niente componenti, «Su griglia» non ha cosa spostare
    expect(on({ any: true })).not.toContain("snap-grid");
  });

  it("in simulazione lo schema non si modifica: resta solo Copia", () => {
    expect(on({ sim: true, sel: 3, any: true, component: true, rotatable: true, canUndo: true, canRedo: true, clip: true })).toEqual(["copy"]);
  });

  it("i tasti nei suggerimenti sono quelli dell'editor", () => {
    expect(keyLabel({ key: "enter" })).toBe("Invio");
    const keys = Object.fromEntries(schemaCommands(() => {}).map((c) => [c.id, c.keys?.[0] ? keyLabel(c.keys[0]) : ""]));
    expect(keys).toMatchObject({ undo: "Ctrl+Z", redo: "Ctrl+Y", duplicate: "Ctrl+D", delete: "Canc", "select-all": "Ctrl+A", rotate: "R", "mirror-h": "H", "mirror-v": "V", "snap-grid": "G" });
  });

  it("index.html: niente più menu Modifica né frecce ↶ ↷, e i pulsanti sul foglio hanno un'icona", () => {
    const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
    expect(html).toContain('id="cmdbar"');
    expect(html).not.toContain('id="edit-menu"');
    expect(html).not.toContain('data-act="undo"');
    const floating = (id: string) => {
      const a = html.indexOf(`id="${id}"`), b = html.indexOf("</div>", a);
      return [...html.slice(a, b).matchAll(/<button[^>]*data-act="([^"]+)"/g)].map((m) => m[1]!);
    };
    for (const act of floating("selbar")) expect(FLOAT_ICONS[act], act).toBeTruthy();
    for (const act of ["zoom-out", "zoom-in", "fit"]) expect(FLOAT_ICONS[act]).toBe(ICON[act === "fit" ? "fit" : act === "zoom-in" ? "zoomIn" : "zoomOut"]);
  });
});
