/**
 * Grafica di cilindri, pinze, attuatori rotanti e motori presa dal file dell'editor dei simboli `CILINDRI`
 * (src/assets/simboli/CILINDRI.json).
 *
 * Il file è un foglio di esempi disegnati in M, ognuno con il suo nome accanto («cilindro doppio effetto /
 * ammortizzi regolabili / magnetico»). Qui gli esempi si leggono così come sono: ogni tratto va al corpo
 * (camicia, semicerchio o cerchio) più vicino, i nomi dicono di quale variante si tratta. Dagli esempi si
 * ricavano i pezzi (stelo, pistone, tamponi, freccia di regolazione, magnete, molla…) con cui si compongono
 * anche le varianti che il foglio non ha. Cambiando il disegno nel file cambia la grafica, senza toccare il codice.
 */
import raw from "../assets/simboli/CILINDRI.json";
import { cushionEnd, type ComponentData } from "../model/components";
import { parseSymbol } from "../symbol-editor/library";
import { bbox, mapItem, type Item, type TextItem } from "../symbol-editor/model";

type Rect4 = [number, number, number, number];
export interface ArtExample { name: string; body: "barrel" | "gripper" | "telescopic" | "semi" | "circle"; items: Item[] }
export interface ActuatorPort { name: string; x: number; y: number; dir: [number, number] }
/** Disegno in M con l'origine nel centro del componente; `extent` comprende tutta la corsa. */
export interface ActuatorArt { items: Item[]; ports: ActuatorPort[]; extent: Rect4 }

const near = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;
const boxOf = (items: readonly Item[]): Rect4 => {
  const bs = items.map(bbox);
  return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])),
          Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
};
const size = (it: Item, w: number, h: number) => { const b = bbox(it); return near(b[2] - b[0], w) && near(b[3] - b[1], h); };
const shift = (it: Item, dx: number, dy = 0): Item => (dx || dy ? mapItem(it, (x, y) => [x + dx, y + dy]) : it);

function bodyKind(it: Item): ArtExample["body"] | null {
  if (it.t === "rect" && !it.dash) return size(it, 9, 4) ? "barrel" : size(it, 7, 4) ? "gripper" : size(it, 9, 5) ? "telescopic" : null;
  if (it.t === "circle") return near(it.r, 3) ? "circle" : null;
  return it.t === "line" && it.pts.length > 10 && size(it, 3, 6) ? "semi" : null;
}

/** Oltre questa distanza dal corpo [M] un tratto non fa parte di nessun esempio (cornici, disegni sparsi). */
const REACH = 7;

/** Gli esempi del foglio, ognuno con l'origine nell'angolo in alto a sinistra del suo corpo. */
export function readExamples(items: readonly Item[]): ArtExample[] {
  const bodies = items.flatMap((it) => { const kind = bodyKind(it); return kind ? [{ kind, it, box: bbox(it), items: [] as Item[], names: [] as TextItem[] }] : []; });
  const texts = items.filter((i): i is TextItem => i.t === "text");
  for (const it of items) {
    if (it.t === "text" || it.t === "port" || (it.t === "rect" && it.dash)) continue;
    const b = bbox(it), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    let best: (typeof bodies)[number] | null = null, dist = REACH;
    for (const body of bodies) {
      const [x0, y0, x1, y1] = body.box;
      const d = body.it === it ? -1 : Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(y0 - cy, 0, cy - y1));
      if (d < dist) { best = body; dist = d; }
    }
    best?.items.push(it);
  }
  for (const t of texts) {
    // il nome è a destra del disegno: prima la colonna più vicina, poi il corpo alla stessa altezza
    const left = bodies.filter((b) => b.box[0] < t.x);
    if (!left.length) continue;
    const col = Math.max(...left.map((b) => b.box[0]));
    const off = (b: (typeof bodies)[number]) => Math.max(b.box[1] - (t.y - 0.5), 0, t.y - 0.5 - b.box[3]);
    left.filter((b) => b.box[0] > col - 5).sort((a, b) => off(a) - off(b))[0]!.names.push(t);
  }
  return bodies.map((b) => ({
    body: b.kind,
    name: b.names.sort((p, q) => p.y - q.y).map((t) => t.s.replace(/\s+/g, " ").trim().toLowerCase()).join(" "),
    items: b.items.map((it) => shift(it, -b.box[0], -b.box[1])),
  }));
}

/** Pezzi di un corpo a camicia (9M × 4M): coordinate del pistone rientrato, come negli esempi. */
interface BarrelPieces {
  frame: Item; piston: Item; rod: Item; portA: Item; portB: Item;
  springFront: Item; ventFront: Item; springRear: Item; ventRear: Item; rodOut: Item; pistonOut: Item;
  cushionCap: Item; cushionRod: Item; rodLong: Item; rodThrough: Item;
  arrowBoth: Item; arrowCap: Item; arrowRod: Item; magnet: Item; handle: Item[]; carriage: Item;
}
export interface CylinderArt {
  barrel: BarrelPieces | null;
  /** pinze per funzionamento e presa: "single external"… */
  grippers: Map<string, Item[]>;
  rotary: Map<string, Item[]>;
  motors: Map<string, Item[]>;
  examples: ArtExample[];
  issues: string[];
}

const isPiston = (it: Item) => it.t === "rect" && size(it, 2, 4);
const isCushion = (it: Item) => it.t === "rect" && size(it, 0.5, 2);
const isMagnet = (it: Item) => it.t === "poly" && it.fill === "solid";
/** stelo: linea aperta di quattro punti lunga 9M */
const isRod = (it: Item) => it.t === "line" && it.pts.length === 4 && size(it, 9, 1);
/** molla: zigzag di cinque o più punti che occupa tutta l'altezza della camicia */
const isSpring = (it: Item) => it.t === "line" && it.pts.length >= 5 && near(bbox(it)[1], 0) && near(bbox(it)[3], 4);
/** scarico senza raccordo: la V sotto il bordo */
const isVent = (it: Item) => it.t === "line" && it.pts.length === 3 && size(it, 1, 1);
const isPort = (it: Item) => it.t === "line" && it.pts.length === 2 && near(bbox(it)[1], 4) && near(bbox(it)[0], bbox(it)[2]);
const isJaw = (it: Item) => it.t === "line" && it.pts.length === 7;

export function extractCylinderArt(items: readonly Item[]): CylinderArt {
  const issues: string[] = [];
  const examples = readExamples(items);
  const barrels = examples.filter((e) => e.body === "barrel");
  const missing = new Set<string>();
  const find = (what: string, all: string[], none: string[] = []): Item[] => {
    const e = barrels.find((b) => all.every((w) => b.name.includes(w)) && none.every((w) => !b.name.includes(w)));
    if (!e) missing.add(`Nel file manca l'esempio «${what}».`);
    return e?.items ?? [];
  };
  const part = (from: Item[], what: string, test: (it: Item) => boolean): Item => {
    const it = from.find(test);
    if (!it) missing.add(`Nel file manca il pezzo «${what}».`);
    return it!;
  };
  const left = (it: Item) => bbox(it)[0] < 2, right = (it: Item) => !left(it);
  const plain = find("cilindro doppio effetto", ["cilindro doppio effetto"], ["ammortizz", "stelo passante"]);
  const back = find("semplice effetto, ritorno a molla", ["semplice effetto", "ritorno a molla"]);
  const out = find("semplice effetto, avanzamento a molla", ["semplice effetto", "avanzamento a molla"]);
  const fixed = find("ammortizzi non regolabili", ["cilindro doppio effetto", "ammortizzi non regolabili"], ["stelo passante"]);
  const through = find("stelo passante", ["cilindro doppio effetto", "stelo passante"]);
  const rodEnd = find("ammortizzo regolabile anteriore", ["ammortizzo regolabile anteriore"]);
  const capEnd = find("ammortizzo regolabile posteriore", ["ammortizzo regolabile posteriore"]);
  const both = find("ammortizzi regolabili, magnetico", ["cilindro doppio effetto", "ammortizzi regolabili", "magnetico"], ["stelo passante", "corsa"]);
  const adjust = find("corsa regolabile", ["corsa regolabile"]);
  const rodless = find("cilindro lineare", ["cilindro lineare"]);
  const isArrow = (it: Item) => it.t === "arrow";
  const barrel: BarrelPieces = {
    frame: part(plain, "camicia", (it) => bodyKind(it) === "barrel"),
    piston: part(plain, "pistone", isPiston), rod: part(plain, "stelo", isRod),
    portA: part(plain, "attacco posteriore", (it) => isPort(it) && left(it)),
    portB: part(plain, "attacco anteriore", (it) => isPort(it) && right(it)),
    springFront: part(back, "molla di ritorno", isSpring), ventFront: part(back, "scarico anteriore", isVent),
    springRear: part(out, "molla di avanzamento", isSpring), ventRear: part(out, "scarico posteriore", isVent),
    rodOut: part(out, "stelo fuori", isRod), pistonOut: part(out, "pistone avanti", isPiston),
    cushionCap: part(fixed, "ammortizzo posteriore", (it) => isCushion(it) && left(it)),
    cushionRod: part(fixed, "ammortizzo anteriore", (it) => isCushion(it) && right(it)),
    rodLong: part(fixed, "stelo con ammortizzo", isRod),
    rodThrough: part(through, "stelo passante", (it) => isRod(it) && bbox(it)[0] < 0),
    arrowBoth: part(both, "regolazione dei due ammortizzi", isArrow),
    arrowCap: part(capEnd, "regolazione posteriore", isArrow), arrowRod: part(rodEnd, "regolazione anteriore", isArrow),
    magnet: part(both, "magnete", isMagnet),
    handle: adjust.filter((it) => bbox(it)[2] <= 0.02),
    carriage: part(rodless, "carrello", (it) => it.t === "rect" && size(it, 4, 1)),
  };
  if (!barrel.handle.length) missing.add("Nel file manca il pezzo «regolazione della corsa».");

  const grippers = new Map<string, Item[]>();
  for (const e of examples.filter((x) => x.body === "gripper")) {
    const jaws = e.items.filter(isJaw).sort((a, b) => bbox(a)[1] - bbox(b)[1]);
    const top = jaws[0];
    if (jaws.length !== 2 || top?.t !== "line") { missing.add(`«${e.name}»: non si riconoscono le due griffe.`); continue; }
    // la griffa di sopra con il lato piatto in alto ha la punta verso il centro: presa dall'esterno (F009V1)
    const external = top.pts.filter((p) => near(p[1], bbox(top)[1])).length >= 2;
    grippers.set(`${/doppio/.test(e.name) ? "double" : "single"} ${external ? "external" : "internal"}`, e.items);
  }
  const rotary = new Map(examples.filter((e) => e.body === "semi").map((e) => [/doppio effetto/.test(e.name) ? "double" : "single", e.items]));
  const motors = new Map(examples.filter((e) => e.body === "circle").map((e) => [/doppio senso/.test(e.name) ? "reversible" : "one_way", e.items]));
  for (const k of ["double external", "double internal", "single external", "single internal"]) if (!grippers.has(k)) missing.add(`Nel file manca la pinza «${k}».`);
  for (const k of ["double", "single"]) if (!rotary.has(k)) missing.add(`Nel file manca l'attuatore rotante «${k}».`);
  for (const k of ["reversible", "one_way"]) if (!motors.has(k)) missing.add(`Nel file manca il motore «${k}».`);
  issues.push(...missing);
  const complete = Object.values(barrel).every((v) => v !== undefined);
  return { barrel: complete ? barrel : null, grippers, rotary, motors, examples, issues };
}

const DATA = (raw as { symbol?: unknown }).symbol ?? raw;
const SOURCE = parseSymbol(DATA, "symbol");
/** La grafica letta dal file CILINDRI dell'editor. */
export const CYLINDER_ART: CylinderArt = extractCylinderArt(SOURCE?.items ?? []);
/** corsa del pistone nel disegno [M], dalle parti mobili del file */
const TRAVEL = SOURCE?.anim?.stroke ?? 5;
const GRIP_TRAVEL = 3, JAW_TRAVEL = 0.4;

/** Tipi disegnati nel file. */
const DRAWN = new Set(["single_acting_cylinder", "double_acting_cylinder", "double_rod_cylinder", "rodless_cylinder",
  "gripper", "rotary_actuator", "air_motor"]);

/** Il file non ha il disegno di questa variante: si compone con gli elementi ISO (isoArt.ts). */
export const withoutFileArt = (c: ComponentData): boolean =>
  !DRAWN.has(c.type) || (c.type === "rodless_cylinder" && c.rodless_kind === "magnetic");
/** Il componente si disegna con i simboli del file. */
export const usesFileArt = (c: ComponentData): boolean => !withoutFileArt(c);

/** Molla tra `x0` e `x1`: il disegno del file accorciato o allungato in orizzontale. */
const stretch = (it: Item, x0: number, x1: number): Item => {
  const b = bbox(it), k = (x1 - x0) / (b[2] - b[0]);
  return mapItem(it, (x, y) => [x0 + (x - b[0]) * k, y]);
};

/** Pezzi di un cilindro con il pistone alla frazione `f` della corsa. */
function barrelItems(c: ComponentData, p: BarrelPieces, f: number, rod2: number): Item[] {
  const single = c.type === "single_acting_cylinder", pull = single && c.single_kind === "pull";
  const rodless = c.type === "rodless_cylinder", through = c.type === "double_rod_cylinder";
  const cap = cushionEnd(c, "cap"), rod = cushionEnd(c, "rod");
  const spring = single && c.spring_return !== "no";
  const dx = f * TRAVEL;
  const out: Item[] = [p.frame];
  // l'esempio in trazione è disegnato con lo stelo fuori: il pistone è a fine corsa
  const pistonRear = bbox(p.piston)[0];
  const moving: Item[] = pull
    ? [p.pistonOut, p.rodOut].map((it) => shift(it, pistonRear - bbox(p.pistonOut)[0]))
    : [p.piston, rodless ? p.carriage : rod === "none" ? p.rod : p.rodLong];
  if (cap !== "none") moving.push(p.cushionCap);
  if (rod !== "none") moving.push(p.cushionRod);
  if (cap === "adjustable" && rod === "adjustable") moving.push(p.arrowBoth);
  else if (cap === "adjustable") moving.push(p.arrowCap);
  else if (rod === "adjustable") moving.push(p.arrowRod);
  if (through) {
    // senza ammortizzo posteriore lo stelo arriva al pistone
    const it = cap === "none" ? shift(p.rodThrough, pistonRear - bbox(p.rodThrough)[2]) : p.rodThrough;
    const b = bbox(it), axis = (b[1] + b[3]) / 2;
    moving.push(rod2 === 1 ? it : mapItem(it, (x, y) => [x, axis + (y - axis) * rod2]));
  }
  if (c.magnet === "yes") moving.push(p.magnet);
  out.push(...moving.map((it) => shift(it, dx)));
  const piston = bbox(p.piston);
  if (pull) out.push(p.portB, p.ventRear, ...(spring ? [stretch(p.springRear, 0, piston[0] + dx)] : []));
  else out.push(p.portA, ...(single ? [p.ventFront, ...(spring ? [stretch(p.springFront, piston[2] + dx, 9)] : [])] : [p.portB]));
  if (c.stroke_adjust === "yes" && c.type === "double_acting_cylinder") out.push(...p.handle);
  return out;
}

/** Pinza con il pistone alla frazione `f`: afferrando dall'esterno le griffe si chiudono, dall'interno si aprono. */
function gripperItems(c: ComponentData, src: Item[], f: number): Item[] {
  const internal = c.grip === "internal", dir = internal ? -1 : 1, dx = dir * f * GRIP_TRAVEL;
  const piston = src.find(isPiston);
  return src.filter((it) => c.magnet === "yes" || !isMagnet(it)).map((it) => {
    if (it === piston || isMagnet(it)) return shift(it, dx);
    if (isJaw(it)) { const b = bbox(it); return shift(it, 0, ((b[1] + b[3]) / 2 < 2 ? 1 : -1) * dir * f * JAW_TRAVEL); }
    if (isSpring(it) && piston) {
      const b = bbox(piston);
      return internal ? stretch(it, 0, b[0] + dx) : stretch(it, b[2] + dx, 7);
    }
    return it;
  });
}

/**
 * Disegno dell'attuatore con i pezzi del file. `frac` è la frazione di corsa in simulazione; senza, la posizione
 * di riposo. `rod2` è il rapporto tra i due steli di un cilindro a stelo passante. Null se il file è incompleto.
 */
export function actuatorArt(c: ComponentData, frac?: number, rod2 = 1, art: CylinderArt = CYLINDER_ART): ActuatorArt | null {
  const down: [number, number] = [0, 1], up: [number, number] = [0, -1], toLeft: [number, number] = [-1, 0];
  const place = (cx: number, cy: number, at: (f: number) => Item[], rest: number, ports: ActuatorPort[]): ActuatorArt => {
    const f = Math.min(1, Math.max(0, frac ?? rest));
    const local = (f1: number) => at(f1).map((it) => shift(it, -cx, -cy));
    return { items: local(f), ports, extent: boxOf([...local(0), ...local(1)]) };
  };
  if (c.type === "gripper") {
    const single = c.gripper_kind === "single", internal = c.grip === "internal";
    const src = art.grippers.get(`${single ? "single" : "double"} ${internal ? "internal" : "external"}`);
    if (!src) return null;
    // A è la camera che fa afferrare: dietro il pistone per la presa esterna, davanti per quella interna
    const a = internal ? 3 : -3;
    return place(3.5, 2, (f) => gripperItems(c, src, f), 0, [
      { name: "A", x: a, y: 4, dir: down }, ...(single ? [] : [{ name: "B", x: -a, y: 4, dir: down }])]);
  }
  if (c.type === "rotary_actuator") {
    const single = c.rotary_kind === "single", src = art.rotary.get(single ? "single" : "double");
    const plain = src ? place(1, 2.5, () => src, 0, [{ name: "A", x: -3, y: -1, dir: toLeft },
      ...(single ? [] : [{ name: "B", x: -3, y: 2, dir: toLeft }])]) : null;
    // negli schemi salvati prima della 0.70 gli attacchi erano in basso: lo stesso disegno, girato di un quarto
    if (!plain || c.look === "file") return plain;
    const turn = (x: number, y: number): [number, number] => [y, -x];
    const items = plain.items.map((it) => mapItem(it, turn));
    return { items, extent: boxOf(items), ports: plain.ports.map((p) => { const [x, y] = turn(p.x, p.y); return { name: p.name, x, y, dir: turn(...p.dir) }; }) };
  }
  if (c.type === "air_motor") {
    const src = art.motors.get(c.motor_kind === "one_way" ? "one_way" : "reversible");
    return src ? place(3, 3, () => src, 0, [{ name: "1", x: 0, y: -5, dir: up }, { name: "2", x: 0, y: 5, dir: down }]) : null;
  }
  const p = art.barrel;
  if (!p) return null;
  const pull = c.type === "single_acting_cylinder" && c.single_kind === "pull";
  const A: ActuatorPort = { name: "A", x: pull ? 4 : -4, y: 4, dir: down };
  return place(4.5, 2, (f) => barrelItems(c, p, f, rod2), pull && c.spring_return !== "no" ? 1 : 0,
    c.type === "single_acting_cylinder" ? [A] : [A, { name: "B", x: 4, y: 4, dir: down }]);
}
