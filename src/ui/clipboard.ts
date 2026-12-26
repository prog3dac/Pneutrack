/** Contenuto degli appunti: componenti copiati e campi di testo. */
import { type Fragment, parseFragment } from "../model/blocks";
import { type AnnotationData, normalizeAnnotations } from "../model/annotations";

export const CLIP_KEY = "pneutrack.clipboard.v1"; // ultima copia, condivisa tra progetti e schede
export const CLIP_FORMAT = "pneutrack/clipboard";
/**
 * Appunti: componenti (frammento) e annotazioni. `origin` è l'angolo dei componenti, o delle sole
 * annotazioni se non ci sono componenti; le annotazioni sono scritte rispetto a `origin`.
 */
export interface Clip { format: typeof CLIP_FORMAT; block: boolean; origin: [number, number]; fragment: Fragment | null; anns?: AnnotationData[] }
export function parseClip(text: string | null | undefined): Clip | null {
  if (!text) return null;
  try {
    const raw = JSON.parse(text) as Partial<Clip>;
    if (raw?.format !== CLIP_FORMAT) return null;
    const fragment = parseFragment(raw.fragment);
    const anns = normalizeAnnotations(raw.anns);
    if (!fragment && !anns.length) return null;
    const o = Array.isArray(raw.origin) && raw.origin.length === 2 ? raw.origin as [number, number] : [0, 0] as [number, number];
    return { format: CLIP_FORMAT, block: !!raw.block && !!fragment, origin: o, fragment, ...(anns.length ? { anns } : {}) };
  } catch { return null; }
}
export function storedClip(): Clip | null {
  try { return parseClip(localStorage.getItem(CLIP_KEY)); } catch { return null; }
}
/** Si sta scrivendo in un campo: copia e incolla valgono per il testo, non per i componenti. */
export const editingText = () => !!(document.activeElement?.closest("input, select, textarea"));
