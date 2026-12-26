/**
 * Simboli composti con gli elementi della ISO 1219-1, sezione 8, dell'editor dei simboli (iso-elements.ts), per i
 * componenti che i fogli TRATTAMENTO ARIA, CILINDRI e VALVOLE non disegnano. Coordinate in M, origine nel centro del
 * componente. La disposizione segue le figure della sezione 7: il codice X sta accanto a ogni disegno.
 */
import type { ComponentData } from "../model/components";
import { buildElement, ISO_ELEMENTS } from "../symbol-editor/iso-elements";
import { bbox, mapItem, type Item } from "../symbol-editor/model";
import type { AirPort } from "./airArt";
import { actuatorArt, CYLINDER_ART } from "./cylinderArt";

type XY = [number, number];
type Side = "l" | "r" | "u" | "d";
export interface IsoArt {
  items: Item[];
  ports: AirPort[];
  /** comando che si aziona con un clic (lato 14) */
  control?: { items: Item[]; hit: [number, number, number, number] };
  /** tratti anche nelle altre posizioni delle parti mobili, per l'ingombro */
  reach?: Item[];
}
export interface IsoState { position?: "14" | "12" | "0"; stroke?: number }

const DIRS: Record<Side, XY> = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] };
const BY_ID = new Map(ISO_ELEMENTS.map((e) => [e.id, e]));
type Turn = (x: number, y: number) => XY;
const cw: Turn = (x, y) => [-y, x], ccw: Turn = (x, y) => [y, -x], half: Turn = (x, y) => [-x, -y], flipY: Turn = (x, y) => [x, -y];
/** Elemento della norma con il punto di inserimento in (x; y), eventualmente girato attorno a quel punto. */
function el(id: string, x: number, y: number, turn?: Turn): Item[] {
  const items = buildElement(BY_ID.get(id)!, 0, 0);
  return items.map((it) => { const { g: _group, ...rest } = it; return mapItem(rest as Item, (u, v) => { const [a, b] = turn ? turn(u, v) : [u, v]; return [x + a, y + b]; }); });
}
const L = (...pts: number[][]): Item => ({ t: "line", id: 0, pts, dash: false }) as Item;
const D = (...pts: number[][]): Item => ({ t: "line", id: 0, pts, dash: "1.2 0.3" }) as Item;
const R = (x: number, y: number, w: number, h: number, rx = 0): Item => ({ t: "rect", id: 0, x, y, w, h, rx, fill: "none", dash: false }) as Item;
const port = (name: string, x: number, y: number, side: Side): AirPort => ({ name, x, y, dir: DIRS[side] });
const flat = (...parts: (Item | Item[])[]): Item[] => parts.flat();
const shift = (it: Item, dx: number, dy = 0): Item => mapItem(it, (x, y) => [x + dx, y + dy]);

/** Strozzatura 2031V1 su una linea verticale, con la freccia di regolazione 201V4. */
const throttle = (x: number, y: number, adjustable: boolean, turn?: Turn): Item[] => {
  const all = flat(el("2031V1", 0, 0), adjustable ? el("201V4", -1.4, 0.75) : []);
  return all.map((it) => mapItem(it, (u, v) => { const [a, b] = turn ? turn(u, v) : [u, v]; return [x + a, y + b]; }));
};
/** Cerchio Ø 6M delle unità di conversione con l'albero a sinistra e le due linee. */
const machine = (): Item[] => flat(el("2065V1", 0, 0), L([-2.958, -0.5], [-6, -0.5], [-6, 0.5], [-2.958, 0.5]), L([0, -5], [0, -3]), L([0, 3], [0, 5]));

/** Cilindro del foglio CILINDRI (camicia 9M × 4M) con le aggiunte della variante. */
function cylinder(c: ComponentData, f: number, extra: (f: number) => Item[], ports: AirPort[] = [], type = "double_acting_cylinder",
                  change: (items: Item[]) => Item[] = (i) => i): IsoArt | null {
  const at = (x: number) => actuatorArt({ ...c, type } as ComponentData, x);
  const art = at(f);
  if (!art) return null;
  const all = (x: number) => [...change(at(x)!.items), ...extra(x)];
  return { items: all(f), ports: [...art.ports, ...ports], reach: [...all(0), ...all(1)] };
}

const TRAVEL = 5;
const DRAW: Record<string, (c: ComponentData, s: IsoState) => IsoArt | null> = {
  // sorgente pneumatica F070V1: triangolo di lato 2M con la punta sulla linea
  pressure_source: () => ({ items: flat(el("244V1", 0, Math.sqrt(3) - 1, ccw), L([0, -2], [0, -1])), ports: [port("1", 0, -2, "u")] }),
  // X11400: triangolo verso l'esterno sulla mandata; sotto, l'aspirazione dall'atmosfera
  compressor: () => ({ items: flat(machine(), el("244V1", 0, Math.sqrt(3) - 3, ccw)), ports: [port("1", 0, -5, "u")] }),
  // X11420: le due linee convergono verso lo scarico, che qui è in basso; l'aspirazione è la porta 1
  vacuum_pump: () => ({ items: flat(machine(), el("F023V1", 0, 0, flipY)), ports: [port("1", 0, -5, "u")] }),
  // X12160, simbolo semplificato: casella 10M × 6M con filtro, manometro e lubrificatore
  frl_unit: () => ({
    items: flat(R(-5, -3, 10, 6), D([-4, -3], [-4, 3]), el("F002V1", 0, 0), el("148V1", 0, 0), L([4, -3], [4, -1]), L([-7, 0], [-5, 0]), L([5, 0], [7, 0])),
    ports: [port("1", -7, 0, "l"), port("2", 7, 0, "r")],
  }),
  // 8.7.23, con la leva; chiuso: la leva è di traverso e una barra sbarra il passaggio
  shutoff_valve: (_c, s) => {
    const shut = s.position === "12";
    return {
      items: flat(el("2101V1", 0, 0), L([0, -3], [0, -2]), L([0, 2], [0, 3]), shut ? L([-0.75, 0], [0.75, 0]) : []),
      ports: [port("1", 0, 3, "d"), port("2", 0, -3, "u")],
      control: shut ? { items: flat(L([-2.5, -0.75], [-2.5, 0.75]), L([-2.5, 0], [0, 0])), hit: [-3, -1, 0, 1] }
        : { items: flat(L([2.5, -0.75], [2.5, 0.75]), L([0, 0], [2.5, 0])), hit: [0, -1, 3, 1] },
    };
  },
  // F037V1: la L interna mostra la via aperta, da 1 (in basso) a 2 (a sinistra) o a 4 (a destra)
  three_way_cock: (_c, s) => ({
    items: flat(L([-3, 0], [-1.5, 0]), L([1.5, 0], [3, 0]), L([0, 1.5], [0, 3])),
    ports: [port("1", 0, 3, "d"), port("2", -3, 0, "l"), port("4", 3, 0, "r")],
    control: { items: s.position === "12" ? el("F037V1", 0, 0, (x, y) => [-x, y]) : el("F037V1", 0, 0), hit: [-1.5, -1.5, 1.5, 1.5] },
  }),
  // X11670: linea flessibile 452V1 tra due giunzioni
  flexible_hose: () => ({
    items: flat(L([0, -3], [0, -2]), L([0, 2], [0, 3]), el("452V1", 0, -2, (x, y) => [y, x]), el("501V1", 0, -2), el("501V1", 0, 2)),
    ports: [port("1", 0, 3, "d"), port("2", 0, -3, "u")],
  }),
  // giunto rotante a una via F036V1
  rotary_joint: () => ({ items: flat(L([0, -3], [0, 3]), el("F036V1", 0, 0)), ports: [port("1", 0, 3, "d"), port("2", 0, -3, "u")] }),
  fixed_orifice: () => ({ items: flat(L([0, -3], [0, 3]), throttle(0, 0, false)), ports: [port("1", 0, 3, "d"), port("2", 0, -3, "u")] }),
  // X10650, qui normalmente aperto: a riposo la casella con il passaggio è sulle porte, il rullo porta quella chiusa.
  // Le due linee accanto alle caselle indicano le posizioni intermedie (RF038)
  roller_flow_control: () => ({
    items: flat(el("101V7", -2, -2), el("101V7", -6, -2), el("F028V1", 0, -2), el("2172V1", -4, -2), el("2172V1", -4, 2, half),
      L([-5.5, -2.5], [1.5, -2.5]), L([-5.5, 2.5], [1.5, 2.5]), L([0, -4], [0, -2]), L([0, 2], [0, 4]), el("2002V1", 4.5, 1)),
    ports: [port("1", 0, 4, "d"), port("2", 0, -4, "u")],
    control: { items: flat(el("402V5", -9, 0.5), el("712V1", -9.5, 1)), hit: [-10.5, 0, -6, 2] },
  }),
  // X10250: 2/2 normalmente chiusa pilotata da valle, con lo strozzatore di riempimento in parallelo; cornice continua
  soft_start_valve: () => ({
    items: flat(R(-12, -6, 18, 11.5), el("101V7", -6, -3), el("101V7", -2, -3), el("F026V1", -4, -3), el("2172V1", 0, -3), el("2172V1", 0, 1, half),
      L([0, -8], [0, -3]), L([0, 1], [0, 7]), el("2002V1", 4.5, 0), el("101V2", -9, -1), el("244V1", -9, 0), L([-9, 1], [-9, 3]),
      L([0, -5], [-11, -5], [-11, 3], [0, 3]), throttle(-5.5, 3, true, cw), el("501V2", 0, -5), el("501V2", 0, 3), el("501V2", -9, 3)),
    ports: [port("1", 0, 7, "d"), port("2", 0, -8, "u")],
  }),
  // X11590: corpo F007V1 e pistone F008V1; i triangoli 244V2 sono vuoti perché l'aria c'è da tutte e due le parti
  pressure_intensifier: () => ({
    items: flat(el("F007V1", -4.5, -2), el("F008V1", -3.5, -2), L([-4, 2], [-4, 4]), L([4, 1], [4, 4]),
      el("244V2", -4, 2, ccw), el("244V2", 4, 1 - Math.sqrt(3) / 2, cw)),
    ports: [port("1", -4, 4, "d"), port("2", 4, 4, "d")],
  }),
  // X12380; con il soffio di distacco l'aria della porta 4 passa da un non ritorno
  vacuum_ejector: (c) => {
    const blow = c.blowoff === "yes", top = blow ? -7 : -2;
    return {
      items: flat(R(-4, top, 8, 2 - top), L([-6, 0], [6, 0]), throttle(0, 0, false, cw), L([0, top - 2], [0, -0.5]),
        blow ? flat(L([3, -9], [3, -5.5]), el("2162V1", 3, -5.5, half), el("2163V1", 3, -5.5 + Math.SQRT1_2), L([3, -5 + Math.SQRT1_2], [3, -3], [0, -3]), el("501V2", 0, -3)) : []),
      ports: [port("1", -6, 0, "l"), port("2", 0, top - 2, "u"), port("3", 6, 0, "r"), ...(blow ? [port("4", 3, -9, "u")] : [])],
    };
  },
  suction_cup: () => ({ items: el("F073V1", 0, 1), ports: [port("1", 0, -2, "u")] }),
  // X11600: il soffietto F069V1 tra i due piatti si allunga
  bellows_cylinder: (_c, s) => {
    const at = (f: number) => [R(-4, -2 - 3 * f, 8, 4 + 3 * f, 2), L([-4, -2 - 3 * f], [4, -2 - 3 * f]), L([-4, 2], [4, 2]), L([0, 2], [0, 4])];
    return { items: at(s.stroke ?? 0), ports: [port("A", 0, 4, "d")], reach: at(1) };
  },
  // X11610: il muscolo tra i due piatti si accorcia
  pneumatic_muscle: (_c, s) => {
    const at = (f: number) => [R(-4, -2, 8 - 2 * f, 4, 2), L([-4, -2], [-4, 2]), L([4 - 2 * f, -2], [4 - 2 * f, 2]), L([-6, 0], [-4, 0])];
    return { items: at(s.stroke ?? 0), ports: [port("A", -6, 0, "l")], reach: at(0) };
  },
  // X11480, qui con l'aria dal fondello e la molla sul lato stelo: membrana F006V1 al posto del pistone
  diaphragm_cylinder: (_c, s) => {
    const p = CYLINDER_ART.barrel;
    if (!p) return null;
    const at = (f: number) => {
      const x = 1.5 + 4 * f, b = bbox(p.springFront), k = (9 - x) / (b[2] - b[0]);
      return flat(p.frame, el("F006V1", x, 0), shift(p.rod, x - bbox(p.rod)[0]), mapItem(p.springFront, (u, v) => [x + (u - b[0]) * k, v]), p.portA, p.ventFront)
        .map((it) => shift(it, -4.5, -2));
    };
    return { items: at(s.stroke ?? 0), ports: [port("A", -4, 4, "d")], reach: [...at(0), ...at(1)] };
  },
  // X11570: cuneo 661V1 sullo stelo, premuto dalla molla e sbloccato dal pilotaggio L
  locking_cylinder: (c, s) => cylinder(c, s.stroke ?? 0, () => flat(el("661V1", 5, -1.5), R(5.5, -5, 2, 3), el("244V1", 6.5, -2, ccw),
    el("2002V1", 6.5, -5, cw), L([6.5, -2], [6.5, -1.25]), L([7.5, -2], [8.5, -2]), el("244V1", 8.5 + Math.sqrt(3), -2, half),
    L([8.5 + Math.sqrt(3), -2], [12, -2])), [port("L", 12, -2, "r")]),
  // X11550: tacca 655V1 nello stelo e fermo F041V1 oltre la testata, sulla posizione di riposo
  end_lock_cylinder: (c, s) => cylinder(c, s.stroke ?? 0, () => [L([6, -2.25], [6, -1.25])], [], "double_acting_cylinder", (items) => items.flatMap((it) => {
    const b = bbox(it);
    if (it.t !== "line" || it.pts.length !== 4 || Math.abs(b[2] - b[0] - 9) > 0.02) return [it];
    const x = 6 + TRAVEL * (s.stroke ?? 0), y = b[1];
    return [L([b[0], y], [x - 0.375, y], [x, y + 0.65], [x + 0.375, y], [b[2], y], [b[2], b[3]], [b[0], b[3]])];
  })),
  // X11540: magneti 326V1 nel pistone e nel carrello, senza collegamento
  rodless_cylinder: (c, s) => {
    if (c.rodless_kind !== "magnetic") return null;
    const base = { ...c, rodless_kind: "slide", magnet: "yes" } as ComponentData;
    return cylinder(base, s.stroke ?? 0, () => [], [], "rodless_cylinder", (items) => items.flatMap((it) => {
      const b = bbox(it);
      if (it.t !== "rect" || Math.abs(it.w - 4) > 0.02 || Math.abs(it.h - 1) > 0.02) return [it];
      return [R(b[0], b[3] - 2, 4, 2), ...el("326V1", b[0] + 3.25, b[3] - 1.5, cw)];
    }));
  },
};

/** Il componente si disegna con gli elementi ISO dell'editor. */
export const isoArt = (c: ComponentData, s: IsoState = {}): IsoArt | null => DRAW[c.type]?.(c, s) ?? null;

/** Regolazione 201V2 della molla di una valvola (centro della molla in x; y). */
export const springAdjust = (x: number, y: number): Item[] => el("201V2", x - 0.5, y - 2.25);
/** Lucchetto F039V1 con il lato destro in x e il centro in y (RF014: 1M dal comando). */
export const padlock = (x: number, y: number): Item[] => el("F039V1", x - 2, y - 0.75);
/** Ritardo sul pilotaggio che arriva in (x; y): serbatoio F069V1 e strozzatore regolabile; la porta è 7M più a sinistra. */
export const pilotDelay = (x: number, y: number): Item[] => flat(L([x - 7, y], [x, y]), el("501V2", x - 1, y), L([x - 1, y], [x - 1, y - 4]),
  R(x - 5, y - 8, 8, 4, 2), throttle(x - 4, y, true, cw));
/** Solenoide proporzionale 101V2 con il lato sinistro in x e il centro in y. */
export const proportionalSolenoid = (x: number, y: number): Item[] => flat(el("101V2", x, y - 1), el("212V1", x + 1, y - 1), springAdjust(x + 1.5, y));
/** Manometro Ø 4M collegato con un tratto orizzontale al punto (x; y). */
export const sideGauge = (x: number, y: number): Item[] => flat(el("501V2", x, y), L([x, y], [x + 2.5, y]), el("F002V1", x + 4.5, y), el("148V1", x + 4.5, y));
/** Metà di innesto rapido innestato X11720–X11740, con sede e sfera piccole come nel foglio: `s` = 1 in basso, −1 in alto. */
export const couplingHalf = (s: 1 | -1, check: boolean): Item[] => {
  const t = s > 0 ? half : undefined;
  const ball = 1 + 0.375 * Math.SQRT2;
  return flat(el("2162V2", 0, s, t), check ? el("2163V2", 0, s * ball) : [], L([0, 0], [0, s]),
    L([0, s * (check ? ball + 0.375 : 1)], [0, 5 * s]));
};
/** Indicatore di intasamento X12070: casella 101V6 collegata a monte e a valle del filtro, sulla linea y = 0. */
export const cloggingIndicator = (): Item[] => flat(el("101V6", -2.5, -8), el("148V1", -1, -6.5), el("F056V1", 1.25, -6.5),
  L([-4, 0], [-4, -6.5], [-2.5, -6.5]), L([4, 0], [4, -6.5], [2.5, -6.5]), el("501V1", -4, 0), el("501V1", 4, 0));
/** Regolazione del convertitore X11760: linea sull'angolo della casella 3M x 3M e freccia 201V1. */
export const electronicAdjust = (): Item[] => flat(L([-1.5, -4], [-1.5, -2]), el("201V1", 0.25, -2.5, (x, y) => [-y, -x]));
