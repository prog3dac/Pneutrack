/** Scelta di cosa mostrare sul foglio (sigle, descrizioni, valori...), ricordata nel browser. */

/** Cosa mostrare nell'area di lavoro (solo visualizzazione: lo schema non cambia). */
export const VIEW_OPTIONS = [
  { key: "ids", label: "Sigle dei componenti", group: "Testi", def: true },
  { key: "desc", label: "Descrizioni", group: "Testi", def: true },
  { key: "values", label: "Valori in simulazione (corsa, pressione, portata, tempo)", group: "Testi", def: true },
  { key: "ports", label: "Numeri delle porte", group: "Testi", def: true },
  { key: "cams", label: "Sigle dei finecorsa", group: "Testi", def: true },
  { key: "tubes", label: "Misure di tutti i tubi", group: "Testi", def: false },
  { key: "dots", label: "Punti di collegamento", group: "Elementi", def: true },
  { key: "blocks", label: "Riquadri dei blocchi", group: "Elementi", def: true },
  { key: "pilot", label: "Linee di pilotaggio", group: "Elementi", def: true },
  { key: "exhaust", label: "Linee di scarico", group: "Elementi", def: true },
  { key: "grid", label: "Griglia", group: "Elementi", def: true },
  { key: "legend", label: "Legenda", group: "Elementi", def: true },
] as const;
export type ViewKey = typeof VIEW_OPTIONS[number]["key"];
export const VIEW_KEY = "pneutrack.view.v1";
export const show = Object.fromEntries(VIEW_OPTIONS.map((o) => [o.key, o.def])) as Record<ViewKey, boolean>;
