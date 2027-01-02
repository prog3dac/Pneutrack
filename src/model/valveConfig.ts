/**
 * Configuratore delle valvole distributrici: dalla valvola dello schema alle scelte della finestra e ritorno.
 *
 * La finestra lavora su un {@link ValveConfig}; {@link applyValveConfig} lo scrive nei campi del componente,
 * con la funzione normalizzata quando le caselle coincidono con una delle funzioni di sempre (5/2, 5/3E…) e
 * con `boxes` quando il corpo è personalizzato. I campi che non hanno più senso (finecorsa senza rullo,
 * posizione iniziale di una monostabile…) si tolgono, così il componente resta valido.
 */
import {
  initialChoices, isElectric, isManual, isManualDetent, naturalRestPosition, isMechanical, isReturn, pilotedOf, STANDARD_FUNCTIONS, type Actuation, type ComponentData,
  type Piloted,
} from "./components";
import {
  CELLS, formatBox, parseBoxes, positionsOf, sameBox, STANDARD_BOXES, valveBoxes, waysOf, type BoxItem, type BoxPosition, type Ways,
} from "./valveBody";

export interface ValveConfig {
  label: string;
  ways: Ways;
  /** caselle da sinistra (14) a destra (12), come testo "1>4 2>3 x5" */
  boxes: string[];
  act14: Actuation;
  act12: Actuation;
  /** secondo comando dello stesso lato, "" se manca */
  aux14: Actuation | "";
  aux12: Actuation | "";
  override: "none" | "push" | "detent";
  /** protezione dei comandi manuali, per lato */
  guard14: Guard;
  guard12: Guard;
  /** stadio pilota disegnato davanti ai comandi non elettrici (solo grafica), "" se manca */
  piloted14: Piloted | "";
  piloted12: Piloted | "";
  /** molla meccanica disegnata sopra un altro comando o sopra la molla pneumatica esterna (solo grafica) */
  spring14: boolean;
  spring12: boolean;
  /** lato con il mantenimento in posizione (riquadro con le tacche), "" se non c'è */
  hold: "" | "14" | "12";
  /** bistabili: casella di partenza */
  initial: "" | BoxPosition;
  /** "" se nessun lato è dominante */
  dominant: "" | "14" | "12";
  /** portata nominale Qn come scritta nei parametri ("1000 l/min"), "" se manca */
  flow: string;
}

/** Caselle di partenza per vie e posizioni: quelle della funzione normalizzata, o le prime dell'elenco. */
export function defaultBoxes(ways: Ways, positions: number): string[] {
  const std = STANDARD_FUNCTIONS.find((f) => waysOf(f) === ways && positionsOf(f) === positions && f.length === 3);
  if (std) return STANDARD_BOXES[std]!.map(formatBox);
  // con meno caselle che posizioni (2 vie, 3 posizioni) l'elenco ricomincia
  const list = CELLS[ways];
  return Array.from({ length: positions }, (_, i) => formatBox(list[i % list.length]!.items));
}

export type Guard = "none" | "cover" | "lock";
/** Comandi con lo stadio pilota disegnato a parte: non i ritorni, non i solenoidi (lì il pilotaggio è nel comando). */
/**
 * La molla meccanica in più si disegna dove il comando non ne ha già una: sopra la molla pneumatica esterna, sopra un
 * comando con due posizioni o con arresto. Con tre posizioni e un comando senza arresto c'è già quella di centraggio.
 */
/** Comando con arresto che corrisponde a un comando manuale (leva → leva con arresto…), o undefined se non c'è. */
export const DETENT_OF: Partial<Record<Actuation, Actuation>> = {
  lever: "lever_detent", lever_detent: "lever_detent", pushpull: "pushpull_detent", pushpull_detent: "pushpull_detent",
  rotary: "rotary_knob", rotary_knob: "rotary_knob", key: "key",
};
/** Il comando senza le tacche, per i menu quando l'arresto è disegnato come mantenimento sul lato opposto. */
export const PLAIN_OF: Partial<Record<Actuation, Actuation>> = {
  lever_detent: "lever", pushpull_detent: "pushpull", rotary_knob: "rotary", key: "key",
};
export const extraSpringFits = (a: Actuation, positions: number) =>
  a === "air_return_ext" || (!isReturn(a) && (positions !== 3 || isManualDetent(a)));
const canPilot = (a: Actuation) => !isReturn(a) && a !== "solenoid" && a !== "solenoid_pilot" && a !== "solenoid_pilot_ext";
const guardOf = (v: string | undefined): Guard => (v === "cover" || v === "lock" ? v : "none");

export function valveConfigOf(c: ComponentData): ValveConfig {
  const opt = (v: string | undefined) => (v && v !== "none" ? (v as Actuation) : "");
  return {
    label: c.label ?? "",
    ways: waysOf(c.function),
    boxes: valveBoxes(c).map(formatBox),
    act14: (c.actuation_14 ?? "solenoid") as Actuation,
    act12: (c.actuation_12 ?? "spring") as Actuation,
    aux14: opt(c.aux_14),
    aux12: opt(c.aux_12),
    override: c.override === "push" || c.override === "detent" ? c.override : "none",
    guard14: guardOf(c.guard_14),
    guard12: guardOf(c.guard_12),
    piloted14: pilotedOf(c.piloted_14) ?? "",
    piloted12: pilotedOf(c.piloted_12) ?? "",
    spring14: c.spring_14 === "yes",
    spring12: c.spring_12 === "yes",
    hold: c.detent_at === "14" || c.detent_at === "12" ? c.detent_at : "",
    initial: c.initial && initialChoices(c.function).includes(c.initial as BoxPosition) ? c.initial as BoxPosition : "",
    dominant: c.dominant === "14" || c.dominant === "12" ? c.dominant : "",
    flow: c.params?.flow ?? "",
  };
}

/** Funzione normalizzata con queste caselle, se c'è (5/2, 4/3E…). */
export function standardFunctionFor(ways: Ways, boxes: BoxItem[][]): string | null {
  return STANDARD_FUNCTIONS.find((f) => {
    const std = STANDARD_BOXES[f]!;
    return waysOf(f) === ways && std.length === boxes.length && std.every((b, i) => sameBox(b, boxes[i]!));
  }) ?? null;
}

/** Il componente con le scelte del configuratore. Lancia un Error se le caselle non sono valide. */
export function applyValveConfig(c: ComponentData, cfg: ValveConfig): ComponentData {
  const boxes = parseBoxes(cfg.boxes.join(" | "), cfg.ways);
  const out: ComponentData = { ...c, params: { ...c.params } };
  const std = standardFunctionFor(cfg.ways, boxes);
  out.function = std ?? `${cfg.ways}/${boxes.length}`;
  if (std) delete out.boxes; else out.boxes = cfg.boxes.join(" | ");
  out.actuation_14 = cfg.act14;
  out.actuation_12 = cfg.act12;
  if (cfg.label.trim()) out.label = cfg.label.trim(); else delete out.label;
  for (const side of ["14", "12"] as const) {
    const act = side === "14" ? cfg.act14 : cfg.act12;
    const aux = side === "14" ? cfg.aux14 : cfg.aux12;
    // il secondo comando non sta su un lato con il ritorno, né due rulli sullo stesso lato
    if (aux && !isReturn(act) && !(isMechanical(aux) && isMechanical(act))) out[`aux_${side}`] = aux;
    else delete out[`aux_${side}`];
    if (!isMechanical(act) && !isMechanical(out[`aux_${side}`] as Actuation | undefined)) { delete out[`cam_${side}`]; delete out[`cam_${side}_hold`]; }
    // protezione (con o senza blocco): solo sui comandi manuali; non cambia la simulazione
    const guard = side === "14" ? cfg.guard14 : cfg.guard12;
    if (guard !== "none" && isManual(act)) out[`guard_${side}`] = guard;
    else delete out[`guard_${side}`];
    // stadio pilota: solo grafica; sui solenoidi è già nel comando, sui ritorni non c'è
    const piloted = side === "14" ? cfg.piloted14 : cfg.piloted12;
    if (piloted && canPilot(act)) out[`piloted_${side}`] = piloted;
    else delete out[`piloted_${side}`];
    // molla meccanica in più: solo dove il comando non la porta già (ritorno, molla di centraggio)
    const spring = side === "14" ? cfg.spring14 : cfg.spring12;
    if (spring && extraSpringFits(act, boxes.length)) out[`spring_${side}`] = "yes";
    else delete out[`spring_${side}`];
  }
  // mantenimento in posizione: il comando dell'altro lato diventa quello con arresto, su tutti e due i lati
  const holdOther = cfg.hold === "14" ? "12" : "14";
  const held = cfg.hold ? DETENT_OF[out[`actuation_${holdOther}`] as Actuation] : undefined;
  if (cfg.hold && held) {
    out[`actuation_${holdOther}`] = held;
    out[`actuation_${cfg.hold}`] = held;
    out.detent_at = cfg.hold;
    for (const k of ["aux", "guard", "piloted", "spring", "cam"] as const) delete out[`${k}_${cfg.hold}`];
  } else delete out.detent_at;
  out.override = isElectric(out.actuation_14 as Actuation) || isElectric(out.actuation_12 as Actuation) ? cfg.override : "none";
  // una posizione: passaggi fissi, nessun comando né scelta legata ai comandi
  if (boxes.length === 1) {
    out.actuation_14 = "spring";
    out.actuation_12 = "spring";
    for (const side of ["14", "12"] as const) for (const k of ["aux", "guard", "piloted", "spring", "cam"] as const) delete out[`${k}_${side}`];
    delete out.detent_at;
    out.override = "none";
  }
  // posizione iniziale: per ogni valvola, come in FluidSIM; si scrive solo se non è la casella di riposo
  if (cfg.initial && initialChoices(out.function).includes(cfg.initial) && cfg.initial !== naturalRestPosition(out)) out.initial = cfg.initial;
  else delete out.initial;
  if (cfg.dominant && !isReturn(out.actuation_14 as Actuation) && !isReturn(out.actuation_12 as Actuation)) out.dominant = cfg.dominant;
  else delete out.dominant;
  if (cfg.flow.trim()) {
    const f = cfg.flow.trim();
    out.params!.flow = /^[\d.,]+$/.test(f) ? `${f} l/min` : f;
  } else delete out.params!.flow;
  return out;
}

/** Campi della valvola da ricordare nella libreria «Le mie valvole» (senza sigla, finecorsa e codice). */
export function valveTemplate(c: ComponentData): Partial<ComponentData> {
  const keep = ["label", "function", "boxes", "actuation_14", "actuation_12", "aux_14", "aux_12", "guard_14", "guard_12", "piloted_14", "piloted_12", "spring_14", "spring_12", "detent_at", "override",
    "initial", "dominant", "params"] as const;
  const out: Partial<ComponentData> = {};
  for (const k of keep) if (c[k] !== undefined) (out as Record<string, unknown>)[k] = structuredClone(c[k]);
  return out;
}

/**
 * Toglie dalla valvola i campi che le scelte del pannello hanno reso senza senso: caselle personalizzate di
 * un'altra funzione, secondo comando su un lato con il ritorno, posizione iniziale di una valvola non bistabile,
 * segnale dominante con un ritorno. Modifica `c`.
 */
export function sanitizeValve(c: ComponentData, changed?: string): void {
  if (changed === "function") delete c.boxes;
  const a14 = (c.actuation_14 ?? "solenoid") as Actuation, a12 = (c.actuation_12 ?? "spring") as Actuation;
  for (const [side, act] of [["14", a14], ["12", a12]] as const) {
    const aux = c[`aux_${side}`] as Actuation | undefined;
    if (aux && (isReturn(act) || (isMechanical(aux) && isMechanical(act)))) delete c[`aux_${side}`];
  }
  if (c.initial && !initialChoices(c.function).includes(c.initial as BoxPosition)) delete c.initial;
  if (c.dominant && (isReturn(a14) || isReturn(a12))) delete c.dominant;
}

/**
 * Comandi di un lato come li presenta la finestra (alla FluidSIM): ritorno a molla e molla pneumatica come caselle
 * da spuntare, poi tre menu, manuale, meccanico e pneumatico/elettrico; «Pilotato» rende indiretto il solenoide
 * (elettropilota), con l'alimentazione esterna se spuntata. Nel componente diventano il comando del lato
 * (`actuation_14/12`) e il secondo comando (`aux_14/12`).
 */
export interface SideChoice {
  /** mantenimento in posizione: esclude gli altri comandi del lato */
  hold?: boolean;
  spring: boolean;
  air: boolean;
  airExt: boolean;
  piloted: boolean;
  pilotExt: boolean;
  manual: Actuation | "";
  mech: Actuation | "";
  /** solenoide, pilotaggio pneumatico e gli altri comandi elettrici */
  drive: Actuation | "";
  /** secondo comando manuale (leva e pulsante sullo stesso lato): il menu ne mostra uno solo, l'altro si conserva */
  manual2?: Actuation;
}

/** Comandi del menu pneumatico/elettrico (il solenoide pilotato si ottiene con «Pilotato»). */
export const DRIVE_ACTUATIONS: Actuation[] = ["solenoid", "pilot", "pilot_differential", "proportional", "piezo", "stepper"];
export const MANUAL_ACTUATIONS: Actuation[] = ["manual", "pull", "pushpull", "pushpull_detent", "rotary", "rotary_knob", "grip",
  "key", "lever", "lever_detent", "pedal", "pedal_double"];
export const MECH_ACTUATIONS: Actuation[] = ["plunger", "plunger_adjustable", "mechanical", "roller_oneway"];

const EMPTY_SIDE: SideChoice = { spring: false, air: false, airExt: false, piloted: false, pilotExt: false, manual: "", mech: "", drive: "" };

/**
 * Scelte della finestra per un lato. Con tre posizioni la molla di centraggio sta sui lati con un comando senza
 * arresto: nella finestra è la casella «Ritorno a molla» spuntata insieme al comando, come in FluidSIM.
 */
export function sideChoiceOf(act: Actuation, aux: Actuation | "", piloted: Piloted | "" = "", positions = 2, spring = false,
  hold: "" | "here" | "opposite" = ""): SideChoice {
  const s: SideChoice = { ...EMPTY_SIDE };
  if (hold === "here") return { ...s, hold: true };
  if (hold === "opposite") act = PLAIN_OF[act] ?? act;
  if (spring && extraSpringFits(act, positions)) s.spring = true;
  if (piloted && !isReturn(act)) { s.piloted = true; s.pilotExt = piloted === "ext"; }
  if (positions === 3 && !isReturn(act) && !isManualDetent(act)) s.spring = true;
  switch (act) {
    case "spring": s.spring = true; return s;
    case "air_return": s.air = true; return s;
    case "air_return_ext": s.air = true; s.airExt = true; return s;
    case "spring_air_return": s.spring = true; s.air = true; return s;
    case "solenoid_pilot": s.drive = "solenoid"; s.piloted = true; break;
    case "solenoid_pilot_ext": s.drive = "solenoid"; s.piloted = true; s.pilotExt = true; break;
    default:
      if (DRIVE_ACTUATIONS.includes(act)) s.drive = act;
      else if (isManual(act)) s.manual = act;
      else if (isMechanical(act)) s.mech = act;
  }
  if (aux && isManual(aux) && s.manual) s.manual2 = aux;
  else if (aux && isManual(aux)) s.manual = aux;
  else if (aux && isMechanical(aux) && !s.mech) s.mech = aux;
  return s;
}

/** Esito delle scelte di un lato: il comando (null se manca) e, se le scelte non vanno, il motivo. */
export interface SideResult {
  act: Actuation | null; aux: Actuation | ""; piloted: Piloted | "";
  /** molla meccanica disegnata in più (sopra il comando o sopra la molla pneumatica esterna) */
  spring?: true;
  /** il lato ha il mantenimento in posizione (il comando viene dall'altro lato) */
  hold?: true;
  error?: string;
}

/**
 * Comando, secondo comando e stadio pilota del lato dalle scelte della finestra. Anche quando le scelte non vanno
 * restituisce il meglio che si può disegnare, con il motivo in `error`, così l'anteprima segue ogni scelta.
 * - La molla pneumatica è un ritorno: esclude gli altri comandi.
 * - La molla meccanica da sola è il ritorno. Insieme a un comando si disegna sopra: con tre posizioni e un comando
 *   senza arresto è la molla di centraggio (che allora c'è sempre); negli altri casi è solo disegnata.
 * - Senza ritorno vale il primo tra pneumatico/elettrico, manuale e meccanico; il successivo è il secondo comando
 *   (al massimo due comandi per lato, come nel componente).
 * - «Pilotato» sul solenoide dà il solenoide pilotato; sugli altri comandi è lo stadio pilota disegnato; da solo è il
 *   pilotaggio pneumatico con lo stadio pilota.
 */
export function applySideChoice(s: SideChoice, positions = 2): SideResult {
  if (s.hold) {
    const other = s.spring || s.air || s.drive || s.manual || s.mech || s.manual2 || s.piloted;
    return { act: null, aux: "", piloted: "", hold: true, ...(other ? { error: "il mantenimento in posizione esclude gli altri comandi del lato" } : {}) };
  }
  const pil: Piloted | "" = s.piloted ? (s.pilotExt ? "ext" : "int") : "";
  const solenoid = s.drive === "solenoid" && !!pil;
  const drive: Actuation | "" = solenoid ? (pil === "ext" ? "solenoid_pilot_ext" : "solenoid_pilot") : s.drive;
  const cmds = [drive, s.manual, s.mech, s.manual2 ?? ""].filter((a): a is Actuation => !!a);
  if (s.air) {
    // molla e molla pneumatica: c'è il comando apposta; con l'alimentazione esterna la molla è in più
    const act: Actuation = s.airExt ? "air_return_ext" : s.spring ? "spring_air_return" : "air_return";
    const r: SideResult = { act, aux: "", piloted: "", ...(s.spring && s.airExt ? { spring: true as const } : {}) };
    return cmds.length || pil ? { ...r, error: "la molla pneumatica è un ritorno: il lato non ha altri comandi" } : r;
  }
  if (!cmds.length && pil) cmds.push("pilot");
  if (!cmds.length) return s.spring ? { act: "spring", aux: "", piloted: "" } : { act: null, aux: "", piloted: "", error: "manca il comando (o il ritorno)" };
  const out: SideResult = { act: cmds[0]!, aux: cmds[1] ?? "", piloted: canPilot(cmds[0]!) ? pil : "" };
  if (s.spring && extraSpringFits(out.act!, positions)) out.spring = true;
  if (cmds.length > 2) return { ...out, error: "al massimo due comandi per lato" };
  if (!s.spring && positions === 3 && !isManualDetent(out.act!)) {
    return { ...out, error: "con tre posizioni un comando senza arresto ha la molla di centraggio" };
  }
  return out;
}
