/**
 * Finestra del configuratore di cilindri e attuatori, organizzata come quella delle valvole: ai lati il fondello e
 * la testata (ammortizzo, molla, stelo passante, corsa regolabile), al centro la famiglia, il funzionamento e il
 * pistone magnetico, sotto l'anteprima del simbolo, disegnato con i pezzi del file CILINDRI (cylinderArt). Le misure
 * e i carichi stanno nei dati del componente. Una seconda scheda collega sensori e finecorsa. La finestra non tocca
 * lo schema: restituisce il componente configurato a `onApply`.
 */
import { buildComponent, TYPES, workingStroke, type ComponentData, type CushionEnd } from "../model/components";
import {
  applyCylinderConfig, CYLINDER_FAMILIES, cylinderConfigOf, FAMILY_KINDS, familyOf, hasCushions, hasLoadProfile, isSingleKind,
  setLoadProfile,
  type CylinderConfig, type CylinderKind,
} from "../model/cylinderConfig";
import {
  fixedZone, linkChanges, linkedCylinder, rowAt, rowOf, rowPosition, rowProblem,
  type LinkChange, type LinkRow, type LinkTarget,
} from "../model/cylinderLinks";
import { fmtG } from "../model/units";
import { onlyFileArt, withoutFileArt } from "./cylinderArt";
import { renderForceTab, type ForceTabState } from "./forceProfile";
import { drawnBox, geometry } from "./symbols";

export interface CylinderDialogOptions {
  comp: ComponentData;
  /** elementi dello schema che un cilindro può azionare (scheda Sensori e finecorsa) */
  targets?: LinkTarget[];
  /** scheda aperta all'inizio */
  tab?: "cylinder" | "force" | "links";
  /** elemento da aggiungere subito alla scheda (collegato dalle sue opzioni) */
  addKey?: string;
  /** solo la scheda Sensori e finecorsa (il cilindro è su un altro foglio) */
  linksOnly?: boolean;
  /** il tipo non è del configuratore (bloccaggio, soffietto, muscolo…): niente scheda della variante */
  fixedType?: boolean;
  /** il cilindro configurato e le modifiche da riportare negli elementi che aziona */
  onApply(data: ComponentData, links: LinkChange[]): void;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}
function row(label: string, control: HTMLElement): HTMLLabelElement {
  const l = el("label", { class: "vc-row" });
  l.append(el("span", {}, label), control);
  return l;
}
function select(name: string, choices: readonly (readonly [string, string])[], value: string): HTMLSelectElement {
  const s = el("select", { name });
  for (const [v, t] of choices) s.append(el("option", { value: v }, t));
  s.value = value;
  return s;
}
const CUSHIONS: [CushionEnd, string][] = [["none", "Nessuno"], ["fixed", "Non regolabile"], ["adjustable", "Regolabile"]];

/** Anteprima di un attuatore, centrata sul disegno. */
function previewSvg(data: ComponentData, minW: number, minH: number, label = ""): string {
  const g = geometry(data), [x0, y0, x1, y1] = drawnBox(g), pad = 8;
  const w = Math.max(minW, x1 - x0 + 2 * pad), h = Math.max(minH, y1 - y0 + 2 * pad);
  return `<svg class="symbol" viewBox="${(x0 + x1 - w) / 2} ${(y0 + y1 - h) / 2} ${w} ${h}" ` +
    `${label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`}>${g.svg}</svg>`;
}

/** Apre la finestra. Restituisce la funzione che la chiude. */
export function openCylinderDialog(opts: CylinderDialogOptions): () => void {
  const cfg: CylinderConfig = cylinderConfigOf(opts.comp);
  let seen = false;
  const overlay = el("div", { class: "overlay vc-overlay" });
  const dialog = el("div", { class: "dialog wide vc-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "cc-title" });
  overlay.append(dialog);
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });

  const isCyl = opts.comp.type.endsWith("_cylinder");
  // senza corsa (rotanti, motori) non ci sono sensori né finecorsa da collegare
  const linkable = isCyl || opts.comp.type === "gripper";
  const header = el("header");
  const closeBtn = el("button", { class: "icon", "aria-label": "Chiudi" }, "✕");
  closeBtn.addEventListener("click", close);
  header.append(el("h2", { id: "cc-title" }, `Configura ${isCyl ? "cilindro" : "attuatore"} ${opts.comp.id}`), closeBtn);
  const body = el("div", { class: "vd-body cc-body" });
  const links = el("div", { class: "cc-links" });
  const footer = el("div", { class: "vc-footer" });
  const tabs = el("div", { class: "cc-tabs", role: "tablist" });
  const tabCyl = el("button", { type: "button", role: "tab", class: "cc-tab", "data-tab": "cylinder" }, isCyl ? "Cilindro" : "Attuatore");
  const tabLinks = el("button", { type: "button", role: "tab", class: "cc-tab", "data-tab": "links" }, "Sensori e finecorsa");
  const tabForce = el("button", { type: "button", role: "tab", class: "cc-tab", "data-tab": "force" }, "Profilo di forza");
  const force = el("div", { class: "cc-links" });
  const forceState: ForceTabState = { rows: cfg.profile, side: cfg.profileSide, bar: "6" };
  tabs.append(tabCyl, tabForce, tabLinks);
  dialog.append(header, tabs, body, force, links, footer);
  let tab: "cylinder" | "force" | "links" = opts.linksOnly ? "links" : opts.tab ?? (opts.fixedType ? "force" : "cylinder");
  function showTab(t: "cylinder" | "force" | "links") {
    tab = t;
    if (t === "cylinder" && !seen) {
      // chi riapre il configuratore passa alla grafica del file; chi collega solo i sensori tiene il disegno che ha
      seen = true;
      if (!opts.comp.symbol) cfg.look = "file";
      render();
    }
    body.hidden = t !== "cylinder";
    links.hidden = t !== "links";
    force.hidden = t !== "force";
    tabForce.classList.toggle("on", t === "force");
    tabForce.setAttribute("aria-selected", String(t === "force"));
    if (t === "force") {
      const stroke = strokeNow();
      const marks = stroke ? rows.map((q) => ({ name: q.key, x: rowPosition(q, stroke) })).filter((q): q is { name: string; x: number } => q.x !== null) : [];
      renderForceTab(force, forceState, { comp: result(), stroke, marks });
    }
    tabCyl.classList.toggle("on", t === "cylinder");
    tabLinks.classList.toggle("on", t === "links");
    tabCyl.setAttribute("aria-selected", String(t === "cylinder"));
    tabLinks.setAttribute("aria-selected", String(t === "links"));
  }
  tabCyl.disabled = !!opts.linksOnly || !!opts.fixedType;
  if (opts.linksOnly) tabCyl.title = "Il cilindro è su un altro foglio: qui si modificano solo sensori e finecorsa";
  else if (opts.fixedType) tabCyl.title = "Questo componente non ha varianti da scegliere";
  tabForce.title = opts.linksOnly ? tabCyl.title : "";
  tabForce.disabled = !!opts.linksOnly;
  tabForce.addEventListener("click", () => showTab("force"));
  tabCyl.addEventListener("click", () => showTab("cylinder"));
  tabLinks.addEventListener("click", () => showTab("links"));
  const left = el("fieldset", { class: "vd-side vd-side-14" });
  const mid = el("fieldset", { class: "vd-side vd-mid cc-mid" });
  const right = el("fieldset", { class: "vd-side vd-side-12" });
  const bottom = el("div", { class: "vd-bottom" });
  const info = el("div", { class: "vd-info" });
  const msgs = el("ul", { class: "vc-msgs" });
  const box = el("div", { class: "vd-previewbox" });
  const preview = el("div", { class: "vc-preview vd-preview" });
  const look = select("cc-look", [["file", "Simbolo del file CILINDRI"], ["classic", "Simbolo delle versioni precedenti"]], cfg.look);
  look.setAttribute("aria-label", "Grafica");
  look.addEventListener("change", () => { cfg.look = look.value as CylinderConfig["look"]; refresh(); });
  info.append(msgs, el("p", { class: "help" }, "Alesaggio, corsa, carico e le altre misure si scrivono nei dati del componente; il carico che cambia lungo la corsa nella scheda Profilo di forza."));
  box.append(preview, look);
  bottom.append(info, box);
  body.append(left, mid, right, bottom);

  const cancel = el("button", {}, "Annulla");
  cancel.addEventListener("click", close);
  const apply = el("button", { class: "primary" }, "Applica");
  footer.append(el("span", { class: "vc-spacer" }), cancel, apply);

  function check(name: string, label: string, checked: boolean, off: string, set: (v: boolean) => void): HTMLLabelElement {
    const i = el("input", { type: "checkbox", name }) as HTMLInputElement;
    i.checked = checked && !off;
    i.disabled = !!off;
    i.addEventListener("change", () => { set(i.checked); render(); });
    const l = el("label", { class: `vd-check${off ? " off" : ""}` });
    if (off) l.title = off;
    l.append(i, ` ${label}`);
    return l;
  }
  function cushion(name: string, key: "cap" | "rod"): HTMLLabelElement {
    const on = hasCushions(cfg.kind);
    const s = select(name, CUSHIONS, on ? cfg[key] : "none");
    s.disabled = !on;
    s.addEventListener("change", () => { cfg[key] = s.value as CushionEnd; render(); });
    const l = row("Ammortizzo", s);
    if (!on) l.title = "Gli ammortizzi ci sono solo nei cilindri a doppio effetto";
    return l;
  }

  function renderSides() {
    const rod = familyOf(cfg.kind) === "rod", single = isSingleKind(cfg.kind);
    const onlyDouble = rod && !single ? "" : "Solo per i cilindri con stelo a doppio effetto";
    left.replaceChildren(el("legend", {}, "Lato posteriore (fondello)"), cushion("cc-cap", "cap"),
      check("cc-spring-rear", "Avanzamento a molla", cfg.spring, cfg.kind === "single_pull" ? "" : "Solo per il semplice effetto in trazione", (v) => { cfg.spring = v; }),
      check("cc-through", "Stelo passante", cfg.kind === "double_rod", onlyDouble, (v) => { cfg.kind = v ? "double_rod" : "double"; }),
      check("cc-adjust", "Corsa regolabile", cfg.strokeAdjust,
        onlyDouble || (cfg.kind === "double_rod" ? "Lo stelo passante occupa lo stesso lato della regolazione" : ""), (v) => { cfg.strokeAdjust = v; }));
    right.replaceChildren(el("legend", {}, "Lato anteriore (testata)"), cushion("cc-rod", "rod"),
      check("cc-spring-front", "Ritorno a molla", cfg.spring, cfg.kind === "single_push" ? "" : "Solo per il semplice effetto in spinta", (v) => { cfg.spring = v; }));
  }

  function renderMid() {
    const fam = familyOf(cfg.kind);
    const grid = el("div", { class: "cc-families" });
    for (const f of CYLINDER_FAMILIES) {
      const b = el("button", { type: "button", "data-family": f.id, "aria-pressed": String(f.id === fam) });
      b.innerHTML = previewSvg(applyCylinderConfig({ id: "X", type: "" },
        { ...cfg, kind: f.first, cap: "none", rod: "none", strokeAdjust: false, coupling: "slide", grip: "external", magnet: false, look: "file" }), 150, 90);
      b.append(el("span", {}, f.label));
      b.addEventListener("click", () => {
        if (familyOf(cfg.kind) !== f.id) cfg.kind = f.first;
        render();
        mid.querySelector<HTMLElement>(`[data-family="${f.id}"]`)?.focus();
      });
      grid.append(b);
    }
    mid.replaceChildren(el("legend", {}, "Famiglia e funzionamento"), grid);
    const kinds = FAMILY_KINDS[fam];
    const act = select("cc-kind", kinds, cfg.kind === "double_rod" ? "double" : cfg.kind);
    act.disabled = kinds.length < 2;
    act.addEventListener("change", () => { cfg.kind = act.value as CylinderKind; render(); });
    mid.append(row("Funzionamento", act));
    if (fam === "rodless") {
      const c = select("cc-coupling", [["slide", "Carrello meccanico"], ["magnetic", "Accoppiamento magnetico"]], cfg.coupling);
      c.addEventListener("change", () => { cfg.coupling = c.value as CylinderConfig["coupling"]; render(); });
      mid.append(row("Accoppiamento del carrello", c));
    }
    if (fam === "gripper") {
      const g = select("cc-grip", [["external", "Dall'esterno (chiude le griffe)"], ["internal", "Dall'interno (apre le griffe)"]], cfg.grip);
      g.addEventListener("change", () => { cfg.grip = g.value as CylinderConfig["grip"]; render(); });
      mid.append(row("Presa", g));
    }
    const magnet = TYPES.get(result().type)!.options?.some((o) => o.name === "magnet");
    mid.append(check("cc-magnet", "Pistone magnetico (per i sensori)", cfg.magnet, magnet ? "" : "Solo per cilindri e pinze", (v) => { cfg.magnet = v; }));
  }

  /** il componente con le scelte fatte finora */
  const result = (): ComponentData => {
    cfg.profileSide = forceState.side;
    if (!opts.fixedType && !opts.linksOnly) return applyCylinderConfig(opts.comp, cfg);
    const same = structuredClone(opts.comp);
    if (opts.fixedType) setLoadProfile(same, cfg.profile, cfg.profileSide);
    return same;
  };

  function refresh() {
    const data = result();
    const notes: [string, string][] = [];
    const none = withoutFileArt(data), only = onlyFileArt(data);
    look.disabled = none || only;
    look.value = none ? "classic" : only ? "file" : cfg.look;
    if (none) notes.push(["", "Il file CILINDRI non ha questo disegno: resta il simbolo delle versioni precedenti."]);
    if (opts.comp.symbol) notes.push(["", "Il componente ha un disegno personalizzato: nello schema resta quello."]);
    else if (look.value === "file" && opts.comp.look !== "file") {
      notes.push(["warn", "Con il simbolo del file gli attacchi si spostano: dopo Applica controlla i tubi collegati."]);
    }
    if (isSingleKind(cfg.kind) && !cfg.spring) notes.push(["warn", "Senza molla torna indietro solo se lo spinge il carico o la gravità."]);
    if (cfg.kind === "single_pull" && cfg.spring) notes.push(["", "A riposo lo stelo è fuori: la molla lo spinge, l'aria in A lo fa rientrare."]);
    if (data.stroke_adjust === "yes") notes.push(["", "La riduzione della corsa si scrive nei dati del componente."]);
    // le misure si correggono nei dati: un errore si segnala ma non blocca la scelta
    try { buildComponent({ ...data, id: data.id || "C" }); } catch (e) {
      notes.push(["error", `Da correggere nei dati del componente: ${(e as Error).message.replace(/^[^:]+: /, "")}`]);
    }
    preview.innerHTML = previewSvg(data, 260, 110, "Anteprima del simbolo");
    msgs.replaceChildren(...notes.map(([cls, t]) => el("li", cls ? { class: cls } : {}, t)));
  }

  // --- scheda Sensori e finecorsa ---------------------------------------------------------
  const cylId = opts.comp.id;
  const targets = opts.targets ?? [];
  const targetOf = new Map(targets.map((t) => [t.key, t]));
  const before: LinkRow[] = targets.filter((t) => linkedCylinder(t) === cylId).map(rowOf);
  const rows: LinkRow[] = before.map((r) => ({ ...r }));
  if (opts.addKey && targetOf.has(opts.addKey) && !rows.some((r) => r.key === opts.addKey)) {
    rows.push({ ...rowOf({ ...targetOf.get(opts.addKey)!, cam: undefined, position: undefined }) });
  }

  /** corsa di lavoro del cilindro [m] */
  function strokeNow(): number | undefined {
    try { return workingStroke(buildComponent({ ...result(), load_profile: undefined, load_profile_side: undefined, id: cylId || "C" })) || undefined; } catch { return undefined; }
  }

  function linksCount() {
    tabLinks.textContent = "Sensori e finecorsa";
    if (rows.length) tabLinks.append(el("span", { class: "cc-count" }, String(rows.length)));
  }

  /** Corsa con i punti in cui intervengono gli elementi. */
  function strip(stroke: number | undefined): HTMLElement {
    const box = el("div", { class: "cc-strip" });
    if (!stroke) { box.append(el("p", { class: "help" }, "Indica la corsa nei dati del componente per vedere le quote.")); return box; }
    const W = 760, L = 80, R = 80, X = (x: number) => L + ((W - L - R) * Math.min(x, stroke * 1.15)) / stroke;
    const marks = new Map<number, { names: string[]; bad: boolean; end: boolean }>();
    for (const r of rows) {
      const x = rowPosition(r, stroke);
      if (x === null) continue;
      const k = Math.round(x * 1e4);
      const m = marks.get(k) ?? { names: [], bad: false, end: r.mode !== "at" };
      m.names.push(r.key);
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

  function renderLinks() {
    const stroke = strokeNow();
    links.replaceChildren(strip(stroke));
    linksCount();
    if (!targets.length) {
      links.append(el("p", { class: "help" }, "Nello schema non ci sono finecorsa, sensori o valvole con comando meccanico."));
      return;
    }
    const table = el("table", { class: "vc-table cc-ltable" });
    const head = el("tr");
    for (const h of ["Elemento dello schema", "Quota dal fondello", "", "Interviene", "Tolleranza (±)", ""]) head.append(el("th", {}, h));
    table.append(el("thead"));
    table.tHead!.append(head);
    const tbody = el("tbody");
    table.append(tbody);
    rows.forEach((r, i) => {
      const t = targetOf.get(r.key)!;
      const tr = el("tr", { "data-key": r.key });
      // elemento: si può passare a un altro elemento libero
      const who = el("select", { "aria-label": `Elemento ${i + 1}` }) as HTMLSelectElement;
      for (const o of targets) {
        const other = linkedCylinder(o);
        if (o.key !== r.key && (rows.some((x) => x.key === o.key))) continue;
        const note = other && other !== cylId ? ` (ora su ${other})` : "";
        who.append(el("option", { value: o.key }, o.label + note));
      }
      who.value = r.key;
      who.addEventListener("change", () => { rows[i] = { ...rowOf({ ...targetOf.get(who.value)!, cam: undefined, position: undefined }), mode: r.mode, at: r.at }; renderLinks(); });
      // quota
      const mode = el("select", { "aria-label": `Quota ${i + 1}` }) as HTMLSelectElement;
      mode.append(el("option", { value: "-" }, `Fine corsa in rientro (${cylId}−)`),
                  el("option", { value: "+" }, `Fine corsa in uscita (${cylId}+)`),
                  el("option", { value: "at" }, "Quota in mm"));
      mode.value = r.mode;
      mode.addEventListener("change", () => {
        r.mode = mode.value as LinkRow["mode"];
        if (r.mode === "at" && !r.at) r.at = stroke ? String(Math.round(stroke * 500)) : "";
        renderLinks();
      });
      const quota = el("div", { class: "cc-quota" });
      quota.append(mode);
      if (r.mode === "at") {
        const at = el("input", { "aria-label": `Quota in mm ${i + 1}`, class: "cc-num", inputmode: "decimal" }) as HTMLInputElement;
        at.value = r.at;
        at.addEventListener("change", () => { r.at = at.value.trim(); renderLinks(); });
        quota.append(at, el("span", { class: "cc-unit" }, "mm"));
      }
      const pos = stroke ? rowPosition(r, stroke) : null;
      const pct = el("td", { class: "cc-pct" }, pos !== null && stroke ? `${Math.round((pos / stroke) * 100)} %` : "");
      // verso
      const dirTd = el("td");
      if (t.kind === "oneway" && r.mode === "at") {
        const dir = el("select", { "aria-label": `Verso ${i + 1}` }) as HTMLSelectElement;
        dir.append(el("option", { value: "+" }, "Solo in uscita"), el("option", { value: "-" }, "Solo in rientro"),
                   el("option", { value: "" }, "In entrambi i versi"));
        dir.value = r.dir;
        dir.addEventListener("change", () => { r.dir = dir.value as LinkRow["dir"]; renderLinks(); });
        dirTd.append(dir);
      } else {
        dirTd.append(el("span", { class: "cc-fixed" }, t.kind === "oneway"
          ? (r.mode === "+" ? "solo in uscita (leva)" : "solo in rientro (leva)") : "in entrambi i versi"));
      }
      // tolleranza
      const tolTd = el("td");
      if (t.kind === "sensor") {
        const rg = el("input", { "aria-label": `Campo di rilevamento ${i + 1}`, class: "cc-num", placeholder: "3" }) as HTMLInputElement;
        rg.value = r.range.replace(/\s*mm$/, "");
        rg.addEventListener("change", () => { r.range = rg.value.trim(); renderLinks(); });
        tolTd.append(rg, el("span", { class: "cc-unit" }, "mm"));
      } else {
        tolTd.append(el("span", { class: "cc-fixed" }, fixedZone(t.kind, r)));
      }
      const rm = el("button", { type: "button", class: "icon", "aria-label": `Scollega ${r.key}` }, "×");
      rm.addEventListener("click", () => { rows.splice(i, 1); renderLinks(); });
      const whoTd = el("td"); whoTd.append(who);
      const qTd = el("td"); qTd.append(quota);
      const rmTd = el("td"); rmTd.append(rm);
      tr.append(whoTd, qTd, pct, dirTd, tolTd, rmTd);
      tbody.append(tr);
      const problem = rowProblem(r, stroke);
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
        rows.push(rowOf({ ...t, cam: undefined, position: undefined }));
        renderLinks();
      });
      foot.append(add);
    }
    foot.append(el("span", { class: "help" },
      "Un elemento è azionato da un solo cilindro: aggiungendone uno già su un altro cilindro, passa a questo."));
    links.append(foot);
    links.append(el("p", { class: "help" },
      "Le quote «Fine corsa» seguono la corsa quando cambia; le quote in mm restano dove sono. " +
      "Il rullo è premuto negli ultimi 2 mm di corsa, la leva unidirezionale negli ultimi 5 mm; una camma a una " +
      "quota intermedia preme il rullo per ±2 mm. Il sensore rileva il pistone entro il suo campo."));
  }

  function render() { renderSides(); renderMid(); refresh();
    // la variante scelta decide quali schede servono (i rotanti e i motori non hanno corsa)
    tabForce.hidden = !hasLoadProfile(result().type);
    tabLinks.hidden = !linkable;
    tabs.hidden = tabForce.hidden && tabLinks.hidden;
    if (linkable) renderLinks();
  }

  apply.addEventListener("click", () => {
    const out = result();
    // le righe con la quota illeggibile restano come erano
    const changes = linkChanges(cylId, targets, before, rows.filter((r) => r.mode !== "at" || rowAt(r) !== null));
    close();
    opts.onApply(out, changes);
  });

  document.body.append(overlay);
  render();
  showTab(tab);
  if (tab === "cylinder") mid.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
  else (tab === "force" ? force : links).querySelector<HTMLElement>("select, input")?.focus();
  return close;
}

const escapeXml = (t: string) => t.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
