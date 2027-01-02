/**
 * Tipi di componente: porte (numerazione ISO 5599 per le valvole), parametri da
 * catalogo, percorsi interni della pressione e dati per la palette dell'editor.
 *
 * Per aggiungere un tipo: una voce in {@link TYPES} con porte, parametri e,
 * se trasmette pressione, `paths`; poi simbolo (ui/symbols.ts) e, se simulabile,
 * il comportamento in sim/compile.ts.
 */
import { MAIN_UNIT, Quantity, UnitError, type Dimension } from "./units";
import { parseCam, parseHold, type Cam } from "./cams";
import { ANALOG_SIGNALS, converterSetting, CONVERTER_SETTINGS, hasAirInput, isConverterInput, QUANTITIES, readsCylinder,
  type ConverterInput, type ConverterOutput } from "./converter";
import { parseBoxes, waysOf, WAY_PORTS, type BoxItem, type BoxPosition } from "./valveBody";
import { animIn, loadDoc, portErrors, type Item as SymbolItem, type PortItem as SymbolPort, type SymbolAnim } from "../symbol-editor/model";

/** "electric": morsetto di un componente elettrico; le sue linee sono fili, non tubi. */
export type PortKind = "supply" | "work" | "exhaust" | "pilot" | "electric";
export type Actuation =
  | "solenoid" | "solenoid_pilot" | "solenoid_pilot_ext" | "proportional" | "piezo" | "stepper"
  | "pilot" | "pilot_differential"
  | "manual" | "pull" | "pushpull" | "pushpull_detent" | "rotary" | "rotary_knob" | "grip" | "key" | "lever" | "lever_detent"
  | "pedal" | "pedal_double"
  | "mechanical" | "plunger" | "plunger_adjustable" | "roller_oneway"
  | "spring" | "air_return" | "air_return_ext" | "spring_air_return";
/** Funzioni normalizzate (con il loro contenuto delle caselle) e funzioni n/m dei corpi personalizzati. */
export type StandardFunction = "2/2" | "3/2" | "3/3" | "4/2" | "4/3" | "4/3E" | "5/2" | "5/3" | "5/3E" | "5/3P";
export type ValveFunction = StandardFunction | `${2 | 3 | 4 | 5}/${1 | 2 | 3}`;
export const STANDARD_FUNCTIONS: StandardFunction[] = ["2/2", "3/2", "3/3", "4/2", "4/3", "4/3E", "5/2", "5/3", "5/3E", "5/3P"];

export interface PortSpec {
  name: string;
  kind: PortKind;
  /** può restare scollegata (scarico libero in atmosfera) */
  mayBeOpen: boolean;
}

export interface ParamSpec {
  name: string;
  label: string;
  dimension: Dimension;
  required: boolean;
  /** "catalog": dato di catalogo; "sim": parametro della simulazione (ha un default) */
  group: "catalog" | "sim";
  /** valore usato dalla simulazione se il parametro manca */
  simDefault?: string;
  /** vale anche zero (oltre alle forze di simulazione e alle percentuali) */
  zero?: boolean;
  /** limite superiore escluso, nella stessa dimensione (es. b < 1) */
  below?: number;
  /** percentuale da 0 a 100 %: nell'editor un numero senza unità vale in % (nei file 0,3 vale 30 %) */
  percent?: boolean;
  /** ammette valori negativi (angolo di montaggio) */
  signed?: boolean;
  /** percentuale che non è un'apertura (intasamento, condensa separata): cambia solo i messaggi */
  share?: boolean;
  /** unità di un numero scritto da solo, se non è quella principale della dimensione */
  unit?: string;
  /** dato di un convertitore: si misura nella grandezza dell'ingresso scelto, con la sua unità */
  byInput?: boolean;
}

/** Voce della palette: un tipo con opzioni e parametri già scelti. */
export interface Preset {
  label: string;
  options?: Partial<Record<OptionSpec["name"], string>>;
  params?: Record<string, string>;
}

export type OptionName =
  | "function" | "actuation_14" | "actuation_12" | "cushioning"
  | "contact" | "operation" | "timer_mode" | "switch_actuation" | "sensor_kind" | "lamp_color"
  | "override" | "magnet" | "gripper_kind" | "coupling" | "coupling_state"
  | "check_spring" | "rotary_kind" | "motor_kind" | "filter_kind" | "frl_style" | "filter_drain" | "frl_relief" | "lub_drain"
  | "switch_kind"
  | "indicator_kind" | "blowoff" | "gauge_fitted" | "single_kind" | "spring_return" | "rodless_kind"
  | "look" | "cushion_fixed" | "stroke_adjust" | "grip" | "relief" | "frl_inlet"
  | "frl_parts" | "exchange_kind" | "port_size" | "dryer_kind" | "lub_oil"
  | "converter_input" | "converter_output" | "electronics" | "switch_logic" | "analog_signal" | "resolution" | "output_type" | "bus"
  | "meter_kind" | "display_unit";

export interface OptionSpec {
  name: OptionName;
  label: string;
  choices: [string, string][];
  /** valore di un componente che non scrive l'opzione (schemi delle versioni precedenti) */
  default: string;
  /** valore scritto nei componenti nuovi, se diverso da `default` */
  initial?: string;
}

/** Componente come scritto nel file dello schema. */
export interface ComponentData {
  id: string;
  type: string;
  label?: string;
  /** codice articolo del costruttore, per la distinta componenti (non conta per la simulazione) */
  code?: string;
  params?: Record<string, string>;
  function?: string;
  actuation_14?: string;
  actuation_12?: string;
  /** rullo azionato da un cilindro: "C1+" a fine corsa in uscita, "C1-" in rientro, "C1@80 mm" a una quota (vedi cams.ts) */
  cam_14?: string;
  cam_12?: string;
  /** rullo a una quota: resta azionato oltre il punto, in uscita ("+") o in rientro ("-"), con il rilascio ("+ 2 mm"); vedi cams.ts */
  cam_14_hold?: string;
  cam_12_hold?: string;
  /** corpo personalizzato: caselle da sinistra (14) a destra (12), "1>4 2>3 x5 | 1>2 4>5 x3" (vedi valveBody.ts) */
  boxes?: string;
  /**
   * simbolo personalizzato: copia del disegno fatto con l'editor dei simboli, in M (1M = 2 mm) con l'origine
   * nel centro del componente; le forme `port` sono le porte. Nel tipo `custom_symbol` è solo grafica; in un
   * altro tipo pneumatico sostituisce il disegno del catalogo («si comporta come») e deve avere le stesse porte.
   */
  symbol?: { name?: string; items: unknown[]; anim?: SymbolAnim };
  /** valvola bistabile: casella in cui parte, "14" o "12" (predefinita 12) */
  initial?: string;
  /** lato che vince quando 14 e 12 sono comandati insieme: "14" o "12" */
  dominant?: string;
  /** secondo comando sullo stesso lato, manuale o meccanico (oltre a actuation_14 / actuation_12) */
  aux_14?: string;
  aux_12?: string;
  /** protezione del comando manuale del lato: "cover" (protezione), "lock" (protezione con blocco) */
  guard_14?: string;
  guard_12?: string;
  /**
   * stadio pilota disegnato davanti al comando del lato: "int" (alimentazione interna), "ext" (esterna). Solo grafica:
   * il comando agisce sulla valvola come senza; per il solenoide il pilotaggio è nel comando (solenoid_pilot…)
   */
  piloted_14?: string;
  piloted_12?: string;
  /**
   * molla meccanica disegnata sopra il comando del lato ("yes"): con due posizioni o con un comando con arresto, o sopra
   * la molla pneumatica esterna. Solo grafica: in simulazione il ritorno e i comandi restano quelli del lato
   */
  spring_14?: string;
  spring_12?: string;
  /**
   * lato in cui sta il meccanismo di mantenimento ("14" o "12"): il riquadro con le tacche disegnato dalla parte
   * opposta alla leva. Funziona come la leva con arresto (i due lati hanno lo stesso comando con arresto)
   */
  detent_at?: string;
  /** ammortizzo pneumatico regolabile: "none", "both", "cap" (fondello), "rod" (testata) */
  cushioning?: string;
  /** fine corsa con l'ammortizzo non regolabile, tra quelli di `cushioning`: "none", "both", "cap", "rod" */
  cushion_fixed?: string;
  /** corsa regolabile dal fondello ("yes"): la corsa si accorcia di `stroke_reduction` */
  stroke_adjust?: string;
  /** pinza: "external" (afferra dall'esterno, chiudendo) o "internal" (dall'interno, aprendo) */
  grip?: string;
  /** lato degli attacchi: "classic" (come fino alla 0.69, anche se manca) o "file"; nello scarico rapido, il silenziatore */
  look?: string;
  /** riduttori: "yes" se l'eccesso di pressione a valle sfoga in atmosfera dal corpo */
  relief?: string;
  /** gruppo FRL con la valvola 3/2 manuale d'ingresso: "no" o "yes" */
  frl_inlet?: string;
  /** gruppo FRL composto nel configuratore: "standard" (com'era fino alla 0.70), "full", "gauge", "lub", "base" */
  frl_parts?: string;
  /** scambiatore di calore: "cool" (raffreddatore) o "heat" (riscaldatore) */
  exchange_kind?: string;
  /** filettatura degli attacchi: "none" o la misura ("1/4") */
  port_size?: string;
  /** principio dell'essiccatore: "none" (non indicato), "adsorption", "refrigeration", "membrane" */
  dryer_kind?: string;
  /** olio del lubrificatore: "none" (non indicato), "vg22", "vg32", "vg46" */
  lub_oil?: string;
  /** convertitore: grandezza in ingresso "P", "F", "T", "G", "S", "W" o "L" */
  converter_input?: string;
  /** convertitore: uscita "switch" (a scambio), "analog" o "digital" */
  converter_output?: string;
  /** convertitore: "yes" con la casella dell'elettronica integrata (solo grafica) */
  electronics?: string;
  /** uscita a scambio: "no" (attiva sopra la soglia) o "nc" (attiva sotto) */
  switch_logic?: string;
  /** uscita analogica: "4-20mA", "0-20mA", "0-10V", "1-5V" */
  analog_signal?: string;
  /** uscita digitale: bit, "8" … "16" */
  resolution?: string;
  /** dati per la distinta: stadio di uscita ("none", "pnp", "npn", "relay") e protocollo ("none", "io_link", "other") */
  output_type?: string;
  bus?: string;
  /** convertitore di posizione, velocità o forza: la sigla del cilindro che legge */
  cylinder?: string;
  /** misuratore di portata: "meter" (in linea) o "indicator" (un attacco, solo disegno) */
  meter_kind?: string;
  /** indicatore digitale: unità mostrata, "bar", "MPa" o "kPa" */
  display_unit?: string;
  /** comando manuale ausiliario dei solenoidi: "none", "push" (a impulso), "detent" (con arresto) */
  override?: string;
  /** pistone magnetico (per i sensori magnetici): "no" o "yes" */
  magnet?: string;
  /** semplice effetto: "push" (l'aria fa uscire lo stelo) o "pull" (l'aria lo fa rientrare, la molla lo spinge fuori) */
  single_kind?: string;
  /** semplice effetto: "yes" con la molla di ritorno, "no" senza (ritorna per il carico) */
  spring_return?: string;
  /** cilindro senza stelo: "slide" (carrello trascinato attraverso la fessura) o "magnetic" (accoppiamento magnetico) */
  rodless_kind?: string;
  /** profilo di forza lungo la corsa, al posto del carico costante: "0 mm: 0 N; 50 mm: 200 N" */
  load_profile?: string;
  /** verso in cui agisce il profilo: "out" (solo in uscita) o "in" (solo in rientro); assente = nei due versi */
  load_profile_side?: string;
  /** pinza: "double" (doppio effetto) o "single" (semplice effetto, si apre a molla) */
  gripper_kind?: string;
  /** innesto rapido: "plain" (senza non ritorno), "check_one" (non ritorno nella presa), "check_both" */
  coupling?: string;
  /** innesto rapido: "coupled" (innestato) o "uncoupled" (staccato) */
  coupling_state?: string;
  /** non ritorno: "yes" con la molla di chiusura */
  check_spring?: string;
  /** attuatore rotante: "double" (doppio effetto) o "single" (semplice effetto, ritorno a molla) */
  rotary_kind?: string;
  /** motore pneumatico: "reversible" (due sensi) o "one_way" (un senso) */
  motor_kind?: string;
  /**
   * filtro: "none" (senza scarico), "manual", "auto", "oil", "absorbing", "coalescing", "coalescing_auto", "separator",
   * "separator_auto", "centrifugal"; fuori dal configuratore "carbon", "indicator", "double"
   */
  filter_kind?: string;
  /** gruppo FRL: "detailed" o "simplified" */
  frl_style?: string;
  /** gruppo FRL: scarico della condensa del filtro, "manual" o "auto" */
  filter_drain?: string;
  /** gruppo FRL: "yes" con il riduttore con scarico (sfoga in atmosfera l'eccesso a valle) */
  frl_relief?: string;
  /** lubrificatore: "yes" con lo scarico */
  lub_drain?: string;
  /** pressostato: "mechanical", "electronic", "vacuum" (vacuostato) */
  switch_kind?: string;
  /** indicatore di pressione: "optical", "digital", "acoustic" */
  indicator_kind?: string;
  /** generatore di vuoto: "yes" con il soffio di distacco (porta 4) */
  blowoff?: string;
  /** riduttore e filtro riduttore: "yes" con il manometro sul corpo */
  gauge_fitted?: string;
  // --- componenti elettrici ---
  /** contatto: "no" (NA), "nc" (NC), "co" (scambio) */
  contact?: string;
  /** pulsante: "momentary" (a impulso) o "latching" (con ritenuta) */
  operation?: string;
  /** temporizzatore: "on_delay" (ritardato all'eccitazione) o "off_delay" (alla diseccitazione) */
  timer_mode?: string;
  /** finecorsa elettrico: "roller" o "roller_oneway" */
  switch_actuation?: string;
  /** sensore di prossimità: "reed", "inductive", "capacitive", "optical" */
  sensor_kind?: string;
  lamp_color?: string;
  /** bobina di elettrovalvola: il solenoide che eccita, "V1.14" */
  drives?: string;
  /** contatto: il relè, temporizzatore o pressostato che lo aziona, "K1" */
  relay?: string;
  /** finecorsa elettrico o sensore: "C1+" (stelo fuori), "C1-" (stelo dentro) o "C1@80 mm" (quota dal fondello) */
  cam?: string;
  /** come cam_14_hold, per finecorsa elettrici e sensori (non per i reed) */
  cam_hold?: string;
}

/** Componente validato, con parametri convertiti. */
export interface Component {
  id: string;
  type: string;
  label: string;
  params: Record<string, Quantity>;
  function?: ValveFunction;
  actuation_14?: Actuation;
  actuation_12?: Actuation;
  /** caselle del corpo personalizzato (assenti nelle funzioni normalizzate) */
  boxes?: BoxItem[][];
  /** simbolo personalizzato: forme e porte (solo grafica, non simulato) */
  symbol?: CustomSymbol;
  initial?: BoxPosition;
  dominant?: "14" | "12";
  aux_14?: Actuation;
  aux_12?: Actuation;
  cam_14?: Cam;
  cam_12?: Cam;
  cushioning?: Cushioning;
  cushion_fixed?: Cushioning;
  stroke_adjust?: "no" | "yes";
  grip?: "external" | "internal";
  look?: "classic" | "file";
  relief?: "no" | "yes";
  frl_inlet?: "no" | "yes";
  frl_parts?: FrlParts;
  exchange_kind?: "cool" | "heat";
  port_size?: string;
  dryer_kind?: string;
  lub_oil?: string;
  converter_input?: ConverterInput;
  converter_output?: ConverterOutput;
  electronics?: "no" | "yes";
  switch_logic?: "no" | "nc";
  analog_signal?: string;
  resolution?: string;
  output_type?: string;
  bus?: string;
  cylinder?: string;
  meter_kind?: "meter" | "indicator";
  display_unit?: "bar" | "MPa" | "kPa";
  override?: "none" | "push" | "detent";
  magnet?: "no" | "yes";
  single_kind?: "push" | "pull";
  spring_return?: "yes" | "no";
  rodless_kind?: "slide" | "magnetic";
  /** profilo di forza: punti (posizione dal fondello [m], forza [N]) in ordine di posizione */
  loadProfile?: [number, number][];
  /** assente = nei due versi */
  loadProfileSide?: "out" | "in";
  gripper_kind?: "double" | "single";
  coupling?: "plain" | "check_one" | "check_both";
  coupling_state?: "coupled" | "uncoupled";
  check_spring?: "no" | "yes";
  rotary_kind?: "double" | "single";
  motor_kind?: "reversible" | "one_way";
  filter_kind?: string;
  frl_style?: "detailed" | "simplified";
  filter_drain?: "manual" | "auto";
  frl_relief?: "no" | "yes";
  lub_drain?: "no" | "yes";
  switch_kind?: "mechanical" | "electronic" | "vacuum";
  indicator_kind?: "optical" | "digital" | "acoustic";
  blowoff?: "no" | "yes";
  gauge_fitted?: "no" | "yes";
  contact?: ContactKind;
  operation?: "momentary" | "latching";
  timer_mode?: "on_delay" | "off_delay";
  switch_actuation?: "roller" | "roller_oneway";
  sensor_kind?: string;
  lamp_color?: string;
  /** solenoide eccitato dalla bobina */
  drives?: { valve: string; side: "14" | "12" };
  relay?: string;
  cam?: Cam;
  ports: PortSpec[];
}

/** Contatto normalmente aperto (NA), normalmente chiuso (NC) o in scambio. */
export type ContactKind = "no" | "nc" | "co";

/** Ammortizzo di fine corsa: su nessun lato, su entrambi, solo al fondello (rientro) o solo alla testata (uscita). */
export type Cushioning = "none" | "both" | "cap" | "rod";
export const CUSHIONING_CHOICES: [Cushioning, string][] = [
  ["none", "Nessuno"],
  ["both", "Regolabile ai due fine corsa"],
  ["cap", "Regolabile solo in rientro (fondello)"],
  ["rod", "Regolabile solo in uscita (testata)"],
];

export type { Cam } from "./cams";

/** La pressione su `src` può arrivare su `dst`, al più `cap` (Pa). */
export interface InternalPath {
  src: string;
  dst: string;
  cap: number;
}

/** Disegno di un simbolo personalizzato, validato: le forme e le porte (numeri ISO 5599 unici, su nodi di 1M). */
export interface CustomSymbol { name: string; items: SymbolItem[]; ports: SymbolPort[]; anim?: SymbolAnim }

/** Legge il simbolo di un componente personalizzato. Lancia {@link ParameterError}. */
export function parseCustomSymbol(id: string, raw: unknown): CustomSymbol {
  const r = raw as { name?: unknown; items?: unknown; anim?: unknown } | null | undefined;
  if (!r || typeof r !== "object" || !Array.isArray(r.items)) throw new ParameterError(`${id}: manca il disegno del simbolo personalizzato`);
  let items: SymbolItem[];
  try { items = loadDoc({ items: r.items }).items; } catch (e) {
    throw new ParameterError(`${id}: simbolo personalizzato non valido: ${(e as Error).message}`);
  }
  const err = portErrors(items);
  if (err.length) throw new ParameterError(`${id}: ${err[0]}`);
  return {
    name: typeof r.name === "string" && r.name.trim() ? r.name.trim() : "Simbolo personalizzato",
    items, ports: items.filter((i): i is SymbolPort => i.t === "port"),
    ...(animIn(r.anim) ? { anim: animIn(r.anim)! } : {}),
  };
}

export interface TypeDef {
  type: string;
  label: string;
  category: string;
  doc: string;
  params: ParamSpec[];
  options?: OptionSpec[];
  /** parametri di un componente appena inserito dalla palette */
  defaults: Record<string, string>;
  /** voci della palette; senza, il tipo compare una volta con le opzioni predefinite */
  presets?: Preset[];
  actuator?: boolean;
  /** dominio: pneumatico (predefinito) o elettrico */
  domain?: "pneumatic" | "electric";
  /** non ancora proposto nella palette dell'editor (manca il simbolo) */
  hidden?: boolean;
  ports(c: Pick<Component, "function" | "actuation_14" | "actuation_12" | "contact" | "gripper_kind" | "rotary_kind" |
    "blowoff" | "look" | "symbol" | "meter_kind" | "converter_input">): PortSpec[];
  paths?(c: Component): InternalPath[];
  sources?(c: Component): Record<string, Quantity>;
}

export class ParameterError extends Error {
  override name = "ParameterError";
}

const port = (name: string, kind: PortKind, mayBeOpen = false): PortSpec => ({ name, kind, mayBeOpen });
const p = (name: string, label: string, dimension: Dimension, extra: Partial<ParamSpec> = {}): ParamSpec =>
  ({ name, label, dimension, required: false, group: "catalog", ...extra });

const MAX_P = p("max_pressure", "Pressione max", "pressure");
const MIN_P = p("min_pressure", "Pressione min", "pressure");
/** campo di regolazione della taratura (catalogo): in simulazione il cursore resta tra questi due valori */
const SET_MIN = p("setpoint_min", "Campo di regolazione min", "pressure");
const SET_MAX = p("setpoint_max", "Campo di regolazione max", "pressure");
/** campo di regolazione dei riduttori nuovi, come nei cataloghi più comuni */
const REG_RANGE = { setpoint_min: "0.5 bar", setpoint_max: "10 bar" };
/** manometro montato sul corpo del riduttore */
/**
 * Lato degli attacchi: il simbolo è uno solo, in misura ISO 1219. Dove il disegno di oggi ha gli attacchi su un altro
 * lato, i componenti degli schemi fino alla 0.69 (senza l'opzione) lo tengono girato, come arrivano le linee.
 */
const AIR_LOOK: OptionSpec = { name: "look", label: "Lato degli attacchi", default: "classic", initial: "file",
  choices: [["classic", "Come negli schemi fino alla 0.69"], ["file", "Come nel foglio dei simboli"]] };
/** Sfogo del riduttore dal corpo. Gli schemi fino alla 0.69 non hanno l'opzione e restano senza sfogo. */
const RELIEF_OPTION: OptionSpec = { name: "relief", label: "Scarico della sovrapressione", default: "no", initial: "yes",
  choices: [["no", "Senza scarico"], ["yes", "Con scarico (sfogo in atmosfera)"]] };
const GAUGE_OPTION: OptionSpec = { name: "gauge_fitted", label: "Manometro", default: "no",
  choices: [["no", "Senza manometro"], ["yes", "Con manometro"]] };
const conductance = (def: string) =>
  p("conductance", "Conduttanza C", "conductance", { group: "sim", simDefault: def });
const critical = (def: string) =>
  p("critical_ratio", "Rapporto critico b", "dimensionless", { group: "sim", simDefault: def, below: 1 });
/** Dati di catalogo comuni ai componenti di trattamento dell'aria. */
const PORT_SIZE: OptionSpec = { name: "port_size", label: "Attacchi", default: "none",
  choices: [["none", "Non indicati"], ...["1/8", "1/4", "3/8", "1/2", "3/4", "1"].map((s): [string, string] => [s, s])] };
const LUB_OIL: OptionSpec = { name: "lub_oil", label: "Olio", default: "none",
  choices: [["none", "Non indicato"], ["vg22", "ISO VG 22"], ["vg32", "ISO VG 32"], ["vg46", "ISO VG 46"]] };
/** caduta di pressione con cui il catalogo misura Qn: 1 bar (6 → 5 bar) salvo i filtri fini, spesso 0,07 bar */
const FLOW_DROP = p("flow_drop", "Caduta di pressione della prova di Qn", "pressure", { simDefault: "1 bar" });
const CLOGGING = p("clogging", "Intasamento della cartuccia", "dimensionless",
  { group: "sim", simDefault: "0 %", percent: true, share: true });
const FILTRATION = p("filtration", "Grado di filtrazione", "length", { unit: "µm" });
const CONDENSATE = p("condensate_removal", "Condensa separata", "dimensionless", { percent: true, share: true });
const DRAIN_MIN = p("drain_min_pressure", "Pressione minima dello scarico automatico", "pressure");
const LUB_MIN_FLOW = p("lub_min_flow", "Portata minima per lubrificare", "flow");
const FILTER_DRAIN: OptionSpec = { name: "filter_drain", label: "Scarico condensa", default: "manual",
  choices: [["manual", "Manuale"], ["auto", "Automatico"]] };
/** portata nominale di catalogo: se la conduttanza C manca, la simulazione ricava C da qui */
const FLOW = p("flow", "Portata nominale Qn", "flow");
/** apertura della vite di regolazione di uno strozzatore */
const OPENING = p("opening", "Apertura", "dimensionless", { group: "sim", simDefault: "100 %", percent: true });
const FLOW_MAX = p("flow", "Portata nominale Qn a tutta apertura", "flow");
const maxConductance = (def: string) =>
  p("conductance", "Conduttanza C a tutta apertura", "conductance", { group: "sim", simDefault: def });

/** Porte di una valvola distributrice: dipendono solo dal numero di vie. */
export const valvePorts = (fn: string | undefined): [string, PortKind][] => WAY_PORTS[waysOf(fn)];
/** Comandi secondo ISO 1219-1, nell'ordine in cui compaiono nel menu. */
export const ACTUATIONS: Actuation[] = [
  "solenoid", "solenoid_pilot", "solenoid_pilot_ext", "proportional", "piezo", "stepper", "pilot", "pilot_differential",
  "manual", "pull", "pushpull", "pushpull_detent", "rotary", "rotary_knob", "grip", "key", "lever", "lever_detent",
  "pedal", "pedal_double",
  "mechanical", "plunger", "plunger_adjustable", "roller_oneway", "spring", "air_return", "air_return_ext",
  "spring_air_return",
];
export const ACTUATION_LABELS: Record<Actuation, string> = {
  solenoid: "Elettrico: solenoide diretto",
  solenoid_pilot: "Elettrico: solenoide e valvola pilota (alimentazione interna)",
  solenoid_pilot_ext: "Elettrico: solenoide e valvola pilota (alimentazione esterna)",
  proportional: "Elettrico: solenoide proporzionale",
  piezo: "Elettrico: attuatore piezoelettrico",
  stepper: "Elettrico: motore passo passo",
  pilot: "Pneumatico: pilotaggio in pressione",
  pilot_differential: "Pneumatico: pilotaggio differenziale",
  manual: "Manuale: pulsante",
  pull: "Manuale: a trazione",
  pushpull: "Manuale: a spinta e trazione",
  pushpull_detent: "Manuale: a spinta e trazione con arresto",
  rotary: "Manuale: a rotazione",
  rotary_knob: "Manuale: a rotazione con arresto (selettore)",
  grip: "Manuale: impugnatura amovibile",
  key: "Manuale: chiave",
  lever: "Manuale: leva",
  lever_detent: "Manuale: leva con arresto",
  pedal: "Manuale: pedale",
  pedal_double: "Manuale: pedale a bilanciere (due versi)",
  mechanical: "Meccanico: rullo",
  plunger: "Meccanico: tastatore",
  plunger_adjustable: "Meccanico: tastatore a corsa regolabile",
  roller_oneway: "Meccanico: rullo unidirezionale (leva ribaltabile)",
  spring: "Ritorno a molla",
  air_return: "Ritorno pneumatico (alimentazione interna)",
  air_return_ext: "Ritorno pneumatico (alimentazione esterna)",
  spring_air_return: "Ritorno a molla e molla pneumatica",
};
/** Nome breve per pannelli ed etichette. */
export const ACTUATION_SHORT: Record<Actuation, string> = {
  solenoid: "solenoide", solenoid_pilot: "elettropilota", solenoid_pilot_ext: "elettropilota esterno",
  proportional: "solenoide proporzionale", piezo: "piezo", stepper: "motore passo passo",
  pilot: "pilotaggio", pilot_differential: "pilotaggio differenziale", manual: "pulsante",
  pull: "a trazione", pushpull: "spinta e trazione", pushpull_detent: "spinta e trazione con arresto",
  rotary: "a rotazione", rotary_knob: "selettore", grip: "impugnatura amovibile", key: "chiave",
  lever: "leva", lever_detent: "leva con arresto", pedal: "pedale", pedal_double: "pedale a bilanciere",
  mechanical: "rullo", plunger: "tastatore", plunger_adjustable: "tastatore regolabile",
  roller_oneway: "rullo unidirezionale", spring: "molla",
  air_return: "ritorno pneumatico", air_return_ext: "ritorno pneumatico esterno", spring_air_return: "molla e molla pneumatica",
};
/** Comandi elettrici: il solenoide si eccita e si diseccita. */
export const isElectric = (a?: Actuation) => a === "solenoid" || a === "solenoid_pilot" || a === "solenoid_pilot_ext" ||
  a === "proportional" || a === "piezo" || a === "stepper";
/** Comandi meccanici: possono essere azionati da un cilindro (finecorsa). */
export const isMechanical = (a?: Actuation) =>
  a === "mechanical" || a === "plunger" || a === "plunger_adjustable" || a === "roller_oneway";
/** Comandi manuali con arresto: restano dove li si lascia (leva con arresto, pulsante a tirare, selettore, chiave). */
export const isManualDetent = (a?: Actuation) =>
  a === "lever_detent" || a === "pushpull_detent" || a === "rotary_knob" || a === "key";
/** Comandi che restano nella posizione in cui li si lascia (solenoidi e comandi manuali con arresto). */
export const isLatching = (a?: Actuation) => isElectric(a) || isManualDetent(a);
/** Comandi azionati dall'utente finché tiene premuto. */
export const isMomentary = (a?: Actuation) => isManualMomentary(a) || isMechanical(a);
/** Comandi manuali senza arresto: tornano indietro quando si lasciano. */
export const isManualMomentary = (a?: Actuation) => a === "manual" || a === "pull" || a === "pushpull" || a === "rotary" ||
  a === "grip" || a === "lever" || a === "pedal" || a === "pedal_double";
/** Valvole a tre posizioni (la centrale è quella di riposo). */
export const isThreePosition = (fn: string) => fn.includes("/3");
/** Valvola a una posizione: passaggi fissi, senza comandi (la casella è sempre quella). */
export const isOnePosition = (fn?: string) => !!fn && /^\d\/1$/.test(fn);
/** Pilotaggi pneumatici diretti. */
export const isPilot = (a?: Actuation) => a === "pilot" || a === "pilot_differential";
/** Comandi con una porta di pilotaggio (12 o 14): pilotaggio pneumatico o alimentazione esterna del pilota. */
export const hasPilotPort = (a?: Actuation) => isPilot(a) || a === "solenoid_pilot_ext" || a === "air_return_ext";
/** Comandi di ritorno: riportano la valvola a riposo quando l'altro lato non è azionato. */
export type Piloted = "int" | "ext";
/** Stadio pilota scritto nel componente, o undefined se non c'è. */
export const pilotedOf = (v?: string): Piloted | undefined => (v === "int" || v === "ext" ? v : undefined);
export const isReturn = (a?: Actuation) =>
  a === "spring" || a === "air_return" || a === "air_return_ext" || a === "spring_air_return";
/** Comandi manuali: si azionano a mano, anche come secondo comando dello stesso lato. */
export const isManual = (a?: Actuation) => isManualMomentary(a) || isManualDetent(a);
/** Secondi comandi ammessi sullo stesso lato (configuratore): manuali e meccanici. */
export const AUX_ACTUATIONS: Actuation[] = ACTUATIONS.filter((a) => isManual(a) || isMechanical(a));

/** Casella di riposo senza la scelta di `initial`: la centrale, quella del ritorno, la 12 nelle bistabili. */
export function naturalRestPosition(c: { function?: string; actuation_14?: string; actuation_12?: string }): BoxPosition {
  if (isThreePosition(c.function ?? "5/2") || isOnePosition(c.function)) return "0";
  const a14 = (c.actuation_14 ?? "solenoid") as Actuation, a12 = (c.actuation_12 ?? "spring") as Actuation;
  if (isReturn(a14) && !isReturn(a12)) return "14";
  return "12";
}
/** Caselle in cui una valvola può partire: le due estreme, e la centrale con tre posizioni. */
export const initialChoices = (fn?: string): BoxPosition[] =>
  (isOnePosition(fn) ? ["0"] : isThreePosition(fn ?? "5/2") ? ["14", "0", "12"] : ["14", "12"]);
/**
 * Casella in cui la valvola parte: quella scelta (`initial`, come in FluidSIM, per ogni valvola) o la casella di
 * riposo. Una valvola che parte fuori riposo senza un comando che la tenga torna a riposo al primo passo.
 */
export function restPosition(c: { function?: string; actuation_14?: string; actuation_12?: string; initial?: string }): BoxPosition {
  const i = c.initial as BoxPosition | undefined;
  return i && initialChoices(c.function).includes(i) ? i : naturalRestPosition(c);
}
/** Valvola bistabile: due posizioni e nessun ritorno, resta dove l'ultimo comando l'ha portata. */
export const isBistable = (c: { function?: string; actuation_14?: string; actuation_12?: string }): boolean =>
  !isThreePosition(c.function ?? "5/2") && !isReturn((c.actuation_14 ?? "solenoid") as Actuation) &&
  !isReturn((c.actuation_12 ?? "spring") as Actuation);

/** Volume tra pistone e testata a fine corsa più i canali interni; predefinito in `src/sim/network.ts` (DEAD_LENGTH). */
const DEAD_VOLUME = p("dead_volume", "Volume morto di ogni camera", "volume",
  { group: "sim", simDefault: "area della camera × 6 mm" });

const cylinderParams: ParamSpec[] = [
  p("bore", "Alesaggio", "length", { required: true }),
  p("stroke", "Corsa", "length", { required: true }),
  p("rod", "Diametro stelo", "length"),
  MAX_P,
  MIN_P,
  p("mass", "Massa mobile", "mass", { group: "sim", simDefault: "1 kg" }),
  p("load", "Carico", "force", { group: "sim", simDefault: "0 N" }),
  p("friction", "Attrito", "force", { group: "sim", simDefault: "5 N" }),
  p("static_friction", "Attrito statico (di primo distacco)", "force", { group: "sim", simDefault: "uguale all'attrito" }),
  p("mounting_angle", "Angolo di montaggio", "angle", { group: "sim", simDefault: "0 deg", signed: true }),
  DEAD_VOLUME,
];

/** Vite sul fondello che accorcia la corsa (`stroke_adjust`). */
const STROKE_REDUCTION = p("stroke_reduction", "Riduzione della corsa dal fondello", "length", { simDefault: "0 mm" });
/** Ammortizzo pneumatico regolabile (cilindri a doppio effetto). */
const cushionParams: ParamSpec[] = [
  p("cushion_length", "Lunghezza ammortizzo", "length", { simDefault: "≈ 0,6 × alesaggio" }),
  p("cushion_opening_rod", "Apertura vite ammortizzo in uscita (testata)", "dimensionless",
    { group: "sim", simDefault: "30 %", percent: true }),
  p("cushion_opening_cap", "Apertura vite ammortizzo in rientro (fondello)", "dimensionless",
    { group: "sim", simDefault: "30 %", percent: true }),
];

/**
 * Tipi rinominati: il nome vecchio si legge come il nuovo. La «Perdita» (`leak`) della 0.45.0 è diventata il
 * silenziatore con strozzatore regolabile: stessi parametri (diametro, conduttanza, b), apertura al 100 %.
 */
export const LEGACY_TYPES: Record<string, string> = { leak: "throttle_silencer" };

/** Parametro di prima della 0.36: una sola vite per i due ammortizzi. */
const LEGACY_CUSHION_OPENING = "cushion_opening";

/**
 * Porta un componente scritto con una versione precedente al formato attuale (sul posto): i tipi rinominati
 * ({@link LEGACY_TYPES}) prendono il nome nuovo, e la vite unica dell'ammortizzo `cushion_opening` diventa le
 * due viti `cushion_opening_rod` e `cushion_opening_cap`, con lo stesso valore. Restituisce true se ha
 * cambiato qualcosa.
 */
export function upgradeComponent(raw: ComponentData): boolean {
  const type = LEGACY_TYPES[raw.type];
  if (type) raw.type = type;
  const params = raw.params;
  if (type && (!params || !(LEGACY_CUSHION_OPENING in params))) return true;
  if (!params || !(LEGACY_CUSHION_OPENING in params)) return false;
  const v = params[LEGACY_CUSHION_OPENING]!;
  delete params[LEGACY_CUSHION_OPENING];
  if (v !== "" && v != null) {
    params.cushion_opening_rod ??= v;
    params.cushion_opening_cap ??= v;
  }
  return true;
}

/**
 * Il parametro serve con le scelte del componente: le viti e la lunghezza dell'ammortizzo solo dove c'è
 * l'ammortizzo; la posizione del sensore solo negli schemi delle versioni precedenti (ora la quota sta nel
 * riferimento al cilindro, «C1@80 mm», e si imposta nella scheda Sensori e finecorsa del cilindro).
 */
export function paramApplies(c: Omit<ComponentData, "id" | "type"> & { type?: string }, name: string): boolean {
  if (c.type === "air_filter" || c.type === "frl_unit" || c.type === "filter_regulator") return airParamApplies(c, name);
  if (c.type === "proximity_sensor" && name === "position") return !!c.params?.position;
  if (c.type === "converter") return converterDataApplies(c, name);
  if (c.type === "flow_meter" && c.meter_kind === "indicator") return name === "max_pressure";
  const cu = c.cushioning ?? "none";
  if (name === "cushion_length") return cu !== "none";
  if (name === "cushion_opening_rod") return cushionEnd(c, "rod") === "adjustable";
  if (name === "cushion_opening_cap") return cushionEnd(c, "cap") === "adjustable";
  if (name === "stroke_reduction") return c.stroke_adjust === "yes";
  return true;
}
/** Dati e scelte di un convertitore che valgono con l'ingresso e l'uscita scelti. */
function converterDataApplies(c: { converter_input?: string; converter_output?: string }, name: string): boolean {
  const input = isConverterInput(c.converter_input) ? c.converter_input : "P", out = c.converter_output ?? "analog";
  switch (name) {
    case "threshold": case "hysteresis": case "switch_logic": case "output_type": return out === "switch";
    case "scale_min": case "scale_max": return out !== "switch";
    case "analog_signal": return out === "analog";
    case "resolution": case "bus": return out === "digital";
    case "max_pressure": return hasAirInput(input);
    case "conductance": case "critical_ratio": return input === "F";
    case "cylinder": return readsCylinder(input);
    default: return true;
  }
}
/** L'opzione conta con le altre scelte del componente. */
export function optionApplies(c: ComponentData, name: string): boolean {
  if (c.type === "converter") return converterDataApplies(c, name);
  if (name === "display_unit") return c.indicator_kind === "digital";
  return true;
}
/** Grandezza di un parametro: nei convertitori soglia e scala seguono l'ingresso scelto. */
export const paramDimension = (spec: ParamSpec, c: { converter_input?: string }): Dimension =>
  spec.byInput ? QUANTITIES[isConverterInput(c.converter_input) ? c.converter_input : "P"].dimension : spec.dimension;
/** Unità aggiunta a un numero scritto da solo. */
export const paramUnit = (spec: ParamSpec, c: { converter_input?: string }): string =>
  spec.percent ? "%" : spec.byInput ? QUANTITIES[isConverterInput(c.converter_input) ? c.converter_input : "P"].unit
    : spec.unit ?? MAIN_UNIT[spec.dimension];
/** Valore usato se il parametro manca. */
export const paramDefault = (spec: ParamSpec, c: { converter_input?: string }): string | undefined =>
  spec.byInput ? QUANTITIES[isConverterInput(c.converter_input) ? c.converter_input : "P"][spec.name as (typeof CONVERTER_SETTINGS)[number]] : spec.simDefault;

/** Dati dei filtri e dei gruppi che servono solo con lo scarico automatico, la tazza della condensa o il lubrificatore. */
function airParamApplies(c: Omit<ComponentData, "id" | "type"> & { type?: string }, name: string): boolean {
  const kind = c.type === "air_filter" ? c.filter_kind ?? "manual" : "group";
  if (name === "drain_min_pressure") return kind === "group" ? c.filter_drain === "auto" : /auto$/.test(kind);
  if (name === "condensate_removal") return ["group", "manual", "auto", "separator", "separator_auto", "centrifugal"].includes(kind);
  if (name === "oil_residual") return ["oil", "absorbing", "coalescing", "coalescing_auto", "carbon", "double"].includes(kind);
  if (name === "filtration" || name === "clogging") return !["separator", "separator_auto", "centrifugal"].includes(kind);
  if (name === "lub_min_flow") return hasLubricator(c);
  return true;
}
/** Parti di un gruppo FRL composto nel configuratore. */
export type FrlParts = "standard" | "full" | "gauge" | "lub" | "base";
export const hasLubricator = (c: { frl_parts?: string }): boolean => c.frl_parts !== "gauge" && c.frl_parts !== "base";
export const hasGroupGauge = (c: { frl_parts?: string }): boolean => c.frl_parts !== "lub" && c.frl_parts !== "base";
/** Ammortizzo di un fine corsa: fondello ("cap", in rientro) o testata ("rod", in uscita). */
export type CushionEnd = "none" | "fixed" | "adjustable";
export function cushionEnd(c: { cushioning?: string; cushion_fixed?: string }, end: "cap" | "rod"): CushionEnd {
  const on = (v?: string) => v === end || v === "both";
  return !on(c.cushioning) ? "none" : on(c.cushion_fixed) ? "fixed" : "adjustable";
}
/** Apertura equivalente del passaggio di un ammortizzo non regolabile: quella predefinita delle viti. */
export const FIXED_CUSHION_OPENING = 0.3;
const cushionFixedOption: OptionSpec = {
  name: "cushion_fixed", label: "Ammortizzo non regolabile", default: "none",
  choices: [["none", "No"], ["both", "Ai due fine corsa"], ["cap", "Solo in rientro (fondello)"], ["rod", "Solo in uscita (testata)"]],
};
const strokeAdjustOption: OptionSpec = {
  name: "stroke_adjust", label: "Corsa regolabile", default: "no", choices: [["no", "No"], ["yes", "Sì, dal fondello"]],
};
/** Attuatori: come `AIR_LOOK`; conta solo nell'attuatore rotante, che negli schemi vecchi ha gli attacchi in basso. */
const lookOption: OptionSpec = { ...AIR_LOOK };
const cushionOption: OptionSpec = {
  name: "cushioning", label: "Ammortizzo", default: "none", choices: CUSHIONING_CHOICES,
};
/** Pistone magnetico (ISO 1219-1 8.4.28): serve ai sensori magnetici (reed) montati sulla canna. */
const magnetOption: OptionSpec = {
  name: "magnet", label: "Pistone magnetico", default: "no",
  choices: [["no", "No"], ["yes", "Sì (per sensori magnetici)"]],
};
const singleKindOption: OptionSpec = {
  name: "single_kind", label: "Verso di lavoro", default: "push",
  choices: [["push", "In spinta: l'aria fa uscire lo stelo"], ["pull", "In trazione: l'aria fa rientrare lo stelo"]],
};
const springReturnOption: OptionSpec = {
  name: "spring_return", label: "Ritorno a molla", default: "yes",
  choices: [["yes", "Sì"], ["no", "No (ritorna per il carico o la gravità)"]],
};
/** Comando manuale ausiliario dei solenoidi (ISO 1219-1 X10040, X10290). */
export const OVERRIDE_CHOICES: [string, string][] = [
  ["none", "Nessuno"], ["push", "A impulso"], ["detent", "Con arresto"],
];

const AIR = "Alimentazione e trattamento aria";
const CONNECTIONS = "Intercettazione e collegamenti";
const VACUUM = "Vuoto";
const DIRECTIONAL = "Valvole distributrici";
const LOGIC = "Valvole di blocco e logiche";
const REGULATION = "Regolazione di portata e pressione";
const ACTUATORS = "Attuatori";
const MEASURE = "Misura e segnalazione";
const ELECTRIC = "Elettrico";

const eport = (name: string, mayBeOpen = false) => port(name, "electric", mayBeOpen);
export const CONTACT_CHOICES: [ContactKind, string][] = [["no", "NA (normalmente aperto)"],
  ["nc", "NC (normalmente chiuso)"], ["co", "In scambio"]];
const contactOption: OptionSpec = { name: "contact", label: "Contatto", default: "no", choices: CONTACT_CHOICES };
const operationOption: OptionSpec = { name: "operation", label: "Azionamento", default: "momentary",
  choices: [["momentary", "A impulso"], ["latching", "Con ritenuta"]] };
/** Morsetti di un contatto (CEI EN 60947): NA 13-14, NC 11-12, scambio 11 comune, 12 NC, 14 NA. */
const contactPorts = (c: { contact?: ContactKind }): PortSpec[] =>
  c.contact === "nc" ? [eport("11"), eport("12")]
  : c.contact === "co" ? [eport("11"), eport("12", true), eport("14", true)]
  : [eport("13"), eport("14")];
const coilPorts = () => [eport("A1"), eport("A2")];
const both = (a: string, b: string) => [{ src: a, dst: b, cap: Infinity }, { src: b, dst: a, cap: Infinity }];
const oneWay = (a: string, b: string) => ({ src: a, dst: b, cap: Infinity });

const DEFS: TypeDef[] = [
  // --- alimentazione e trattamento aria ---------------------------------------
  {
    type: "pressure_source", label: "Alimentazione", category: AIR,
    doc: "Alimentazione d'aria compressa (compressore / rete) a pressione nota.",
    params: [p("pressure", "Pressione", "pressure", { required: true }), p("flow", "Portata", "flow")],
    defaults: { pressure: "6 bar" },
    ports: () => [port("1", "supply")],
    sources: (c) => ({ 1: c.params.pressure! }),
  },
  {
    type: "compressor", label: "Compressore", category: AIR,
    doc: "Compressore con il suo motore: in simulazione mantiene la porta 1 alla pressione di mandata, come " +
      "un'alimentazione.",
    params: [p("pressure", "Pressione di mandata", "pressure", { required: true }), p("flow", "Portata resa", "flow")],
    defaults: { pressure: "8 bar" },
    ports: () => [port("1", "supply")],
    sources: (c) => ({ 1: c.params.pressure! }),
  },
  {
    type: "air_reservoir", label: "Serbatoio", category: AIR,
    doc: "Serbatoio d'aria (polmone): accumula aria e smorza i picchi di consumo. Le porte 1 e 2 " +
      "sono sullo stesso volume; la 2 può restare tappata.",
    params: [p("volume", "Volume", "volume", { required: true }), MAX_P],
    options: [AIR_LOOK],
    defaults: { volume: "1 l", max_pressure: "11 bar" },
    presets: [
      { label: "Serbatoio 1 l", params: { volume: "1 l" } },
      { label: "Serbatoio 10 l", params: { volume: "10 l" } },
      { label: "Serbatoio 50 l", params: { volume: "50 l" } },
      { label: "Serbatoio 0,1 l (temporizzazione)", params: { volume: "0.1 l" } },
    ],
    ports: () => [port("1", "work"), port("2", "work", true)],
    paths: () => both("1", "2"),
  },
  {
    type: "air_filter", label: "Filtro", category: AIR,
    doc: "Filtro dell'aria compressa: trattiene impurità e condensa. In simulazione è un passaggio con la sua " +
      "conduttanza, che l'intasamento riduce. Il tipo cambia il simbolo, non la simulazione.",
    params: [MAX_P, FLOW, FLOW_DROP, FILTRATION, p("oil_residual", "Olio residuo", "concentration", { unit: "mg/m3" }), CONDENSATE, DRAIN_MIN,
             conductance("2 dm3/(s·bar)"), critical("0.4"), CLOGGING],
    options: [{ name: "filter_kind", label: "Tipo", default: "manual", choices: [
      ["none", "Senza scarico della condensa"],
      ["manual", "Con scarico manuale della condensa"], ["auto", "Con scarico automatico della condensa"],
      ["oil", "Disoleatore"], ["absorbing", "Assorbente (carboni attivi)"],
      ["coalescing", "A coalescenza, scarico manuale"], ["coalescing_auto", "A coalescenza, scarico automatico"],
      ["separator", "Separatore di condensa, scarico manuale"], ["separator_auto", "Separatore di condensa, scarico automatico"],
      ["centrifugal", "Separatore centrifugo (ciclone)"],
      ["carbon", "A carboni attivi (simbolo precedente)"],
      ["indicator", "Con indicatore di intasamento"], ["double", "Doppio (prefiltro e filtro fine)"]] }, PORT_SIZE, AIR_LOOK],
    defaults: { max_pressure: "16 bar" },
    presets: [
      { label: "Filtro senza scarico", options: { filter_kind: "none" } },
      { label: "Filtro con scarico manuale", options: { filter_kind: "manual" } },
      { label: "Filtro con scarico automatico", options: { filter_kind: "auto" } },
      { label: "Filtro disoleatore", options: { filter_kind: "oil" } },
      { label: "Filtro assorbente (carboni attivi)", options: { filter_kind: "absorbing" } },
      { label: "Filtro a coalescenza, scarico manuale", options: { filter_kind: "coalescing" } },
      { label: "Filtro a coalescenza, scarico automatico", options: { filter_kind: "coalescing_auto" } },
      { label: "Separatore di condensa, scarico manuale", options: { filter_kind: "separator" } },
      { label: "Separatore di condensa, scarico automatico", options: { filter_kind: "separator_auto" } },
      { label: "Separatore centrifugo", options: { filter_kind: "centrifugal" } },
      { label: "Filtro con indicatore di intasamento", options: { filter_kind: "indicator" } },
      { label: "Filtro doppio", options: { filter_kind: "double" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "lubricator", label: "Lubrificatore", category: AIR,
    doc: "Lubrificatore: nebulizza olio nell'aria. In simulazione è un passaggio con la sua conduttanza.",
    params: [MAX_P, FLOW, FLOW_DROP, LUB_MIN_FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [{ name: "lub_drain", label: "Drenaggio", default: "no", choices: [["no", "Senza drenaggio"], ["yes", "Con drenaggio manuale"]] },
      PORT_SIZE, LUB_OIL, AIR_LOOK],
    defaults: { max_pressure: "16 bar" },
    presets: [
      { label: "Lubrificatore", options: { lub_drain: "no" } },
      { label: "Lubrificatore con drenaggio", options: { lub_drain: "yes" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "frl_unit", label: "Gruppo FRL", category: AIR,
    doc: "Gruppo filtro, riduttore con manometro e lubrificatore: l'uscita 2 non supera la pressione regolata. " +
      "Con il riduttore con scarico, se la pressione a valle supera la taratura l'eccesso esce in atmosfera. " +
      "Con la valvola d'ingresso, una 3/2 manuale con arresto apre l'aria al gruppo; chiusa, la toglie e scarica l'impianto. " +
      "In simulazione parte aperta; un clic sul comando la chiude.",
    params: [p("setpoint", "Pressione regolata", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, FLOW_DROP, FILTRATION, CONDENSATE, DRAIN_MIN, LUB_MIN_FLOW,
             conductance("1.5 dm3/(s·bar)"), critical("0.35"), CLOGGING],
    options: [
      { name: "frl_inlet", label: "Valvola d'ingresso", default: "no", choices: [
        ["no", "Senza"], ["yes", "3/2 manuale con arresto"]] },
      { name: "frl_style", label: "Simbolo", default: "detailed", choices: [
        ["detailed", "Dettagliato (filtro, riduttore, manometro, lubrificatore)"], ["simplified", "Semplificato"]] },
      FILTER_DRAIN,
      { name: "frl_relief", label: "Riduttore", default: "no", choices: [
        ["no", "Senza scarico"], ["yes", "Con scarico (sfogo in atmosfera)"]] },
      { name: "frl_parts", label: "Composizione", default: "standard", choices: [
        ["standard", "Filtro, riduttore, manometro e lubrificatore (gruppo fisso)"],
        ["full", "Filtro, riduttore, manometro e lubrificatore"], ["gauge", "Filtro, riduttore e manometro"],
        ["lub", "Filtro, riduttore e lubrificatore"], ["base", "Filtro e riduttore"]] },
      PORT_SIZE, LUB_OIL, AIR_LOOK,
    ],
    defaults: { setpoint: "6 bar", max_pressure: "16 bar", ...REG_RANGE },
    presets: [
      { label: "Gruppo FRL con valvola d'ingresso",
        options: { frl_inlet: "yes", frl_style: "detailed", filter_drain: "manual", frl_relief: "yes" } },
      { label: "Gruppo FRL, scarico condensa manuale",
        options: { frl_style: "detailed", filter_drain: "manual", frl_relief: "yes" } },
      { label: "Gruppo FRL, scarico condensa automatico",
        options: { frl_style: "detailed", filter_drain: "auto", frl_relief: "yes", frl_parts: "full" } },
      { label: "Gruppo FRL, simbolo semplificato", options: { frl_style: "simplified" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: (c) => [{ src: "1", dst: "2", cap: c.params.setpoint!.si }],
  },
  {
    type: "pressure_regulator", label: "Riduttore di pressione", category: AIR,
    doc: "Riduttore di pressione: l'uscita 2 non supera la pressione regolata." +
      " Con lo scarico, se la pressione a valle supera la taratura l'eccesso esce in atmosfera dal corpo.",
    params: [p("setpoint", "Pressione regolata", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    options: [GAUGE_OPTION, RELIEF_OPTION],
    defaults: { setpoint: "4 bar", max_pressure: "16 bar", ...REG_RANGE },
    presets: [
      { label: "Riduttore di pressione", options: { gauge_fitted: "no" } },
      { label: "Riduttore di pressione con manometro", options: { gauge_fitted: "yes" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: (c) => [{ src: "1", dst: "2", cap: c.params.setpoint!.si }],
  },
  {
    type: "filter_regulator", label: "Filtro riduttore", category: AIR,
    doc: "Filtro e riduttore di pressione in un solo corpo, con scarico della condensa: l'uscita 2 non supera la " +
      "pressione regolata." +
      " Con lo scarico, se la pressione a valle supera la taratura l'eccesso esce in atmosfera dal corpo.",
    params: [p("setpoint", "Pressione regolata", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, FLOW_DROP, FILTRATION, CONDENSATE, DRAIN_MIN,
             conductance("1.5 dm3/(s·bar)"), critical("0.35"), CLOGGING],
    options: [GAUGE_OPTION, RELIEF_OPTION, FILTER_DRAIN, PORT_SIZE],
    defaults: { setpoint: "6 bar", max_pressure: "16 bar", ...REG_RANGE },
    presets: [
      { label: "Filtro riduttore", options: { gauge_fitted: "no" } },
      { label: "Filtro riduttore, scarico condensa automatico", options: { gauge_fitted: "no", filter_drain: "auto" } },
      { label: "Filtro riduttore con manometro", options: { gauge_fitted: "yes" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: (c) => [{ src: "1", dst: "2", cap: c.params.setpoint!.si }],
  },
  {
    type: "air_dryer", label: "Essiccatore", category: AIR,
    doc: "Essiccatore: toglie l'umidità dall'aria compressa. In simulazione è un passaggio con la sua conduttanza. " +
      "L'aria di rigenerazione, se indicata, esce sempre in atmosfera dal lato dell'ingresso.",
    params: [MAX_P, FLOW, FLOW_DROP, p("dew_point", "Punto di rugiada in pressione", "temperature", { signed: true }),
             conductance("2 dm3/(s·bar)"), critical("0.4"),
             p("purge", "Aria di rigenerazione (parte di Qn)", "dimensionless", { group: "sim", simDefault: "0 %", percent: true, share: true })],
    options: [{ name: "dryer_kind", label: "Principio", default: "none", choices: [["none", "Non indicato"],
      ["adsorption", "Ad adsorbimento"], ["refrigeration", "A ciclo frigorifero"], ["membrane", "A membrana"]] }, PORT_SIZE, AIR_LOOK],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "heat_exchanger", label: "Scambiatore di calore", category: AIR,
    doc: "Raffreddatore o riscaldatore dell'aria compressa. In simulazione è un passaggio con la sua conduttanza: " +
      "la temperatura dell'aria non cambia, le due temperature sono dati di catalogo.",
    params: [MAX_P, FLOW, FLOW_DROP, p("temp_in", "Temperatura in ingresso", "temperature", { signed: true }),
             p("temp_out", "Temperatura in uscita", "temperature", { signed: true }),
             conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [{ name: "exchange_kind", label: "Tipo", default: "cool", choices: [["cool", "Raffreddatore"], ["heat", "Riscaldatore"]] }, PORT_SIZE],
    defaults: { max_pressure: "16 bar" },
    presets: [
      { label: "Raffreddatore", options: { exchange_kind: "cool" } },
      { label: "Riscaldatore", options: { exchange_kind: "heat" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "pressure_gauge", label: "Manometro", category: AIR,
    doc: "Manometro: mostra la pressione della linea (in simulazione, il valore istantaneo).",
    params: [p("range_max", "Fondo scala", "pressure"), MAX_P], defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "work")],
  },
  {
    type: "silencer", label: "Silenziatore", category: AIR,
    doc: "Silenziatore sullo scarico in atmosfera (ISO 1219-1 2033V1). Senza portata nominale né conduttanza è " +
      "uno scarico libero; con uno dei due dati in simulazione è un passaggio ISO 6358 verso l'atmosfera, con la " +
      "portata nominale presa come nei cataloghi dei silenziatori: a 6 bar con scarico libero (C = Qn / 7,013 bar).",
    params: [MAX_P, p("flow", "Portata nominale Qn (6 bar, scarico libero)", "flow"),
             p("conductance", "Conduttanza C", "conductance", { group: "sim", simDefault: "libero" }), critical("0.5")],
    options: [AIR_LOOK],
    defaults: {},
    ports: () => [port("1", "exhaust")],
  },
  {
    type: "exhaust", label: "Scarico", category: AIR,
    doc: "Scarico diretto in atmosfera, senza silenziatore (ISO 1219-1 2174V1). Senza diametro né conduttanza è " +
      "uno scarico libero; con uno dei due dati in simulazione è un foro ISO 6358 verso l'atmosfera " +
      "(C ≈ 0,13 × d² con d in mm).",
    params: [MAX_P, p("diameter", "Diametro equivalente dell'uscita", "length", { group: "sim", simDefault: "libero" }),
             p("conductance", "Conduttanza C", "conductance", { group: "sim", simDefault: "libero" }), critical("0.5")],
    defaults: {},
    ports: () => [port("1", "exhaust")],
  },
  {
    type: "throttle_silencer", label: "Silenziatore con strozzatore regolabile", category: AIR,
    doc: "Silenziatore con strozzatore regolabile: l'aria esce in atmosfera da uno strozzatore con la vite di " +
      "regolazione. In simulazione è un foro ISO 6358 con C = C a tutta apertura × apertura; se la conduttanza è " +
      "vuota la ricava dal diametro (C ≈ 0,13 × d² con d in mm). Il silenziatore a valle si considera libero. " +
      "Si collega a una linea, anche in pressione (per esempio per simulare una perdita), o a uno scarico.",
    params: [MAX_P, p("diameter", "Diametro a tutta apertura", "length", { required: true }), OPENING,
             maxConductance("dal diametro"), critical("0.5")],
    defaults: { diameter: "1 mm", max_pressure: "10 bar" },
    ports: () => [port("1", "work")],
  },
  {
    type: "throttle_exhaust", label: "Scarico con strozzatore regolabile", category: AIR,
    doc: "Scarico in atmosfera con strozzatore regolabile, senza silenziatore. In simulazione è un foro ISO 6358 " +
      "con C = C a tutta apertura × apertura; se la conduttanza è vuota la ricava dal diametro " +
      "(C ≈ 0,13 × d² con d in mm).",
    params: [MAX_P, p("diameter", "Diametro a tutta apertura", "length", { required: true }), OPENING,
             maxConductance("dal diametro"), critical("0.5")],
    defaults: { diameter: "1 mm", max_pressure: "10 bar" },
    ports: () => [port("1", "work")],
  },
  {
    type: "junction", label: "Punto di connessione", category: AIR,
    doc: "Punto di connessione (raccordo a T o a croce): più linee unite nello stesso punto, " +
      "tutte alla stessa pressione. Trascina una linea su un'altra per crearne uno.",
    params: [], defaults: {},
    ports: () => [port("1", "work", true)],
  },
  {
    type: "plug", label: "Tappo", category: AIR,
    doc: "Tappo: chiude una porta che non si vuole usare.",
    params: [MAX_P], defaults: {},
    ports: () => [port("1", "work")],
  },

  // --- intercettazione e collegamenti ------------------------------------------------------
  {
    type: "shutoff_valve", label: "Rubinetto di intercettazione", category: CONNECTIONS,
    doc: "Rubinetto (valvola a sfera) che apre o chiude la linea tra 1 e 2. In simulazione parte aperto; " +
      "un clic lo chiude e un altro lo riapre.",
    params: [MAX_P, FLOW, conductance("3 dm3/(s·bar)"), critical("0.4")],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "lockout_valve", label: "Valvola di sezionamento con lucchetto", category: CONNECTIONS,
    doc: "Valvola 3/2 manuale con arresto, da mettere all'inizio dell'impianto: aperta alimenta 2 da 1, chiusa " +
      "blocca l'alimentazione e scarica l'impianto da 3. Chiusa si blocca con un lucchetto (messa in sicurezza). " +
      "In simulazione parte aperta; un clic sul comando la chiude.",
    params: [MAX_P, FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true)],
    paths: () => [oneWay("1", "2"), oneWay("2", "3")],
  },
  {
    type: "quick_coupling", label: "Innesto rapido", category: CONNECTIONS,
    doc: "Innesto rapido tra la presa (1) e la spina (2). Staccato, il lato con la valvola di non ritorno resta " +
      "chiuso e quello senza scarica in atmosfera.",
    params: [MAX_P, FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [
      { name: "coupling", label: "Valvole di non ritorno", default: "check_one", choices: [
        ["plain", "Nessuna"], ["check_one", "Una, nella presa"], ["check_both", "Due, nella presa e nella spina"]] },
      { name: "coupling_state", label: "Stato", default: "coupled", choices: [
        ["coupled", "Innestato"], ["uncoupled", "Staccato"]] },
      AIR_LOOK,
    ],
    defaults: { max_pressure: "10 bar" },
    presets: [
      { label: "Innesto rapido con non ritorno, innestato", options: { coupling: "check_one", coupling_state: "coupled" } },
      { label: "Innesto rapido con non ritorno, staccato", options: { coupling: "check_one", coupling_state: "uncoupled" } },
      { label: "Innesto rapido senza non ritorno", options: { coupling: "plain", coupling_state: "coupled" } },
      { label: "Innesto rapido con due non ritorno", options: { coupling: "check_both", coupling_state: "coupled" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work", true)],
    paths: (c) => (c.coupling_state === "uncoupled" ? [] : both("1", "2")),
  },
  {
    type: "three_way_cock", label: "Rubinetto a tre vie", category: CONNECTIONS,
    doc: "Rubinetto deviatore a tre vie: manda l'ingresso 1 sull'uscita 2 o sull'uscita 4; l'uscita non " +
      "alimentata resta chiusa. In simulazione parte su 2; un clic sulla leva lo sposta.",
    params: [MAX_P, FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("4", "work")],
    paths: () => [...both("1", "2"), ...both("1", "4")],
  },
  {
    type: "flexible_hose", label: "Tubo flessibile", category: CONNECTIONS,
    doc: "Tubo flessibile tra due parti che si muovono l'una rispetto all'altra (ISO 1219: linea curva). In " +
      "simulazione è un passaggio con la sua conduttanza e il suo volume.",
    params: [MAX_P, p("length", "Lunghezza", "length"), p("inner_diameter", "Diametro interno", "length"),
             conductance("3 dm3/(s·bar)"), critical("0.45")],
    defaults: { max_pressure: "10 bar", length: "1 m", inner_diameter: "6 mm" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "rotary_joint", label: "Giunto rotante", category: CONNECTIONS,
    doc: "Giunto rotante a una via: porta l'aria a una parte che gira (tavola rotante, mandrino).",
    params: [MAX_P, conductance("2 dm3/(s·bar)"), critical("0.4")],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "manifold", label: "Basetta di distribuzione", category: CONNECTIONS,
    doc: "Basetta (collettore) che distribuisce l'alimentazione 1 su quattro uscite, per esempio verso le valvole " +
      "di un'isola: tutte le porte sono sullo stesso volume. Le uscite non usate restano tappate.",
    params: [MAX_P, p("volume", "Volume interno", "volume", { group: "sim", simDefault: "0.05 l" })],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), ...["21", "22", "23", "24"].map((n) => port(n, "work", true))],
    paths: () => ["21", "22", "23", "24"].flatMap((n) => both("1", n)),
  },
  {
    type: "sheet_reference", label: "Rimando ad altro foglio", category: CONNECTIONS,
    doc: "Rimando: la linea continua su un altro foglio o in un'altra parte dello schema. Tutti i rimandi con la " +
      "stessa descrizione sono collegati tra loro, anche in simulazione; scrivi nella descrizione il nome del " +
      "rimando, per esempio «A1»: accanto al simbolo compare il foglio dove prosegue.",
    params: [], defaults: {},
    ports: () => [port("1", "work", true)],
  },

  // --- valvole distributrici ------------------------------------------------------
  {
    type: "directional_valve", label: "Valvola distributrice", category: DIRECTIONAL,
    doc: "Valvola distributrice n/m con comandi sui lati 14 e 12.",
    params: [MAX_P, MIN_P, FLOW, conductance("1.5 dm3/(s·bar)"), critical("0.35"),
             p("switching_time", "Tempo di commutazione", "time",
               { group: "sim", simDefault: "10 ms; 0 con soli comandi manuali o meccanici", zero: true })],
    options: [
      { name: "function", label: "Funzione", default: "5/2",
        choices: [["2/2", "2/2"], ["3/2", "3/2"], ["3/3", "3/3 centro chiuso"], ["4/2", "4/2"],
                  ["4/3", "4/3 centri chiusi"], ["4/3E", "4/3 centri in scarico"], ["5/2", "5/2"],
                  ["5/3", "5/3 centri chiusi"], ["5/3E", "5/3 centri in scarico"], ["5/3P", "5/3 centri in pressione"]] },
      { name: "actuation_14", label: "Comando lato 14", default: "solenoid",
        choices: ACTUATIONS.map((a) => [a, ACTUATION_LABELS[a]]) },
      { name: "actuation_12", label: "Comando lato 12", default: "spring",
        choices: ACTUATIONS.map((a) => [a, ACTUATION_LABELS[a]]) },
      { name: "override", label: "Comando manuale ausiliario", default: "none", choices: OVERRIDE_CHOICES },
    ],
    defaults: { max_pressure: "10 bar" },
    presets: [
      { label: "3/2 NC a pulsante", options: { function: "3/2", actuation_14: "manual", actuation_12: "spring" } },
      { label: "3/2 NC a rullo (finecorsa)", options: { function: "3/2", actuation_14: "mechanical", actuation_12: "spring" } },
      { label: "3/2 NC a solenoide", options: { function: "3/2", actuation_14: "solenoid", actuation_12: "spring" } },
      { label: "3/2 NC pilotata", options: { function: "3/2", actuation_14: "pilot", actuation_12: "spring" } },
      { label: "3/2 NA a pulsante", options: { function: "3/2", actuation_14: "spring", actuation_12: "manual" } },
      { label: "2/2 a pulsante (intercettazione)", options: { function: "2/2", actuation_14: "manual", actuation_12: "spring" } },
      { label: "5/2 monostabile a solenoide", options: { function: "5/2", actuation_14: "solenoid", actuation_12: "spring" } },
      { label: "5/2 monostabile elettropneumatica", options: { function: "5/2", actuation_14: "solenoid_pilot", actuation_12: "spring" } },
      { label: "5/2 monostabile pilotata", options: { function: "5/2", actuation_14: "pilot", actuation_12: "spring" } },
      { label: "5/2 bistabile pneumatica", options: { function: "5/2", actuation_14: "pilot", actuation_12: "pilot" } },
      { label: "5/2 bistabile elettrica", options: { function: "5/2", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "5/2 bistabile elettropneumatica", options: { function: "5/2", actuation_14: "solenoid_pilot", actuation_12: "solenoid_pilot" } },
      { label: "5/2 elettropneumatica, ritorno pneumatico", options: { function: "5/2", actuation_14: "solenoid_pilot", actuation_12: "air_return" } },
      { label: "5/2 elettropneumatica, pilota esterno", options: { function: "5/2", actuation_14: "solenoid_pilot_ext", actuation_12: "spring" } },
      { label: "5/2 elettropneumatica con comando manuale ausiliario",
        options: { function: "5/2", actuation_14: "solenoid_pilot", actuation_12: "spring", override: "push" } },
      { label: "5/2 a leva con arresto", options: { function: "5/2", actuation_14: "lever_detent", actuation_12: "lever_detent" } },
      { label: "3/2 NC a pedale", options: { function: "3/2", actuation_14: "pedal", actuation_12: "spring" } },
      { label: "3/2 NC a tastatore", options: { function: "3/2", actuation_14: "plunger", actuation_12: "spring" } },
      { label: "3/2 NC a rullo unidirezionale", options: { function: "3/2", actuation_14: "roller_oneway", actuation_12: "spring" } },
      { label: "5/3 centri chiusi", options: { function: "5/3", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "5/3 centri in scarico", options: { function: "5/3E", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "5/3 centri in pressione", options: { function: "5/3P", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "3/3 centro chiuso", options: { function: "3/3", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "4/3 centri chiusi a leva", options: { function: "4/3", actuation_14: "lever", actuation_12: "lever" } },
      { label: "4/3 centri in scarico", options: { function: "4/3E", actuation_14: "solenoid", actuation_12: "solenoid" } },
      { label: "5/2 a pulsante a tirare e spingere", options: { function: "5/2", actuation_14: "pushpull_detent", actuation_12: "pushpull_detent" } },
      { label: "5/3 a selettore rotativo", options: { function: "5/3", actuation_14: "rotary_knob", actuation_12: "rotary_knob" } },
      { label: "3/2 NC a chiave", options: { function: "3/2", actuation_14: "key", actuation_12: "spring" } },
      { label: "5/3 proporzionale", options: { function: "5/3", actuation_14: "proportional", actuation_12: "proportional" } },
    ],
    ports: (c) => {
      const ports = valvePorts(c.function).map(([n, k]) => port(n, k, k === "exhaust"));
      if (hasPilotPort(c.actuation_14)) ports.push(port("14", "pilot"));
      if (hasPilotPort(c.actuation_12)) ports.push(port("12", "pilot"));
      return ports;
    },
    // analisi conservativa: in qualche posizione l'alimentazione raggiunge ogni utilizzo
    // e ogni utilizzo scarica verso gli scarichi
    paths: (c) => {
      const names = new Set(c.ports.map((x) => x.name));
      const work = ["2", "4"].filter((x) => names.has(x));
      const exh = ["3", "5"].filter((x) => names.has(x));
      return [
        ...work.map((w) => ({ src: "1", dst: w, cap: Infinity })),
        ...work.flatMap((w) => exh.map((e) => ({ src: w, dst: e, cap: Infinity }))),
      ];
    },
  },

  // --- valvole di blocco e logiche --------------------------------------------------
  {
    type: "check_valve", label: "Valvola di non ritorno", category: LOGIC,
    doc: "Valvola di non ritorno: l'aria passa solo da 1 a 2. Con la molla apre solo quando la differenza di " +
      "pressione supera la pressione di apertura.",
    params: [MAX_P, p("cracking_pressure", "Pressione di apertura", "pressure",
               { group: "sim", simDefault: "0,1 bar (0,5 bar con la molla)" }),
             FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [{ name: "check_spring", label: "Molla", default: "no", choices: [["no", "Senza molla"], ["yes", "Con molla"]] }, AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    presets: [
      { label: "Valvola di non ritorno", options: { check_spring: "no" } },
      { label: "Valvola di non ritorno con molla", options: { check_spring: "yes" } },
    ],
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => [oneWay("1", "2")],
  },
  {
    type: "pilot_check_valve", label: "Non ritorno pilotata", category: LOGIC,
    doc: "Non ritorno pilotata: passa da 1 a 2; da 2 a 1 solo con il pilotaggio 21 in pressione.",
    params: [MAX_P, p("pilot_pressure", "Pressione di pilotaggio", "pressure", { group: "sim", simDefault: "1.5 bar" }),
             FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("21", "pilot")],
    paths: () => both("1", "2"),
  },
  {
    type: "double_pilot_check", label: "Doppia non ritorno pilotata", category: LOGIC,
    doc: "Due non ritorno pilotate in un corpo, da montare sulle due linee di un cilindro: l'aria passa libera " +
      "da 1 a 2 e da 3 a 4; il ritorno da 2 a 1 si apre solo con 3 in pressione, quello da 4 a 3 solo con 1 in " +
      "pressione. Senza comando il cilindro resta bloccato dove si trova.",
    params: [MAX_P, p("pilot_pressure", "Pressione di pilotaggio", "pressure", { group: "sim", simDefault: "1.5 bar" }),
             FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "supply"), port("4", "work")],
    paths: () => [...both("1", "2"), ...both("3", "4")],
  },
  {
    type: "shuttle_valve", label: "Valvola selettrice (OR)", category: LOGIC,
    doc: "Funzione O: l'uscita 2 riceve l'aria dall'ingresso (1 o 3) a pressione maggiore.",
    params: [MAX_P, FLOW, conductance("1 dm3/(s·bar)"), critical("0.4")],
    options: [AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("3", "supply"), port("2", "work")],
    paths: () => [oneWay("1", "2"), oneWay("3", "2")],
  },
  {
    type: "and_valve", label: "Valvola a due pressioni (AND)", category: LOGIC,
    doc: "Funzione E: l'uscita 2 è in pressione solo se lo sono entrambi gli ingressi 1 e 3.",
    params: [MAX_P, FLOW, conductance("1 dm3/(s·bar)"), critical("0.4")],
    options: [AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("3", "supply"), port("2", "work")],
    paths: () => [oneWay("1", "2"), oneWay("3", "2")],
  },
  {
    type: "quick_exhaust_valve", label: "Valvola di scarico rapido", category: LOGIC,
    doc: "Scarico rapido: l'aria va da 1 a 2; quando 1 si scarica, 2 sfoga subito dallo scarico 3. " +
      "Con il silenziatore incorporato scarica in atmosfera e la porta 3 non c'è.",
    params: [MAX_P, FLOW, conductance("1.5 dm3/(s·bar)"), critical("0.4"),
             p("exhaust_conductance", "Conduttanza di scarico", "conductance", { group: "sim", simDefault: "4 dm3/(s·bar)" })],
    options: [{ name: "look", label: "Scarico", default: "classic", initial: "file",
      choices: [["classic", "Con l'attacco 3 per il tubo"], ["file", "Con il silenziatore incorporato"]] }],
    defaults: { max_pressure: "10 bar" },
    ports: (c) => [port("1", "supply"), port("2", "work"), ...(c.look === "file" ? [] : [port("3", "exhaust", true)])],
    paths: (c) => [oneWay("1", "2"), ...(c.look === "file" ? [] : [oneWay("2", "3")])],
  },

  // --- regolazione di portata e pressione ---------------------------------------------
  {
    type: "flow_control_valve", label: "Strozzatore bidirezionale", category: REGULATION,
    doc: "Strozzatore regolabile: riduce la portata nei due versi.",
    params: [MAX_P, FLOW_MAX, OPENING, maxConductance("1.5 dm3/(s·bar)"), critical("0.5")], defaults: { opening: "20 %" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "fixed_orifice", label: "Strozzatore fisso (ugello)", category: REGULATION,
    doc: "Ugello calibrato non regolabile: riduce la portata nei due versi. Se la conduttanza C è vuota, la " +
      "simulazione la ricava dal diametro (C ≈ 0,13 × d² con d in mm).",
    params: [p("diameter", "Diametro dell'ugello", "length", { required: true }), MAX_P,
             p("conductance", "Conduttanza C", "conductance", { group: "sim", simDefault: "dal diametro" }),
             critical("0.5")],
    defaults: { diameter: "0.5 mm", max_pressure: "10 bar" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "one_way_flow_control", label: "Regolatore di flusso unidirezionale", category: REGULATION,
    doc: "Strozzatore con non ritorno: da 1 a 2 strozzato, da 2 a 1 libero.",
    params: [MAX_P, FLOW_MAX, OPENING, maxConductance("1.5 dm3/(s·bar)"), critical("0.5"),
             p("free_conductance", "Conduttanza in senso libero", "conductance", { group: "sim", simDefault: "2 dm3/(s·bar)" })],
    options: [AIR_LOOK],
    defaults: { max_pressure: "10 bar", opening: "20 %" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "roller_flow_control", label: "Strozzatore a rullo (rallentamento)", category: REGULATION,
    doc: "Strozzatore comandato da un rullo: a riposo l'aria passa libera; con il rullo premuto passa solo dallo " +
      "strozzatore regolabile, così il cilindro rallenta nell'ultimo tratto di corsa. Il finecorsa (cam) indica " +
      "il cilindro che preme il rullo, per esempio «C1+». Per rallentare da una quota fino a fine corsa il rullo va " +
      "mantenuto oltre il punto (cam_14_hold: \"+\").",
    params: [MAX_P, FLOW, conductance("2 dm3/(s·bar)"), critical("0.4"),
             p("pressed_opening", "Apertura con il rullo premuto", "dimensionless",
               { group: "sim", simDefault: "15 %", percent: true })],
    defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "soft_start_valve", label: "Valvola di avviamento progressivo", category: REGULATION,
    doc: "Riempie l'impianto a valle lentamente, attraverso uno strozzatore, finché la pressione in 2 arriva alla " +
      "soglia (una frazione di quella in 1); poi apre del tutto. All'indietro l'aria passa libera, così l'impianto " +
      "si scarica dalla valvola a monte.",
    params: [MAX_P, FLOW, conductance("2 dm3/(s·bar)"), critical("0.4"),
             p("fill_opening", "Apertura dello strozzatore di riempimento", "dimensionless",
               { group: "sim", simDefault: "10 %", percent: true }),
             p("switch_ratio", "Soglia di apertura piena", "dimensionless",
               { group: "sim", simDefault: "50 %", percent: true })],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => both("1", "2"),
  },
  {
    type: "relieving_regulator", label: "Riduttore di pressione con scarico", category: REGULATION,
    doc: "Riduttore con scarico (a tre vie): l'uscita 2 non supera la pressione regolata e, se la pressione a valle " +
      "sale oltre la taratura (per esempio quando la si abbassa), l'eccesso esce dallo scarico 3.",
    params: [p("setpoint", "Pressione regolata", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    options: [AIR_LOOK],
    defaults: { setpoint: "4 bar", max_pressure: "16 bar", ...REG_RANGE },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true)],
    paths: (c) => [{ src: "1", dst: "2", cap: c.params.setpoint!.si }, oneWay("2", "3")],
  },
  {
    type: "piloted_regulator", label: "Riduttore pilotato a distanza", category: REGULATION,
    doc: "Riduttore di pressione con la taratura data da un pilotaggio: l'uscita 2 segue la pressione del " +
      "pilotaggio 12 (moltiplicata per il rapporto), che può arrivare da un riduttore lontano." +
      " Con lo scarico, se la pressione a valle supera quella richiesta dal pilotaggio l'eccesso esce in atmosfera dal corpo.",
    params: [MAX_P, p("ratio", "Rapporto uscita / pilotaggio", "dimensionless", { group: "sim", simDefault: "1" }),
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    options: [RELIEF_OPTION],
    defaults: { max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("12", "pilot")],
    paths: () => [oneWay("1", "2")],
  },
  {
    type: "proportional_regulator", label: "Regolatore proporzionale di pressione", category: REGULATION,
    doc: "Riduttore con la taratura impostata da un segnale elettrico (solenoide proporzionale). In simulazione " +
      "l'uscita 2 resta alla pressione impostata.",
    params: [p("setpoint", "Pressione impostata dal segnale", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    defaults: { setpoint: "3 bar", max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true)],
    paths: (c) => [{ src: "1", dst: "2", cap: c.params.setpoint!.si }, oneWay("2", "3")],
  },
  {
    type: "pressure_intensifier", label: "Moltiplicatore di pressione", category: REGULATION,
    doc: "Moltiplicatore (booster): porta l'uscita 2 a una pressione più alta di quella in ingresso, fino al " +
      "rapporto indicato. In simulazione il consumo d'aria è approssimato.",
    params: [p("ratio", "Rapporto di moltiplicazione", "dimensionless", { required: true }), MAX_P,
             FLOW, conductance("0.5 dm3/(s·bar)"), critical("0.35")],
    defaults: { ratio: "2", max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("2", "work")],
    paths: () => [oneWay("1", "2")],
  },
  {
    type: "relief_valve", label: "Valvola limitatrice di pressione", category: REGULATION,
    doc: "Valvola di sicurezza: scarica da 1 a 3 quando la pressione supera la taratura.",
    params: [p("setpoint", "Pressione di taratura", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, conductance("2 dm3/(s·bar)"), critical("0.4")],
    options: [AIR_LOOK],
    defaults: { setpoint: "7 bar", max_pressure: "16 bar" },
    ports: () => [port("1", "supply"), port("3", "exhaust", true)],
    paths: () => [oneWay("1", "3")],
  },
  {
    type: "sequence_valve", label: "Valvola di sequenza", category: REGULATION,
    doc: "3/2 NC che commuta quando il pilotaggio 12 raggiunge la pressione di taratura.",
    params: [p("setpoint", "Pressione di commutazione", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    defaults: { setpoint: "4 bar", max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true), port("12", "pilot")],
    paths: () => [oneWay("1", "2"), oneWay("2", "3")],
  },
  {
    type: "time_delay_valve", label: "Temporizzatore pneumatico", category: REGULATION,
    doc: "3/2 NC che commuta quando il pilotaggio 12 resta in pressione per il tempo impostato.",
    params: [p("delay", "Ritardo", "time", { required: true }), MAX_P,
             p("pilot_pressure", "Pressione di pilotaggio", "pressure", { group: "sim", simDefault: "2 bar" }),
             FLOW, conductance("1 dm3/(s·bar)"), critical("0.35")],
    defaults: { delay: "2 s", max_pressure: "10 bar" },
    ports: () => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true), port("12", "pilot")],
    paths: () => [oneWay("1", "2"), oneWay("2", "3")],
  },

  // --- attuatori ------------------------------------------------------------------------------
  {
    type: "single_acting_cylinder", label: "Cilindro semplice effetto", category: ACTUATORS,
    doc: "Cilindro a semplice effetto. In spinta l'aria in A fa uscire lo stelo e la molla lo riporta dentro; in " +
      "trazione A è sulla camera stelo, l'aria lo fa rientrare e la molla lo spinge fuori (a riposo è fuori). " +
      "Senza molla torna indietro solo per il carico o la gravità.",
    params: [...cylinderParams, p("spring_force", "Forza molla", "force", { group: "sim", simDefault: "15 N" })],
    options: [singleKindOption, springReturnOption, magnetOption, lookOption],
    defaults: { bore: "20 mm", rod: "8 mm", stroke: "50 mm", max_pressure: "10 bar" },
    presets: [
      { label: "Cilindro semplice effetto" },
      { label: "Cilindro semplice effetto in trazione", options: { single_kind: "pull" } },
    ],
    actuator: true,
    ports: () => [port("A", "work")],
  },
  {
    type: "double_acting_cylinder", label: "Cilindro doppio effetto", category: ACTUATORS,
    doc: "Cilindro a doppio effetto. A: camera fondello (uscita), B: camera stelo (rientro).",
    params: [...cylinderParams, STROKE_REDUCTION, ...cushionParams],
    options: [cushionOption, cushionFixedOption, strokeAdjustOption, magnetOption, lookOption],
    defaults: { bore: "32 mm", stroke: "100 mm", rod: "12 mm", max_pressure: "10 bar" },
    presets: [
      { label: "Cilindro doppio effetto" },
      { label: "Cilindro doppio effetto ammortizzato",
        options: { cushioning: "both" }, params: { cushion_length: "20 mm" } },
      { label: "Cilindro doppio effetto con pistone magnetico", options: { magnet: "yes" } },
    ],
    actuator: true,
    ports: () => [port("A", "work"), port("B", "work")],
  },
  {
    type: "double_rod_cylinder", label: "Cilindro a doppio stelo", category: ACTUATORS,
    doc: "Cilindro a doppio effetto con stelo passante: stessa area e stessa forza nei due versi. Se il secondo " +
      "stelo ha un diametro diverso, le aree (e le forze) nei due versi cambiano.",
    params: [...cylinderParams.map((x) => (x.name === "rod" ? { ...x, required: true } : x)),
             p("rod2", "Diametro del secondo stelo", "length", { simDefault: "uguale allo stelo" }), ...cushionParams],
    options: [cushionOption, cushionFixedOption, magnetOption, lookOption],
    defaults: { bore: "32 mm", stroke: "100 mm", rod: "12 mm", max_pressure: "10 bar" },
    actuator: true,
    ports: () => [port("A", "work"), port("B", "work")],
  },
  {
    type: "rodless_cylinder", label: "Cilindro senza stelo", category: ACTUATORS,
    doc: "Cilindro a doppio effetto senza stelo: il pistone trascina un carrello che corre lungo la canna. Stessa " +
      "area e stessa forza nei due versi. A: camera che spinge il carrello verso destra, B: verso sinistra.",
    params: [...cylinderParams.filter((x) => x.name !== "rod"), ...cushionParams],
    options: [cushionOption, cushionFixedOption, magnetOption, lookOption, { name: "rodless_kind", label: "Accoppiamento del carrello", default: "slide",
      choices: [["slide", "Meccanico (carrello attraverso la fessura)"], ["magnetic", "Magnetico (canna chiusa)"]] }],
    defaults: { bore: "25 mm", stroke: "200 mm", max_pressure: "8 bar" },
    presets: [
      { label: "Cilindro senza stelo" },
      { label: "Cilindro senza stelo ad accoppiamento magnetico", options: { rodless_kind: "magnetic" } },
    ],
    actuator: true,
    ports: () => [port("A", "work"), port("B", "work")],
  },
  {
    type: "gripper", label: "Pinza pneumatica", category: ACTUATORS,
    doc: "Pinza a griffe parallele. A afferra il pezzo, B lo rilascia; nella pinza a semplice effetto c'è solo A e " +
      "una molla la riporta indietro. Con la presa dall'esterno afferrare vuol dire chiudere le griffe, con quella " +
      "dall'interno aprirle. La corsa è quella di una griffa; nei finecorsa e nei sensori «+» vuol dire in presa.",
    params: [p("bore", "Alesaggio del pistone", "length", { required: true }),
             p("stroke", "Corsa di una griffa", "length", { required: true }), MAX_P, MIN_P,
             p("mass", "Massa mobile", "mass", { group: "sim", simDefault: "0.1 kg" }),
             p("load", "Carico", "force", { group: "sim", simDefault: "0 N" }),
             p("friction", "Attrito", "force", { group: "sim", simDefault: "2 N" }),
             p("spring_force", "Forza molla", "force", { group: "sim", simDefault: "10 N" }), DEAD_VOLUME],
    options: [
      { name: "gripper_kind", label: "Tipo", default: "double", choices: [
        ["double", "Doppio effetto"], ["single", "Semplice effetto (ritorno a molla)"]] },
      { name: "grip", label: "Presa", default: "external", choices: [
        ["external", "Dall'esterno: afferra chiudendo le griffe"], ["internal", "Dall'interno: afferra aprendo le griffe"]] },
      magnetOption, lookOption,
    ],
    defaults: { bore: "16 mm", stroke: "5 mm", max_pressure: "8 bar" },
    presets: [
      { label: "Pinza a doppio effetto", options: { gripper_kind: "double" } },
      { label: "Pinza a semplice effetto", options: { gripper_kind: "single" } },
    ],
    actuator: true,
    ports: (c) => (c.gripper_kind === "single" ? [port("A", "work")] : [port("A", "work"), port("B", "work")]),
  },
  {
    type: "locking_cylinder", label: "Cilindro con bloccaggio dello stelo", category: ACTUATORS,
    doc: "Cilindro a doppio effetto con l'unità di bloccaggio sullo stelo: senza pressione sul pilotaggio L lo " +
      "stelo resta bloccato dove si trova; con L in pressione è libero.",
    params: [...cylinderParams,
             p("unlock_pressure", "Pressione di sblocco", "pressure", { group: "sim", simDefault: "3 bar" })],
    options: [magnetOption],
    defaults: { bore: "32 mm", stroke: "100 mm", rod: "12 mm", max_pressure: "10 bar" },
    actuator: true,
    ports: () => [port("A", "work"), port("B", "work"), port("L", "pilot")],
  },
  {
    type: "end_lock_cylinder", label: "Cilindro con bloccaggio di fine corsa", category: ACTUATORS,
    doc: "Cilindro a doppio effetto con l'arresto meccanico in posizione di riposo: rientrato resta agganciato " +
      "finché la camera A non arriva alla pressione di sblocco (tiene il carico anche senz'aria).",
    params: [...cylinderParams,
             p("unlock_pressure", "Pressione di sblocco", "pressure", { group: "sim", simDefault: "3 bar" })],
    options: [magnetOption],
    defaults: { bore: "32 mm", stroke: "100 mm", rod: "12 mm", max_pressure: "10 bar" },
    actuator: true,
    ports: () => [port("A", "work"), port("B", "work")],
  },
  {
    type: "bellows_cylinder", label: "Attuatore a soffietto", category: ACTUATORS,
    doc: "Attuatore a soffietto a semplice effetto: si allunga con la porta A in pressione e torna per il carico " +
      "o per la propria elasticità (forza di ritorno). L'alesaggio è il diametro efficace.",
    params: [p("bore", "Diametro efficace", "length", { required: true }), p("stroke", "Corsa", "length", { required: true }),
             MAX_P, MIN_P,
             p("mass", "Massa mobile", "mass", { group: "sim", simDefault: "1 kg" }),
             p("load", "Carico", "force", { group: "sim", simDefault: "0 N" }),
             p("friction", "Attrito", "force", { group: "sim", simDefault: "1 N" }),
             p("spring_force", "Forza di ritorno", "force", { group: "sim", simDefault: "30 N" }),
             p("mounting_angle", "Angolo di montaggio", "angle", { group: "sim", simDefault: "0 deg", signed: true }), DEAD_VOLUME],
    defaults: { bore: "80 mm", stroke: "40 mm", max_pressure: "8 bar" },
    actuator: true,
    ports: () => [port("A", "work")],
  },
  {
    type: "diaphragm_cylinder", label: "Cilindro a membrana", category: ACTUATORS,
    doc: "Cilindro a membrana a semplice effetto con ritorno a molla: corsa breve, senza attriti di guarnizione.",
    params: [p("bore", "Diametro della membrana", "length", { required: true }),
             p("stroke", "Corsa", "length", { required: true }), MAX_P, MIN_P,
             p("mass", "Massa mobile", "mass", { group: "sim", simDefault: "0.5 kg" }),
             p("load", "Carico", "force", { group: "sim", simDefault: "0 N" }),
             p("friction", "Attrito", "force", { group: "sim", simDefault: "1 N" }),
             p("spring_force", "Forza molla", "force", { group: "sim", simDefault: "30 N" }),
             p("mounting_angle", "Angolo di montaggio", "angle", { group: "sim", simDefault: "0 deg", signed: true }), DEAD_VOLUME],
    defaults: { bore: "60 mm", stroke: "10 mm", max_pressure: "8 bar" },
    actuator: true,
    ports: () => [port("A", "work")],
  },
  {
    type: "pneumatic_muscle", label: "Muscolo pneumatico", category: ACTUATORS,
    doc: "Muscolo pneumatico: con la porta A in pressione si accorcia e tira; scaricato torna lungo per il carico. " +
      "La simulazione lo tratta come un attuatore a semplice effetto con area efficace costante (approssimazione).",
    params: [p("bore", "Diametro interno", "length", { required: true }), p("stroke", "Contrazione", "length", { required: true }),
             MAX_P, MIN_P,
             p("mass", "Massa mobile", "mass", { group: "sim", simDefault: "1 kg" }),
             p("load", "Carico", "force", { group: "sim", simDefault: "0 N" }),
             p("friction", "Attrito", "force", { group: "sim", simDefault: "1 N" }),
             p("spring_force", "Forza di ritorno", "force", { group: "sim", simDefault: "20 N" }),
             p("mounting_angle", "Angolo di montaggio", "angle", { group: "sim", simDefault: "0 deg", signed: true }), DEAD_VOLUME],
    defaults: { bore: "20 mm", stroke: "25 mm", max_pressure: "6 bar" },
    actuator: true,
    ports: () => [port("A", "work")],
  },
  {
    type: "rotary_actuator", label: "Attuatore rotante", category: ACTUATORS,
    doc: "Attuatore rotante ad angolo limitato (pignone e cremagliera), a doppio effetto o a semplice effetto con " +
      "richiamo a molla. Il volume per corsa è quello di catalogo (aria per una rotazione completa dell'angolo, una camera).",
    params: [p("angle", "Angolo", "angle", { required: true }), MAX_P, MIN_P,
             p("displacement", "Volume per corsa", "volume", { group: "sim", simDefault: "30 cm3" }),
             p("mass", "Massa equivalente sul raggio primitivo", "mass", { group: "sim", simDefault: "0.5 kg" }),
             p("load", "Carico sul raggio primitivo", "force", { group: "sim", simDefault: "0 N" }),
             p("friction", "Attrito", "force", { group: "sim", simDefault: "5 N" }),
             p("spring_force", "Forza molla (semplice effetto)", "force", { group: "sim", simDefault: "30 N" }),
             p("dead_volume", "Volume morto di ogni camera", "volume", { group: "sim", simDefault: "10 % del volume per corsa" })],
    options: [{ name: "rotary_kind", label: "Tipo", default: "double", choices: [
      ["double", "Doppio effetto"], ["single", "Semplice effetto (richiamo a molla)"]] }, lookOption],
    defaults: { angle: "90 deg", max_pressure: "10 bar" },
    presets: [
      { label: "Attuatore rotante a doppio effetto", options: { rotary_kind: "double" } },
      { label: "Attuatore rotante a semplice effetto", options: { rotary_kind: "single" } },
    ],
    actuator: true,
    ports: (c) => (c.rotary_kind === "single" ? [port("A", "work")] : [port("A", "work"), port("B", "work")]),
  },
  {
    type: "air_motor", label: "Motore pneumatico", category: ACTUATORS,
    doc: "Motore pneumatico: gira consumando aria tra le porte 1 e 2. Reversibile gira nei due sensi; a un senso " +
      "lavora solo con l'aria che entra da 1.",
    params: [MAX_P, FLOW, conductance("1 dm3/(s·bar)"), critical("0.4")],
    options: [{ name: "motor_kind", label: "Senso di rotazione", default: "reversible", choices: [
      ["reversible", "Due sensi (reversibile)"], ["one_way", "Un senso"]] }, lookOption],
    defaults: { max_pressure: "8 bar" },
    presets: [
      { label: "Motore pneumatico reversibile", options: { motor_kind: "reversible" } },
      { label: "Motore pneumatico a un senso", options: { motor_kind: "one_way" } },
    ],
    actuator: true,
    ports: () => [port("1", "work"), port("2", "work")],
    paths: () => both("1", "2"),
  },

  // --- vuoto --------------------------------------------------------------------------------
  {
    type: "vacuum_ejector", label: "Generatore di vuoto (eiettore)", category: VACUUM,
    doc: "Eiettore: l'aria compressa entra da 1, passa nell'ugello ed esce da 3, e crea il vuoto sulla porta 2. " +
      "Senza alimentazione la porta 2 torna alla pressione atmosferica attraverso l'eiettore. Con il soffio di " +
      "distacco, l'aria sulla porta 4 soffia nella porta 2 e stacca subito il pezzo dalla ventosa.",
    params: [MAX_P, p("max_vacuum", "Vuoto massimo", "pressure", { group: "sim", simDefault: "0.85 bar" }),
             FLOW, conductance("0.1 dm3/(s·bar)"), critical("0.5"),
             p("suction_conductance", "Conduttanza di aspirazione", "conductance", { group: "sim", simDefault: "0.3 dm3/(s·bar)" })],
    options: [{ name: "blowoff", label: "Soffio di distacco", default: "no", choices: [
      ["no", "No"], ["yes", "Sì (porta 4)"]] }],
    defaults: { max_pressure: "8 bar" },
    presets: [
      { label: "Generatore di vuoto (eiettore)", options: { blowoff: "no" } },
      { label: "Generatore di vuoto con soffio di distacco", options: { blowoff: "yes" } },
    ],
    ports: (c) => [port("1", "supply"), port("2", "work"), port("3", "exhaust", true),
                   ...(c.blowoff === "yes" ? [port("4", "supply")] : [])],
    paths: (c) => [oneWay("1", "3"), ...(c.blowoff === "yes" ? [oneWay("4", "2")] : [])],
  },
  {
    type: "vacuum_pump", label: "Pompa del vuoto", category: VACUUM,
    doc: "Pompa del vuoto con il suo motore: in simulazione tiene la porta 1 al vuoto indicato.",
    params: [p("vacuum", "Vuoto", "pressure", { required: true }), p("flow", "Portata aspirata", "flow")],
    defaults: { vacuum: "0.8 bar" },
    ports: () => [port("1", "work")],
  },
  {
    type: "suction_cup", label: "Ventosa", category: VACUUM,
    doc: "Ventosa: tiene il pezzo quando la porta 1 è in vuoto. La forza di presa è il vuoto per l'area della ventosa.",
    params: [p("diameter", "Diametro della ventosa", "length", { required: true })],
    defaults: { diameter: "20 mm" },
    ports: () => [port("1", "work")],
  },

  // --- misura e segnalazione ----------------------------------------------------------------
  {
    type: "pressure_sensor", label: "Sensore di pressione analogico", category: MEASURE,
    doc: "Trasduttore di pressione con uscita analogica (per esempio 0–10 V o 4–20 mA) proporzionale alla " +
      "pressione sulla porta 1. In simulazione mostra la pressione come un manometro.",
    params: [p("range_max", "Fondo scala", "pressure", { required: true }), MAX_P],
    // sostituito dal convertitore di pressione con uscita analogica; resta per gli schemi salvati
    hidden: true,
    defaults: { range_max: "10 bar", max_pressure: "16 bar" },
    ports: () => [port("1", "work")],
  },
  {
    type: "pressure_indicator", label: "Indicatore di pressione", category: MEASURE,
    doc: "Indicatore che segnala la presenza di pressione sulla porta 1: ottico (si colora), digitale (display) o " +
      "acustico. In simulazione si accende sopra la soglia; quello digitale mostra anche il valore.",
    params: [p("threshold", "Soglia", "pressure", { group: "sim", simDefault: "1 bar" }), MAX_P],
    options: [{ name: "indicator_kind", label: "Tipo", default: "optical", choices: [
      ["optical", "Ottico"], ["digital", "Digitale (display)"], ["acoustic", "Acustico"]] },
      { name: "display_unit", label: "Unità mostrata", default: "bar", choices: [["bar", "bar"], ["MPa", "MPa"], ["kPa", "kPa"]] }, AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    presets: [
      { label: "Indicatore ottico", options: { indicator_kind: "optical" } },
      { label: "Indicatore digitale", options: { indicator_kind: "digital" } },
      { label: "Segnalatore acustico", options: { indicator_kind: "acoustic" } },
    ],
    ports: () => [port("1", "work")],
  },
  {
    type: "flow_meter", label: "Misuratore di portata", category: MEASURE,
    doc: "Flussometro in linea tra 1 e 2: in simulazione mostra la portata che lo attraversa. " +
      "L'indicatore con un solo attacco è solo un disegno: l'aria non lo attraversa, quindi non può misurarla.",
    params: [MAX_P, conductance("3 dm3/(s·bar)"), critical("0.45")],
    options: [{ name: "meter_kind", label: "Tipo", default: "meter", choices: [
      ["meter", "Misuratore in linea (due attacchi)"], ["indicator", "Indicatore (un attacco, solo disegno)"]] }, AIR_LOOK],
    defaults: { max_pressure: "10 bar" },
    presets: [
      { label: "Misuratore di portata", options: { meter_kind: "meter" } },
      { label: "Indicatore di portata", options: { meter_kind: "indicator" } },
    ],
    ports: (c) => (c.meter_kind === "indicator" ? [port("1", "work")] : [port("1", "work"), port("2", "work")]),
    paths: (c) => (c.meter_kind === "indicator" ? [] : both("1", "2")),
  },
  {
    type: "converter", label: "Convertitore di segnale", category: MEASURE,
    doc: "Convertitore da una grandezza a un segnale elettrico. L'uscita a scambio commuta alla soglia e aziona i contatti " +
      "che lo indicano; quelle analogica e digitale mostrano il segnale ma non comandano altri componenti. Pressione, " +
      "portata e temperatura si leggono sulla linea; posizione, velocità e forza da un cilindro. Il livello è solo grafica.",
    params: [
      ...([["threshold", "Soglia"], ["hysteresis", "Isteresi"], ["scale_min", "Inizio scala"], ["scale_max", "Fondo scala"]] as const)
        .map(([name, label]) => p(name, label, "dimensionless", { byInput: true, signed: name !== "hysteresis" })),
      MAX_P, conductance("3 dm3/(s·bar)"), critical("0.45"), p("supply_voltage", "Alimentazione", "voltage"),
      p("accuracy", "Precisione (del fondo scala)", "dimensionless", { percent: true, share: true })],
    options: [
      { name: "converter_input", label: "Grandezza in ingresso", default: "P", choices:
        Object.entries(QUANTITIES).map(([k, q]): [string, string] => [k, `${k}: ${q.label}`]) },
      { name: "converter_output", label: "Uscita", default: "analog", choices: [
        ["switch", "Elettrica a scambio"], ["analog", "Elettrica analogica"], ["digital", "Elettrica digitale"]] },
      { name: "electronics", label: "Elettronica integrata", default: "no", choices: [["no", "No"], ["yes", "Sì"]] },
      { name: "switch_logic", label: "Logica dell'uscita", default: "no", choices: [
        ["no", "NA (attiva sopra la soglia)"], ["nc", "NC (attiva sotto la soglia)"]] },
      { name: "analog_signal", label: "Segnale di uscita", default: "4-20mA", choices:
        Object.entries(ANALOG_SIGNALS).map(([k, [a, b, u]]): [string, string] => [k, `${a}–${b} ${u}`]) },
      { name: "resolution", label: "Risoluzione", default: "12", choices: ["8", "10", "12", "14", "16"].map((n) => [n, `${n} bit`]) },
      { name: "output_type", label: "Stadio di uscita", default: "none", choices: [
        ["none", "Non indicato"], ["pnp", "PNP"], ["npn", "NPN"], ["relay", "Relè"]] },
      { name: "bus", label: "Protocollo", default: "none", choices: [["none", "Non indicato"], ["io_link", "IO-Link"], ["other", "Altro bus di campo"]] },
    ],
    defaults: {},
    presets: [
      { label: "Convertitore di pressione, uscita a scambio (pressostato elettronico)", options: { converter_input: "P", converter_output: "switch" }, params: { max_pressure: "16 bar" } },
      { label: "Convertitore di pressione, uscita analogica", options: { converter_input: "P" }, params: { max_pressure: "16 bar" } },
      { label: "Convertitore di pressione, uscita digitale", options: { converter_input: "P", converter_output: "digital" }, params: { max_pressure: "16 bar" } },
      { label: "Convertitore di portata", options: { converter_input: "F" }, params: { max_pressure: "16 bar" } },
      { label: "Convertitore di temperatura", options: { converter_input: "T" }, params: { max_pressure: "16 bar" } },
      { label: "Convertitore di posizione", options: { converter_input: "G" } },
      { label: "Convertitore di velocità", options: { converter_input: "S" } },
      { label: "Convertitore di forza", options: { converter_input: "W" } },
      { label: "Convertitore di livello", options: { converter_input: "L" } },
    ],
    ports: (c) => (c.converter_input === "F" ? [port("1", "work"), port("2", "work")]
      : hasAirInput(c.converter_input ?? "P") ? [port("1", "work")] : []),
    paths: (c) => (c.converter_input === "F" ? both("1", "2") : []),
  },
  {
    type: "differential_gauge", label: "Manometro differenziale", category: MEASURE,
    doc: "Manometro differenziale: mostra la differenza di pressione tra le porte 1 e 2 (per esempio a cavallo " +
      "di un filtro, per vedere quando è intasato). Oltre la soglia, se è indicata, in simulazione lo segnala.",
    params: [MAX_P, p("threshold", "Soglia di intasamento", "pressure")], defaults: { max_pressure: "10 bar" },
    ports: () => [port("1", "work"), port("2", "work")],
  },
  {
    type: "thermometer", label: "Termometro", category: MEASURE,
    doc: "Termometro sulla linea (la simulazione è a temperatura costante, 20 °C).",
    params: [MAX_P], defaults: {},
    ports: () => [port("1", "work")],
  },

  // --- elettrico (comando elettropneumatico, 24 V c.c.) -------------------------------------
  {
    type: "electric_supply", label: "Alimentazione elettrica", category: ELECTRIC, domain: "electric",
    doc: "Alimentazione in corrente continua: morsetti + e 0V.",
    params: [p("voltage", "Tensione", "voltage", { required: true })],
    defaults: { voltage: "24 V" },
    ports: () => [eport("+"), eport("0V")],
  },
  {
    type: "pushbutton", label: "Pulsante", category: ELECTRIC, domain: "electric",
    doc: "Pulsante o interruttore: a impulso resta azionato finché si tiene premuto, con ritenuta resta dove lo si lascia.",
    params: [], defaults: {},
    options: [contactOption, operationOption],
    presets: [
      { label: "Pulsante NA", options: { contact: "no", operation: "momentary" } },
      { label: "Pulsante NC", options: { contact: "nc", operation: "momentary" } },
      { label: "Interruttore NA", options: { contact: "no", operation: "latching" } },
      { label: "Pulsante di emergenza (NC con ritenuta)", options: { contact: "nc", operation: "latching" } },
    ],
    ports: contactPorts,
  },
  {
    type: "relay_coil", label: "Bobina di relè", category: ELECTRIC, domain: "electric",
    doc: "Bobina di relè (K): eccitata, commuta tutti i contatti che la indicano.",
    params: [p("pickup_time", "Tempo di attrazione", "time", { group: "sim", simDefault: "10 ms" })],
    defaults: {},
    ports: coilPorts,
  },
  {
    type: "timer_relay", label: "Relè temporizzato", category: ELECTRIC, domain: "electric",
    doc: "Temporizzatore (KT): i suoi contatti commutano con ritardo dopo l'eccitazione o dopo la diseccitazione.",
    params: [p("delay", "Ritardo", "time", { required: true })],
    options: [{ name: "timer_mode", label: "Funzione", default: "on_delay", choices: [
      ["on_delay", "Ritardato all'eccitazione"], ["off_delay", "Ritardato alla diseccitazione"]] }],
    defaults: { delay: "2 s" },
    presets: [
      { label: "Temporizzatore ritardato all'eccitazione", options: { timer_mode: "on_delay" } },
      { label: "Temporizzatore ritardato alla diseccitazione", options: { timer_mode: "off_delay" } },
    ],
    ports: coilPorts,
  },
  {
    type: "relay_contact", label: "Contatto di relè", category: ELECTRIC, domain: "electric",
    doc: "Contatto azionato da un relè, da un temporizzatore o da un pressostato, indicato per sigla (relay: \"K1\").",
    params: [], defaults: {},
    options: [contactOption],
    presets: [
      { label: "Contatto NA", options: { contact: "no" } },
      { label: "Contatto NC", options: { contact: "nc" } },
      { label: "Contatto in scambio", options: { contact: "co" } },
    ],
    ports: contactPorts,
  },
  {
    type: "valve_solenoid", label: "Bobina di elettrovalvola", category: ELECTRIC, domain: "electric",
    doc: "Bobina (Y) del solenoide di una valvola, indicato con valvola e lato (drives: \"V1.14\").",
    params: [], defaults: {},
    ports: coilPorts,
  },
  {
    type: "limit_switch", label: "Finecorsa elettrico", category: ELECTRIC, domain: "electric",
    doc: "Microinterruttore a rullo azionato da un cilindro (cam: \"C1+\" stelo tutto fuori, \"C1-\" tutto dentro, " +
      "\"C1@80 mm\" camma a 80 mm dal fondello; con la leva unidirezionale \"C1+@80 mm\" scatta solo in uscita). A una quota dà un " +
      "impulso al passaggio o resta azionato oltre il punto (cam_hold: \"+\" in uscita, \"-\" in rientro). " +
      "Il collegamento si imposta nella scheda Sensori e finecorsa del cilindro.",
    params: [], defaults: {},
    options: [contactOption, { name: "switch_actuation", label: "Azionamento", default: "roller", choices: [
      ["roller", "Rullo"], ["roller_oneway", "Rullo unidirezionale (leva ribaltabile)"]] }],
    presets: [
      { label: "Finecorsa NA", options: { contact: "no" } },
      { label: "Finecorsa NC", options: { contact: "nc" } },
      { label: "Finecorsa in scambio", options: { contact: "co" } },
      { label: "Finecorsa NA unidirezionale", options: { contact: "no", switch_actuation: "roller_oneway" } },
    ],
    ports: contactPorts,
  },
  {
    type: "proximity_sensor", label: "Sensore di prossimità", category: ELECTRIC, domain: "electric",
    doc: "Sensore a tre fili, uscita PNP: BN al +, BU al 0V, BK è l'uscita, che va a tensione quando lo stelo è " +
      "nella posizione indicata (cam: \"C1+\" o \"C1-\" a fine corsa, \"C1@80 mm\" a 80 mm dal fondello; negli schemi " +
      "delle versioni precedenti anche il parametro posizione). A una quota i sensori non reed possono restare attivi " +
      "oltre il punto (cam_hold: \"+\" in uscita, \"-\" in rientro). Il collegamento si imposta nella scheda Sensori e " +
      "finecorsa del cilindro.",
    params: [p("position", "Posizione dal fondello (versioni precedenti)", "length"),
             p("range", "Campo di rilevamento (±)", "length", { group: "sim", simDefault: "3 mm" })],
    options: [{ name: "sensor_kind", label: "Tipo", default: "reed", choices: [
      ["reed", "Magnetico (reed)"], ["inductive", "Induttivo"], ["capacitive", "Capacitivo"], ["optical", "Ottico"]] }],
    defaults: {},
    ports: () => [eport("BN"), eport("BU"), eport("BK")],
  },
  {
    type: "pressure_switch", label: "Pressostato", category: ELECTRIC, domain: "electric",
    doc: "Pressostato: si collega alla linea pneumatica con la porta 1 e aziona i contatti che lo indicano " +
      "quando la pressione supera la taratura. Il vacuostato interviene quando il vuoto supera la taratura " +
      "(scritta come grado di vuoto, per esempio 0,5 bar).",
    params: [p("setpoint", "Pressione di intervento", "pressure", { required: true }), SET_MIN, SET_MAX, MAX_P,
             p("hysteresis", "Isteresi", "pressure", { group: "sim", simDefault: "0.5 bar" })],
    options: [{ name: "switch_kind", label: "Tipo", default: "mechanical", choices: [
      ["mechanical", "Meccanico (a molla)"], ["electronic", "Elettronico"],
      ["vacuum", "Vacuostato (interviene sul vuoto)"]] }, AIR_LOOK],
    defaults: { setpoint: "4 bar", max_pressure: "10 bar" },
    presets: [
      { label: "Pressostato", options: { switch_kind: "mechanical" } },
      { label: "Vacuostato", options: { switch_kind: "vacuum" }, params: { setpoint: "0.5 bar" } },
    ],
    ports: () => [port("1", "pilot")],
  },
  {
    type: "wire_junction", label: "Punto di connessione elettrico", category: ELECTRIC, domain: "electric", hidden: true,
    doc: "Punto di connessione (morsetto comune) di più fili. Trascina un filo su un altro per crearne uno.",
    params: [], defaults: {},
    ports: () => [eport("1", true)],
  },
  {
    type: "wire_reference", label: "Rimando elettrico", category: ELECTRIC, domain: "electric",
    doc: "Rimando di un filo: il filo continua su un altro foglio o in un'altra parte dello schema. Tutti i " +
      "rimandi elettrici con la stessa descrizione sono collegati tra loro, anche in simulazione; scrivi nella " +
      "descrizione il nome del potenziale o del filo, per esempio «L+», «0V» o «13».",
    params: [], defaults: {},
    ports: () => [eport("1", true)],
  },
  {
    type: "signal_lamp", label: "Lampada di segnalazione", category: ELECTRIC, domain: "electric",
    doc: "Lampada (H): accesa quando ha tensione tra i morsetti X1 e X2.",
    params: [], defaults: {},
    options: [{ name: "lamp_color", label: "Colore", default: "green", choices: [
      ["green", "Verde"], ["red", "Rossa"], ["yellow", "Gialla"], ["white", "Bianca"], ["blue", "Blu"]] }],
    ports: () => [eport("X1"), eport("X2")],
  },

  // --- simboli personalizzati -------------------------------------------------------------
  {
    type: "custom_symbol", label: "Simbolo personalizzato", category: "Simboli personalizzati", hidden: true,
    doc: "Simbolo disegnato con l'editor dei simboli grafici: solo grafica. Le porte si collegano con le linee, " +
      "ma il componente non ha un comportamento in simulazione: con una linea collegata la simulazione non parte.",
    params: [], defaults: {},
    // nessuna porta è obbligatoria: il simbolo può restare un disegno senza linee
    ports: (c) => (c.symbol?.ports ?? []).map((p) => port(p.name, p.kind, true)),
  },
];

export const TYPES: ReadonlyMap<string, TypeDef> = new Map(DEFS.map((d) => [d.type, d]));
export const typeList = (): TypeDef[] => DEFS;

/** Attuatori lineari con una corsa: cilindri e pinze (finecorsa e sensori possono indicarli). */
const isCylinder = (type: string) => type.endsWith("_cylinder") || type === "gripper" || type === "pneumatic_muscle";
export { isCylinder };

/** Valida e converte un componente letto dallo schema. Lancia {@link ParameterError}. */
export function buildComponent(raw: ComponentData): Component {
  const def = TYPES.get(LEGACY_TYPES[raw?.type] ?? raw?.type);
  if (!def) throw new ParameterError(`tipo di componente sconosciuto: ${raw?.type == null ? "None" : `'${raw.type}'`}`);
  const id = raw.id;
  if (!id) throw new ParameterError("ogni componente deve avere un id");
  const comp: Component = { id, type: def.type, label: raw.label ?? "", params: {}, ports: [] };

  if (def.type === "directional_valve") {
    const fn = raw.function ?? "5/2";
    if (raw.boxes != null && raw.boxes !== "") {
      // corpo personalizzato: la funzione dice solo vie e posizioni (n/m)
      if (!/^[2-5]\/[123]$/.test(fn)) {
        throw new ParameterError(`${id}: con le caselle personalizzate la funzione è vie/posizioni, per esempio '5/2' (non '${fn}')`);
      }
      let boxes: BoxItem[][];
      try { boxes = parseBoxes(String(raw.boxes), waysOf(fn)); } catch (e) {
        throw new ParameterError(`${id}: caselle non valide: ${(e as Error).message}`);
      }
      if (boxes.length !== Number(fn[2])) {
        throw new ParameterError(`${id}: la funzione ${fn} vuole ${fn[2]} caselle, ne sono scritte ${boxes.length}`);
      }
      comp.boxes = boxes;
    } else if (!(STANDARD_FUNCTIONS as string[]).includes(fn)) {
      const allowed = [...STANDARD_FUNCTIONS].sort().map((f) => `'${f}'`).join(", ");
      throw new ParameterError(`${id}: funzione valvola non supportata '${fn}'; ammesse [${allowed}] o le caselle personalizzate`);
    }
    comp.function = fn as ValveFunction;
    for (const side of ["actuation_14", "actuation_12"] as const) {
      const v = raw[side] ?? (side === "actuation_14" ? "solenoid" : "spring");
      if (!ACTUATIONS.includes(v as Actuation)) throw new ParameterError(`'${v}' non è un comando valido`);
      comp[side] = v as Actuation;
    }
    // una posizione: niente comandi, i due lati restano «molla» (non disegnati, non azionabili)
    if (isOnePosition(fn)) { comp.actuation_14 = "spring"; comp.actuation_12 = "spring"; }
    else if (isReturn(comp.actuation_14) && isReturn(comp.actuation_12)) {
      throw new ParameterError(`${id}: almeno un lato deve avere un comando attivo`);
    }
    for (const side of ["14", "12"] as const) {
      const aux = raw[`aux_${side}`];
      if (aux == null || aux === "" || aux === "none") continue;
      if (!AUX_ACTUATIONS.includes(aux as Actuation)) {
        throw new ParameterError(`${id}: secondo comando '${aux}' non valido sul lato ${side} (solo manuale o meccanico)`);
      }
      if (isReturn(comp[`actuation_${side}`])) {
        throw new ParameterError(`${id}: il lato ${side} ha il ritorno, non può avere un secondo comando`);
      }
      if (isMechanical(aux as Actuation) && isMechanical(comp[`actuation_${side}`])) {
        throw new ParameterError(`${id}: il lato ${side} ha già un comando meccanico`);
      }
      comp[`aux_${side}`] = aux as Actuation;
    }
    for (const side of ["14", "12"] as const) {
      const raw_cam = raw[`cam_${side}`];
      if (raw_cam == null || raw_cam === "") continue;
      const cam = camOf(id, raw_cam, raw[`cam_${side}_hold`]);
      if (!isMechanical(comp[`actuation_${side}`]) && !isMechanical(comp[`aux_${side}`])) {
        throw new ParameterError(`${id}: il finecorsa ${raw_cam} richiede un comando meccanico sul lato ${side}`);
      }
      comp[`cam_${side}`] = cam;
    }
    if (raw.initial != null && raw.initial !== "") {
      const choices = initialChoices(comp.function);
      if (!choices.includes(raw.initial as BoxPosition)) {
        throw new ParameterError(`${id}: posizione iniziale '${raw.initial}' non valida (ammesse ${choices.map((c) => `'${c}'`).join(", ")})`);
      }
      comp.initial = raw.initial as BoxPosition;
    }
    if (raw.dominant != null && raw.dominant !== "" && raw.dominant !== "none") {
      if (raw.dominant !== "14" && raw.dominant !== "12") {
        throw new ParameterError(`${id}: segnale dominante '${raw.dominant}' non valido (ammessi '14' e '12')`);
      }
      if (isReturn(comp.actuation_14) || isReturn(comp.actuation_12)) {
        throw new ParameterError(`${id}: il segnale dominante serve solo se entrambi i lati hanno un comando (nessun ritorno)`);
      }
      comp.dominant = raw.dominant;
    }
  } else if (def.type === "custom_symbol") {
    comp.symbol = parseCustomSymbol(id, raw.symbol);
  } else if (def.type === "roller_flow_control") {
    // il rullo è sul lato 14
    const raw_cam = raw.cam_14;
    if (raw_cam != null && raw_cam !== "") {
      comp.cam_14 = camOf(id, raw_cam, raw.cam_14_hold);
    }
    if (raw.cam_12) throw new ParameterError(`${id}: il rullo dello strozzatore è sul lato 14 (cam_14)`);
  }

  // file delle versioni precedenti: si leggono come prima, senza toccare l'originale
  const params = { ...(raw.params ?? {}) };
  upgradeComponent({ ...raw, params });
  const unknown = Object.keys(params).filter((k) => !def.params.some((s) => s.name === k)).sort();
  if (unknown.length) throw new ParameterError(`${id}: parametri sconosciuti [${unknown.map((u) => `'${u}'`).join(", ")}]`);
  for (const spec of def.params) {
    const value = params[spec.name];
    if (value == null || value === "") {
      if (spec.required) throw new ParameterError(`${id}: parametro obbligatorio '${spec.name}' mancante`);
      continue;
    }
    let qty: Quantity;
    try {
      qty = Quantity.coerce(value);
    } catch (e) {
      if (e instanceof UnitError) throw new ParameterError(`${id}.${spec.name}: ${e.message}`);
      throw e;
    }
    const dimension = paramDimension(spec, raw);
    if (qty.dimension !== dimension) {
      throw new ParameterError(`${id}.${spec.name}: atteso ${dimension}, ricevuto ${qty.dimension} (${qty})`);
    }
    // i parametri di simulazione come il carico possono valere zero
    const allowZero = (spec.group === "sim" && spec.dimension === "force") || spec.percent === true || spec.zero === true;
    if (spec.signed) {
      if (!Number.isFinite(qty.si)) throw new ParameterError(`${id}.${spec.name}: valore non valido (${qty})`);
    } else if (allowZero ? qty.si < 0 : qty.si <= 0) {
      throw new ParameterError(`${id}.${spec.name}: deve essere ${allowZero ? "positivo o nullo" : "positivo"} (${qty})`);
    }
    if (spec.percent && qty.si > 1 + 1e-9) {
      throw new ParameterError(`${id}.${spec.name}: va da ${spec.share ? "0 % a 100 %" : "0 % (chiuso) a 100 % (tutto aperto)"} (${qty})`);
    }
    if (spec.below !== undefined && qty.si >= spec.below) {
      throw new ParameterError(`${id}.${spec.name}: deve essere minore di ${spec.below} (${qty})`);
    }
    comp.params[spec.name] = qty;
  }
  if (isCylinder(def.type) && comp.params.rod && comp.params.rod.si >= comp.params.bore!.si) {
    throw new ParameterError(`${id}: lo stelo (${comp.params.rod}) deve essere minore dell'alesaggio (${comp.params.bore})`);
  }
  if (raw.stroke_adjust === "yes" && comp.params.stroke_reduction && comp.params.stroke_reduction.si >= comp.params.stroke!.si) {
    throw new ParameterError(`${id}: la riduzione (${comp.params.stroke_reduction}) deve essere minore della corsa (${comp.params.stroke})`);
  }
  if (raw.load_profile != null && raw.load_profile !== "") {
    if (!def.params.some((s) => s.name === "load") || !comp.params.stroke) {
      throw new ParameterError(`${id}: questo componente non ha il profilo di forza`);
    }
    const side = raw.load_profile_side || "both";
    if (side !== "both" && side !== "out" && side !== "in") throw new ParameterError(`${id}: verso del profilo di forza '${side}' non valido`);
    comp.loadProfile = parseLoadProfile(String(raw.load_profile), workingStroke({ ...comp, stroke_adjust: raw.stroke_adjust === "yes" ? "yes" : "no" }), id, side);
    if (side !== "both") comp.loadProfileSide = side;
  }
  if (def.options?.some((o) => o.name === "cushioning")) {
    const cu = raw.cushioning ?? "none";
    if (!CUSHIONING_CHOICES.some(([v]) => v === cu)) throw new ParameterError(`${id}: ammortizzo '${cu}' non valido`);
    comp.cushioning = cu as Cushioning;
    const len = comp.params.cushion_length;
    if (cu !== "none" && len && len.si * (cu === "both" ? 2 : 1) > comp.params.stroke!.si) {
      throw new ParameterError(`${id}: l'ammortizzo (${len}) è troppo lungo per la corsa (${comp.params.stroke})`);
    }
  } else if (raw.cushioning && raw.cushioning !== "none") {
    throw new ParameterError(`${id}: questo componente non ha l'ammortizzo`);
  }
  if (comp.params.flow_drop && comp.params.flow_drop.si >= QN_UPSTREAM) {
    throw new ParameterError(`${id}.flow_drop: la caduta della prova deve essere minore dei 6 bar a monte (${comp.params.flow_drop})`);
  }
  buildElectric(def, raw, comp);
  // con la valvola d'ingresso il gruppo FRL è uno solo: scarico della condensa manuale, riduttore con scarico
  // (quello composto nel configuratore ha le sue scelte, sempre con il riduttore con scarico del disegno)
  if (comp.frl_parts && comp.frl_parts !== "standard") Object.assign(comp, { frl_style: "detailed", frl_relief: "yes" });
  else if (comp.frl_inlet === "yes") Object.assign(comp, { frl_style: "detailed", filter_drain: "manual", frl_relief: "yes" });
  // il filtro riduttore con lo scarico automatico è quello del disegno: riduttore con scarico, senza manometro
  if (def.type === "filter_regulator" && comp.filter_drain === "auto") Object.assign(comp, { relief: "yes", gauge_fitted: "no" });
  if (def.type === "converter") {
    if (converterSetting(comp, "scale_max") <= converterSetting(comp, "scale_min")) {
      throw new ParameterError(`${id}.scale_max: il fondo scala deve essere maggiore dell'inizio scala`);
    }
    if (raw.cylinder) comp.cylinder = String(raw.cylinder).trim();
  }
  comp.ports = def.ports(comp);
  if (def.type !== "custom_symbol" && raw.symbol != null) {
    // «si comporta come»: un componente del catalogo disegnato con un simbolo dell'editor dei simboli.
    // Il disegno deve avere esattamente le porte del componente (stessi numeri): la simulazione è quella del tipo.
    if (def.domain === "electric") throw new ParameterError(`${id}: i simboli personalizzati sono solo per i componenti pneumatici`);
    const sym = parseCustomSymbol(id, raw.symbol);
    const drawn = sym.ports.map((p) => p.name).sort(), need = comp.ports.map((p) => p.name).sort();
    if (drawn.join() !== need.join()) {
      throw new ParameterError(`${id}: il simbolo «${sym.name}» ha le porte ${drawn.join(", ") || "(nessuna)"}, ` +
        `ma ${def.label.toLowerCase()} con queste opzioni ha le porte ${need.join(", ")}: cambia le opzioni o il disegno`);
    }
    comp.symbol = sym;
  }
  return comp;
}

/** Verso in cui agisce il profilo di forza. */
export type ProfileSide = "both" | "out" | "in";

/**
 * Profilo di forza lungo la corsa: coppie «posizione: forza» separate da «;», con la posizione dal fondello
 * (0 = stelo dentro). Tra due punti la forza varia in linea retta, prima del primo e dopo l'ultimo resta costante.
 * Una forza positiva si oppone all'uscita dello stelo, come il carico. Con un verso solo (`side`) è una resistenza
 * che si oppone al movimento in quel verso: non può essere negativa.
 */
export function parseLoadProfile(text: string, stroke: number, id = "", side: ProfileSide = "both"): [number, number][] {
  const pre = id ? `${id}: ` : "";
  const out: [number, number][] = [];
  for (const part of text.split(";").map((s) => s.trim()).filter(Boolean)) {
    const m = /^(.+?)\s*[:=]\s*(.+)$/.exec(part);
    if (!m) throw new ParameterError(`${pre}punto del profilo '${part}' non valido (atteso per esempio '50 mm: 200 N')`);
    let x: Quantity, f: Quantity;
    try {
      x = Quantity.coerce(/^[-+]?[\d.,]+$/.test(m[1]!) ? `${m[1]} mm` : m[1]!);
      f = Quantity.coerce(/^[-+]?[\d.,]+$/.test(m[2]!) ? `${m[2]} N` : m[2]!);
    } catch (e) {
      throw new ParameterError(`${pre}profilo di forza: ${(e as Error).message}`);
    }
    if (x.dimension !== "length" || f.dimension !== "force") {
      throw new ParameterError(`${pre}profilo di forza: ogni punto è una posizione e una forza ('50 mm: 200 N')`);
    }
    if (x.si < 0 || x.si > stroke + 1e-9) throw new ParameterError(`${pre}profilo di forza: la posizione ${x} è fuori dalla corsa`);
    if (side !== "both" && f.si < 0) {
      throw new ParameterError(`${pre}profilo di forza: con un verso solo la forza è una resistenza e non può essere negativa (${f})`);
    }
    out.push([x.si, f.si]);
  }
  if (!out.length) throw new ParameterError(`${pre}profilo di forza vuoto`);
  out.sort((a, b) => a[0] - b[0]);
  return out;
}

/** Forza del profilo alla posizione `x` [m]: interpolata tra i punti, costante oltre gli estremi. */
export function profileForce(profile: [number, number][], x: number): number {
  if (x <= profile[0]![0]) return profile[0]![1];
  for (let i = 1; i < profile.length; i++) {
    const [x1, f1] = profile[i]!;
    if (x <= x1) {
      const [x0, f0] = profile[i - 1]!;
      return x1 === x0 ? f1 : f0 + ((f1 - f0) * (x - x0)) / (x1 - x0);
    }
  }
  return profile[profile.length - 1]![1];
}

const CHOICE_OPTIONS = ["contact", "operation", "timer_mode", "switch_actuation", "sensor_kind", "lamp_color",
  "override", "magnet", "gripper_kind", "coupling", "coupling_state", "check_spring", "rotary_kind", "motor_kind",
  "filter_kind", "frl_style", "filter_drain", "frl_relief", "lub_drain", "switch_kind", "indicator_kind", "blowoff",
  "gauge_fitted", "single_kind", "spring_return", "rodless_kind", "look", "cushion_fixed", "stroke_adjust", "grip",
  "relief", "frl_inlet", "frl_parts", "exchange_kind", "port_size", "dryer_kind", "lub_oil",
  "converter_input", "converter_output", "electronics", "switch_logic", "analog_signal", "resolution", "output_type", "bus",
  "meter_kind", "display_unit"] as const;
/** Il reed legge il magnete del pistone: passato il magnete il segnale finisce, quindi non si può mantenere. */
export const canHold = (c: Pick<ComponentData, "type" | "sensor_kind">): boolean =>
  c.type !== "proximity_sensor" || (c.sensor_kind ?? "reed") !== "reed";

/** Riferimento del finecorsa letto dal file (vedi {@link parseCam}); a fine corsa `hold` non ha effetto. */
function camOf(id: string, raw: unknown, hold?: unknown): Cam {
  const cam = parseCam(String(raw));
  if (!cam) {
    throw new ParameterError(`${id}: finecorsa '${raw}' non valido (atteso per esempio 'C1+', 'C1-' o 'C1@80 mm')`);
  }
  if (hold != null && hold !== "") {
    const h = parseHold(String(hold));
    if (!h) throw new ParameterError(`${id}: commutazione mantenuta '${hold}' non valida (atteso per esempio '+', '-' o '+ 2 mm')`);
    if (cam.at !== undefined) cam.hold = h;
  }
  return cam;
}

/** Opzioni e riferimenti per sigla dei componenti elettrici (la loro esistenza la controlla la validazione). */
function buildElectric(def: TypeDef, raw: ComponentData, comp: Component): void {
  const id = comp.id;
  for (const name of CHOICE_OPTIONS) {
    const spec = def.options?.find((o) => o.name === name);
    const value = raw[name];
    if (!spec) {
      if (value != null && value !== "") throw new ParameterError(`${id}: questo componente non ha l'opzione '${name}'`);
      continue;
    }
    const v = value == null || value === "" ? spec.default : String(value);
    if (!spec.choices.some(([c]) => c === v)) {
      throw new ParameterError(`${id}: ${spec.label.toLowerCase()} '${v}' non valido; ammessi [${spec.choices.map(([c]) => `'${c}'`).join(", ")}]`);
    }
    (comp as unknown as Record<string, string>)[name] = v;
  }
  const refs = { drives: ["valve_solenoid"], relay: ["relay_contact"], cam: ["limit_switch", "proximity_sensor"] };
  for (const [field, types] of Object.entries(refs) as [keyof typeof refs, string[]][]) {
    const value = raw[field];
    if (value == null || value === "") continue;
    if (!types.includes(def.type)) throw new ParameterError(`${id}: questo componente non ha il riferimento '${field}'`);
    const text = String(value).trim();
    if (field === "drives") {
      const m = /^(.+)\.(14|12)$/.exec(text);
      if (!m) throw new ParameterError(`${id}: solenoide '${text}' non valido (atteso valvola e lato, per esempio 'V1.14')`);
      comp.drives = { valve: m[1]!, side: m[2] as "14" | "12" };
    } else if (field === "cam") {
      comp.cam = camOf(id, text, canHold(raw) ? raw.cam_hold : undefined);
    } else {
      if (!/^[A-Za-z0-9_-]+$/.test(text)) throw new ParameterError(`${id}: sigla del relè '${text}' non valida`);
      comp.relay = text;
    }
  }
}

/** Il componente è elettrico (fa parte del circuito di comando). */
export const isElectricType = (type: string): boolean => TYPES.get(type)?.domain === "electric";

/**
 * Corsa di lavoro [m]: quella nominale, meno la riduzione se è regolabile. La regolazione è sul fondello: il
 * pistone si ferma prima in rientro, e le quote lungo la corsa partono da lì (0 = stelo rientrato).
 */
export function workingStroke(c: Pick<Component, "params" | "stroke_adjust">): number {
  return c.params.stroke!.si - strokeReduction(c);
}
/** Riduzione della corsa dal fondello [m], 0 se la corsa non è regolabile. */
export const strokeReduction = (c: Pick<Component, "params" | "stroke_adjust">): number =>
  c.stroke_adjust === "yes" ? c.params.stroke_reduction?.si ?? 0 : 0;

/** Lunghezza dell'ammortizzo [m]: quella indicata o una stima dall'alesaggio (circa 0,6 × alesaggio, 10–40 mm). */
export function cushionLength(c: Component): number {
  const given = c.params.cushion_length?.si;
  const len = given ?? Math.min(0.04, Math.max(0.01, 0.6 * c.params.bore!.si));
  return Math.min(len, c.params.stroke!.si / (c.cushioning === "both" ? 2 : 1));
}

/** Parametro con il default di simulazione, se manca. */
export function simParam(c: Component, name: string): Quantity {
  const given = c.params[name];
  if (given) return given;
  const spec = TYPES.get(c.type)!.params.find((s) => s.name === name);
  if (!spec?.simDefault) throw new Error(`${c.type}: nessun default per ${name}`);
  return Quantity.parse(spec.simDefault);
}

/** Pressioni di prova della portata nominale Qn (ISO 6358, cataloghi): 6 bar a monte, 5 bar a valle. */
const QN_UPSTREAM = 6e5, QN_DOWNSTREAM = 5e5;
const P_ATM_ABS = 101325;

/** Portata di prova per conduttanza unitaria: 6 bar a monte, `drop` [Pa] di caduta, rapporto critico `b`. */
function testFlow(b: number, drop: number): number {
  const p1 = QN_UPSTREAM + P_ATM_ABS;
  const x = Math.max(0, ((p1 - drop) / p1 - b) / (1 - b));
  return p1 * Math.sqrt(Math.max(1e-9, 1 - x * x));
}
/**
 * Conduttanza C [m³/(s·Pa)] che dà la portata nominale `qn` [Nm³/s] con 6 bar a monte e la caduta `drop` [Pa] della
 * prova (1 bar, cioè 5 bar a valle, se il catalogo non dice altro) e rapporto critico `b`.
 */
export const conductanceFromFlow = (qn: number, b: number, drop = QN_UPSTREAM - QN_DOWNSTREAM): number => qn / testFlow(b, drop);

/**
 * Sfogo dell'aria di rigenerazione di un essiccatore [m³/(s·Pa)], 0 se non c'è: a 6 bar lascia uscire in atmosfera
 * (flusso sonico) la parte `purge` della portata nominale; senza Qn, della portata che la conduttanza darebbe nella prova.
 */
export function purgeConductance(c: Component): number {
  const share = simParam(c, "purge").si;
  if (!share) return 0;
  const qn = c.params.flow?.si ?? conductanceOf(c) * testFlow(simParam(c, "critical_ratio").si, simParam(c, "flow_drop").si);
  return (share * qn) / (QN_UPSTREAM + P_ATM_ABS);
}

/**
 * Conduttanza C del passaggio principale [m³/(s·Pa)]: quella scritta, altrimenti quella ricavata dalla
 * portata nominale Qn, altrimenti il valore predefinito. Negli strozzatori è moltiplicata per l'apertura
 * (`withOpening` falso: la conduttanza a tutta apertura).
 */
export function conductanceOf(c: Component, withOpening = true): number {
  const spec = TYPES.get(c.type)!.params;
  const b = simParam(c, "critical_ratio").si;
  const flow = spec.some((s) => s.name === "flow") && c.type !== "pressure_source" ? c.params.flow : undefined;
  const drop = spec.some((s) => s.name === "flow_drop") ? simParam(c, "flow_drop").si : undefined;
  let C = c.params.conductance?.si ?? (flow ? conductanceFromFlow(flow.si, b, drop) : simParam(c, "conductance").si);
  // la cartuccia sporca lascia passare meno aria: C × (1 − intasamento)
  if (spec.some((s) => s.name === "clogging")) C *= 1 - simParam(c, "clogging").si;
  if (withOpening && spec.some((s) => s.name === "opening")) C *= simParam(c, "opening").si;
  return C;
}

/**
 * Silenziatore o scarico con la sua resistenza (portata nominale, diametro o conduttanza): in simulazione è un
 * passaggio verso l'atmosfera e non uno scarico libero, quindi può stare anche su una linea in pressione.
 */
export const hasVentResistance = (c: Component): boolean =>
  (c.type === "silencer" && !!(c.params.flow || c.params.conductance)) ||
  (c.type === "exhaust" && !!(c.params.diameter || c.params.conductance));

export const internalPaths = (c: Component): InternalPath[] => TYPES.get(c.type)?.paths?.(c) ?? [];
export const sourcePressures = (c: Component): Record<string, Quantity> => TYPES.get(c.type)?.sources?.(c) ?? {};
export const isActuator = (c: { type: string }): boolean => TYPES.get(c.type)?.actuator === true;

/** Aree e forze teoriche di un cilindro alla pressione data. */
export function cylinderInfo(c: Component, pressure: Quantity) {
  if (!isCylinder(c.type)) return null;
  if (pressure.dimension !== "pressure") throw new UnitError("serve una pressione");
  const d = c.params.bore!.si, r = c.params.rod?.si ?? 0;
  const a = (Math.PI * d * d) / 4, an = (Math.PI * (d * d - r * r)) / 4;
  // stelo passante: anche in uscita l'aria spinge sull'area meno lo stelo (il secondo, se diverso)
  const r2 = c.type === "double_rod_cylinder" ? c.params.rod2?.si ?? r : 0;
  const out = a - (Math.PI * r2 * r2) / 4;
  return {
    pistonArea: `${(a / 1e-4).toFixed(2)} cm2`,
    annularArea: `${(an / 1e-4).toFixed(2)} cm2`,
    forceExtend: `${(pressure.si * out).toFixed(0)} N`,
    forceRetract: `${(pressure.si * an).toFixed(0)} N`,
    atPressure: String(pressure),
  };
}
