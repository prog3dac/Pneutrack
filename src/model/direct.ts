/**
 * Collegamenti diretti: due porte di componenti diversi messe a contatto (stesso punto,
 * rivolte una verso l'altra) sono collegate senza una linea in mezzo, come una valvola
 * montata sul cilindro o su una basetta.
 *
 * Nel file un collegamento diretto è un collegamento normale (`{from, to}`, senza tubo né
 * pieghe): per il modello e la simulazione è una linea ideale, le due porte sono nella
 * stessa rete con volume trascurabile. Diretto è solo un fatto di disegno: le porte
 * coincidono, quindi non si traccia nessuna linea. Se poi i componenti si allontanano, il
 * collegamento resta e torna a vedersi come una linea.
 */
import type { ConnectionData } from "./circuit";
import type { Dir } from "./route";

export interface PlacedPort {
  /** riferimento "componente.porta" */
  ref: string;
  x: number;
  y: number;
  dir: Dir;
  /** morsetto elettrico: si unisce solo a un altro morsetto */
  electric?: boolean;
  /** punto di connessione (junction): escluso, ha già il suo modo di collegarsi */
  junction?: boolean;
}

/** tolleranza sulla posizione, in unità dello schema (le porte stanno sui nodi della griglia) */
const EPS = 0.5;

const compOf = (ref: string) => ref.slice(0, ref.lastIndexOf("."));

/** Le due porte sono a contatto: stesso punto e direzioni opposte (una entra nell'altra). */
export function touching(a: Pick<PlacedPort, "x" | "y" | "dir">, b: Pick<PlacedPort, "x" | "y" | "dir">): boolean {
  return Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS &&
    a.dir[0] === -b.dir[0] && a.dir[1] === -b.dir[1];
}

const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/**
 * Coppie di porte a contatto da collegare: componenti diversi, stesso genere (pneumatico o
 * elettrico), non già collegate tra loro. Con `moved`, solo le coppie in cui un componente è
 * stato spostato e l'altro no (quelle tra componenti spostati insieme non cambiano).
 */
export function touchingPairs(ports: PlacedPort[], connections: ConnectionData[], moved?: Iterable<string>): [string, string][] {
  const mv = moved ? new Set(moved) : null;
  const linked = new Set(connections.map((c) => key(c.from, c.to)));
  const out: [string, string][] = [];
  const cand = ports.filter((p) => !p.junction);
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      const a = cand[i]!, b = cand[j]!;
      const ca = compOf(a.ref), cb = compOf(b.ref);
      if (ca === cb || !!a.electric !== !!b.electric || !touching(a, b)) continue;
      if (mv && mv.has(ca) === mv.has(cb)) continue;
      if (linked.has(key(a.ref, b.ref))) continue;
      linked.add(key(a.ref, b.ref));
      out.push([a.ref, b.ref]);
    }
  }
  return out;
}

/** Il collegamento unisce due porte a contatto (si disegna senza linea)? */
export function isDirect(c: ConnectionData, pos: (ref: string) => Pick<PlacedPort, "x" | "y" | "dir"> | null): boolean {
  const a = pos(c.from), b = pos(c.to);
  return !!a && !!b && touching(a, b);
}
