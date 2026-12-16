// «Salva con nome»: il nome scritto decide se si può salvare e che avviso mostrare.
import { describe, expect, it } from "vitest";
import { saveAsStatus } from "../src/ui/saveAs";

const ctx = { hasProject: true, openName: "Pressa", existing: ["Pressa", "Banco prova"] };

describe("Salva con nome", () => {
  it("serve un nome", () => {
    expect(saveAsStatus("   ", ctx).ok).toBe(false);
  });
  it("lo stesso nome del progetto aperto non crea un doppione: basta Salva", () => {
    expect(saveAsStatus(" pressa ", ctx)).toMatchObject({ ok: false, note: expect.stringMatching(/Ctrl\+S/) });
  });
  it("una bozza può prendere qualsiasi nome", () => {
    expect(saveAsStatus("Pressa", { ...ctx, hasProject: false, existing: [] })).toEqual({ ok: true, note: "" });
  });
  it("il nome di un altro progetto si può usare, con l'avviso che non lo sostituisce", () => {
    expect(saveAsStatus("BANCO PROVA", ctx)).toMatchObject({ ok: true, note: expect.stringMatching(/non viene sostituito/) });
  });
  it("un nome nuovo va bene senza avvisi", () => {
    expect(saveAsStatus("Pressa 2", ctx)).toEqual({ ok: true, note: "" });
  });
});
