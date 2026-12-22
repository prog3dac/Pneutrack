/**
 * Grafica delle valvole presa dal file dell'editor dei simboli `VALVOLE` (src/assets/simboli/VALVOLE.json).
 *
 * Il file è un foglio di riferimento disegnato in M: a sinistra un comando per riga, con il suo nome accanto
 * («solenoide», «leva»…), a destra le caselle di ogni numero di vie («2 VIE»…) con il riquadro tratteggiato
 * che dà la posizione delle bocche. Qui il foglio si legge così com'è:
 * - ogni comando diventa un pezzo con l'attacco alla casella in x = 0 e l'asse del comando in y = 0, disegnato
 *   per il lato sinistro (14); il lato destro (12) è lo specchio;
 * - ogni casella diventa un pezzo con l'origine nell'angolo in alto a sinistra, riconosciuto dal suo contenuto
 *   (frecce, chiusure, collegamenti) e abbinato alla casella dell'elenco del configuratore con lo stesso contenuto.
 * Le regole per comporre la valvola (molla in alto, ausiliario sopra il solenoide, segnale dominante…) vengono
 * dagli esempi in fondo al foglio. Cambiando il disegno nel file cambia la grafica, senza toccare il codice.
 */
import raw from "../assets/simboli/VALVOLE.json";
import {
  isElectric, isReturn, pilotedOf, restPosition, type Actuation, type ComponentData,
} from "../model/components";
import {
  boxIndex, CELLS, formatBox, sameBox, valveBoxes, waysOf, type BoxItem, type Ways,
} from "../model/valveBody";
import { extraSpringFits } from "../model/valveConfig";
import { parseSymbol } from "../symbol-editor/library";
import { bbox, mapItem, shapeSvg, type Item, type TextItem } from "../symbol-editor/model";

/** Pezzo di disegno: forme in M e il loro ingombro. */
export interface ArtPiece { items: Item[]; x0: number; y0: number; x1: number; y1: number }
export interface ControlVariant { notches: number; side: "14" | "12"; art: ArtPiece }
export interface ControlArt { key: string; label: string; variants: ControlVariant[] }
export interface PortArt { name: string; x: number; top: boolean; len: number; tx: number; ty: number }
export interface CellArt { box: BoxItem[]; items: Item[] }
export interface WaysArt { ways: Ways; w: number; h: number; ports: PortArt[]; cells: CellArt[] }
export interface ValveArt { controls: Map<string, ControlArt>; ways: Map<Ways, WaysArt>; issues: string[] }

/** Nome della riga nel file → chiave del pezzo. `pair`: il file disegna il lato sinistro e il destro. */
const LABELS: [RegExp, string, "pair" | "left" | "right"][] = [
  [/^(pulsante ausiliario con ritenuta|comando manuale ausiliario con arresto)$/, "override_detent", "left"],
  [/^(pulsante ausiliario|comando manuale ausiliario)$/, "override_push", "left"],
  [/^molla pneumatica alimentazione esterna$/, "air_return_ext", "pair"],
  [/^solenoide comando indiretto alimentazione esterna$/, "solenoid_pilot_ext", "pair"],
  [/^comando pneumatico$/, "pilot", "pair"],
  [/^solenoide comando indiretto$/, "solenoid_pilot", "pair"],
  [/^solenoide doppio$/, "solenoid_double", "right"],
  [/^solenoide$/, "solenoid", "pair"],
  [/^molla pneumatica$/, "air_return", "pair"],
  [/^molla meccanica$/, "spring", "left"],
  [/^rotella unidirezionale$/, "roller_oneway", "left"],
  [/^rotella bidirezionale$/, "mechanical", "left"],
  [/^pulsante tastatore$/, "plunger", "left"],
  [/^leva$/, "lever", "left"],
  [/^pedale doppio effetto$/, "pedal_double", "left"],
  [/^pedale$/, "pedal", "left"],
  [/^selettore$/, "rotary", "left"],
  [/^elemento di comando amovibile$/, "grip", "left"],
  [/^pulsante a tirare e spingere$/, "pushpull", "left"],
  [/^pulsante a tirare$/, "pull", "left"],
  [/^pulsante$/, "manual", "left"],
  [/^chiave$/, "key", "left"],
  [/^protezione comando con/, "guard_lock", "left"],
  [/^protezione comando$/, "guard", "left"],
  [/^(fermo meccanico|mantenimento) 2 posizioni$/, "detent_2", "left"],
  [/^(fermo meccanico|mantenimento) 3 posizioni$/, "detent_3", "left"],
  [/^motore passo passo$/, "stepper", "left"],
];

/**
 * Comando di Pneutrack → pezzo del file e numero di tacche. `n` = tante tacche quante posizioni (comandi con
 * arresto). I comandi che non hanno un pezzo nel file si disegnano come segnaposto, con una nota.
 */
const ACTUATION_ART: Partial<Record<Actuation, [string, "n" | 0]>> = {
  solenoid: ["solenoid", 0], solenoid_pilot: ["solenoid_pilot", 0], solenoid_pilot_ext: ["solenoid_pilot_ext", 0],
  pilot: ["pilot", 0], manual: ["manual", 0], pull: ["pull", 0], pushpull: ["pushpull", 0],
  pushpull_detent: ["pushpull", "n"], rotary: ["rotary", 0], rotary_knob: ["rotary", "n"], grip: ["grip", 0],
  key: ["key", "n"], lever: ["lever", 0], lever_detent: ["lever", "n"], pedal: ["pedal", 0],
  pedal_double: ["pedal_double", 0], mechanical: ["mechanical", 0], plunger: ["plunger", 0],
  roller_oneway: ["roller_oneway", 0], spring: ["spring", 0], air_return: ["air_return", 0], stepper: ["stepper", 0],
  air_return_ext: ["air_return_ext", 0],
};

const snap = (v: number, step = 0.5) => Math.round(v / step) * step;
const close = (a: number, b: number, tol = 0.02) => Math.abs(a - b) <= tol;
type Box4 = [number, number, number, number];
const boxOf = (items: readonly Item[]): Box4 => {
  const bs = items.map(bbox);
  return [Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1])),
          Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))];
};
const piece = (items: Item[]): ArtPiece => {
  const [x0, y0, x1, y1] = items.length ? boxOf(items) : [0, 0, 0, 0];
  return { items, x0, y0, x1, y1 };
};
/** tacche di un arresto: la «V» larga 1M e profonda 0,65M disegnata su una linea */
const isNotch = (it: Item) => it.t === "line" && it.pts.length === 5 && Math.abs(it.pts[2]![1] - it.pts[0]![1]) > 0.4 &&
  close(it.pts[0]![1], it.pts[4]![1]);

/** Raggruppa forme vicine (stessa unione o stesso gruppo, oppure ingombri che si toccano). */
function clusters(items: Item[]): Item[][] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const join = (a: number, b: number) => { parent[find(a)] = find(b); };
  const bs = items.map(bbox);
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i]!, b = items[j]!, A = bs[i]!, B = bs[j]!;
      const ua = a.u?.at(-1), ub = b.u?.at(-1);
      const touch = A[0] <= B[2] + 0.3 && B[0] <= A[2] + 0.3 && A[1] <= B[3] + 0.3 && B[1] <= A[3] + 0.3;
      if ((ua !== undefined && ua === ub) || (a.g && a.g === b.g) || (touch && (ua === undefined || ub === undefined || ua === ub))) join(i, j);
    }
  }
  const out = new Map<number, Item[]>();
  items.forEach((it, i) => { const r = find(i); out.set(r, [...(out.get(r) ?? []), it]); });
  return [...out.values()].sort((p, q) => boxOf(p)[0] - boxOf(q)[0]);
}

/** Un comando del file portato nel suo sistema: attacco in x = 0, asse in y = 0, verso l'esterno x < 0. */
function normalize(items: Item[], side: "14" | "12"): ArtPiece {
  const [x0, , x1] = boxOf(items);
  const attach = snap(side === "14" ? x1 : x0, 0.25);
  // asse: il centro delle forme che toccano la casella (le due linee del comando, il riquadro del solenoide…)
  const edge = items.filter((it) => { const b = bbox(it); return close(side === "14" ? b[2] : b[0], side === "14" ? x1 : x0, 0.1); });
  const [, ey0, , ey1] = boxOf(edge.length ? edge : items);
  const axis = snap((ey0 + ey1) / 2);
  return piece(items.map((it) => mapItem(it, (x, y) => [side === "14" ? x - attach : attach - x, y - axis])));
}

function extractControls(items: Item[], issues: string[]): Map<string, ControlArt> {
  const labels = items.filter((i): i is TextItem => i.t === "text")
    .map((t) => ({ t, rule: LABELS.find(([re]) => re.test(t.s.replace(/\s+/g, " ").trim().toLowerCase())) }))
    .filter((l) => l.rule);
  const out = new Map<string, ControlArt>();
  if (!labels.length) { issues.push("Nel file non ci sono i nomi dei comandi."); return out; }
  // solo la colonna dell'elenco: i nomi ripetuti negli esempi, più a destra, non contano
  const lx = Math.min(...labels.map((l) => l.t.x));
  const list = labels.filter((l) => l.t.x <= lx + 5);
  const right = Math.max(...list.map((l) => l.t.x));
  // i disegni a sinistra dei nomi, raggruppati; ogni gruppo va al nome che gli sta accanto:
  // il testo occupa circa [y − 1.2, y + 0.2], vince la sovrapposizione verticale maggiore
  const drawn = items.filter((it) => {
    if (it.t === "text" || it.t === "port") return false;
    const b = bbox(it);
    return b[2] <= right + 0.01 && b[0] >= lx - 40;
  });
  const rows = new Map<TextItem, Item[]>();
  for (const g of clusters(drawn)) {
    const [, y0, , y1] = boxOf(g);
    let best: TextItem | null = null, ov = 0, dist = Infinity;
    for (const { t } of list) {
      const o = Math.min(y1, t.y + 0.2) - Math.max(y0, t.y - 1.2);
      const d = Math.abs((y0 + y1) / 2 - (t.y - 0.6));
      if (o > ov + 1e-6 || (o > 0 && Math.abs(o - ov) <= 1e-6 && d < dist)) { best = t; ov = o; dist = d; }
    }
    if (best) rows.set(best, [...(rows.get(best) ?? []), ...g]);
  }
  for (const { t, rule } of list) {
    const [, key, kind] = rule!;
    const groups = clusters(rows.get(t) ?? []);
    if (!groups.length) { issues.push(`«${t.s}»: nessun disegno accanto al nome.`); continue; }
    const variants: ControlVariant[] = groups.map((g, i) => {
      // «pair»: a sinistra il disegno del lato 14, a destra quello del 12; se ce n'è uno solo è quello del 12
      const side: "14" | "12" = kind === "right" || (kind === "pair" && i === groups.length - 1) ? "12" : "14";
      return { side, notches: g.filter(isNotch).length, art: normalize(g, side) };
    });
    out.set(key, { key, label: t.s.replace(/\s+/g, " ").trim(), variants });
  }
  for (const [re, key] of LABELS) if (!out.has(key)) issues.push(`Nel file manca il comando «${re.source.replace(/[\^$()]/g, "").split("|").at(-1)}».`);
  return out;
}

/** Contenuto di una casella letto dal disegno: frecce, bocche chiuse e collegamenti senza verso. */
export function readCell(items: Item[], w: number, h: number, ports: PortArt[]): BoxItem[] | null {
  const portAt = (p: readonly number[]): string | null => {
    const top = close(p[1]!, 0, 0.05), bottom = close(p[1]!, h, 0.05);
    if (!top && !bottom) return null;
    return ports.find((q) => q.top === top && close(q.x, p[0]!, 0.15))?.name ?? null;
  };
  const out: BoxItem[] = [];
  for (const a of items) {
    if (a.t !== "arrow") continue;
    const from = portAt(a.a), to = portAt(a.b);
    if (!from || !to) return null;
    out.push(["a", from, to]);
  }
  // linee: unite se un estremo sta su un'altra linea o su un punto di giunzione
  const lines = items.filter((i) => i.t === "line") as Extract<Item, { t: "line" }>[];
  const segs = lines.map((l) => l.pts.slice(1).map((p, i) => [l.pts[i]!, p] as const));
  const onSeg = (p: readonly number[], [a, b]: readonly [readonly number[], readonly number[]]) => {
    const vx = b[0]! - a[0]!, vy = b[1]! - a[1]!, L = vx * vx + vy * vy;
    const k = L ? Math.max(0, Math.min(1, ((p[0]! - a[0]!) * vx + (p[1]! - a[1]!) * vy) / L)) : 0;
    return Math.hypot(a[0]! + k * vx - p[0]!, a[1]! + k * vy - p[1]!) < 0.03;
  };
  const parent = lines.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const ends = (l: (typeof lines)[number]) => [l.pts[0]!, l.pts.at(-1)!];
  lines.forEach((l, i) => lines.forEach((_, j) => {
    if (i !== j && ends(l).some((p) => segs[j]!.some((s) => onSeg(p, s)))) parent[find(i)] = find(j);
  }));
  for (const d of items) {
    if (d.t !== "circle" || d.fill !== "solid") continue;
    const hit = lines.map((_, i) => i).filter((i) => segs[i]!.some((s) => onSeg([d.x, d.y], s)));
    for (const i of hit.slice(1)) parent[find(i)] = find(hit[0]!);
  }
  const groups = new Map<number, Set<string>>();
  lines.forEach((l, i) => {
    const set = groups.get(find(i)) ?? new Set<string>();
    for (const p of l.pts) { const q = portAt(p); if (q) set.add(q); }
    groups.set(find(i), set);
  });
  for (const set of groups.values()) {
    const ps = [...set].sort();
    if (ps.length === 1) out.push(["x", ps[0]!]);
    else if (ps.length > 1) out.push(["c", ...ps]);
  }
  return out;
}

function extractWays(items: Item[], issues: string[]): Map<Ways, WaysArt> {
  const out = new Map<Ways, WaysArt>();
  const heads = items.filter((i): i is TextItem => i.t === "text" && /^[2-5]\s*vie$/i.test(i.s.trim()));
  const numbers = items.filter((i): i is TextItem => i.t === "text" && /^\d$/.test(i.s.trim()));
  for (const head of heads) {
    const ways = Number(head.s.trim()[0]) as Ways;
    const boxes = items.filter((i): i is Extract<Item, { t: "rect" }> => i.t === "rect" && i.x > head.x &&
      Math.abs(i.y + i.h / 2 - (head.y - 0.5)) < 1.5 && i.h >= 3).sort((a, b) => a.x - b.x);
    const tpl = boxes.find((b) => b.dash);
    if (!tpl) { issues.push(`${head.s}: manca il riquadro tratteggiato con le bocche.`); continue; }
    const { w, h } = tpl;
    // bocche: i tratti che escono dal riquadro tratteggiato, con il numero più vicino
    const ports: PortArt[] = [];
    for (const l of items) {
      if (l.t !== "line" || l.pts.length !== 2) continue;
      const a = l.pts[0]!, b = l.pts[1]!;
      if (!close(a[0]!, b[0]!) || a[0]! < tpl.x - 0.01 || a[0]! > tpl.x + w + 0.01) continue;
      const top = close(Math.max(a[1]!, b[1]!), tpl.y), bottom = close(Math.min(a[1]!, b[1]!), tpl.y + h);
      if (!top && !bottom) continue;
      const tip = top ? Math.min(a[1]!, b[1]!) : Math.max(a[1]!, b[1]!);
      const num = numbers.map((t) => ({ t, d: Math.hypot(t.x - (a[0]! - 1), t.y - tip) })).sort((p, q) => p.d - q.d)[0];
      if (!num || num.d > 2) { issues.push(`${head.s}: bocca senza numero.`); continue; }
      ports.push({ name: num.t.s.trim(), x: a[0]! - tpl.x, top, len: Math.abs(b[1]! - a[1]!), tx: num.t.x - tpl.x, ty: num.t.y - tpl.y });
    }
    const cells: CellArt[] = [];
    for (const r of boxes) {
      if (r.dash) continue;
      const inside = items.filter((i) => {
        if (i === r || i.t === "text" || i.t === "port") return false;
        const b = bbox(i);
        return b[0] >= r.x - 0.02 && b[2] <= r.x + w + 0.02 && b[1] >= r.y - 0.02 && b[3] <= r.y + h + 0.02;
      }).map((i) => mapItem(i, (x, y) => [x - r.x, y - r.y]));
      const box = readCell(inside, w, h, ports);
      if (!box) { issues.push(`${head.s}: una casella non si legge (freccia che non parte da una bocca).`); continue; }
      cells.push({ box, items: inside });
    }
    for (const c of CELLS[ways]) {
      if (!cells.some((k) => sameBox(k.box, c.items))) issues.push(`${head.s}: manca la casella «${formatBox(c.items)}» dell'elenco.`);
    }
    for (const k of cells) {
      if (!CELLS[ways].some((c) => sameBox(k.box, c.items))) issues.push(`${head.s}: la casella «${formatBox(k.box)}» del file non è nell'elenco.`);
    }
    out.set(ways, { ways, w, h, ports, cells });
  }
  return out;
}

export function extractValveArt(items: Item[]): ValveArt {
  const issues: string[] = [];
  const controls = extractControls(items, issues);
  // stadio pilota da solo («pilotato indiretto» negli esempi): la parte del solenoide pilotato attaccata alla casella
  for (const [from, to] of [["solenoid_pilot", "pilot_box"], ["solenoid_pilot_ext", "pilot_box_ext"]] as const) {
    const v = controls.get(from)?.variants.find((x) => x.side === "14") ?? controls.get(from)?.variants[0];
    const part = v?.art.items.filter((it) => bbox(it)[0] >= -3.05) ?? [];
    if (part.length) controls.set(to, { key: to, label: `pilotato indiretto${to.endsWith("ext") ? " alimentazione esterna" : ""}`, variants: [{ side: "14", notches: 0, art: piece(part) }] });
  }
  return { controls, ways: extractWays(items, issues), issues };
}

const SOURCE = parseSymbol((raw as { symbol?: unknown }).symbol ?? raw, "symbol");
/** La grafica letta dal file VALVOLE dell'editor. */
export const VALVE_ART: ValveArt = SOURCE ? extractValveArt(SOURCE.items) : { controls: new Map(), ways: new Map(), issues: ["Il file VALVOLE non si legge."] };

// --- composizione -----------------------------------------------------------------------------------------

export interface ValveArtResult { svg: string; x0: number; y0: number; w: number; h: number; notes: string[] }

/** Variante di un comando: quella del lato 14 con il numero di tacche voluto, o la più vicina. */
function variant(art: ValveArt, key: string, notches: number): ControlVariant | null {
  const c = art.controls.get(key);
  if (!c?.variants.length) return null;
  const pref = (v: ControlVariant) => Math.abs(v.notches - notches) * 10 + (v.side === "14" ? 0 : 1);
  return [...c.variants].sort((a, b) => pref(a) - pref(b))[0]!;
}

const shift = (p: ArtPiece, dx: number, dy: number): Item[] => p.items.map((it) => mapItem(it, (x, y) => [x + dx, y + dy]));
/** ingombro verso l'esterno; gli scarti sotto 0,05M (punte dei triangoli) tornano sulla griglia di 0,25M */
const width = (p: ArtPiece) => { const w = Math.max(0, -p.x0), g = snap(w, 0.25); return Math.abs(w - g) < 0.05 ? g : w; };
/**
 * Pezzi che sul lato 12 il file ripete spostati, non specchiati (esempi del file): la molla, che così ha lo stesso
 * verso dei denti, e il mantenimento in posizione, con il tratto sopra le tacche nello stesso punto.
 */
const TRANSLATED = new Set(["spring", "detent_2", "detent_3"]);
/**
 * Comandi manuali che muovono la valvola nei due versi con un solo organo (leva, pedale a bilanciere, selettore,
 * chiave, pulsante a tirare e spingere): quando i due lati hanno lo stesso, si disegna una volta sola, sul lato 14,
 * come negli esempi del file. Il lato 12 tiene solo la riga in alto (molla di centraggio).
 */
const TWO_WAY = new Set<Actuation>(["lever", "lever_detent", "pedal_double", "rotary", "rotary_knob", "key", "pushpull", "pushpull_detent"]);
export const drawnOnce = (c: ComponentData): boolean =>
  !!c.actuation_14 && c.actuation_14 === c.actuation_12 && TWO_WAY.has(c.actuation_14 as Actuation) && !c.detent_at;

/**
 * Disegno di un lato, nelle coordinate del lato 14: attacco alla casella in x = 0, verso l'esterno x < 0, y come
 * nella casella (0 in alto). Il lato 12 è lo specchio. Le parti sono separate perché nello schema si azionano a
 * parte: `main` è il comando (con stadio pilota, protezione, segnale dominante, mantenimento), `upper` la molla
 * nella riga in alto, `aux` il secondo comando, `override` il comando manuale ausiliario.
 */
export interface SideArt { main: Item[]; upper: Item[]; aux: Item[]; override: Item[]; reach: number; once: boolean }
export interface ValveComposition {
  ways: Ways; n: number; W: number; H: number;
  /** contenuto di ogni casella, nelle coordinate della casella (null se il file non la disegna) */
  cells: (Item[] | null)[];
  ports: PortArt[];
  sides: Partial<Record<"14" | "12", SideArt>>;
  notes: string[];
}

export function composeValve(c: ComponentData, art: ValveArt = VALVE_ART): ValveComposition {
  const notes: string[] = [];
  const ways = waysOf(c.function);
  const wa = art.ways.get(ways);
  const boxes = valveBoxes(c);
  const n = boxes.length;
  const W = wa?.w ?? (ways === 5 ? 6 : 4), H = wa?.h ?? 4;
  const cells = boxes.map((box) => {
    const cell = wa?.cells.find((k) => sameBox(k.box, box));
    if (!cell) notes.push(`La casella «${formatBox(box)}» non è nel file VALVOLE.`);
    return cell ? cell.items : null;
  });
  const sides: ValveComposition["sides"] = {};
  const main = H - 1, upper = 1;
  const once = drawnOnce(c);
  for (const side of n > 1 ? (["14", "12"] as const) : []) {
    const act = (c[`actuation_${side}`] ?? (side === "14" ? "solenoid" : "spring")) as Actuation;
    if ((act as string) === "none") continue; // lato ancora senza comando (anteprima della finestra)
    const part: SideArt = { main: [], upper: [], aux: [], override: [], reach: 0, once: once && side === "12" };
    const place = (into: Item[], key: string, notches: number, dx: number, axis: number, what: string): number => {
      const v = variant(art, key, notches);
      if (!v) {
        notes.push(`${what}: nel file VALVOLE non c'è il disegno, al suo posto c'è un segnaposto.`);
        into.push({ t: "rect", id: 0, x: dx - 3, y: axis - 1, w: 3, h: 2, rx: 0, fill: "none", dash: true },
          { t: "text", id: 0, x: dx - 1.5, y: axis + 0.45, s: "?", size: 1.25, al: "middle" });
        return 3;
      }
      if (notches && v.notches !== notches) notes.push(`${what}: nel file c'è il disegno con ${v.notches} tacche, non con ${notches}.`);
      // sul lato 12 alcuni pezzi sono ripetuti spostati: specchiati qui, lo specchio del lato li rimette dritti
      const p = side === "12" && TRANSLATED.has(key)
        ? piece(v.art.items.map((it) => mapItem(it, (x, y) => [v.art.x0 + v.art.x1 - x, y]))) : v.art;
      into.push(...shift(p, dx, axis));
      return width(v.art);
    };
    let x = 0;
    // segnale dominante: un riquadro alto sul lato che vince, basso sull'altro (esempi del file)
    if (c.dominant === "14" || c.dominant === "12") {
      const big = c.dominant === side;
      part.main.push({ t: "rect", id: 0, x: -1, y: big ? H - 3 : H - 1.5, w: 1, h: big ? 3 : 1.5, rx: 0, fill: "none", dash: false });
      x = 1;
    }
    const label = `Lato ${side}, ${act}`;
    const map0 = ACTUATION_ART[act];
    const detent = map0?.[1] === "n";
    if (c.detent_at === side) {
      // mantenimento in posizione: su questo lato il riquadro con una tacca per posizione
      place(part.main, n === 3 ? "detent_3" : "detent_2", n, -x, main, `${label}, mantenimento in posizione`);
    } else if (!part.once) {
      // con il mantenimento dall'altra parte la leva non ha le tacche
      const plainOpp = c.detent_at === (side === "14" ? "12" : "14");
      const map: [string, "n" | 0] | undefined = map0 && plainOpp ? [map0[0], 0] : map0;
      let mainW = 0;
      // stadio pilota («Pilotato»): il riquadro con il triangolo attaccato alla casella, il comando più in fuori;
      // con il pilotaggio pneumatico il riquadro basta da solo
      const piloted = isReturn(act) || act === "solenoid_pilot" || act === "solenoid_pilot_ext" ? undefined
        : pilotedOf(c[`piloted_${side}` as keyof ComponentData] as string | undefined);
      if (piloted) mainW = place(part.main, piloted === "ext" ? "pilot_box_ext" : "pilot_box", 0, -x, main, `${label}, stadio pilota`);
      if (act === "spring_air_return") {
        mainW = place(part.main, "air_return", 0, -x, main, label);
      } else if (piloted && act === "pilot") {
        // solo il riquadro pilota
      } else if (map) {
        mainW += place(part.main, map[0], map[1] === "n" ? n : 0, -x - mainW, main, label);
      } else {
        mainW += place(part.main, `?${act}`, 0, -x - mainW, main, `${label} (comando senza disegno nel file)`);
      }
      const guard = c[`guard_${side}` as keyof ComponentData] as string | undefined;
      if (guard === "cover" || guard === "lock") place(part.main, guard === "lock" ? "guard_lock" : "guard", 0, -x - mainW - 1, main, `${label}, protezione`);
    }
    // riga in alto: molla di centraggio (tre posizioni senza arresto), molla con un altro comando, secondo comando,
    // comando ausiliario
    let top = x;
    const extra = c[`spring_${side}` as keyof ComponentData] === "yes" && extraSpringFits(act, n);
    if (act === "spring_air_return" || extra) top += place(part.upper, "spring", 0, -top, 0, label);
    else if (n === 3 && !detent && !isReturn(act)) top += place(part.upper, "spring", 0, -top, 0, `${label}, molla di centraggio`);
    const aux = c[`aux_${side}`] as Actuation | undefined;
    if (aux && ACTUATION_ART[aux]) top += place(part.aux, ACTUATION_ART[aux]![0], 0, -top, upper, `Lato ${side}, secondo comando`);
    if (isElectric(act) && (c.override === "push" || c.override === "detent")) {
      const piloted = pilotedOf(c[`piloted_${side}` as keyof ComponentData] as string | undefined);
      const inner = act === "solenoid_pilot" || act === "solenoid_pilot_ext" || piloted ? x + 3 : x;
      place(part.override, c.override === "detent" ? "override_detent" : "override_push", 0, -Math.max(top, inner), upper, "Comando manuale ausiliario");
    }
    const all = [...part.main, ...part.upper, ...part.aux, ...part.override];
    part.reach = all.length ? Math.max(0, -boxOf(all)[0]) : 0;
    sides[side] = part;
  }
  return { ways, n, W, H, cells, ports: wa?.ports ?? [], sides, notes: [...new Set(notes)] };
}

/** Lato 12: specchio attorno al bordo destro delle caselle (x = R). */
export const mirrorSide = (items: Item[], R: number): Item[] => items.map((it) => mapItem(it, (px, py) => [R - px, py]));

/**
 * Simbolo della valvola composto con i pezzi del file. Coordinate in M: le caselle stanno tra x = 0 e
 * n × larghezza, y da 0 (in alto) all'altezza della casella.
 */
/** Il file ha il disegno di questo comando. */
export function actuationHasArt(a: string, art: ValveArt = VALVE_ART): boolean {
  const m = ACTUATION_ART[a as Actuation];
  return !!m && !!art.controls.get(m[0])?.variants.length;
}

export function valveArtSvg(c: ComponentData, art: ValveArt = VALVE_ART): ValveArtResult {
  const k = composeValve(c, art);
  const { W, H, n } = k;
  const items: Item[] = [];
  k.cells.forEach((cell, i) => {
    const x = i * W;
    items.push({ t: "rect", id: 0, x, y: 0, w: W, h: H, rx: 0, fill: "none", dash: false });
    if (cell) items.push(...cell.map((it) => mapItem(it, (px, py) => [px + x, py])));
    else items.push({ t: "text", id: 0, x: x + W / 2, y: H / 2 + 0.4, s: formatBox(valveBoxes(c)[i]!), size: 0.8, al: "middle" });
  });
  // bocche sulla casella di riposo
  const rest = boxIndex(restPosition(c), n) * W;
  for (const p of k.ports) {
    const y0 = p.top ? 0 : H, y1 = p.top ? -p.len : H + p.len;
    items.push({ t: "line", id: 0, pts: [[rest + p.x, y0], [rest + p.x, y1]], dash: false });
    items.push({ t: "text", id: 0, x: rest + p.tx, y: p.ty, s: p.name, size: 1.25 });
  }
  const R = n * W;
  for (const side of ["14", "12"] as const) {
    const s = k.sides[side];
    if (!s) continue;
    const all = [...s.main, ...s.upper, ...s.aux, ...s.override];
    items.push(...(side === "14" ? all : mirrorSide(all, R)));
  }
  const [bx0, by0, bx1, by1] = boxOf(items);
  const svg = items.map((it) => shapeSvg(it, 0.1, "currentColor")).join("");
  return { svg, x0: bx0, y0: by0, w: bx1 - bx0, h: by1 - by0, notes: k.notes.map((t) => (t.endsWith("non è nel file VALVOLE.") ? t.replace(/\.$/, ": è indicata solo con il testo.") : t)) };
}

// --- icone per i menu della finestra ------------------------------------------------------------------------

const iconSvg = (items: Item[], pad = 0.4, stub = false): string => {
  if (!items.length) return "";
  const [x0, y0, x1, y1] = boxOf(items);
  const w = x1 - x0 + 2 * pad, h = y1 - y0 + 2 * pad;
  return `<svg class="vd-icon" viewBox="${x0 - pad} ${y0 - pad} ${w} ${h}" data-w="${w}" data-h="${h}"${stub ? ` data-stub="1"` : ""} aria-hidden="true">` +
    items.map((it) => shapeSvg(it, 0.12, "currentColor")).join("") + "</svg>";
};

/** Icona di un comando come sta sul lato indicato (specchiata sul lato 12), o null se il file non ha il disegno. */
export function actuationIconSvg(a: Actuation, side: "14" | "12", art: ValveArt = VALVE_ART): string | null {
  const map = a === "spring_air_return" ? null : ACTUATION_ART[a];
  if (!map) return null;
  const v = variant(art, map[0], map[1] === "n" ? 2 : 0);
  if (!v) return null;
  // un tratto di casella dove il comando si attacca, come nei menu di FluidSIM
  const items: Item[] = [...v.art.items, { t: "line", id: 0, pts: [[0, -1.2], [0, 1.2]], dash: false }];
  return iconSvg(side === "14" ? items : items.map((it) => mapItem(it, (x, y) => [-x, y])));
}

/** Icona di un pezzo del file per chiave (per esempio «override_push»), o null se il file non lo ha. */
export function controlIconSvg(key: string, art: ValveArt = VALVE_ART): string | null {
  const v = variant(art, key, 0);
  return v ? iconSvg([...v.art.items, { t: "line", id: 0, pts: [[0, -1.2], [0, 1.2]], dash: false }]) : null;
}

/** Icona di una casella con il suo contenuto, o null se il file non la disegna. */
export function cellIconSvg(ways: Ways, box: BoxItem[], art: ValveArt = VALVE_ART): string | null {
  const wa = art.ways.get(ways);
  const cell = wa?.cells.find((k) => sameBox(k.box, box));
  if (!wa || !cell) return null;
  return iconSvg([{ t: "rect", id: 0, x: 0, y: 0, w: wa.w, h: wa.h, rx: 0, fill: "none", dash: false }, ...cell.items], 0.3);
}
