/** Blocchi e valvole salvati nel browser, per riusarli in ogni progetto. */
import { type Fragment, parseFragment } from "../model/blocks";
import { type ComponentData, buildComponent } from "../model/components";

export const LIBRARY_KEY = "pneutrack.blocks.v1";
export function blockLibrary(): Fragment[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LIBRARY_KEY) || "[]");
    return Array.isArray(raw) ? raw.map(parseFragment).filter((f): f is Fragment => !!f) : [];
  } catch { return []; }
}
export function saveLibrary(list: Fragment[]) {
  try { localStorage.setItem(LIBRARY_KEY, JSON.stringify(list)); return true; } catch { return false; }
}
export const VALVE_LIBRARY_KEY = "pneutrack.valves.v1";
export interface SavedValve { name: string; data: Partial<ComponentData> }
export function valveLibrary(): SavedValve[] {
  try {
    const raw = JSON.parse(localStorage.getItem(VALVE_LIBRARY_KEY) || "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((v): v is SavedValve => !!v && typeof v.name === "string" && !!v.data && typeof v.data === "object")
      .filter((v) => { try { buildComponent({ ...v.data, id: "V", type: "directional_valve" }); return true; } catch { return false; } });
  } catch { return []; }
}
