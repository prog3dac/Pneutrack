/**
 * Configuratore dei cilindri e degli altri attuatori del file CILINDRI: un'unica finestra per i cilindri con stelo
 * (semplice e doppio effetto, stelo passante), senza stelo, le pinze, gli attuatori rotanti e i motori. Sceglie la
 * variante e il simbolo; misure e carichi stanno nei dati del componente. Cambiando tipo si conservano i parametri
 * che il nuovo tipo conosce; quelli che non conosce si tolgono e quelli obbligatori che mancano prendono il valore
 * della palette, così il componente resta valido.
 */
import { cushionEnd, CUSHIONING_CHOICES, parseLoadProfile, profileForce, TYPES,
  type ComponentData, type CushionEnd, type Cushioning, type ProfileSide } from "./components";
import { fmtG } from "./units";

export type CylinderKind = "single_push" | "single_pull" | "double" | "double_rod" | "rodless"
  | "gripper_double" | "gripper_single" | "rotary_double" | "rotary_single" | "motor_one_way" | "motor_reversible";
export type CylinderFamily = "rod" | "rodless" | "gripper" | "rotary" | "motor";

/** Famiglie, nell'ordine della finestra, con la variante che si propone scegliendole. */
export const CYLINDER_FAMILIES: { id: CylinderFamily; label: string; first: CylinderKind }[] = [
  { id: "rod", label: "Con stelo", first: "double" }, { id: "rodless", label: "Senza stelo", first: "rodless" },
  { id: "gripper", label: "Pinza", first: "gripper_double" }, { id: "rotary", label: "Rotante", first: "rotary_double" },
  { id: "motor", label: "Motore", first: "motor_reversible" },
];
/** Funzionamenti di ogni famiglia (lo stelo passante è una casella: è un doppio effetto). */
export const FAMILY_KINDS: Record<CylinderFamily, [CylinderKind, string][]> = {
  rod: [["double", "Doppio effetto"], ["single_push", "Semplice effetto in spinta"], ["single_pull", "Semplice effetto in trazione"]],
  rodless: [["rodless", "Doppio effetto"]],
  gripper: [["gripper_double", "Doppio effetto"], ["gripper_single", "Semplice effetto, ritorno a molla"]],
  rotary: [["rotary_double", "Doppio effetto"], ["rotary_single", "Semplice effetto, ritorno a molla"]],
  motor: [["motor_reversible", "Due sensi di rotazione"], ["motor_one_way", "Un senso di rotazione"]],
};
export const familyOf = (k: CylinderKind): CylinderFamily =>
  k === "rodless" ? "rodless" : k.startsWith("gripper") ? "gripper" : k.startsWith("rotary") ? "rotary" : k.startsWith("motor") ? "motor" : "rod";

const TYPE_OF: Record<CylinderKind, string> = {
  single_push: "single_acting_cylinder", single_pull: "single_acting_cylinder", double: "double_acting_cylinder",
  double_rod: "double_rod_cylinder", rodless: "rodless_cylinder",
  gripper_double: "gripper", gripper_single: "gripper", rotary_double: "rotary_actuator", rotary_single: "rotary_actuator",
  motor_one_way: "air_motor", motor_reversible: "air_motor",
};

/** Tipi che il configuratore sa aprire. */
export const CONFIGURABLE_CYLINDERS = new Set(Object.values(TYPE_OF));

export interface CylinderConfig {
  label: string;
  kind: CylinderKind;
  /** semplice effetto: con la molla di ritorno */
  spring: boolean;
  /** senza stelo: accoppiamento del carrello */
  coupling: "slide" | "magnetic";
  /** ammortizzo del fondello (in rientro) e della testata (in uscita) */
  cap: CushionEnd;
  rod: CushionEnd;
  /** doppio effetto con uno stelo: corsa regolabile dal fondello */
  strokeAdjust: boolean;
  /** pinza: presa dall'esterno o dall'interno */
  grip: "external" | "internal";
  magnet: boolean;
  /** disegno: simboli delle versioni precedenti o del file CILINDRI */
  look: "classic" | "file";
  /** parametri come scritti nel file ("32 mm"); vuoto = non scritto */
  params: Record<string, string>;
  /** profilo di forza: righe [posizione, forza] come scritte ("50", "200 N"); nessuna riga = carico costante */
  profile: [string, string][];
  /** verso in cui agisce il profilo */
  profileSide: ProfileSide;
}

export function cylinderKindOf(c: ComponentData): CylinderKind {
  switch (c.type) {
    case "single_acting_cylinder": return c.single_kind === "pull" ? "single_pull" : "single_push";
    case "double_rod_cylinder": return "double_rod";
    case "rodless_cylinder": return "rodless";
    case "gripper": return c.gripper_kind === "single" ? "gripper_single" : "gripper_double";
    case "rotary_actuator": return c.rotary_kind === "single" ? "rotary_single" : "rotary_double";
    case "air_motor": return c.motor_kind === "one_way" ? "motor_one_way" : "motor_reversible";
    default: return "double";
  }
}

export const isSingleKind = (k: CylinderKind) => k === "single_push" || k === "single_pull";
/** Varianti con gli ammortizzi di fine corsa. */
export const hasCushions = (k: CylinderKind) => k === "double" || k === "double_rod" || k === "rodless";

/** Fine corsa interessati, come si scrivono nel file. */
function endsText(cap: boolean, rod: boolean): Cushioning {
  return cap && rod ? "both" : cap ? "cap" : rod ? "rod" : "none";
}

/** Righe del profilo di forza dal testo del file ("0 mm: 0 N; 50 mm: 200 N"). */
export function profileRows(text: string | undefined): [string, string][] {
  return (text ?? "").split(";").map((s) => s.trim()).filter(Boolean).map((part) => {
    const i = part.search(/[:=]/);
    return i < 0 ? [part, ""] : [part.slice(0, i).trim(), part.slice(i + 1).trim()];
  });
}

/** Testo del profilo per il file; le righe vuote non contano, i numeri senza unità valgono mm e N. */
export function profileText(rows: [string, string][]): string {
  return rows.filter(([x, f]) => x.trim() || f.trim()).map(([x, f]) => {
    const xs = /^[-+]?[\d.,]+$/.test(x.trim()) ? `${x.trim()} mm` : x.trim();
    const fs = /^[-+]?[\d.,]+$/.test(f.trim()) ? `${f.trim()} N` : f.trim();
    return `${xs}: ${fs}`;
  }).join("; ");
}

export function cylinderConfigOf(c: ComponentData): CylinderConfig {
  const known = { ...c, cushioning: CUSHIONING_CHOICES.some(([v]) => v === c.cushioning) ? c.cushioning : "none" };
  return {
    label: c.label ?? "",
    kind: cylinderKindOf(c),
    spring: c.spring_return !== "no",
    coupling: c.rodless_kind === "magnetic" ? "magnetic" : "slide",
    cap: cushionEnd(known, "cap"),
    rod: cushionEnd(known, "rod"),
    strokeAdjust: c.stroke_adjust === "yes",
    grip: c.grip === "internal" ? "internal" : "external",
    magnet: c.magnet === "yes",
    look: c.look === "file" ? "file" : "classic",
    params: { ...c.params },
    profile: profileRows(c.load_profile),
    profileSide: profileSideOf(c),
  };
}

/** Il componente con le scelte del configuratore (stessa sigla; il tipo può cambiare). */
export function applyCylinderConfig(c: ComponentData, cfg: CylinderConfig): ComponentData {
  const type = TYPE_OF[cfg.kind];
  const def = TYPES.get(type)!;
  const out: ComponentData = { id: c.id, type };
  for (const k of ["code", "cam", "cam_14", "cam_12"] as const) if (c[k] !== undefined) out[k] = c[k];
  if (cfg.label.trim()) out.label = cfg.label.trim();
  // parametri: solo quelli del nuovo tipo, con le unità principali se scritti come numero
  const params: Record<string, string> = {};
  for (const spec of def.params) {
    // cambiando tipo, un dato obbligatorio che manca parte dal valore della palette
    const v = (cfg.params[spec.name] ?? "").trim() || (type !== c.type && spec.required ? def.defaults[spec.name] ?? "" : "");
    if (!v) continue;
    params[spec.name] = /^[-+]?[\d.,]+$/.test(v) && UNIT[spec.dimension] ? `${v} ${UNIT[spec.dimension]}` : v;
  }
  out.params = params;
  const has = (name: string) => def.options?.some((o) => o.name === name);
  if (has("single_kind")) out.single_kind = cfg.kind === "single_pull" ? "pull" : "push";
  if (has("spring_return")) out.spring_return = cfg.spring ? "yes" : "no";
  if (has("cushioning")) {
    out.cushioning = endsText(cfg.cap !== "none", cfg.rod !== "none");
    const fixed = endsText(cfg.cap === "fixed", cfg.rod === "fixed");
    if (fixed !== "none") out.cushion_fixed = fixed;
  }
  if (has("stroke_adjust") && cfg.strokeAdjust) out.stroke_adjust = "yes";
  if (has("rodless_kind")) out.rodless_kind = cfg.coupling;
  if (has("gripper_kind")) out.gripper_kind = cfg.kind === "gripper_single" ? "single" : "double";
  if (has("grip") && cfg.grip === "internal") out.grip = "internal";
  if (has("rotary_kind")) out.rotary_kind = cfg.kind === "rotary_single" ? "single" : "double";
  if (has("motor_kind")) out.motor_kind = cfg.kind === "motor_one_way" ? "one_way" : "reversible";
  if (has("magnet")) out.magnet = cfg.magnet ? "yes" : "no";
  if (cfg.look === "file") out.look = "file";
  if (hasLoadProfile(type)) setLoadProfile(out, cfg.profile, cfg.profileSide);
  return out;
}

/** Tipi con il profilo di forza: quelli con un carico e una corsa. */
export function hasLoadProfile(type: string): boolean {
  const names = TYPES.get(type)?.params.map((p) => p.name) ?? [];
  return names.includes("load") && names.includes("stroke");
}
const profileSideOf = (c: ComponentData): ProfileSide =>
  c.load_profile_side === "out" || c.load_profile_side === "in" ? c.load_profile_side : "both";

/** Scrive il profilo nel componente; senza punti toglie anche il verso, che nei due versi non si scrive. */
export function setLoadProfile(c: ComponentData, rows: [string, string][], side: ProfileSide): void {
  const text = profileText(rows);
  if (text) c.load_profile = text; else delete c.load_profile;
  if (text && side !== "both") c.load_profile_side = side; else delete c.load_profile_side;
}

/**
 * Profilo tagliato alla corsa [m]: i punti oltre la corsa si tolgono e a fine corsa resta la forza che il profilo
 * aveva lì. `null` se nessun punto è oltre la corsa o se una riga non si legge.
 */
export function fitProfile(rows: [string, string][], stroke: number): [string, string][] | null {
  let pts: [number, number][];
  try { pts = parseLoadProfile(profileText(rows), Infinity); } catch { return null; }
  const inside = pts.filter(([x]) => x <= stroke + 1e-9);
  if (inside.length === pts.length) return null;
  if (!inside.some(([x]) => Math.abs(x - stroke) < 1e-9)) inside.push([stroke, profileForce(pts, stroke)]);
  const num = (v: number, digits: number) => fmtG(Number(v.toFixed(digits)));
  return inside.map(([x, f]) => [`${num(x * 1000, 3)} mm`, `${num(f, 1)} N`]);
}

const UNIT: Partial<Record<string, string>> = { length: "mm", force: "N", mass: "kg", angle: "deg", pressure: "bar" };
