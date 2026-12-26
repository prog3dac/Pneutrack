/**
 * Grafica dei componenti pneumatici che non sono valvole né attuatori (trattamento dell'aria, non ritorno, regolazione, misura, innesti)
 * presa dal file dell'editor dei simboli `TRATTAMENTO ARIA` (src/assets/simboli/TRATTAMENTO_ARIA.json).
 *
 * Il file è un foglio di simboli disegnati in M. Per ogni variante la tabella dice in quale riquadro del foglio
 * sta il disegno, il punto che diventa il centro del componente e dove sono gli attacchi. I tratti si usano come
 * sono, solo traslati; dove un tratto finisce tra due nodi della griglia si aggiunge il prolungamento fino al nodo.
 */
import raw from "../assets/simboli/TRATTAMENTO_ARIA.json";
import { CONFIGURABLE_AIR } from "../model/airConfig";
import { hasLubricator, optionApplies, type ComponentData, type OptionName } from "../model/components";
import { parseSymbol } from "../symbol-editor/library";
import { bbox, mapItem, type Item } from "../symbol-editor/model";
import { cloggingIndicator, couplingHalf, proportionalSolenoid, sideGauge, electronicAdjust } from "./isoArt";

type Rect4 = [number, number, number, number];
type XY = [number, number];
interface Drawing {
  /** riquadro del foglio [x0, y0, x1, y1] che contiene per intero i tratti del simbolo */
  area: Rect4;
  /** punto del foglio che diventa il centro del componente */
  at: XY;
  /** attacchi, dal centro: x, y e lato di uscita */
  ports: Record<string, [number, number, "l" | "r" | "u" | "d"]>;
  /** tratti aggiunti al disegno del file, dal centro */
  extra?: Item[];
}

const line = (x0: number, y0: number, x1: number, y1: number): Item =>
  ({ t: "line", id: 0, pts: [[x0, y0], [x1, y1]], dash: false }) as Item;
const frame = (x: number, y: number, w: number, h: number, dash: false | string = false): Item =>
  ({ t: "rect", id: 0, x, y, w, h, rx: 0, fill: "none", dash }) as Item;

/** Elementi di trattamento: rombo sulla linea, con i tratti del file che finiscono a 4,75M dal centro. */
const treatment = (y: number, y0: number, y1: number): Drawing => ({
  area: [-164.75, y0, -155.25, y1], at: [-160, y], ports: { 1: [-5, 0, "l"], 2: [5, 0, "r"] },
  extra: [line(-5, 0, -4.75, 0), line(4.75, 0, 5, 0)],
});
const indicator = (y0: number): Drawing =>
  ({ area: [-113, y0, -108, y0 + 3], at: [-110.5, y0 + 2], ports: { 1: [0, 1, "d"] } });
const coupling = (x: number): Drawing =>
  ({ area: [x - 0.75, 45, x + 0.75, 54], at: [x, 49], ports: { 1: [0, -4, "u"], 2: [0, 5, "d"] } });

const DRAWINGS = {
  air_reservoir: { area: [-156, -58, -144, -54], at: [-150, -56], ports: { 1: [-6, 0, "l"], 2: [6, 0, "r"] } },
  "air_filter manual": treatment(-30, -32.828, -25.25),
  "air_filter auto": treatment(-21, -23.828, -16.25),
  "air_filter none": treatment(-37, -39.828, -34.172),
  "air_filter oil": treatment(-12, -14.828, -7.25),
  "air_filter absorbing": treatment(-3, -5.828, 1.75),
  "air_filter coalescing": treatment(15, 12.172, 19.75),
  "air_filter coalescing_auto": treatment(24, 21.172, 28.75),
  "air_filter separator": treatment(6, 3.172, 10.75),
  "air_filter centrifugal": treatment(47, 44.172, 49.828),
  "heat_exchanger cool": treatment(33, 30.172, 35.828),
  "heat_exchanger heat": treatment(40, 37.172, 42.828),
  air_dryer: treatment(54, 51.172, 56.828),
  "lubricator no": treatment(70, 67.172, 72.828),
  "lubricator yes": treatment(61, 58.172, 65.75),
  pressure_gauge: { area: [-112, -8, -108, -2], at: [-110, -4], ports: { 1: [0, 2, "d"] } },
  differential_gauge: { area: [-112, -0.75, -108, 5], at: [-110, 3], ports: { 1: [-1, 2, "d"], 2: [1, 2, "d"] } },
  thermometer: { area: [-112, 6, -108, 12], at: [-110, 10], ports: { 1: [0, 2, "d"] } },
  flow_meter: { area: [-112, -18, -108, -10], at: [-110, -14], ports: { 1: [0, 4, "d"], 2: [0, -4, "u"] } },
  "flow_meter indicator": { area: [-112, -26, -108, -20], at: [-110, -24], ports: { 1: [0, 4, "d"] } },
  "pressure_indicator optical": indicator(-31),
  "pressure_indicator digital": indicator(-41),
  "pressure_indicator acoustic": indicator(-36),
  "pressure_switch mechanical": { area: [-114, 12.5, -106.5, 17], at: [-110, 15], ports: { 1: [-4, 0, "l"] } },
  "check_valve no": { area: [-79, -47.25, -77, -42], at: [-78, -45], ports: { 1: [0, 3, "d"], 2: [0, -3, "u"] },
    extra: [line(0, -3, 0, -2.25)] },
  "check_valve yes": { area: [-79, -40, -77, -32], at: [-78, -36], ports: { 1: [0, 4, "d"], 2: [0, -4, "u"] } },
  pilot_check_valve: { area: [-80, -30.25, -75, -20.25], at: [-78, -25.25],
    ports: { 1: [0, 5, "d"], 2: [0, -5, "u"], 21: [2, 5, "d"] } },
  double_pilot_check: { area: [-82, -18.25, -74, -8.25], at: [-78, -13.25],
    ports: { 1: [-2, 5, "d"], 2: [-2, -5, "u"], 3: [2, 5, "d"], 4: [2, -5, "u"] } },
  flow_control_valve: { area: [-79.4, 7.75, -75.9, 13.75], at: [-78, 10.75], ports: { 1: [0, 3, "d"], 2: [0, -3, "u"] } },
  // il verso libero del disegno va dal basso in alto, quello del componente da 2 a 1: la porta 1 è in alto
  one_way_flow_control: { area: [-80, -6.25, -72, 5.75], at: [-78, -0.25], ports: { 1: [0, -6, "u"], 2: [0, 6, "d"] } },
  and_valve: { area: [-84, 15.75, -72, 21.75], at: [-78, 19.75], ports: { 1: [-6, 0, "l"], 3: [6, 0, "r"], 2: [0, -4, "u"] } },
  shuttle_valve: { area: [-84, 23.75, -72, 29.75], at: [-78, 27.75], ports: { 1: [-6, 0, "l"], 3: [6, 0, "r"], 2: [0, -4, "u"] } },
  // con il silenziatore: lo scarico va in atmosfera e non ha un attacco
  quick_exhaust_valve: { area: [-84, 31.75, -67.1, 37.75], at: [-78, 35.75], ports: { 1: [-6, 0, "l"], 2: [0, -4, "u"] } },
  silencer: { area: [-82, 41, -75.1, 43], at: [-80, 42], ports: { 1: [-2, 0, "l"] } },
  "quick_coupling check_one": coupling(-74),
  "quick_coupling check_both": coupling(-82),
  "quick_coupling plain": coupling(-78),
  relieving_regulator: { area: [-33, -31, -24.5, -23], at: [-29, -27],
    ports: { 1: [-1, 4, "d"], 2: [-1, -4, "u"], 3: [1, 3, "d"] } },
  pressure_regulator: { area: [-33, -31, -24.5, -23], at: [-30, -27], ports: { 1: [0, 4, "d"], 2: [0, -4, "u"] } },
  piloted_regulator: { area: [-33, -41, -24, -33], at: [-30, -37],
    ports: { 1: [0, 4, "d"], 2: [0, -4, "u"], 12: [6, 4, "d"] } },
  relief_valve: { area: [-34, -11, -25.5, -3], at: [-30, -7], ports: { 1: [0, 4, "d"], 3: [0, -4, "u"] } },
  // la cornice continua non è nel foglio: un componente con due funzioni (ISO 1219-1 5.9, X12150)
  filter_regulator: { area: [-64, -79.5, -46.5, -69.25], at: [-55, -74], ports: { 1: [-9, 0, "l"], 2: [9, 0, "r"] },
    extra: [line(8.5, 0, 9, 0), frame(-8, -6, 16, 10)] },
  "filter_regulator auto": { area: [-64, -69.6, -46.5, -59.25], at: [-55, -64], ports: { 1: [-9, 0, "l"], 2: [9, 0, "r"] },
    extra: [line(8.5, 0, 9, 0), frame(-8, -6, 16, 10)] },
  // il gruppo del foglio ha la valvola 3/2 d'ingresso; quello senza è la parte a valle, con la cornice accorciata
  "frl_unit inlet": { area: [-100, -76, -69, -61], at: [-84, -67], ports: { 1: [-16, 0, "l"], 2: [15, 0, "r"] } },
  frl_unit: { area: [-94, -75.9, -69, -61.1], at: [-81, -67], ports: { 1: [-13, 0, "l"], 2: [12, 0, "r"] },
    extra: [frame(-13, -9, 25, 15, "2.4 0.3 0.1 0.3")] },
} satisfies Record<string, Drawing>;
type SheetDrawing = keyof typeof DRAWINGS;

/**
 * Disegni composti nel configuratore: tratti del foglio, indicati con il loro id, di più disegni accostati. Ogni pezzo
 * si trasla dal suo punto `at` all'origine comune, come i disegni interi; si aggiungono solo prolungamenti e cornici.
 */
interface Piece { at: XY; ids: number[]; /** girato di 90°: quello che nel foglio va verso destra va verso il basso */ down?: boolean; /** frecce doppie del foglio con la sola punta di andata */ oneWay?: boolean }
const RHOMB: Piece = { at: [-160, 6], ids: [1308, 1309, 1310] };
const AUTO_DRAIN: Piece = { at: [-160, -21], ids: [1333, 1338, 1339] };
/** Pezzi dei gruppi: origine sul lato sinistro del filtro, sull'asse. */
const GROUP = {
  inlet: { at: [-94, -67], ids: [614, 623, 624, 625, 628, 1713, 1714, 1718, 1719, 1720, 1722, 1723, 1724, 1725, 1726, 1730, 1731] },
  stub: { at: [-94, -67], ids: [1721] },
  manual: { at: [-94, -67], ids: [1689, 1690, 1692, 1693, 1694] },
  // dal filtro riduttore con scarico automatico: il rombo è alla stessa distanza dal lato sinistro
  auto: { at: [-64, -64], ids: [1682, 1683, 1685, 1686, 1687, 1688] },
  regulator: { at: [-94, -67], ids: [1695, 1696, 1697, 1698, 1699, 1700, 1701] },
  // senza scarico della sovrapressione: manca lo sfogo sul corpo (tratto 1698) e l'aria non torna indietro
  closed: { at: [-94, -67], ids: [1695, 1696, 1697, 1699, 1700, 1701], oneWay: true },
  gauge: { at: [-94, -67], ids: [1709, 1710, 1711, 1712] },
  lubricator: { at: [-94, -67], ids: [1705, 1706, 1707, 1708] },
  outlet: { at: [-94, -67], ids: [1707] },
} satisfies Record<string, Piece>;
interface Composed { pieces: Piece[]; ports: Drawing["ports"]; extra: Item[]; shift: number }

function group(auto: boolean, inlet: boolean, gauge: boolean, lub: boolean, relief = true): Composed {
  const pieces: Piece[] = [GROUP.stub, auto ? GROUP.auto : GROUP.manual, relief ? GROUP.regulator : GROUP.closed, lub ? GROUP.lubricator : GROUP.outlet];
  if (inlet) pieces.push(GROUP.inlet);
  if (gauge) pieces.push(GROUP.gauge);
  // con il lubrificatore gli attacchi sono quelli dei gruppi interi; senza, il centro è a metà
  const x0 = inlet ? -6 : 0, x1 = lub ? 25 : 20, shift = lub ? (inlet ? 10 : 13) : (inlet ? 7 : 10);
  // filtro riduttore con manometro: un corpo solo, cornice continua (ISO 1219-1 5.9); più apparecchi: tratto e punto (5.10)
  const extra = [frame(x0, -9, x1 - x0, 15, inlet || lub ? "2.4 0.3 0.1 0.3" : false)];
  if (!lub) extra.push(line(17.5, 0, 20, 0));
  return { pieces, shift, extra: extra.map((i) => mapItem(i, (x, y) => [x - shift, y])),
    ports: { 1: [x0 - shift, 0, "l"], 2: [x1 - shift, 0, "r"] } };
}
/** Silenziatore, triangolo dello scarico e strozzatore del foglio, girati con l'uscita verso il basso. */
const SILENCER = [485, 486, 487, 488, 491], TRIANGLE = [491], THROTTLE = [1362, 1363, 1366, 1367];
const COMPOSED: Record<string, Composed> = {
  "silencer down": { pieces: [{ at: [-80, 42], ids: [...SILENCER, 489], down: true }], shift: 0, ports: { 1: [0, -2, "u"] }, extra: [] },
  exhaust: { pieces: [{ at: [-75.966, 42], ids: TRIANGLE, down: true }], shift: 0, ports: { 1: [0, -1, "u"] }, extra: [line(0, -1, 0, 0)] },
  throttle_exhaust: { pieces: [{ at: [-78, 10.75], ids: THROTTLE }, { at: [-78.966, 42], ids: TRIANGLE, down: true }], shift: 0,
    ports: { 1: [0, -4, "u"] }, extra: [line(0, -4, 0, -3)] },
  // un solo apparecchio con due funzioni: cornice a tratto e punto (ISO 1219-1 5.10)
  throttle_silencer: { pieces: [{ at: [-78, 12.75], ids: THROTTLE }, { at: [-81, 42], ids: SILENCER, down: true }], shift: 0,
    ports: { 1: [0, -6, "u"] }, extra: [line(0, -6, 0, -5), frame(-3, -4, 6, 11, "2.4 0.3 0.1 0.3")] },
  "air_filter separator_auto": { pieces: [RHOMB, AUTO_DRAIN], shift: 0,
    ports: { 1: [-5, 0, "l"], 2: [5, 0, "r"] }, extra: [line(-5, 0, -4.75, 0), line(4.75, 0, 5, 0)] },
};
const groupKey = (auto: boolean, inlet: boolean, parts: string) => `gruppo ${auto ? "auto" : "manual"} ${parts}${inlet ? " inlet" : ""}`;
for (const auto of [false, true]) for (const inlet of [false, true]) for (const parts of ["full", "gauge", "lub", "base"]) {
  COMPOSED[groupKey(auto, inlet, parts)] = group(auto, inlet, parts === "full" || parts === "gauge", parts === "full" || parts === "lub");
}
for (const auto of [false, true]) for (const parts of ["full", "gauge"]) {
  COMPOSED[`${groupKey(auto, false, parts)} chiuso`] = group(auto, false, true, parts === "full", false);
}
/** Riduttori e filtri riduttori senza scarico della sovrapressione (manca lo sfogo) o con il manometro. */
const REGULATOR = [439, 442, 449, 450, 441, 448], VENT = 445, OUTLET = 446;
const FILTER_REG = [1650, 1651, 1652, 1653, 1654, 1655, 1656, 1657, 1658, 1660, 1661, 1662, 1663];
const FILTER_REG_FRAME: Item[] = [line(8.5, 0, 9, 0), frame(-8, -6, 16, 10)];
COMPOSED["pressure_regulator chiuso"] = { pieces: [{ at: [-30, -27], ids: [...REGULATOR, OUTLET], oneWay: true }], shift: 0,
  ports: { 1: [0, 4, "d"], 2: [0, -4, "u"] }, extra: [] };
for (const relief of [true, false]) {
  COMPOSED[`pressure_regulator gauge${relief ? "" : " chiuso"}`] = {
    pieces: [relief ? { at: [-30, -27], ids: [...REGULATOR, VENT] } : { at: [-30, -27], ids: REGULATOR, oneWay: true }], shift: 0,
    ports: { 1: [0, 4, "d"], 2: [0, -7, "u"] }, extra: [line(0, -7, 0, -2), ...sideGauge(0, -5)] };
}
COMPOSED["filter_regulator chiuso"] = { pieces: [{ at: [-55, -74], ids: FILTER_REG, oneWay: true }], shift: 0,
  ports: { 1: [-9, 0, "l"], 2: [9, 0, "r"] }, extra: FILTER_REG_FRAME };
COMPOSED["proportional_regulator"] = { pieces: [{ at: [-29, -27], ids: [439, 442, 446, 448, 449, 450, 445] }], shift: 0,
  ports: { 1: [-1, 4, "d"], 2: [-1, -4, "u"], 3: [1, 3, "d"] }, extra: proportionalSolenoid(4.5, 1) };
/** Scarico rapido con la porta 3 al posto del silenziatore incorporato. */
COMPOSED["quick_exhaust_valve 3"] = { pieces: [{ at: [-78, 35.75], ids: [1606, 1607, 1608, 1609, 1610, 1611, 1612, 1614, 1615, 1616, 1617, 1618, 1623, 1624, 1625, 1626] }],
  shift: 0, ports: { 1: [-6, 0, "l"], 2: [0, -4, "u"], 3: [6, 0, "r"] }, extra: [] };
/** Filtri che il foglio non ha: con l'indicatore di intasamento (X12070) e prefiltro con filtro fine. */
const MANUAL_FILTER = (at: XY): Piece => ({ at, ids: [1323, 1324, 1325, 1326, 1327, 1328, 2092] });
COMPOSED["air_filter indicator"] = { pieces: [MANUAL_FILTER([-160, -30])], shift: 0, ports: { 1: [-5, 0, "l"], 2: [5, 0, "r"] },
  extra: [line(-5, 0, -4.75, 0), line(4.75, 0, 5, 0), ...cloggingIndicator()] };
COMPOSED["air_filter double"] = { pieces: [MANUAL_FILTER([-156.5, -30]), MANUAL_FILTER([-163.5, -30])], shift: 0, ports: { 1: [-9, 0, "l"], 2: [9, 0, "r"] },
  extra: [line(-9, 0, -8, 0), line(8, 0, 9, 0), frame(-8, -4, 16, 10, "2.4 0.3 0.1 0.3")] };
for (const kind of ["plain", "check_one", "check_both"]) COMPOSED[`innesto ${kind}`] = { pieces: [], shift: 0, ports: { 1: [0, 5, "d"], 2: [0, -5, "u"] },
  extra: [line(-0.5, 0, 0.5, 0), ...couplingHalf(1, kind !== "plain"), ...couplingHalf(-1, kind === "check_both")] };
/**
 * Convertitori: la casella dell'ingresso con la sua lettera e, sulla stessa casella, il segno dell'uscita. L'elettronica
 * integrata è la casella accanto. Le linee dell'attacco sono quelle del misuratore di portata.
 */
const INPUT_IDS: Record<string, number[]> = { F: [1966, 1967, 1982], G: [1968, 1969, 1983], L: [1972, 1973, 1984],
  P: [1974, 1975, 1986], T: [1976, 1977, 1988], S: [1978, 1979, 1987], W: [1980, 1981, 1989] };
const INPUT_Y: Record<string, number> = { F: -41, G: -37, L: -33, P: -29, T: -25, S: -21, W: -17 };
const OUTPUTS: Record<string, Piece> = {
  switch: { at: [47.5, -41], ids: [1951, 1952] }, analog: { at: [47.5, -37], ids: [1953] },
  digital: { at: [47.5, -33], ids: [1954, 1955, 1956, 1957] },
};
const ELECTRONICS: Piece = { at: [44.5, -17], ids: [1958, 1959, 1960, 1961, 1962, 1963, 2011] };
const converterKey = (input: string, output: string, electronics: boolean) => `convertitore ${input} ${output}${electronics ? " elettronica" : ""}`;
for (const input of Object.keys(INPUT_IDS)) for (const output of Object.keys(OUTPUTS)) for (const electronics of [false, true]) {
  const pieces: Piece[] = [{ at: [31.5, INPUT_Y[input]!], ids: INPUT_IDS[input]! }, OUTPUTS[output]!];
  if (electronics) pieces.push(ELECTRONICS);
  if (input === "F") pieces.push({ at: [-110, -14], ids: [1291] }, { at: [-110, -13], ids: [1288] });
  COMPOSED[converterKey(input, output, electronics)] = { pieces, shift: 0, extra: [],
    ports: input === "F" ? { 1: [0, 3, "d"], 2: [0, -4, "u"] } : input === "P" || input === "T" ? { 1: [0, 1, "d"] } : {} };
}
// pressostato elettronico regolabile (X11760): il convertitore con uscita a scambio e la freccia di regolazione
{
  const base = COMPOSED[converterKey("P", "switch", false)]!;
  COMPOSED["pressure_switch electronic"] = { ...base, extra: electronicAdjust() };
}
/** Nome di un disegno: una voce del foglio o una composizione. */
export type AirDrawing = SheetDrawing | (string & {});
export const AIR_DRAWINGS = Object.keys(DRAWINGS) as SheetDrawing[];
export const COMPOSED_DRAWINGS = Object.keys(COMPOSED);

/**
 * Disegni che negli schemi salvati prima della 0.70 (senza `look: "file"`) si girano, così gli attacchi restano sullo
 * stesso lato: un quarto di giro o mezzo giro. Il silenziatore ha già il suo disegno verticale.
 */
type Turn = (x: number, y: number) => XY;
const CW: Turn = (x, y) => [-y, x], CCW: Turn = (x, y) => [y, -x], HALF: Turn = (x, y) => [-x, -y];
const OLD_TURN: Record<string, Turn> = { air_reservoir: CW, one_way_flow_control: HALF, "pressure_switch mechanical": CCW,
  "quick_coupling plain": HALF, "quick_coupling check_one": HALF, "quick_coupling check_both": HALF };
const oldTurn = (c: ComponentData, d: AirDrawing): Turn | undefined => (c.look === "file" ? undefined : OLD_TURN[d]);

/** Disegno del foglio per il componente con le sue opzioni; null se il foglio non ha quella variante. */
export function airDrawing(c: ComponentData): AirDrawing | null {
  const known = (key: string): AirDrawing | null => (key in DRAWINGS || key in COMPOSED ? key : null);
  switch (c.type) {
    // i carboni attivi sono il filtro assorbente
    case "air_filter": return known(`air_filter ${c.filter_kind === "carbon" ? "absorbing" : c.filter_kind ?? "manual"}`);
    case "flow_meter": return known(c.meter_kind === "indicator" ? "flow_meter indicator" : "flow_meter");
    case "converter": return known(converterKey(c.converter_input ?? "P", c.converter_output ?? "analog", c.electronics === "yes"));
    case "lubricator": return known(`lubricator ${c.lub_drain ?? "no"}`);
    case "pressure_indicator": return known(`pressure_indicator ${c.indicator_kind ?? "optical"}`);
    // il vacuostato ha lo stesso simbolo (X11750)
    case "pressure_switch": return known(`pressure_switch ${c.switch_kind === "vacuum" ? "mechanical" : c.switch_kind ?? "mechanical"}`);
    // trasduttore X11770: il convertitore di pressione con uscita analogica
    case "pressure_sensor": return converterKey("P", "analog", false);
    case "check_valve": return known(`check_valve ${c.check_spring ?? "no"}`);
    case "quick_coupling": return known(`${c.coupling_state === "uncoupled" ? "quick_coupling" : "innesto"} ${c.coupling ?? "check_one"}`);
    case "quick_exhaust_valve": return c.look === "file" ? c.type : "quick_exhaust_valve 3";
    case "heat_exchanger": return known(`heat_exchanger ${c.exchange_kind ?? "cool"}`);
    case "filter_regulator":
      if (c.filter_drain === "auto") return "filter_regulator auto";
      if (c.gauge_fitted === "yes") return known(`${groupKey(false, false, "gauge")}${c.relief === "yes" ? "" : " chiuso"}`);
      return c.relief === "yes" ? c.type : "filter_regulator chiuso";
    case "pressure_regulator": {
      const key = `pressure_regulator${c.gauge_fitted === "yes" ? " gauge" : ""}${c.relief === "yes" ? "" : " chiuso"}`;
      return known(key);
    }
    case "frl_unit":
      if (c.frl_parts && c.frl_parts !== "standard") return known(groupKey(c.filter_drain === "auto", c.frl_inlet === "yes", c.frl_parts));
      if (c.frl_inlet === "yes") return "frl_unit inlet";
      if (c.frl_style === "simplified") return null;
      if (c.frl_relief !== "yes") return known(`${groupKey(c.filter_drain === "auto", false, "full")} chiuso`);
      return c.filter_drain === "auto" ? known(groupKey(true, false, "full")) : "frl_unit";
    // negli schemi fino alla 0.69 l'attacco è in alto
    case "silencer": return c.look === "file" ? "silencer" : "silencer down";
    default: return known(c.type);
  }
}

/** Il componente si disegna con i simboli del file TRATTAMENTO ARIA. */
export const usesAirArt = (c: ComponentData): boolean => airDrawing(c) !== null;

/** Opzioni che nel trattamento dell'aria sceglie il configuratore. */
const VARIANT = new Set<OptionName>(["filter_kind", "lub_drain", "exchange_kind", "frl_inlet", "frl_style", "filter_drain", "frl_relief", "frl_parts"]);
/** Scelte del configuratore di misura, segnalazione e convertitori. */
const MEASURE_VARIANT = new Set<OptionName>(["indicator_kind", "meter_kind", "converter_input", "converter_output", "electronics"]);
/**
 * Opzioni da mostrare nei dati del componente: `look` solo dove cambia gli attacchi; nel gruppo FRL con la valvola
 * d'ingresso filtro e riduttore sono quelli del disegno. Le varianti del trattamento aria si
 * scelgono nel configuratore, tranne quelle che il configuratore non ha.
 */
export function optionShown(c: ComponentData, name: OptionName): boolean {
  if (!optionApplies(c, name)) return false;
  if (MEASURE_VARIANT.has(name) && (usesAirArt(c) || c.type === "converter")) return false;
  if (c.type === "frl_unit" && name === "lub_oil") return hasLubricator(c);
  // il gruppo fisso senza valvola d'ingresso sceglie qui simbolo, scarico della condensa e tipo di riduttore
  if (c.type === "frl_unit" && c.frl_inlet !== "yes" && (c.frl_parts ?? "standard") === "standard" &&
      ["frl_inlet", "frl_style", "filter_drain", "frl_relief"].includes(name)) return true;
  if (name === "frl_parts") return false;
  if (c.type === "filter_regulator") {
    if (name === "filter_drain") return false;
    if (c.filter_drain === "auto" && (name === "relief" || name === "gauge_fitted")) return false;
  }
  // tipi di filtro che il configuratore non ha: si cambiano da qui
  if (name === "filter_kind" && ["carbon", "indicator", "double"].includes(c.filter_kind ?? "")) return true;
  if (CONFIGURABLE_AIR.has(c.type) && VARIANT.has(name) && usesAirArt(c)) return false;
  if (c.type === "frl_unit" && c.frl_inlet === "yes" && ["frl_style", "filter_drain", "frl_relief", "look"].includes(name)) return false;
  // il disegno è sempre quello in misura ISO: la scelta resta dove cambia gli attacchi
  return name !== "look" || c.type === "quick_exhaust_valve";
}

const SOURCE = parseSymbol((raw as { symbol?: unknown }).symbol ?? raw, "symbol");
const inside = (b: Rect4, a: Rect4, e = 0.05) => b[0] >= a[0] - e && b[1] >= a[1] - e && b[2] <= a[2] + e && b[3] <= a[3] + e;

/** I tratti di un disegno come sono nel foglio (senza i testi). */
export const sheetItems = (d: SheetDrawing): Item[] =>
  (SOURCE?.items ?? []).filter((i) => i.t !== "text" && i.t !== "port" && inside(bbox(i), DRAWINGS[d].area));

const moved = (it: Item, dx: number, dy: number): Item => mapItem(it, (x, y) => [x + dx, y + dy]);
/** Tratti di un pezzo, dall'origine comune della composizione. */
const pieceItems = (p: Piece, shift: number): Item[] => {
  const ids = new Set(p.ids);
  return (SOURCE?.items ?? []).filter((i) => ids.has(i.id)).map((i) => {
    const it = moved(i, -p.at[0], -p.at[1]);
    if (p.oneWay && it.t === "arrow") it.both = false;
    return moved(p.down ? mapItem(it, (x, y) => [-y, x]) : it, -shift, 0);
  });
};

export interface AirPort { name: string; x: number; y: number; dir: XY }
/** Disegno in M con l'origine nel centro del componente. */
export interface AirArt {
  items: Item[];
  ports: AirPort[];
  /** manometro del gruppo FRL: cerchio e lancetta stanno in `items` */
  gauge?: { x: number; y: number; r: number; items: Item[] };
  /** caselle, comando e molla della valvola d'ingresso (comprese in `items`) */
  valve?: Item[];
}

const DIRS: Record<string, XY> = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
/** Lato di una casella della valvola d'ingresso: di tanto scorre quando si apre. */
const BOX = 4;

/** Disegno del componente dello schema, girato dove serve perché gli attacchi restino sul loro lato. */
export function componentAirArt(c: ComponentData, open = false): AirArt | null {
  const key = airDrawing(c), art = key ? airArt(key, open) : null, turn = key ? oldTurn(c, key) : undefined;
  if (!art || !turn) return art;
  return { items: art.items.map((it) => mapItem(it, turn)),
    ports: art.ports.map((p) => { const [x, y] = turn(p.x, p.y); return { name: p.name, x, y, dir: turn(...p.dir) }; }) };
}

/** Disegno del componente; `open` sposta la valvola d'ingresso del gruppo FRL, che nel foglio è chiusa. */
export function airArt(d: AirDrawing, open = false): AirArt | null {
  const composed = COMPOSED[d], sheet = d in DRAWINGS ? (d as SheetDrawing) : null;
  if (!composed && !sheet) return null;
  const src: Pick<Drawing, "ports" | "extra"> = composed ?? DRAWINGS[sheet!];
  let items = composed ? composed.pieces.flatMap((p) => pieceItems(p, composed.shift))
    : sheetItems(sheet!).map((it) => moved(it, -DRAWINGS[sheet!].at[0], -DRAWINGS[sheet!].at[1]));
  if (!items.length && !src.extra?.length) return null;
  let valve: Item[] | undefined;
  if (d.endsWith(" inlet")) {
    // le due caselle con molla e comando stanno nei 4M prima del filtro, 2M dopo l'attacco 1
    const x = src.ports[1]![0] + 2;
    const mobile = new Set(items.filter((it) => inside(bbox(it), [x, -8.5, x + BOX, 5.6])));
    items = items.map((it) => {
      if (!mobile.has(it)) return it;
      const at = open ? moved(it, 0, BOX) : it;
      (valve ??= []).push(at);
      return at;
    });
  }
  let gauge: AirArt["gauge"];
  if (d.startsWith("frl_unit") || d.startsWith("gruppo") || d.includes(" gauge")) {
    const dial = items.find((it) => it.t === "circle" && it.r === 2);
    if (dial?.t === "circle") {
      const { x, y, r } = dial;
      gauge = { x, y, r, items: items.filter((it) => it === dial || (it.t === "arrow" && inside(bbox(it), [x - r, y - r, x + r, y + r]))) };
    }
  }
  return {
    items: [...items, ...(src.extra ?? [])], gauge, valve,
    ports: Object.entries(src.ports).map(([name, [x, y, dir]]) => ({ name, x, y, dir: DIRS[dir]! })),
  };
}
