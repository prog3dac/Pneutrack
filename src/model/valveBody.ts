/**
 * Corpo delle valvole distributrici: numero di vie, porte e contenuto di ogni casella.
 *
 * Una casella è un elenco di elementi: `["a", da, a]` è un passaggio (freccia) tra due porte, `["x", porta]`
 * una porta chiusa (tratto a T), `["c", p1, p2, …]` porte collegate tra loro senza verso (linee e punti di
 * giunzione, ISO 1219-1 8.3.5–8.3.9 e 501V2): nel testo `1-2-3`. Le caselle vanno da sinistra (lato 14) a destra (lato 12); con tre caselle
 * la centrale è quella di riposo. Simbolo (ui/symbols.ts) e simulazione (sim/network.ts) leggono le stesse
 * caselle: quello che si disegna è quello che si simula.
 *
 * Nel file dello schema un corpo personalizzato si scrive nel campo `boxes` della valvola, una casella dopo
 * l'altra separate da `|`: `"1>4 2>3 x5 | 1>2 4>5 x3"`.
 */
import type { PortKind } from "./components";

export type BoxItem = ["a", string, string] | ["x", string] | ["c", ...string[]];
export type Ways = 2 | 3 | 4 | 5;
/** Casella attiva: lato 14, lato 12 o centrale (riposo delle valvole a tre posizioni). */
export type BoxPosition = "14" | "12" | "0";

export const WAYS: Ways[] = [2, 3, 4, 5];

/** Porte per numero di vie (numerazione ISO 5599). */
export const WAY_PORTS: Record<Ways, [string, PortKind][]> = {
  2: [["1", "supply"], ["2", "work"]],
  3: [["1", "supply"], ["2", "work"], ["3", "exhaust"]],
  4: [["1", "supply"], ["2", "work"], ["4", "work"], ["3", "exhaust"]],
  5: [["1", "supply"], ["2", "work"], ["4", "work"], ["3", "exhaust"], ["5", "exhaust"]],
};

/** Funzioni normalizzate, con il loro contenuto (da sinistra, lato 14, a destra, lato 12). */
export const STANDARD_BOXES: Record<string, BoxItem[][]> = {
  "2/2": [[["a", "1", "2"]], [["x", "1"], ["x", "2"]]],
  "3/2": [[["a", "1", "2"], ["x", "3"]], [["a", "2", "3"], ["x", "1"]]],
  "4/2": [[["a", "1", "4"], ["a", "2", "3"]], [["a", "1", "2"], ["a", "4", "3"]]],
  // tre posizioni: la centrale è quella di riposo (centro chiuso, o utilizzi in scarico)
  "3/3": [[["a", "1", "2"], ["x", "3"]], [["x", "1"], ["x", "2"], ["x", "3"]], [["a", "2", "3"], ["x", "1"]]],
  "4/3": [
    [["a", "1", "4"], ["a", "2", "3"]],
    [["x", "1"], ["x", "2"], ["x", "3"], ["x", "4"]],
    [["a", "1", "2"], ["a", "4", "3"]],
  ],
  // centri con le porte riunite: linee e punto di giunzione, come nelle caselle di base (simboli-base/valvole)
  "4/3E": [
    [["a", "1", "4"], ["a", "2", "3"]],
    [["c", "2", "3", "4"], ["x", "1"]],
    [["a", "1", "2"], ["a", "4", "3"]],
  ],
  // nelle 5 vie lo scarico che non lavora in una posizione è chiuso: 5 col lato 14, 3 col lato 12 (ISO 1219-1)
  "5/2": [[["a", "1", "4"], ["a", "2", "3"], ["x", "5"]], [["a", "1", "2"], ["a", "4", "5"], ["x", "3"]]],
  "5/3": [
    [["a", "1", "4"], ["a", "2", "3"], ["x", "5"]],
    [["x", "1"], ["x", "2"], ["x", "3"], ["x", "4"], ["x", "5"]],
    [["a", "1", "2"], ["a", "4", "5"], ["x", "3"]],
  ],
  "5/3E": [
    [["a", "1", "4"], ["a", "2", "3"], ["x", "5"]],
    [["a", "4", "5"], ["a", "2", "3"], ["x", "1"]],
    [["a", "1", "2"], ["a", "4", "5"], ["x", "3"]],
  ],
  "5/3P": [
    [["a", "1", "4"], ["a", "2", "3"], ["x", "5"]],
    [["c", "1", "2", "4"], ["x", "3"], ["x", "5"]],
    [["a", "1", "2"], ["a", "4", "5"], ["x", "3"]],
  ],
};

/** Una casella normalizzata da scegliere nel configuratore. */
export interface Cell { label: string; items: BoxItem[] }

const cell = (label: string, text: string): Cell => ({ label, items: parseBox(text) });

/**
 * Caselle ISO 1219-1 per numero di vie, nell'ordine in cui compaiono nel configuratore: sono le caselle di base
 * disegnate nel file «valvole» dell'editor dei simboli (2 vie 2, 3 vie 5, 4 vie 15, 5 vie 7).
 */
export const CELLS: Record<Ways, Cell[]> = {
  2: [
    cell("1→2 aperta", "1>2"),
    cell("chiusa", "x1 x2"),
  ],
  3: [
    cell("1→2, 3 chiusa", "1>2 x3"),
    cell("2→3, 1 chiusa", "2>3 x1"),
    cell("1, 2 e 3 collegate", "1-2-3"),
    cell("tutte chiuse", "x1 x2 x3"),
    cell("1–3 collegate, 2 chiusa", "1-3 x2"),
  ],
  4: [
    cell("tutte chiuse", "x1 x2 x3 x4"),
    cell("1, 2 e 3 collegate, 4 chiusa", "1-2-3 x4"),
    cell("1, 3 e 4 collegate, 2 chiusa", "1-3-4 x2"),
    cell("centro in scarico: 2, 3 e 4 collegate, 1 chiusa", "2-3-4 x1"),
    cell("centro in pressione: 1, 2 e 4 collegate, 3 chiusa", "1-2-4 x3"),
    cell("1→4, 2→3", "1>4 2>3"),
    cell("1→2, 4→3", "1>2 4>3"),
    cell("2→3, 1 e 4 chiuse", "2>3 x1 x4"),
    cell("4→1, 2 e 3 chiuse", "4>1 x2 x3"),
    cell("4→3, 1 e 2 chiuse", "4>3 x1 x2"),
    cell("1→2, 3 e 4 chiuse", "1>2 x3 x4"),
    cell("ricircolo: 1–3 collegate, 2 e 4 chiuse", "1-3 x2 x4"),
    cell("2–4 collegate, 1 e 3 chiuse", "2-4 x1 x3"),
    cell("2–4 e 1–3 collegate", "2-4 1-3"),
    cell("tutte collegate (centro aperto)", "1-2-3-4"),
  ],
  5: [
    cell("tutte chiuse", "x1 x2 x3 x4 x5"),
    cell("1→4, 2→3, 5 chiusa", "1>4 2>3 x5"),
    cell("1→2, 4→5, 3 chiusa", "1>2 4>5 x3"),
    cell("centro in scarico: 2→3, 4→5, 1 chiusa", "4>5 2>3 x1"),
    cell("2–4 collegate, 1, 3 e 5 collegate", "2-4 1-3-5"),
    cell("centro in pressione: 1, 2 e 4 collegate, 3 e 5 chiuse", "1-2-4 x3 x5"),
    cell("tutte collegate (centro aperto)", "1-2-3-4-5"),
  ],
};

/** Numero di vie di una funzione: "5/3E" → 5 (2 se la funzione non è leggibile). */
export function waysOf(fn: string | undefined): Ways {
  const w = Number(/^([2-5])\//.exec(fn ?? "")?.[1]);
  return (WAYS.includes(w as Ways) ? w : 5) as Ways;
}

/** Numero di posizioni di una funzione: "5/3E" → 3. */
export const positionsOf = (fn: string | undefined): number => Number(/^\d\/(\d)/.exec(fn ?? "")?.[1]) || 2;

/** Una casella scritta come testo ("1>4 2>3 x5"), senza controllare le porte. */
export function parseBox(text: string): BoxItem[] {
  const out: BoxItem[] = [];
  for (const tok of text.split(/[\s,;]+/).filter(Boolean)) {
    const a = /^(\d+)>(\d+)$/.exec(tok);
    const x = /^x(\d+)$/i.exec(tok);
    const c = /^\d+(?:-\d+)+$/.test(tok) ? tok.split("-") : null;
    if (a) out.push(["a", a[1]!, a[2]!]);
    else if (c) out.push(["c", ...c]);
    else if (x) out.push(["x", x[1]!]);
    else throw new Error(`elemento '${tok}' non valido (atteso per esempio '1>2', '1-2-3' o 'x3')`);
  }
  return out;
}

/** Corpo personalizzato dal testo del file, controllato per il numero di vie. Lancia un Error leggibile. */
export function parseBoxes(text: string, ways: Ways): BoxItem[][] {
  const boxes = text.split("|").map((b) => parseBox(b));
  if (boxes.length < 1 || boxes.length > 3) throw new Error(`servono da 1 a 3 caselle, ne sono scritte ${boxes.length}`);
  const ports = new Set(WAY_PORTS[ways].map(([n]) => n));
  boxes.forEach((box, i) => {
    for (const it of box) {
      for (const p of it.slice(1)) {
        if (!ports.has(p)) throw new Error(`casella ${i + 1}: la porta ${p} non esiste in una valvola a ${ways} vie`);
      }
      if (it[0] === "a" && it[1] === it[2]) throw new Error(`casella ${i + 1}: passaggio dalla porta ${it[1]} a sé stessa`);
      if (it[0] === "c" && new Set(it.slice(1)).size !== it.length - 1) {
        throw new Error(`casella ${i + 1}: collegamento con una porta ripetuta`);
      }
    }
  });
  return boxes;
}

const itemText = (it: BoxItem) =>
  (it[0] === "a" ? `${it[1]}>${it[2]}` : it[0] === "c" ? it.slice(1).join("-") : `x${it[1]}`);
export const formatBox = (box: BoxItem[]): string => box.map(itemText).join(" ");
export const formatBoxes = (boxes: BoxItem[][]): string => boxes.map(formatBox).join(" | ");

/** Due caselle hanno lo stesso contenuto (l'ordine degli elementi, e delle porte di un collegamento, non conta). */
export const sameBox = (a: BoxItem[], b: BoxItem[]): boolean => {
  const norm = (it: BoxItem) => (it[0] === "c" ? ["c", ...it.slice(1).sort()].slice(1).join("-") : itemText(it));
  const k = (box: BoxItem[]) => box.map(norm).sort().join(" ");
  return k(a) === k(b);
};

/** Caselle di una valvola: quelle personalizzate, se valide, altrimenti quelle della funzione normalizzata. */
export function valveBoxes(c: { function?: string; boxes?: string }): BoxItem[][] {
  if (c.boxes) {
    try { return parseBoxes(c.boxes, waysOf(c.function)); } catch { /* segnalato dalla validazione */ }
  }
  return STANDARD_BOXES[c.function ?? "5/2"] ?? STANDARD_BOXES["5/2"]!;
}

/** Posizione corrispondente alla casella `index` di una valvola con `count` caselle. */
export const boxPosition = (index: number, count: number): BoxPosition =>
  count === 1 ? "0" : index === 0 ? "14" : index === count - 1 ? "12" : "0";

/** Indice della casella di una posizione. */
export const boxIndex = (pos: BoxPosition, count: number): number =>
  (count === 1 ? 0 : pos === "14" ? 0 : pos === "12" ? count - 1 : 1);

/**
 * Porta comune di un collegamento senza verso: l'alimentazione 1 se c'è, altrimenti lo scarico 3 o 5, altrimenti
 * la prima. In simulazione ogni altra porta ha un passaggio verso di lei, con la conduttanza della valvola: così
 * «2-3-4» (centro in scarico) vale come le frecce 2→3 e 4→3 e «1-2-4» (centro in pressione) come 1→2 e 1→4.
 */
export function junctionHub(ports: string[]): string {
  return ["1", "3", "5"].find((p) => ports.includes(p)) ?? ports[0]!;
}

/** Passaggi aperti in ogni posizione, letti dalle caselle (le frecce, senza verso: l'aria va nei due sensi). */
export function boxPaths(boxes: BoxItem[][]): Partial<Record<BoxPosition, [string, string][]>> {
  const out: Partial<Record<BoxPosition, [string, string][]>> = {};
  boxes.forEach((box, i) => {
    const pairs: [string, string][] = [];
    for (const it of box) {
      if (it[0] === "a") pairs.push([it[1], it[2]]);
      else if (it[0] === "c") {
        // porte collegate senza verso: un passaggio da ogni porta alla porta comune (vedi junctionHub)
        const ports = it.slice(1), hub = junctionHub(ports);
        for (const p of ports) if (p !== hub) pairs.push([hub, p]);
      }
    }
    if (pairs.length) out[boxPosition(i, boxes.length)] = pairs;
  });
  return out;
}
