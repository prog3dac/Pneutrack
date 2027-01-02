/**
 * Scheda «Sensori e finecorsa» dei dati di un cilindro: gli elementi dello schema che il cilindro aziona e la quota
 * a cui interviene ognuno (vedi `cylinderLinks.ts`), poi i convertitori che lo leggono (`cylinderConverters.ts`).
 */
import { fixedZone, linkedCylinder, rowOf, rowPosition, rowProblem, rowWarning, type LinkRow, type LinkTarget } from "../model/cylinderLinks";
import { inputName, outputName, type ConverterLink } from "../model/cylinderConverters";
import type { ConverterSetting } from "../model/converter";
import { fmtG } from "../model/units";

export interface LinksTabContext {
  /** sigla del cilindro */
  cylId: string;
  /** elementi dello schema che un cilindro può azionare */
  targets: LinkTarget[];
  /** righe della scheda, modificate sul posto */
  rows: LinkRow[];
  /** corsa di lavoro [m] */
  stroke: number | undefined;
  onChange(): void;
  /** convertitori dello schema che si leggono da un cilindro, con l'eventuale avviso */
  converters: (ConverterLink & { warning?: string | null })[];
  onConverter(id: string, change: { cylinder: string | null } | { setting: ConverterSetting; text: string }): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
const escapeXml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Corsa con i punti in cui intervengono gli elementi. */
function strip(rows: LinkRow[], converters: ConverterLink[], stroke: number | undefined): HTMLElement {
  const box = el("div", { class: "cc-strip" });
  if (!stroke) { box.append(el("p", { class: "help" }, "Indica la corsa nei dati per vedere le quote.")); return box; }
  const W = 760, L = 80, R = 80, X = (x: number) => L + ((W - L - R) * Math.min(x, stroke * 1.15)) / stroke;
  const marks = new Map<number, { names: string[]; bad: boolean; end: boolean }>();
  const points = [...rows.map((r) => ({ name: r.key, x: rowPosition(r, stroke), end: r.mode !== "at" })),
    ...converters.map((c) => ({ name: c.id, x: c.at ?? null, end: false }))];
  for (const { name, x, end } of points) {
    if (x === null) continue;
    const k = Math.round(x * 1e4);
    const m = marks.get(k) ?? { names: [], bad: false, end };
    m.names.push(name);
    m.bad ||= x > stroke * (1 + 1e-9);
    marks.set(k, m);
  }
  // righello della corsa: dal fondello (0) a tutto fuori, con le tacche ogni quarto
  let svg = `<line x1="${L}" y1="22" x2="${W - R}" y2="22" class="cc-axis-line"/>` +
    `<text x="${L - 8}" y="26" text-anchor="end">fondello 0</text>` +
    `<text x="${W - R + 8}" y="26">${fmtG(Number((stroke * 1000).toFixed(3)))} mm</text>`;
  for (const f of [0, 0.25, 0.5, 0.75, 1]) {
    svg += `<line x1="${X(stroke * f)}" y1="16" x2="${X(stroke * f)}" y2="28" class="cc-axis-line"/>`;
  }
  // commutazione mantenuta: il tratto in cui l'elemento resta azionato
  for (const r of rows) {
    const x = r.mode === "at" && r.hold ? rowPosition(r, stroke) : null;
    if (x === null || x > stroke * (1 + 1e-9)) continue;
    svg += `<line x1="${X(x)}" y1="22" x2="${r.hold === "+" ? W - R : L}" y2="22" class="cc-held"><title>${escapeXml(r.key)} mantenuto</title></line>`;
  }
  for (const [k, m] of marks) {
    const x = X(k / 1e4);
    const cls = m.bad ? "bad" : m.end ? "end" : "mid";
    svg += `<circle cx="${x}" cy="22" r="4" class="cc-dot-m ${cls}"/>` +
      `<line x1="${x}" y1="28" x2="${x}" y2="38" class="cc-mark ${cls}"/>` +
      `<text x="${x}" y="50" text-anchor="middle" class="cc-mark-t ${cls}">${m.names.map(escapeXml).join(" · ")}</text>`;
  }
  box.innerHTML = `<svg viewBox="0 0 ${W} 58" role="img" aria-label="Quote sulla corsa">${svg}</svg>`;
  return box;
}

/** Disegna la scheda dentro `box`; ogni modifica cambia `ctx.rows` sul posto e chiama `ctx.onChange`, che ridisegna. */
export function renderLinksTab(links: HTMLElement, ctx: LinksTabContext): void {
  const mine = ctx.converters.filter((c) => c.cylinder === ctx.cylId);
  links.replaceChildren(strip(ctx.rows, mine, ctx.stroke), el("h3", {}, "Sensori e finecorsa"));
  renderTargets(links, ctx);
  links.append(el("h3", {}, "Convertitori"));
  renderConverters(links, ctx, mine);
}

/** Convertitori di posizione, velocità e forza: misurano sempre, con la soglia o la scala della loro uscita. */
function renderConverters(links: HTMLElement, ctx: LinksTabContext, mine: LinksTabContext["converters"]): void {
  const { cylId, converters, onConverter } = ctx;
  if (!converters.length) {
    links.append(el("p", { class: "help" }, "Nello schema non ci sono convertitori di posizione, velocità o forza."));
    return;
  }
  if (mine.length) {
    const table = el("table", { class: "vc-table cc-ltable cc-ctable" }), head = el("tr"), tbody = el("tbody");
    for (const h of ["Convertitore", "Legge", "Uscita", "Soglia o scala", ""]) head.append(el("th", {}, h));
    table.append(el("thead"), tbody);
    table.tHead!.append(head);
    for (const c of mine) {
      const tr = el("tr", { "data-converter": c.id });
      const set = el("td"), quota = el("div", { class: "cc-quota" });
      for (const s of c.settings) {
        const i = el("input", { name: `conv-${c.id}-${s.name}`, class: "cc-num", placeholder: bare(s.placeholder, c.unit), inputmode: "decimal",
          "aria-label": `${s.label} di ${c.id}` });
        i.value = bare(s.text, c.unit);
        i.addEventListener("change", () => onConverter(c.id, { setting: s.name, text: i.value }));
        const l = el("label", { class: "cc-set" });
        l.append(el("span", { class: "cc-unit" }, s.label), i);
        quota.append(l);
      }
      quota.append(el("span", { class: "cc-unit" }, c.unit));
      set.append(quota);
      const rm = el("button", { type: "button", class: "icon", "aria-label": `Scollega ${c.id}` }, "×");
      rm.addEventListener("click", () => onConverter(c.id, { cylinder: null }));
      const rmTd = el("td"); rmTd.append(rm);
      tr.append(el("td", {}, c.id), el("td", {}, inputName(c.input)), el("td", {}, outputName(c.output)), set, rmTd);
      tbody.append(tr);
      const problem = c.error ?? c.warning;
      if (problem) {
        const pr = el("tr", c.error ? { class: "invalid" } : {});
        if (c.error) tr.classList.add("invalid");
        pr.append(el("td", { colspan: "5", class: c.error ? "cc-problem" : "cc-warning" }, `${c.id}: ${problem}`));
        tbody.append(pr);
      }
    }
    links.append(table);
  }
  const free = converters.filter((c) => c.cylinder !== cylId), foot = el("div", { class: "cc-lfoot" });
  if (free.length) {
    const add = el("select", { "aria-label": "Aggiungi convertitore", class: "cc-add" });
    add.append(el("option", { value: "" }, "+ Aggiungi convertitore…"));
    for (const c of [...free.filter((x) => !x.cylinder), ...free.filter((x) => x.cylinder)]) {
      add.append(el("option", { value: c.id }, c.label + (c.cylinder ? ` (ora su ${c.cylinder})` : "")));
    }
    add.addEventListener("change", () => { if (add.value) onConverter(add.value, { cylinder: cylId }); });
    foot.append(add);
  }
  foot.append(el("span", { class: "help" }, "Un convertitore legge un solo cilindro. Pressione, portata e temperatura si leggono dalla linea."));
  links.append(foot);
}
const bare = (t: string, unit: string) => (t.endsWith(` ${unit}`) ? t.slice(0, -unit.length - 1) : t);

function renderTargets(links: HTMLElement, ctx: LinksTabContext): void {
  const { cylId, targets, rows, stroke } = ctx, changed = ctx.onChange;
  const targetOf = new Map(targets.map((t) => [t.key, t]));
  if (!targets.length) {
    links.append(el("p", { class: "help" }, "Nello schema non ci sono finecorsa, sensori o valvole con comando meccanico."));
    return;
  }
  const table = el("table", { class: "vc-table cc-ltable" });
  const head = el("tr");
  for (const h of ["Elemento dello schema", "Quota dal fondello", "", "Interviene", "Tolleranza (±) o rilascio", ""]) head.append(el("th", {}, h));
  table.append(el("thead"));
  table.tHead!.append(head);
  const tbody = el("tbody");
  table.append(tbody);
  rows.forEach((r, i) => {
    const t = targetOf.get(r.key);
    if (!t) return;
    const tr = el("tr", { "data-key": r.key });
    // elemento: si può passare a un altro elemento libero
    const who = el("select", { name: `link-who-${i}`, "aria-label": `Elemento ${i + 1}` }) as HTMLSelectElement;
    for (const o of targets) {
      const other = linkedCylinder(o);
      if (o.key !== r.key && (rows.some((x) => x.key === o.key))) continue;
      const note = other && other !== cylId ? ` (ora su ${other})` : "";
      who.append(el("option", { value: o.key }, o.label + note));
    }
    who.value = r.key;
    who.addEventListener("change", () => { Object.assign(r, rowOf({ ...targetOf.get(who.value)!, cam: undefined, hold: undefined, position: undefined }), { mode: r.mode, at: r.at }); changed(); });
    // quota
    const mode = el("select", { name: `link-mode-${i}`, "aria-label": `Quota ${i + 1}` }) as HTMLSelectElement;
    mode.append(el("option", { value: "-" }, `Fine corsa in rientro (${cylId}−)`),
                el("option", { value: "+" }, `Fine corsa in uscita (${cylId}+)`),
                el("option", { value: "at" }, "Quota in mm"));
    mode.value = r.mode;
    mode.addEventListener("change", () => {
      // la leva che passa da un fine corsa a una quota tiene il verso che aveva
      if (t.kind === "oneway" && r.mode !== "at") r.dir = r.mode;
      r.mode = mode.value as LinkRow["mode"];
      if (r.mode === "at" && !r.at) r.at = stroke ? String(Math.round(stroke * 500)) : "";
      changed();
    });
    const quota = el("div", { class: "cc-quota" });
    quota.append(mode);
    if (r.mode === "at") {
      const at = el("input", { name: `link-at-${i}`, "aria-label": `Quota in mm ${i + 1}`, class: "cc-num", inputmode: "decimal" }) as HTMLInputElement;
      at.value = r.at;
      at.addEventListener("change", () => { r.at = at.value.trim(); changed(); });
      quota.append(at, el("span", { class: "cc-unit" }, "mm"));
    }
    const pos = stroke ? rowPosition(r, stroke) : null;
    const pct = el("td", { class: "cc-pct" }, pos !== null && stroke ? `${Math.round((pos / stroke) * 100)} %` : "");
    // verso
    const dirTd = el("td");
    if (t.kind === "oneway" && r.mode === "at") {
      const dir = el("select", { name: `link-dir-${i}`, "aria-label": `Verso ${i + 1}` }) as HTMLSelectElement;
      dir.append(el("option", { value: "+" }, "Solo in uscita"), el("option", { value: "-" }, "Solo in rientro"),
                 // solo per gli schemi precedenti: una leva nuova ha sempre un verso
                 ...(r.dir ? [] : [el("option", { value: "" }, "Senza direzione")]));
      dir.value = r.dir;
      dir.addEventListener("change", () => { r.dir = dir.value as LinkRow["dir"]; if (r.hold && r.dir) r.hold = r.dir; changed(); });
      dirTd.append(dir);
    } else if (r.mode !== "at" || !t.holdable) {
      dirTd.append(el("span", { class: "cc-fixed" }, t.kind === "oneway"
        ? (r.mode === "+" ? "solo in uscita (leva)" : "solo in rientro (leva)") : "in entrambi i versi"));
    }
    // a una quota: impulso al passaggio o mantenuto oltre il punto
    if (r.mode === "at" && t.holdable) {
      const hold = el("select", { name: `link-hold-${i}`, "aria-label": `Commutazione ${i + 1}` });
      hold.append(el("option", { value: "" }, t.kind === "sensor" ? "Entro il campo" : "Impulso al passaggio"));
      if (t.kind === "oneway") hold.append(el("option", { value: r.dir || "+" }, "Mantenuto fino all'inversione"));
      else hold.append(el("option", { value: "+" }, "Mantenuto oltre, in uscita"), el("option", { value: "-" }, "Mantenuto oltre, in rientro"));
      hold.value = r.hold;
      hold.addEventListener("change", () => {
        r.hold = hold.value as LinkRow["hold"];
        if (t.kind === "oneway" && r.hold) r.dir = r.hold;
        changed();
      });
      dirTd.append(hold);
    }
    // tolleranza
    const tolTd = el("td");
    if (r.mode === "at" && r.hold && t.holdable) {
      const rel = el("input", { name: `link-release-${i}`, "aria-label": `Corsa di rilascio ${i + 1}`, class: "cc-num", placeholder: "1", inputmode: "decimal" });
      rel.value = r.release;
      rel.addEventListener("change", () => { r.release = rel.value.trim().replace(/\s*mm$/, ""); changed(); });
      const box = el("div", { class: "cc-quota" });
      box.append(el("span", { class: "cc-unit" }, "rilascio"), rel, el("span", { class: "cc-unit" }, "mm"));
      tolTd.append(box);
    } else if (t.kind === "sensor") {
      const rg = el("input", { name: `link-range-${i}`, "aria-label": `Campo di rilevamento ${i + 1}`, class: "cc-num", placeholder: "3" }) as HTMLInputElement;
      rg.value = r.range.replace(/\s*mm$/, "");
      rg.addEventListener("change", () => { r.range = rg.value.trim(); changed(); });
      tolTd.append(rg, el("span", { class: "cc-unit" }, "mm"));
    } else {
      tolTd.append(el("span", { class: "cc-fixed" }, fixedZone(t.kind, r)));
    }
    const rm = el("button", { type: "button", class: "icon", "aria-label": `Scollega ${r.key}` }, "×");
    rm.addEventListener("click", () => { rows.splice(i, 1); changed(); });
    const whoTd = el("td"); whoTd.append(who);
    const qTd = el("td"); qTd.append(quota);
    const rmTd = el("td"); rmTd.append(rm);
    tr.append(whoTd, qTd, pct, dirTd, tolTd, rmTd);
    tbody.append(tr);
    const problem = rowProblem(r, stroke), warning = problem ? null : rowWarning(r, t, stroke);
    if (warning) {
      const wr = el("tr");
      wr.append(el("td", { colspan: "6", class: "cc-warning" }, `${r.key}: ${warning}`));
      tbody.append(wr);
    }
    if (problem) {
      tr.classList.add("invalid");
      const pr = el("tr", { class: "invalid" });
      pr.append(el("td", { colspan: "6", class: "cc-problem" }, `${r.key}: ${problem}`));
      tbody.append(pr);
    }
  });
  links.append(table);
  const free = targets.filter((t) => !rows.some((r) => r.key === t.key));
  const foot = el("div", { class: "cc-lfoot" });
  if (free.length) {
    const add = el("select", { "aria-label": "Aggiungi elemento", class: "cc-add" }) as HTMLSelectElement;
    add.append(el("option", { value: "" }, "+ Aggiungi elemento…"));
    // prima i liberi, poi quelli azionati da altri cilindri
    for (const t of [...free.filter((x) => !x.cam), ...free.filter((x) => x.cam)]) {
      const other = linkedCylinder(t);
      add.append(el("option", { value: t.key }, t.label + (other ? ` (ora su ${other})` : "")));
    }
    add.addEventListener("change", () => {
      const t = targetOf.get(add.value);
      if (!t) return;
      rows.push(rowOf({ ...t, cam: undefined, hold: undefined, position: undefined }));
      changed();
    });
    foot.append(add);
  }
  foot.append(el("span", { class: "help" },
    "Un elemento è azionato da un solo cilindro: aggiungendone uno già su un altro cilindro, passa a questo."));
  links.append(foot);
  links.append(el("p", { class: "help" },
    "Le quote «Fine corsa» seguono la corsa quando cambia; le quote in mm restano dove sono. " +
    "Il rullo è premuto negli ultimi 2 mm di corsa, la leva unidirezionale negli ultimi 5 mm; una camma a una " +
    "quota intermedia preme il rullo per ±2 mm. Il sensore rileva il pistone entro il suo campo. " +
    "Mantenuto: l'elemento resta commutato oltre il punto e si rilascia al ritorno, poco prima della quota; la leva " +
    "unidirezionale si rilascia appena lo stelo inverte. Serve una camma lunga quanto il tratto oltre il punto."));
}
