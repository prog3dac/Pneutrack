/**
 * Scheda «Profilo di forza» dei dati di un cilindro: la forza lungo la corsa in grafico e in tabella, a
 * confronto con la spinta che il cilindro ha a una pressione scelta, con le quote di sensori e finecorsa.
 */
import { parseLoadProfile, profileForce, type ComponentData, type ProfileSide } from "../model/components";
import { fitProfile, profileText } from "../model/cylinderConfig";
import { netThrust, stallPoint, type Thrust } from "../sim/thrust";
import { fmtG } from "../model/units";

export interface ForceTabState { rows: [string, string][]; side: ProfileSide; bar: string; dragging?: boolean }
/** Il componente com'è adesso, la corsa [m] e gli elementi azionati; `onChange` salva i punti e ridisegna. */
export interface ForceTabContext {
  comp: ComponentData; stroke: number | undefined; marks: { name: string; x: number }[]; onChange(): void;
}

const W = 620, H = 270, L = 52, R = 14, T = 30, B = 38;
const mm = (m: number) => fmtG(Number((m * 1000).toFixed(1)));
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const SIDES: [ProfileSide, string][] = [["both", "Nei due versi (peso, molla)"], ["out", "Solo in uscita (pressare, tagliare)"],
  ["in", "Solo in rientro (tirare)"]];

interface Scale { X(m: number): number; Y(n: number): number; x(px: number): number; f(py: number): number; step: number }
function scaleOf(pts: [number, number][], stroke: number, line: number): Scale & { top: number; low: number } {
  const top = Math.max(line, ...pts.map((p) => p[1]), 1) * 1.15, low = Math.min(0, ...pts.map((p) => p[1])) * 1.15;
  const raw = (top - low) / 5, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  return {
    top, low, step,
    X: (x) => L + ((W - L - R) * x) / stroke, Y: (f) => T + ((H - T - B) * (top - f)) / (top - low),
    x: (px) => ((px - L) * stroke) / (W - L - R), f: (py) => top - ((py - T) * (top - low)) / (H - T - B),
  };
}

/** Grafico forza–corsa. `pts` è ordinato; `order[i]` è la riga della tabella del punto i. */
function chartSvg(pts: [number, number][], order: number[], stroke: number, thrust: number | null, caption: string,
                  stops: number[], marks: ForceTabContext["marks"], s: ReturnType<typeof scaleOf>): string {
  let out = "";
  for (let f = Math.ceil(s.low / s.step) * s.step; f <= s.top; f += s.step) {
    out += `<line x1="${L}" x2="${W - R}" y1="${s.Y(f)}" y2="${s.Y(f)}" class="fp-grid"/>` +
      `<text x="${L - 7}" y="${s.Y(f) + 4}" text-anchor="end">${fmtG(Number(f.toFixed(6)))}</text>`;
  }
  for (const q of [0, 0.25, 0.5, 0.75, 1]) {
    out += `<text x="${s.X(stroke * q)}" y="${H - B + 17}" text-anchor="${q === 1 ? "end" : "middle"}">${mm(stroke * q)}</text>`;
  }
  out += `<text x="4" y="12">Forza [N]</text><text x="${W - R}" y="${H - 5}" text-anchor="end">Posizione dal fondello [mm]</text>`;
  const at = new Map<number, string[]>();
  for (const m of marks) if (m.x >= 0 && m.x <= stroke * (1 + 1e-9)) at.set(m.x, [...at.get(m.x) ?? [], m.name]);
  for (const [x, names] of at) {
    const px = s.X(x), anchor = x > stroke * 0.85 ? "end" : x < stroke * 0.15 ? "start" : "middle";
    out += `<line x1="${px}" x2="${px}" y1="${T - 4}" y2="${H - B}" class="fp-mark"/>` +
      `<text x="${px}" y="${T - 8}" text-anchor="${anchor}" class="fp-mark-t">${esc(names.join(" · "))}</text>`;
  }
  const line: [number, number][] = [[0, profileForce(pts, 0)], ...pts, [stroke, pts[pts.length - 1]![1]]];
  const path = line.map(([x, f], i) => `${i ? "L" : "M"}${s.X(x)} ${s.Y(f)}`).join("");
  out += `<path d="${path}L${s.X(stroke)} ${s.Y(0)}L${s.X(0)} ${s.Y(0)}Z" class="fp-area"/>` +
    `<line x1="${L}" x2="${W - R}" y1="${s.Y(0)}" y2="${s.Y(0)}" class="cc-axis-line"/>`;
  if (thrust !== null && thrust > 0) {
    out += `<line x1="${L}" x2="${W - R}" y1="${s.Y(thrust)}" y2="${s.Y(thrust)}" class="fp-thrust"/>` +
      `<text x="${L + 6}" y="${s.Y(thrust) - 6}" class="fp-thrust-t">${esc(caption)}</text>`;
  }
  out += `<path d="${path}" class="fp-line"/>`;
  for (const x of stops) out += `<line x1="${s.X(x)}" x2="${s.X(x)}" y1="${T}" y2="${H - B}" class="fp-stop"/>`;
  pts.forEach(([x, f], i) => { out += `<circle cx="${s.X(x)}" cy="${s.Y(f)}" r="6" class="fp-dot" data-row="${order[i]}"/>`; });
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Forza lungo la corsa">${out}</svg>`;
}

function node<K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
const bare = (t: string, unit: string) => t.replace(new RegExp(`\\s*${unit}$`), "");

/** Disegna la scheda dentro `box`; ogni modifica cambia `state` sul posto e chiama `ctx.onChange`. */
export function renderForceTab(box: HTMLElement, state: ForceTabState, ctx: ForceTabContext): void {
  const again = ctx.onChange;
  const { comp, stroke, marks } = ctx;
  const body = node("div", "fp-body"), side = node("div", "fp-side"), right = node("div");
  const chart = node("div", "cc-strip fp-chart"), msgs = node("ul", "vc-msgs");
  const field = (label: string, c: HTMLElement) => { const l = node("label", "vc-row"); l.append(node("span", "", label), c); return l; };
  const btn = (text: string, act: string, on: () => void) => {
    const b = node("button", "", text); b.type = "button"; b.dataset.act = act; b.addEventListener("click", on); return b;
  };

  const how = node("select");
  how.name = "fp-side";
  for (const [v, t] of SIDES) { const o = node("option", "", t); o.value = v; how.append(o); }
  how.value = state.side;
  how.addEventListener("change", () => { state.side = how.value as ProfileSide; again(); });

  const table = node("table", "vc-table"), hr = node("tr");
  for (const h of ["Posizione [mm]", "Forza [N]", ""]) hr.append(node("th", "", h));
  table.append(hr);
  const inputs: HTMLInputElement[][] = [];
  state.rows.forEach((r, i) => {
    const tr = node("tr");
    inputs[i] = ([[0, "mm", "Posizione", "x"], [1, "N", "Forza", "f"]] as const).map(([k, unit, label, n]) => {
      const inp = node("input", "fp-num");
      inp.name = `profile-${n}-${i}`;
      inp.value = bare(r[k], unit);
      inp.setAttribute("aria-label", `${label} ${i + 1}`);
      inp.addEventListener("change", () => { r[k] = inp.value.trim(); again(); });
      const td = node("td"); td.append(inp); tr.append(td);
      return inp;
    });
    const rm = btn("×", "remove-point", () => { state.rows.splice(i, 1); again(); });
    rm.className = "icon";
    rm.setAttribute("aria-label", `Togli il punto ${i + 1}`);
    const td = node("td"); td.append(rm); tr.append(td);
    table.append(tr);
  });
  const add = btn("Aggiungi punto", "add-point", () => {
    state.rows.push(state.rows.length ? [stroke ? mm(stroke) : "0", state.rows[state.rows.length - 1]![1]] : ["0", "0"]);
    again();
  });
  const bar = node("input", "fp-num");
  bar.name = "fp-bar"; bar.value = state.bar; bar.inputMode = "decimal";
  bar.addEventListener("change", () => { state.bar = bar.value.trim(); again(); });
  side.append(field("La forza agisce", how));
  if (state.rows.length) side.append(table);
  side.append(add, field("Pressione di confronto [bar]", bar));
  right.append(chart, msgs, node("p", "help", "Una forza positiva si oppone al movimento (nei due versi: all'uscita). " +
    "La linea verde è la spinta da fermo; in moto la contropressione la riduce, quindi serve margine."));
  body.append(side, right);
  box.replaceChildren(body);

  function draw(frozen?: ReturnType<typeof scaleOf>): void {
    msgs.replaceChildren();
    const note = (cls: string, t: string) => { const li = node("li", cls, t); msgs.append(li); return li; };
    const empty = (t: string) => chart.replaceChildren(node("p", "help", t));
    if (!stroke) { empty("Indica alesaggio e corsa nella scheda Dati per vedere il grafico."); return; }
    const text = profileText(state.rows);
    if (!text) {
      empty("Aggiungi un punto per disegnare il profilo.");
      note("", `Senza punti vale il carico costante della scheda Dati (${comp.params?.load || "0 N"}).`);
      return;
    }
    let pts: [number, number][];
    try { pts = parseLoadProfile(text, stroke, "", state.side); } catch (e) {
      empty("Il grafico torna quando i punti sono corretti.");
      const li = note("error", (e as Error).message);
      const fitted = fitProfile(state.rows, stroke);
      if (fitted) li.append(" ", btn("Adatta alla corsa", "fit-profile", () => { state.rows.splice(0, Infinity, ...fitted); again(); }));
      return;
    }
    // riga della tabella di ogni punto, nell'ordine del grafico (le righe vuote non contano)
    const order = state.rows.map((r, i) => ({ r, i })).filter(({ r }) => r[0].trim() || r[1].trim())
      .map(({ r, i }) => ({ i, x: parseLoadProfile(profileText([r]), stroke)[0]![0] })).sort((a, b) => a.x - b.x).map((o) => o.i);
    const p = Number(state.bar.replace(",", "."));
    let t: Thrust | null = null;
    if (state.bar && p > 0) { try { t = netThrust(comp, p * 1e5); } catch { /* misure da correggere: solo il profilo */ } }
    const back = state.side === "in", shown = t && (back ? t.back : t.out);
    const stops: number[] = [];
    if (!t) note("warn", "Senza una pressione e misure valide il confronto con la spinta non c'è.");
    else {
      const so = stallPoint(pts, state.side, stroke, t, "out"), si = stallPoint(pts, state.side, stroke, t, "back");
      const where = (x: number) => `${mm(x)} mm su ${mm(stroke)}`;
      if (so !== null) { stops.push(so); note("error", `In uscita a ${fmtG(p)} bar la spinta non basta: lo stelo si ferma verso ${where(so)}.`); }
      if (si !== null) { stops.push(si); note("error", `In rientro a ${fmtG(p)} bar la spinta non basta: lo stelo si ferma verso ${where(si)}.`); }
      const peak = Math.max(...pts.map((q) => q[1]));
      if (!stops.length && peak > 0 && shown! > 0) {
        note("", `Forza massima ${Math.round(peak)} N: ${Math.round((100 * peak) / shown!)} % della spinta netta a ${fmtG(p)} bar.`);
      }
    }
    note("", state.side === "out" ? "In rientro il profilo non agisce: il pezzo resiste, ma non spinge indietro lo stelo."
      : back ? "In uscita il profilo non agisce."
        : "In rientro la stessa forza spinge lo stelo indietro, come un peso o una molla.");
    const s = frozen ?? scaleOf(pts, stroke, shown ?? 0);
    chart.innerHTML = chartSvg(pts, order, stroke, shown,
      `Spinta netta in ${back ? "rientro" : "uscita"} a ${fmtG(p)} bar: ${Math.round(shown ?? 0)} N`, stops, marks, s);
    const svg = chart.querySelector("svg")!;
    for (const dot of svg.querySelectorAll<SVGCircleElement>(".fp-dot")) dot.addEventListener("pointerdown", (e) => drag(e, Number(dot.dataset.row), s));
  }

  /** Trascina un punto: la scala resta ferma fino al rilascio, la posizione va a 1 mm (0,1 sulle corse corte). */
  function drag(e: PointerEvent, i: number, s: ReturnType<typeof scaleOf>): void {
    e.preventDefault();
    state.dragging = true;
    const gx = stroke! < 0.05 ? 0.1 : 1, gf = Math.max(s.step / 20, 0.1);
    const snap = (v: number, g: number) => fmtG(Number((Math.round(v / g) * g).toFixed(3)));
    const move = (ev: PointerEvent) => {
      const r = chart.querySelector("svg")!.getBoundingClientRect();
      const px = ((ev.clientX - r.left) * W) / r.width, py = ((ev.clientY - r.top) * H) / r.height;
      const x = Math.min(stroke!, Math.max(0, s.x(px))) * 1000;
      const f = Math.min(s.top, Math.max(state.side === "both" ? -s.top : 0, s.f(py)));
      // la riga si cambia sul posto: i campi della tabella scrivono sulla stessa
      const row = state.rows[i]!;
      row[0] = snap(Math.min(x, stroke! * 1000), gx);
      row[1] = snap(f, gf);
      // l'arrotondamento non deve portare il punto oltre una corsa con i decimi
      if (Number(row[0]) > stroke! * 1000) row[0] = mm(stroke!);
      inputs[i]![0]!.value = row[0]; inputs[i]![1]!.value = row[1];
      draw(s);
    };
    const end = () => {
      state.dragging = false;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      again();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }
  draw();
}
