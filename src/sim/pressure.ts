/**
 * Pressioni della rete a un passo di calcolo, con il metodo di Eulero implicito.
 *
 * Un nodo piccolo tra due passaggi grandi è rigido: si riempie in pochi microsecondi, e un metodo esplicito a
 * passo fisso vi trova pressioni e portate che non esistono. Qui le portate del passo dipendono dalle pressioni di
 * fine passo: per ogni nodo libero
 *
 *   p⁺ = p (V/V⁺)ⁿ + n R T Δt / V⁺ · Σ ṁ(p⁺)
 *
 * Il sistema si risolve con Newton. Le portate restituite sono quelle linearizzate dell'ultima iterazione, che
 * chiudono il bilancio di massa di ogni nodo: quello che si conta è l'aria che ha davvero spostato le pressioni.
 */
import { BAR, P_ATM, RHO_ANR, T_REF } from "../solver/constants";
import type { SimNetwork } from "./network";

/** sotto questa differenza relativa di pressione la portata è lineare (moto laminare), come nella ISO 6358-3 */
export const LAMINAR_RATIO = 0.999;
/** Newton si ferma quando nessuna pressione cambia più di tanto [Pa] */
const TOLERANCE = 1;
const MAX_ITERATIONS = 40;
/** oltre queste iterazioni la correzione si dimezza, oltre il doppio diventa un quarto: due aperture che si inseguono non oscillano */
const DAMP_AFTER = 8;
/** pressione assoluta minima [Pa] */
const P_MIN = 100;
/** tratto in cui un riduttore si chiude [Pa] */
const REGULATOR_BAND = 0.1 * BAR;
/** incremento per la derivata delle aperture che dipendono dalle pressioni [Pa] */
const GATE_STEP = 5;

/** Fattorizzazione LU senza pivot su una struttura fissa: l'ordine e il riempimento si calcolano una volta sola. */
class SparseLU {
  readonly values: Float64Array;
  /** posizione in `values` di riga·n + colonna */
  private readonly at = new Map<number, number>();
  private readonly order: number[];
  private readonly diag: Int32Array;
  /** per ogni pivot: righe da eliminare (riga, posizione di L) e colonne (colonna, posizione di U) */
  private readonly rows: Int32Array[] = [];
  private readonly lower: Int32Array[] = [];
  private readonly upper: Int32Array[] = [];
  /** per ogni pivot, le posizioni aggiornate: righe × colonne */
  private readonly target: Int32Array[] = [];

  constructor(readonly n: number, pairs: Iterable<readonly [number, number]>) {
    const adj = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of pairs) if (a !== b) { adj[a]!.add(b); adj[b]!.add(a); }
    // grado minimo: nelle reti pneumatiche, quasi alberi, il riempimento è quasi nullo
    const left = new Set(adj.keys());
    this.order = [];
    const slot = (r: number, c: number) => {
      const k = r * n + c;
      let i = this.at.get(k);
      if (i === undefined) this.at.set(k, i = this.at.size);
      return i;
    };
    this.diag = new Int32Array(n);
    for (let i = 0; i < n; i++) this.diag[i] = slot(i, i);
    while (left.size) {
      let p = -1;
      for (const i of left) if (p < 0 || adj[i]!.size < adj[p]!.size) p = i;
      const near = [...adj[p]!];
      left.delete(p);
      this.order.push(p);
      this.rows.push(Int32Array.from(near));
      this.lower.push(Int32Array.from(near, (r) => slot(r, p)));
      this.upper.push(Int32Array.from(near, (c) => slot(p, c)));
      this.target.push(Int32Array.from(near.flatMap((r) => near.map((c) => slot(r, c)))));
      for (const r of near) {
        adj[r]!.delete(p);
        for (const c of near) if (c !== r) adj[r]!.add(c);
      }
    }
    this.values = new Float64Array(this.at.size);
  }

  /** posizione dell'elemento (riga, colonna), che deve far parte della struttura */
  slot(r: number, c: number): number { return this.at.get(r * this.n + c)!; }

  /** Risolve A·x = b; `values` e `b` vengono sovrascritti, x resta in `b`. */
  solve(b: Float64Array): void {
    const { values: v, order, diag, rows, lower, upper, target } = this;
    for (let k = 0; k < order.length; k++) {
      const p = order[k]!, d = v[diag[p]!]!, R = rows[k]!, L = lower[k]!, U = upper[k]!, T = target[k]!, m = R.length;
      for (let i = 0; i < m; i++) {
        const l = v[L[i]!]! / d;
        if (l === 0) continue;
        for (let j = 0; j < m; j++) { const t = T[i * m + j]!; v[t] = v[t]! - l * v[U[j]!]!; }
        b[R[i]!] = b[R[i]!]! - l * b[p]!;
      }
    }
    for (let k = order.length - 1; k >= 0; k--) {
      const p = order[k]!, R = rows[k]!, U = upper[k]!;
      let s = b[p]!;
      for (let j = 0; j < R.length; j++) s -= v[U[j]!]! * b[R[j]!]!;
      b[p] = s / v[diag[p]!]!;
    }
  }
}

/** Nodi letti da una funzione delle pressioni. */
function nodesRead(fn: (P: ArrayLike<number>) => number, nodeCount: number): number[] {
  const seen = new Set<number>();
  const spy = new Proxy(new Float64Array(nodeCount).fill(P_ATM), {
    get(t, key) {
      if (typeof key === "string" && /^\d+$/.test(key)) seen.add(Number(key));
      return Reflect.get(t, key) as unknown;
    },
  });
  fn(spy);
  return [...seen];
}

export class PressureSolver {
  /** portata media di ogni orifizio nell'ultimo passo, positiva da a verso b [kg/s] */
  readonly flow: Float64Array;
  /** iterazioni dell'ultimo passo */
  iterations = 0;
  private readonly free: number[] = [];
  /** posizione del nodo tra quelli liberi, −1 se la pressione è imposta */
  private readonly index: Int32Array;
  private readonly lu: SparseLU;
  private readonly diag: Int32Array;
  /** posizioni nella matrice di (a,a), (a,b), (b,a), (b,b) per ogni orifizio, −1 se il nodo è imposto */
  private readonly slots: Int32Array;
  /** nodi da cui dipende l'apertura di ogni orifizio, con le posizioni (a, nodo) e (b, nodo) */
  private readonly gates: ({ node: number; sa: number; sb: number }[] | undefined)[];
  private readonly da: Float64Array;
  private readonly db: Float64Array;
  private readonly gateSlope: Float64Array[];
  private readonly rhs: Float64Array;
  private readonly delta: Float64Array;
  private readonly start: Float64Array;
  // uscita di `orifice`: portata e derivate rispetto alle due pressioni
  private m = 0;
  private ga = 0;
  private gb = 0;

  constructor(private readonly net: SimNetwork) {
    const N = net.nodeCount, O = net.orifices;
    this.index = new Int32Array(N).fill(-1);
    for (let n = 0; n < N; n++) if (!net.fixed.has(n)) { this.index[n] = this.free.length; this.free.push(n); }
    const ix = this.index;
    const reads = O.map((o) => (o.gate ? nodesRead(o.gate, N) : undefined));
    const pairs: [number, number][] = [];
    const pair = (a: number, b: number) => { if (ix[a]! >= 0 && ix[b]! >= 0) pairs.push([ix[a]!, ix[b]!]); };
    O.forEach((o, k) => { pair(o.a, o.b); for (const n of reads[k] ?? []) { pair(o.a, n); pair(o.b, n); } });
    this.lu = new SparseLU(this.free.length, pairs);
    const slot = (r: number, c: number) => (ix[r]! >= 0 && ix[c]! >= 0 ? this.lu.slot(ix[r]!, ix[c]!) : -1);
    this.diag = Int32Array.from(this.free, (_, i) => this.lu.slot(i, i));
    this.slots = Int32Array.from(O.flatMap((o) => [slot(o.a, o.a), slot(o.a, o.b), slot(o.b, o.a), slot(o.b, o.b)]));
    this.gates = O.map((o, k) => reads[k]?.map((node) => ({ node, sa: slot(o.a, node), sb: slot(o.b, node) })));
    this.gateSlope = O.map((_, k) => new Float64Array(reads[k]?.length ?? 0));
    this.flow = new Float64Array(O.length);
    this.da = new Float64Array(O.length);
    this.db = new Float64Array(O.length);
    this.rhs = new Float64Array(this.free.length);
    this.delta = new Float64Array(N);
    this.start = new Float64Array(N);
  }

  /** Portata ISO 6358 da `pa` a `pb` e sue derivate, in `m`, `ga`, `gb`. */
  private orifice(pa: number, pb: number, C: number, b: number, k: number): void {
    const forward = pa >= pb, pu = forward ? pa : pb, pd = forward ? pb : pa;
    const c = C * k, r = pu > 0 ? pd / pu : 1;
    let m: number, gu: number, gd: number;
    if (r <= b) {
      m = c * pu; gu = c; gd = 0;
    } else {
      const limit = Math.max(LAMINAR_RATIO, 1 - 0.01 * (1 - b)), w = 1 - b;
      if (r < limit) {
        const x = (r - b) / w, s = Math.sqrt(1 - x * x);
        m = c * pu * s; gd = (-c * x) / (s * w); gu = c * s - gd * r;
      } else {
        const x = (limit - b) / w;
        gu = (c * Math.sqrt(1 - x * x)) / (1 - limit); gd = -gu; m = gu * (pu - pd);
      }
    }
    if (forward) { this.m = m; this.ga = gu; this.gb = gd; } else { this.m = -m; this.ga = -gd; this.gb = -gu; }
  }

  /**
   * Avanza le pressioni `P` (assolute, di tutti i nodi) di `h` secondi. `target` è la pressione che ogni nodo avrebbe
   * senza portate (solo la variazione di volume), `gain` quanto sale per ogni kg/s in ingresso [Pa·s/kg],
   * `conductance` la C di ogni orifizio in questo passo (0 = chiuso). False se il calcolo non converge: `P` torna
   * com'era.
   */
  step(P: Float64Array, target: Float64Array, gain: Float64Array, conductance: Float64Array): boolean {
    const { net, free, lu, slots, flow, da, db, rhs, delta, diag, index: ix } = this;
    const k0 = RHO_ANR * Math.sqrt(T_REF / net.temperature), O = net.orifices;
    this.start.set(P);
    for (let it = 1; it <= MAX_ITERATIONS; it++) {
      const v = lu.values.fill(0);
      for (let i = 0; i < free.length; i++) {
        const n = free[i]!, a = 1 / gain[n]!;
        v[diag[i]!] = a;
        rhs[i] = (target[n]! - P[n]!) * a;
      }
      for (let k = 0; k < O.length; k++) {
        const C = conductance[k]!;
        flow[k] = 0; da[k] = 0; db[k] = 0;
        if (C <= 0) continue;
        const o = O[k]!, boost = o.boost ?? 1;
        const pa = o.boost ? P_ATM + boost * (P[o.a]! - P_ATM) : P[o.a]!, pb = P[o.b]!;
        if (o.oneWay && pa <= pb) continue;
        this.orifice(pa, pb, C, o.bcrit, k0);
        let m = this.m, ga = this.ga * boost, gb = this.gb;
        const gate = this.gates[k];
        if (gate) {
          const g = o.gate!(P), slope = this.gateSlope[k]!;
          for (let j = 0; j < gate.length; j++) {
            const { node } = gate[j]!, p = P[node]!;
            slope[j] = 0;
            if (ix[node]! < 0) continue;
            P[node] = p + GATE_STEP;
            slope[j] = (m * (o.gate!(P) - g)) / GATE_STEP;
            P[node] = p;
          }
          m *= g; ga *= g; gb *= g;
        }
        const limit = o.limitFn ? o.limitFn(P) : o.limit;
        if (limit !== undefined) {
          // riduttore: solo a→b, chiusura progressiva nell'ultimo tratto prima della taratura
          const open = m > 0 ? Math.min(1, Math.max(0, (limit - pb) / REGULATOR_BAND)) : 0;
          gb = open * gb - (open > 0 && open < 1 ? m / REGULATOR_BAND : 0);
          m *= open; ga *= open;
        }
        flow[k] = m; da[k] = ga; db[k] = gb;
        const ia = ix[o.a]!, ib = ix[o.b]!, s = 4 * k;
        if (ia >= 0) { rhs[ia] = rhs[ia]! - boost * m; v[slots[s]!] = v[slots[s]!]! + boost * ga; }
        if (ib >= 0) { rhs[ib] = rhs[ib]! + m; v[slots[s + 3]!] = v[slots[s + 3]!]! - gb; }
        if (ia >= 0 && ib >= 0) {
          v[slots[s + 1]!] = v[slots[s + 1]!]! + boost * gb;
          v[slots[s + 2]!] = v[slots[s + 2]!]! - ga;
        }
        if (gate) {
          const slope = this.gateSlope[k]!;
          for (let j = 0; j < gate.length; j++) {
            const { sa, sb } = gate[j]!;
            if (sa >= 0) v[sa] = v[sa]! + boost * slope[j]!;
            if (sb >= 0) v[sb] = v[sb]! - slope[j]!;
          }
        }
      }
      lu.solve(rhs);
      let worst = 0;
      const damp = it > 2 * DAMP_AFTER ? 0.25 : it > DAMP_AFTER ? 0.5 : 1;
      for (let i = 0; i < free.length; i++) worst = Math.max(worst, Math.abs(rhs[i]!));
      if (!Number.isFinite(worst)) break;
      const last = worst <= TOLERANCE;
      for (let i = 0; i < free.length; i++) {
        const n = free[i]!, d = last ? rhs[i]! : damp * rhs[i]!;
        delta[n] = d;
        P[n] = Math.max(P_MIN, P[n]! + d);
      }
      if (!last) continue;
      for (let k = 0; k < O.length; k++) {
        const o = O[k]!;
        let m = flow[k]! + da[k]! * (delta[o.a] ?? 0) + db[k]! * delta[o.b]!;
        const gate = this.gates[k];
        if (gate && conductance[k]! > 0 && (m !== 0 || da[k] !== 0)) {
          for (let j = 0; j < gate.length; j++) m += this.gateSlope[k]![j]! * delta[gate[j]!.node]!;
        }
        flow[k] = m;
      }
      this.iterations = it;
      return true;
    }
    P.set(this.start);
    flow.fill(0);
    this.iterations = MAX_ITERATIONS;
    return false;
  }
}
