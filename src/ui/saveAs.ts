/** «Salva con nome»: controllo del nome scritto (pulsante Salva e avviso). */
export interface SaveAsContext {
  /** c'è un progetto aperto (altrimenti è una bozza) */
  hasProject: boolean;
  /** nome del progetto aperto */
  openName: string;
  /** nomi dei progetti salvati */
  existing: readonly string[];
}

export function saveAsStatus(raw: string, ctx: SaveAsContext): { ok: boolean; note: string } {
  const name = raw.trim();
  const low = (s: string) => s.trim().toLocaleLowerCase("it");
  if (!name) return { ok: false, note: "Scrivi il nome del progetto." };
  if (ctx.hasProject && low(name) === low(ctx.openName)) {
    return { ok: false, note: "È il nome del progetto aperto: per salvarlo basta Salva (Ctrl+S). Scegli un nome diverso." };
  }
  if (ctx.existing.some((n) => low(n) === low(name))) {
    return { ok: true, note: `Esiste già un progetto «${name}»: non viene sostituito, se ne crea un altro con lo stesso nome.` };
  }
  return { ok: true, note: "" };
}
