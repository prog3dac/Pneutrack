import { describe, expect, it } from "vitest";
import { BAR_LAYOUT, type Command, ICON, barHtml, canRun, commandForKey, keyLabel } from "../src/symbol-editor/commands";

const cmd = (id: string, extra: Partial<Command> = {}): Command => ({ id, label: id, title: id, icon: ICON.undo, run: () => {}, ...extra });
const state = { sel: 0, items: 3, canUndo: true, canRedo: false };

describe("editor dei simboli: barra dei comandi", () => {
  it("i gruppi seguono BAR_LAYOUT e gli id senza comando si saltano", () => {
    const html = barHtml([cmd("fit"), cmd("undo"), cmd("rotate90")]);
    const ids = [...html.matchAll(/data-cmd="([^"]+)"/g)].map((m) => m[1]);
    expect(ids).toEqual(["undo", "rotate90", "fit"]);
    // tre gruppi, due separatori; nessun gruppo vuoto per gli appunti che mancano
    expect(html.match(/se-cmd-group/g)).toHaveLength(3);
    expect(html.match(/se-cmd-sep/g)).toHaveLength(2);
  });

  it("il gruppo Appunti ha già il posto per Taglia, Copia e Incolla", () => {
    const g = BAR_LAYOUT.find((x) => x.name === "Appunti")!;
    expect(g.ids.slice(0, 3)).toEqual(["cut", "copy", "paste"]);
    const html = barHtml([cmd("copy"), cmd("duplicate")]);
    expect([...html.matchAll(/data-cmd="([^"]+)"/g)].map((m) => m[1])).toEqual(["copy", "duplicate"]);
  });

  it("il suggerimento dice il tasto e il testo è protetto", () => {
    const html = barHtml([cmd("undo", { title: `Annulla "x" <b>`, keys: [{ key: "z", mod: true }] })]);
    expect(html).toContain("Annulla &quot;x&quot; &lt;b>");
    expect(html).toMatch(/\((Ctrl|⌘)\+Z\)/);
    expect(keyLabel({ key: "g", shift: true })).toBe("Maiusc+G");
    expect(keyLabel({ key: "delete" })).toBe("Canc");
  });

  it("i tasti trovano il comando giusto, con e senza Ctrl e Maiusc", () => {
    const cmds = [
      cmd("undo", { keys: [{ key: "z", mod: true }] }),
      cmd("redo", { keys: [{ key: "y", mod: true }, { key: "z", mod: true, shift: true }] }),
      cmd("snap", { keys: [{ key: "g", shift: true }] }),
      cmd("del", { keys: [{ key: "delete" }, { key: "backspace" }] }),
      cmd("zin", { keys: [{ key: "+" }] }),
    ];
    const f = (e: Parameters<typeof commandForKey>[1]) => commandForKey(cmds, e)?.id;
    expect(f({ key: "z", ctrlKey: true })).toBe("undo");
    expect(f({ key: "Z", ctrlKey: true, shiftKey: true })).toBe("redo");
    expect(f({ key: "z", metaKey: true })).toBe("undo");
    expect(f({ key: "G", shiftKey: true })).toBe("snap");
    expect(f({ key: "g" })).toBeUndefined(); // G da solo è lo strumento triangolo
    expect(f({ key: "Delete" })).toBe("del");
    expect(f({ key: "+", shiftKey: true })).toBe("zin"); // sulla tastiera italiana + vuole la Maiusc
    expect(f({ key: "z", ctrlKey: true, altKey: true })).toBeUndefined();
  });

  it("un comando si usa solo quando lo stato lo permette", () => {
    const rot = cmd("rotate90", { enabled: (s) => s.sel > 0 });
    expect(canRun(rot, state)).toBe(false);
    expect(canRun(rot, { ...state, sel: 2 })).toBe(true);
    expect(canRun(cmd("fit"), state)).toBe(true);
  });
});
