import { describe, expect, it } from "vitest";
import { geometry } from "../src/ui/symbols";
import { ACTUATIONS, typeList, type ComponentData } from "../src/model/components";

/*
 * Nel disegno ogni linea esce dalla porta nella direzione della porta: la porta deve stare alla fine di un
 * tratto del simbolo che arriva da dentro sulla stessa retta, così linea e simbolo restano allineati.
 * Si leggono i tratti dall'SVG del simbolo (line, path, rect, polyline) con le trasformazioni dei gruppi.
 */
type P = [number, number];
type Seg = [P, P, string];
type M = [number, number, number, number, number, number]; // a b c d e f
const mul = (m: M, n: M): M => [m[0]*n[0]+m[2]*n[1], m[1]*n[0]+m[3]*n[1], m[0]*n[2]+m[2]*n[3], m[1]*n[2]+m[3]*n[3], m[0]*n[4]+m[2]*n[5]+m[4], m[1]*n[4]+m[3]*n[5]+m[5]];
const ap = (m: M, [x, y]: P): P => [m[0]*x+m[2]*y+m[4], m[1]*x+m[3]*y+m[5]];
function parseTf(t: string): M {
  let m: M = [1,0,0,1,0,0];
  for (const [, f, a] of t.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = a!.split(/[\s,]+/).filter(Boolean).map(Number);
    let n: M = [1,0,0,1,0,0];
    if (f === "translate") n = [1,0,0,1,v[0]!, v[1] ?? 0];
    else if (f === "scale") n = [v[0]!,0,0,v[1] ?? v[0]!,0,0];
    else if (f === "rotate") { const r = v[0]! * Math.PI/180, c = Math.cos(r), s = Math.sin(r); n = [c,s,-s,c,0,0];
      if (v.length === 3) n = mul(mul([1,0,0,1,v[1]!,v[2]!], n), [1,0,0,1,-v[1]!,-v[2]!]); }
    else if (f === "matrix") n = v as M;
    m = mul(m, n);
  }
  return m;
}
function pathSegs(d: string): [P,P][] {
  const toks = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: [P,P][] = []; let i = 0, cmd = "", cur: P = [0,0], start: P = [0,0];
  const num = () => Number(toks[i++]);
  while (i < toks.length) {
    if (/[a-zA-Z]/.test(toks[i]!)) cmd = toks[i++]!;
    const rel = cmd === cmd.toLowerCase(); const C = cmd.toUpperCase();
    const pt = (): P => { const x = num(), y = num(); return rel ? [cur[0]+x, cur[1]+y] : [x, y]; };
    if (C === "M") { cur = pt(); start = cur; cmd = rel ? "l" : "L"; }
    else if (C === "L") { const q = pt(); out.push([cur, q]); cur = q; }
    else if (C === "H") { const x = num(); const q: P = [rel ? cur[0]+x : x, cur[1]]; out.push([cur,q]); cur = q; }
    else if (C === "V") { const y = num(); const q: P = [cur[0], rel ? cur[1]+y : y]; out.push([cur,q]); cur = q; }
    else if (C === "Z") { out.push([cur, start]); cur = start; }
    else if (C === "C") { const c1 = pt(), c2 = pt(), q = pt(); out.push([cur,c1]); out.push([c2,q]); cur = q; }
    else if (C === "S" || C === "Q") { const c = pt(), q = pt(); out.push([c,q]); out.push([cur,c]); cur = q; }
    else if (C === "T") { const q = pt(); cur = q; }
    else if (C === "A") { num(); num(); num(); num(); num(); const q = pt(); out.push([cur,q]); cur = q; } // arco: corda (approssimazione)
    else { i++; }
  }
  return out;
}
function segments(svg: string): Seg[] {
  const out: Seg[] = []; const stack: M[] = [[1,0,0,1,0,0]];
  for (const [tag] of svg.matchAll(/<\/?[a-zA-Z][^>]*>/g)) {
    const top = stack[stack.length-1]!;
    if (tag.startsWith("</")) { if (tag.startsWith("</g")) stack.pop(); continue; }
    const name = tag.match(/^<(\w+)/)![1]!;
    const attr = (k: string) => tag.match(new RegExp(`\\s${k}="([^"]*)"`))?.[1];
    const tf = attr("transform"); const m = tf ? mul(top, parseTf(tf)) : top;
    const cls = attr("class") ?? "";
    if (name === "g") { if (!tag.endsWith("/>")) stack.push(m); continue; }
    const add = (a: P, b: P) => out.push([ap(m,a), ap(m,b), name + (cls ? "." + cls : "")]);
    const n = (k: string) => Number(attr(k) ?? 0);
    if (name === "line") add([n("x1"),n("y1")],[n("x2"),n("y2")]);
    else if (name === "path") for (const [a,b] of pathSegs(attr("d") ?? "")) add(a,b);
    else if (name === "polyline" || name === "polygon") { const v = (attr("points") ?? "").split(/[\s,]+/).filter(Boolean).map(Number); for (let k=0;k+3<v.length;k+=2) add([v[k]!,v[k+1]!],[v[k+2]!,v[k+3]!]); if (name==="polygon"&&v.length>=4) add([v[v.length-2]!,v[v.length-1]!],[v[0]!,v[1]!]); }
    else if (name === "rect") { const x=n("x"),y=n("y"),w=n("width"),h=n("height"); add([x,y],[x+w,y]); add([x+w,y],[x+w,h+y]); add([x+w,y+h],[x,y+h]); add([x,y+h],[x,y]); }
  }
  return out;
}


/** Varianti: opzioni predefinite, preset, ogni opzione da sola e a coppie, ogni coppia di comandi delle valvole. */
function variants(): ComponentData[] {
  const out: ComponentData[] = [];
  for (const d of typeList()) {
    const base: ComponentData = { id: "X", type: d.type };
    for (const o of d.options ?? []) (base as unknown as Record<string, string>)[o.name] = o.default;
    out.push(base);
    for (const p of d.presets ?? []) out.push({ ...base, ...p.options, params: p.params });
    const os = d.options ?? [];
    for (const o of os) for (const [v] of o.choices) out.push({ ...base, [o.name]: v });
    for (let i = 0; i < os.length; i++) for (let j = i + 1; j < os.length; j++)
      for (const [a] of os[i]!.choices) for (const [b] of os[j]!.choices) out.push({ ...base, [os[i]!.name]: a, [os[j]!.name]: b });
    if (os.some((o) => o.name === "actuation_14")) {
      for (const a14 of ACTUATIONS) for (const a12 of ACTUATIONS) out.push({ ...base, actuation_14: a14, actuation_12: a12 });
    }
  }
  return out;
}

/** Nel foglio TRATTAMENTO ARIA questi attacchi stanno sul bordo del simbolo, senza il tratto di linea. */
const ON_EDGE = (c: ComponentData, port: string) =>
  c.type === "converter" && c.converter_input !== "F" || c.type === "pressure_sensor" || c.type === "pressure_indicator" ||
  c.type === "pressure_switch" && c.switch_kind === "electronic" ||
  ["relieving_regulator", "proportional_regulator"].includes(c.type) && port === "3";

const EPS = 0.01;
const near = (a: P, x: number, y: number) => Math.hypot(a[0] - x, a[1] - y) < EPS;

describe("porte allineate al tratto del simbolo", () => {
  it("nel disegno ogni porta chiude un tratto del simbolo sulla retta della sua direzione", () => {
    const bad = new Set<string>();
    let checked = 0;
    for (const comp of variants()) {
      if (comp.type === "junction" || comp.type === "wire_junction") continue; // punto, senza tratti
      let g;
      try { g = geometry(comp); } catch { continue; }
      const segs = segments(g.svg);
      for (const [name, p] of Object.entries(g.ports)) {
        checked++;
        if (ON_EDGE(comp, name)) continue;
        const ok = segs.some(([a, b]) => {
          const o = near(a, p.x, p.y) ? b : near(b, p.x, p.y) ? a : null;
          if (!o || near(o, p.x, p.y)) return false;
          const vx = o[0] - p.x, vy = o[1] - p.y;
          return Math.abs(vx * p.dir[1] - vy * p.dir[0]) < EPS && vx * p.dir[0] + vy * p.dir[1] < 0;
        });
        if (!ok) bad.add(`${comp.type} ${JSON.stringify(comp)} porta ${name} (${p.x}, ${p.y})`);
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect([...bad]).toEqual([]);
  });

  it("la porta pilota 12 di una 5/2 con ritorno sul lato 14 resta fuori dal corpo", () => {
    const g = geometry({ id: "V", type: "directional_valve", function: "5/2", actuation_14: "spring", actuation_12: "pilot" });
    // corpo a riposo spostato di una casella (60) verso destra: le caselle vanno da 0 a 120
    expect(g.ports["12"]!.x).toBeGreaterThan(120);
    expect(g.w / 2).toBeGreaterThanOrEqual(g.ports["12"]!.x);
  });

  it("le porte non si spostano con lo stato della simulazione", () => {
    const comp: ComponentData = { id: "V", type: "directional_valve", function: "5/2", actuation_14: "air_return_ext", actuation_12: "pilot" };
    const rest = geometry(comp).ports;
    for (const position of ["14", "12"] as const) expect(geometry(comp, { position }).ports).toEqual(rest);
  });
});
