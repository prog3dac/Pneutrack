/** Testi e unità delle regolazioni che si cambiano in simulazione. */
import { type TunableKind, type Tunable } from "../sim/network";
import { BAR } from "../solver/constants";

/** unità mostrata dai cursori: bar, % e secondi */
export const TUNE_UNIT: Record<TunableKind, { k: number; unit: string; digits: number }> = {
  pressure: { k: 1 / BAR, unit: "bar", digits: 1 },
  opening: { k: 100, unit: "%", digits: 0 },
  time: { k: 1, unit: "s", digits: 1 },
};
export const tuneText = (t: Tunable, v = t.value) => {
  const u = TUNE_UNIT[t.kind];
  return `${(v * u.k).toFixed(u.digits).replace(".", ",")} ${u.unit}`;
};
/** valore da scrivere nello schema: "6.5 bar", "35 %", "2.5 s" */
export const tuneParam = (t: Tunable) => {
  const u = TUNE_UNIT[t.kind];
  return `${+(t.value * u.k).toFixed(u.digits + 1)} ${u.unit}`;
};
export const tuneKey = (t: Tunable) => `${t.id}|${t.param}`;
