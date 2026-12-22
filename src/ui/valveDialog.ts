/**
 * Finestra del configuratore delle valvole distributrici, organizzata come quella di FluidSIM:
 * - a sinistra e a destra i comandi dei lati 14 e 12: ritorno a molla, pilotato (solenoide indiretto), molla
 *   pneumatica, con l'alimentazione esterna, e tre menu a icone, manuale, meccanico e pneumatico/elettrico;
 * - al centro la descrizione, il corpo della valvola (quattro menu a icone con le caselle, da sinistra a destra)
 *   e la posizione iniziale sotto le caselle;
 * - sotto il segnale dominante, la portata, i messaggi e l'anteprima del simbolo.
 * Le icone e l'anteprima sono disegnate con i simboli del file VALVOLE dell'editor (valveArt). La finestra non
 * tocca lo schema: restituisce la valvola configurata a `onApply`, che la scrive (e la rende annullabile).
 */
import {
  ACTUATION_LABELS, buildComponent, isBistable, isElectric, isManual, isManualDetent, isReturn, ParameterError,
  naturalRestPosition, restPosition, type Actuation, type ComponentData,
} from "../model/components";
import {
  applySideChoice, applyValveConfig, defaultBoxes, DETENT_OF, DRIVE_ACTUATIONS, MANUAL_ACTUATIONS, MECH_ACTUATIONS, sideChoiceOf,
  valveConfigOf, type SideChoice, type ValveConfig,
} from "../model/valveConfig";
import { boxIndex, boxPaths, boxPosition, CELLS, formatBox, parseBox, sameBox, valveBoxes, WAYS, WAY_PORTS, type Ways } from "../model/valveBody";
import { geometry } from "./symbols";
import { actuationIconSvg, cellIconSvg, controlIconSvg, VALVE_ART, valveArtSvg } from "./valveArt";

export interface ValveDialogOptions {
  title: string;
  comp: ComponentData;
  applyLabel: string;
  /** nome proposto per la libreria «Le mie valvole»; con `saveDefault` la casella parte spuntata */
  saveDefault?: boolean;
  onApply(data: ComponentData, saveAs: string | null): void;
}

type Side = "14" | "12";
const POSITION_NAMES: Record<string, string> = { "14": "lato 14", "0": "centro (riposo)", "12": "lato 12" };
/** caselle del corpo: come in FluidSIM ce ne sono quattro, Pneutrack ne usa al massimo tre */
const SLOTS = 4;
const MAX_POSITIONS = 3;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text) e.textContent = text;
  return e;
}

function select(name: string, choices: [string, string][], value: string, label: string): HTMLSelectElement {
  const s = el("select", { name, "aria-label": label });
  for (const [v, t] of choices) s.append(el("option", { value: v }, t));
  s.value = value;
  return s;
}

function row(label: string, control: HTMLElement): HTMLLabelElement {
  const l = el("label", { class: "vc-row" });
  l.append(el("span", {}, label), control);
  return l;
}

function check(name: string, label: string, checked: boolean, disabled: boolean, onChange: (v: boolean) => void, sub = false): HTMLLabelElement {
  const i = el("input", { type: "checkbox", name }) as HTMLInputElement;
  i.checked = checked;
  i.disabled = disabled;
  i.addEventListener("change", () => onChange(i.checked));
  const l = el("label", { class: `vd-check${sub ? " vd-sub" : ""}${disabled ? " off" : ""}` });
  l.append(i, ` ${label}`);
  return l;
}

interface PickOption { value: string; label: string; icon: string | null }

/**
 * Menu a icone (come i menu di FluidSIM): un pulsante con l'icona della scelta e un elenco di icone con il nome.
 * Si apre con clic, Invio o freccia giù; frecce, Invio ed Esc nell'elenco.
 */
function picker(name: string, label: string, options: PickOption[], value: string, disabled: boolean,
  onChange: (v: string) => void): HTMLDivElement {
  const wrap = el("div", { class: "vd-pick", "data-pick": name });
  const cur = options.find((o) => o.value === value) ?? options[0]!;
  const btn = el("button", { type: "button", class: "vd-pick-btn", "aria-haspopup": "listbox", "aria-expanded": "false",
    "aria-label": `${label}: ${cur.label}`, title: cur.label, name });
  (btn as HTMLButtonElement).disabled = disabled;
  btn.innerHTML = `<span class="vd-pick-face">${cur.value ? cur.icon ?? `<span class="vd-pick-text">${cur.label}</span>` : ""}</span><span class="vd-caret">▾</span>`;
  const list = el("ul", { class: "vd-pick-list", role: "listbox", "aria-label": label });
  list.hidden = true;
  options.forEach((o) => {
    const li = el("li", { role: "option", tabindex: "-1", "data-value": o.value, title: o.label, "aria-selected": String(o.value === cur.value) });
    li.innerHTML = `<span class="vd-pick-icon">${o.value ? o.icon ?? "" : ""}</span><span class="vd-pick-name">${o.value ? o.label : "Nessuno"}</span>`;
    li.addEventListener("click", () => { closeList(); if (o.value !== cur.value) onChange(o.value); });
    list.append(li);
  });
  const items = () => [...list.querySelectorAll<HTMLLIElement>("li")];
  const outside = (e: MouseEvent) => { if (!wrap.contains(e.target as Node)) closeList(); };
  function openList() {
    document.querySelectorAll<HTMLElement>(".vd-pick-list:not([hidden])").forEach((l) => { l.hidden = true; });
    list.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    (items().find((li) => li.dataset.value === cur.value) ?? items()[0])?.focus();
    document.addEventListener("mousedown", outside, true);
  }
  function closeList() {
    list.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("mousedown", outside, true);
  }
  btn.addEventListener("click", () => (list.hidden ? openList() : closeList()));
  btn.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") { e.preventDefault(); openList(); } });
  list.addEventListener("keydown", (e) => {
    const all = items(), i = all.indexOf(document.activeElement as HTMLLIElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]?.focus(); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); (document.activeElement as HTMLElement).click(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeList(); btn.focus(); }
  });
  wrap.append(btn, list);
  return wrap;
}

/** Apre la finestra. Restituisce la funzione che la chiude. */
export function openValveDialog(opts: ValveDialogOptions): () => void {
  const cfg: ValveConfig = valveConfigOf(opts.comp);
  const sides: Record<Side, SideChoice> = {
    "14": sideChoiceOf(cfg.act14, cfg.aux14, cfg.piloted14, cfg.boxes.length, cfg.spring14,
      cfg.hold === "14" ? "here" : cfg.hold === "12" ? "opposite" : ""),
    "12": sideChoiceOf(cfg.act12, cfg.aux12, cfg.piloted12, cfg.boxes.length, cfg.spring12,
      cfg.hold === "12" ? "here" : cfg.hold === "14" ? "opposite" : ""),
  };
  /** lato senza comando: nell'anteprima non si disegna nulla */
  const noCommand: Record<Side, boolean> = { "14": false, "12": false };
  const sideErrors: Partial<Record<Side, string>> = {};
  // caselle nei quattro posti, "" = vuoto
  let slots: string[] = Array.from({ length: SLOTS }, (_, i) => cfg.boxes[i] ?? "");

  const overlay = el("div", { class: "overlay vc-overlay" });
  const dialog = el("div", { class: "dialog wide vc-dialog vd-dialog", role: "dialog", "aria-modal": "true", "aria-labelledby": "vc-title" });
  overlay.append(dialog);
  const close = () => { overlay.remove(); document.removeEventListener("keydown", onKey, true); };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !document.querySelector(".vd-pick-list:not([hidden])")) { e.preventDefault(); e.stopPropagation(); close(); }
  };
  document.addEventListener("keydown", onKey, true);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });

  const header = el("header");
  const closeBtn = el("button", { class: "icon", "aria-label": "Chiudi" }, "✕");
  closeBtn.addEventListener("click", close);
  header.append(el("h2", { id: "vc-title" }, opts.title), closeBtn);
  const body = el("div", { class: "vd-body" });
  const footer = el("div", { class: "vc-footer" });
  dialog.append(header, body, footer);

  const left = el("fieldset", { class: "vd-side vd-side-14" });
  const mid = el("div", { class: "vd-mid" });
  const right = el("fieldset", { class: "vd-side vd-side-12" });
  const domRow = el("div", { class: "vd-dominant" });
  const flowRow = el("div", { class: "vd-flowrow" });
  const bottom = el("div", { class: "vd-bottom" });
  body.append(left, mid, right, domRow, flowRow, bottom);

  // --- footer -------------------------------------------------------------------------------
  const saveBox = el("input", { type: "checkbox", id: "vc-save" }) as HTMLInputElement;
  saveBox.checked = !!opts.saveDefault;
  const saveLabel = el("label", { class: "check", for: "vc-save" });
  saveLabel.append(saveBox, " Salva anche in «Le mie valvole»");
  const cancel = el("button", {}, "Annulla");
  cancel.addEventListener("click", close);
  const apply = el("button", { class: "primary" }, opts.applyLabel);
  footer.append(saveLabel, el("span", { class: "vc-spacer" }), cancel, apply);

  // --- lati: comandi ----------------------------------------------------------------------------
  // solo i comandi disegnati nel file VALVOLE; quello già scelto resta anche se il file non lo ha
  const actOptions = (list: Actuation[], side: Side, current: string): PickOption[] => [{ value: "", label: "Nessuno", icon: null },
    ...list.flatMap((a): PickOption[] => {
      const icon = actuationIconSvg(a, side);
      const label = ACTUATION_LABELS[a].replace(/^[^:]+: /, "");
      return icon ? [{ value: a, label, icon }] : a === current ? [{ value: a, label: `${label} (non è nel file VALVOLE)`, icon: null }] : [];
    })];

  /** posizioni scelte: le caselle piene da sinistra */
  const positions = () => { const i = slots.findIndex((x) => !x); return i < 0 ? slots.length : i; };

  /** esito delle scelte del lato, nel componente anche quando non vanno (l'anteprima le segue comunque) */
  const opposite = (side: Side): Side => (side === "14" ? "12" : "14");
  /** scelte del lato come le vede il componente: con il mantenimento dall'altra parte la leva è quella con arresto */
  const effective = (side: Side): SideChoice => {
    const s = sides[side];
    const d = s.manual ? DETENT_OF[s.manual] : undefined;
    return sides[opposite(side)].hold && d ? { ...s, manual: d } : s;
  };

  function syncSide(side: Side) {
    const r = applySideChoice(effective(side), positions());
    if (r.error) sideErrors[side] = r.error; else delete sideErrors[side];
    if (r.hold) { cfg.hold = side; noCommand[side] = false; return; }
    if (cfg.hold === side) cfg.hold = "";
    noCommand[side] = !r.act;
    if (!r.act) return;
    if (side === "14") { cfg.act14 = r.act; cfg.aux14 = r.aux; cfg.piloted14 = r.piloted; cfg.spring14 = !!r.spring; }
    else { cfg.act12 = r.act; cfg.aux12 = r.aux; cfg.piloted12 = r.piloted; cfg.spring12 = !!r.spring; }
  }

  /**
   * Molla di centraggio: con tre posizioni accompagna sempre i comandi senza arresto. Al cambio del numero di
   * posizioni la molla dei lati con un comando segue la regola; con due posizioni resta quella scelta.
   */
  function autoSpring(side: Side, positionsChanged = false) {
    const s = sides[side];
    if (s.air) return;
    if (s.hold) return;
    const r = applySideChoice({ ...effective(side), spring: false }, positions());
    if (!r.act || isReturn(r.act)) return;
    if (positions() === 3) s.spring = !isManualDetent(r.act);
    else if (positionsChanged) s.spring = false;
  }

  /** dopo un cambio di caselle: molle di centraggio e controlli dei due lati con il nuovo numero di posizioni */
  let lastPositions = positions();
  function resyncSides() {
    const changed = positions() !== lastPositions;
    lastPositions = positions();
    for (const side of ["14", "12"] as const) { autoSpring(side, changed); syncSide(side); }
  }

  function setSide(side: Side, patch: Partial<SideChoice>) {
    const s = sides[side] = { ...sides[side], ...patch };
    if (!s.air) s.airExt = false;
    if (s.air) s.piloted = false;
    if (!s.piloted) s.pilotExt = false;
    if (!("spring" in patch)) autoSpring(side);
    syncSide(side);
    // il mantenimento cambia il comando dell'altro lato (con o senza arresto)
    if ("hold" in patch) { autoSpring(opposite(side)); }
    syncSide(opposite(side));
    update();
  }

  function renderSide(fs: HTMLFieldSetElement, side: Side) {
    const s = sides[side];
    const ret = s.air || !!s.hold;
    fs.replaceChildren(el("legend", {}, side === "14" ? "Comando sinistro (14)" : "Comando destro (12)"));
    // una posizione: la valvola non si comanda
    fs.disabled = positions() === 1;
    fs.title = fs.disabled ? "Valvola a una posizione: passaggi fissi, senza comandi" : "";
    fs.append(
      check(`vd-spring-${side}`, "Ritorno a molla", s.spring, false, (v) => setSide(side, { spring: v })),
      check(`vd-piloted-${side}`, "Pilotato (comando indiretto)", s.piloted, s.air, (v) => setSide(side, { piloted: v })),
      check(`vd-pilotext-${side}`, "Alimentazione esterna", s.pilotExt, !s.piloted, (v) => setSide(side, { pilotExt: v }), true),
      check(`vd-air-${side}`, "Molla pneumatica", s.air, false, (v) => setSide(side, { air: v, ...(v ? { drive: "", manual: "", mech: "", manual2: undefined, piloted: false } : {}) })),
      check(`vd-airext-${side}`, "Alimentazione esterna", s.airExt, !s.air, (v) => setSide(side, { airExt: v }), true),
      check(`vd-hold-${side}`, "Mantenimento in posizione", !!s.hold, false, (v) => setSide(side, {
        hold: v, ...(v ? { spring: false, air: false, piloted: false, drive: "", manual: "", mech: "", manual2: undefined } : {}),
      })),
    );
    const menus: [string, keyof SideChoice, Actuation[]][] = [
      ["Manuale", "manual", MANUAL_ACTUATIONS], ["Meccanico", "mech", MECH_ACTUATIONS], ["Pneumatico / Elettrico", "drive", DRIVE_ACTUATIONS],
    ];
    for (const [label, key, list] of menus) {
      const line = el("div", { class: "vd-menu" });
      const p = picker(`vd-${key}-${side}`, `${label} lato ${side}`, actOptions(list, side, String(s[key] ?? "")), String(s[key] ?? ""), ret,
        (v) => setSide(side, { [key]: v } as Partial<SideChoice>));
      line.append(el("span", { class: "vd-menu-label" }, label), p);
      line.title = ret ? "Con la molla pneumatica o il mantenimento il lato non ha altri comandi" : `Comando ${label.toLowerCase()} del lato ${side}`;
      fs.append(line);
    }
    if (s.manual2) {
      const keep = el("div", { class: "vd-keep" });
      const rm = el("button", { type: "button", class: "icon", "aria-label": "Togli il secondo comando manuale" }, "×");
      rm.addEventListener("click", () => setSide(side, { manual2: undefined }));
      keep.append(`Anche: ${ACTUATION_LABELS[s.manual2].replace(/^[^:]+: /, "")} `, rm);
      keep.title = "Secondo comando manuale dello stesso lato, scelto in una versione precedente";
      fs.append(keep);
    }
    // protezione del comando manuale (in più rispetto a FluidSIM, dal file VALVOLE)
    const g = side === "14" ? cfg.guard14 : cfg.guard12;
    const act = side === "14" ? cfg.act14 : cfg.act12;
    const aux = side === "14" ? cfg.aux14 : cfg.aux12;
    const manual = isManual(act) || (!!aux && isManual(aux));
    const guard = select(`vc-guard-${side}`, [["none", "Nessuna"], ["cover", "Protezione"], ["lock", "Protezione con blocco"]], g,
      `Protezione lato ${side}`);
    guard.disabled = !isManual(act);
    guard.addEventListener("change", () => {
      const v = guard.value as ValveConfig["guard14"];
      if (side === "14") cfg.guard14 = v; else cfg.guard12 = v;
      update(false);
    });
    const gr = row("Protezione del comando manuale", guard);
    gr.classList.add("vd-guard");
    gr.title = isManual(act) ? "Protezione contro l'azionamento involontario; con blocco si aziona solo dopo averla sbloccata"
      : manual ? "La protezione si mette sul comando principale del lato" : "Solo per i comandi manuali";
    fs.append(gr);
  }

  // --- centro: descrizione e corpo della valvola ------------------------------------------------
  const descSet = el("fieldset", { class: "vd-box" });
  const desc = el("input", { name: "vc-label", placeholder: "per esempio 5/2 elettropneumatica" }) as HTMLInputElement;
  desc.value = cfg.label;
  desc.addEventListener("input", () => { cfg.label = desc.value; update(false); });
  const ways = select("vc-ways", WAYS.map((w) => [String(w), `${w} vie`]), String(cfg.ways), "Vie");
  ways.title = "Bocche: " + WAYS.map((w) => `${w} vie ${WAY_PORTS[w].map(([n]) => n).join(", ")}`).join("; ");
  ways.addEventListener("change", () => {
    const n = cfg.boxes.length || 2;
    cfg.ways = Number(ways.value) as Ways;
    slots = Array.from({ length: SLOTS }, (_, i) => defaultBoxes(cfg.ways, n)[i] ?? "");
    resyncSides();
    update();
  });
  const dl = el("div", { class: "vd-desc" });
  dl.append(desc, ways);
  descSet.append(el("legend", {}, "Descrizione"), dl);

  const bodySet = el("fieldset", { class: "vd-box" });
  const rev = el("label", { class: "vd-check off vd-rev", title: "In Pneutrack ogni passaggio di una casella lavora già nei due sensi: l'aria torna indietro se la pressione a valle è più alta" });
  const revBox = el("input", { type: "checkbox", name: "vd-reversible", checked: "", disabled: "" });
  rev.append(revBox, " Reversibile (sempre, in Pneutrack)");
  const cellRow = el("div", { class: "vd-cells" });
  const initSet = el("fieldset", { class: "vd-init" });
  bodySet.append(el("legend", {}, "Corpo della valvola"), rev, cellRow, initSet);
  mid.append(descSet, bodySet);

  function renderCells(data: ComponentData | null) {
    cellRow.replaceChildren();
    const list = CELLS[cfg.ways];
    slots.forEach((text, i) => {
      const options: PickOption[] = [{ value: "", label: "Vuota", icon: null },
        ...list.map((c) => ({ value: formatBox(c.items), label: c.label, icon: cellIconSvg(cfg.ways, c.items) }))];
      // una casella scritta a mano nel file che non è nell'elenco resta da scegliere
      const known = text ? list.find((c) => sameBox(c.items, parseBox(text))) : undefined;
      if (text && !known) options.push({ value: text, label: `personalizzata: ${text}`, icon: null });
      const off = i >= MAX_POSITIONS;
      const p = picker(`vd-cell-${i}`, `Casella ${i + 1}`, options, known ? formatBox(known.items) : text, off, (v) => {
        slots[i] = v;
        resyncSides();
        update();
      });
      if (off) p.title = "Pneutrack gestisce valvole fino a 3 posizioni";
      cellRow.append(p);
    });
    // posizione iniziale: un pallino sotto ogni casella; si sceglie sempre, come in FluidSIM
    initSet.replaceChildren(el("legend", {}, "Posizione iniziale"));
    const radios = el("div", { class: "vd-radios4" });
    const n = data ? valveBoxes(data).length : 0;
    const startIdx = data ? boxIndex(restPosition(data), n) : -1;
    const restIdx = data ? boxIndex(naturalRestPosition(data), n) : -1;
    for (let i = 0; i < SLOTS; i++) {
      const r = el("input", { type: "radio", name: "vd-initial", "aria-label": `Posizione iniziale casella ${i + 1}` }) as HTMLInputElement;
      r.checked = i === startIdx;
      r.disabled = !data || i >= n;
      r.addEventListener("change", () => { cfg.initial = boxPosition(i, n); update(); });
      const c = el("span", { class: "vd-radio" });
      c.append(r);
      radios.append(c);
    }
    const held = data && startIdx !== restIdx && (isBistable(data) ||
      isManualDetent((startIdx === 0 ? data.actuation_14 : data.actuation_12) as Actuation));
    const hint = !data ? "" : startIdx === restIdx ? "Parte dalla casella di riposo."
      : held ? "Parte da questa casella e ci resta finché un comando non la sposta."
      : "Parte da questa casella; senza un comando che la tenga torna subito a riposo.";
    initSet.append(radios, el("div", { class: "vd-hint" }, hint));
    initSet.title = hint;
  }

  // --- segnale dominante, portata, comando ausiliario ---------------------------------------------
  function renderDominant() {
    domRow.replaceChildren();
    const ok = positions() > 1 && !isReturn(cfg.act14) && !isReturn(cfg.act12);
    const on = ok && !!cfg.dominant;
    const radio = (side: Side, label: string) => {
      const r = el("input", { type: "radio", name: "vd-dominant", value: side }) as HTMLInputElement;
      r.checked = on && cfg.dominant === side;
      r.disabled = !on;
      r.addEventListener("change", () => { cfg.dominant = side; update(); });
      const l = el("label", { class: `vd-check${on ? "" : " off"}` });
      l.append(r, ` ${label}`);
      return l;
    };
    const mid = check("vd-dominant-on", "Segnale dominante", on, !ok, (v) => { cfg.dominant = v ? (cfg.dominant || "14") : ""; update(); });
    mid.title = ok ? "Quando 14 e 12 sono comandati insieme vince il lato scelto" : "Solo se nessun lato ha il ritorno";
    domRow.append(radio("14", "Sinistra"), mid, radio("12", "Destra"));
  }

  const flow = el("input", { name: "vc-flow", placeholder: "es. 1000", inputmode: "decimal", class: "vd-num" }) as HTMLInputElement;
  flow.value = cfg.flow.replace(/\s*l\/min$/, "");
  flow.addEventListener("input", () => { cfg.flow = flow.value; update(false); });
  const ovrWrap = el("span", { class: "vd-ovr" });
  function renderFlow() {
    flowRow.replaceChildren();
    const f = el("label", { class: "vd-inline" });
    f.append("Portata nominale Qn ", flow, " l/min");
    flowRow.append(f);
    // comando manuale ausiliario (sezione AUSILIARI del file): si sceglie sempre, vale con un comando elettrico
    ovrWrap.replaceChildren();
    const electric = positions() > 1 && ((!noCommand["14"] && isElectric(cfg.act14)) || (!noCommand["12"] && isElectric(cfg.act12)));
    const ovr = picker("vd-override", "Comando manuale ausiliario", [
      { value: "none", label: "Nessuno", icon: null },
      { value: "push", label: "Comando manuale ausiliario", icon: controlIconSvg("override_push") },
      { value: "detent", label: "Comando manuale ausiliario con arresto", icon: controlIconSvg("override_detent") },
    ], cfg.override, !electric, (v) => { cfg.override = v as ValveConfig["override"]; update(); });
    const l = el("div", { class: `vd-inline vd-ovrrow${electric ? "" : " off"}` });
    l.append(el("span", {}, "Comando manuale ausiliario"), ovr);
    l.title = electric ? "Pulsante sul solenoide per azionare la valvola a mano" : "Solo con un comando elettrico su un lato";
    ovrWrap.append(l);
    flowRow.append(ovrWrap);
  }

  // --- in basso: messaggi e passaggi, anteprima ---------------------------------------------------
  const info = el("div", { class: "vd-info" });
  const msgs = el("ul", { class: "vc-msgs" });
  const table = el("table", { class: "vc-table" });
  info.append(msgs, table);
  const previewBox = el("div", { class: "vd-previewbox" });
  const look = select("vc-look", [["file", "Simboli del file VALVOLE"], ["schema", "Disegno attuale dello schema"]], "file", "Disegno dell'anteprima");
  look.addEventListener("change", () => update(false));
  const preview = el("div", { class: "vc-preview vd-preview" });
  previewBox.append(preview, look);
  bottom.append(info, previewBox);

  let result: ComponentData | null = null;
  /** valvola da disegnare quando le scelte non sono ancora complete: l'ultima valida, o quella di partenza */
  let lastGood: ComponentData = opts.comp;
  function update(full = true) {
    // caselle: piene da sinistra, almeno due
    const filled = slots.filter(Boolean);
    const gap = slots.findIndex((s) => !s) >= 0 && slots.slice(slots.findIndex((s) => !s)).some(Boolean);
    const notes: [string, string][] = [];
    if (gap) notes.push(["error", "Le caselle vanno riempite da sinistra, senza lasciarne vuote in mezzo."]);
    else if (filled.length < 1) notes.push(["error", "Serve almeno una casella."]);
    else cfg.boxes = filled;
    // una posizione: i lati non hanno comandi, le loro scelte non contano
    const one = positions() === 1;
    if (!one) for (const side of ["14", "12"] as const) if (sideErrors[side]) notes.push(["error", `Lato ${side}: ${sideErrors[side]}.`]);
    if (!one && cfg.hold && !sideErrors[cfg.hold]) {
      const o = sides[opposite(cfg.hold)];
      if (!o.manual || !DETENT_OF[o.manual] || o.drive || o.mech || o.spring || o.air) {
        notes.push(["error", `Il mantenimento del lato ${cfg.hold} va con una leva, un pulsante a spingere e tirare, un selettore o una chiave da solo sul lato opposto.`]);
      }
    }
    result = null;
    let data: ComponentData | null = null;
    if (!notes.length) {
      try {
        data = applyValveConfig(opts.comp, cfg);
        // una valvola nuova non ha ancora la sigla: la riceve quando si inserisce
        buildComponent({ ...data, id: data.id || "V" });
        result = data;
        lastGood = data;
      } catch (e) {
        data = null;
        notes.push(["error", e instanceof ParameterError || e instanceof Error ? e.message.replace(/^[^:]+: /, "") : String(e)]);
      }
    }
    // l'anteprima segue ogni scelta, anche quando non va ancora bene: le caselle piene da sinistra e i comandi scelti
    let draft: ComponentData | null = data;
    if (!draft) {
      try {
        const boxes = slots.slice(0, positions());
        draft = applyValveConfig(opts.comp, { ...cfg, boxes: boxes.length ? boxes : cfg.boxes });
        for (const side of ["14", "12"] as const) {
          if (noCommand[side] || (cfg.hold === side && !draft.detent_at)) draft[`actuation_${side}`] = "none" as Actuation;
        }
      } catch { draft = null; }
    }
    if (full) { renderSide(left, "14"); renderSide(right, "12"); }
    renderCells(draft);
    renderDominant();
    if (full) renderFlow();
    ways.value = String(cfg.ways);
    apply.disabled = !result;
    const shown = data ?? lastGood;
    if (look.value === "file") {
      let a: ReturnType<typeof valveArtSvg>;
      try { a = valveArtSvg(draft ?? shown); } catch { a = valveArtSvg(shown); }
      const pad = 1;
      preview.innerHTML = `<svg class="vc-art" viewBox="${a.x0 - pad} ${a.y0 - pad} ${a.w + 2 * pad} ${a.h + 2 * pad}"
        role="img" aria-label="Anteprima del simbolo">${a.svg}</svg>`;
      for (const t of [...VALVE_ART.issues, ...a.notes]) notes.push(["warn", t]);
    } else {
      const g = geometry(shown);
      const pad = 16;
      preview.innerHTML = `<svg class="symbol" viewBox="${-g.w / 2 - pad - 30} ${-g.h / 2 - pad - 10} ${g.w + 2 * pad + 60} ${g.h + 2 * pad + 20}"
        role="img" aria-label="Anteprima del simbolo">${g.svg}</svg>`;
    }
    if (data) {
      const n = cfg.boxes.length;
      const kind = n === 1 ? "a una posizione: passaggi fissi, senza comandi"
        : n === 3 ? "a tre posizioni, il centro è la posizione di riposo"
        : isBistable(data) ? "bistabile: resta dove l'ha portata l'ultimo comando" : "monostabile: il ritorno la riporta a riposo";
      notes.unshift(["", `Valvola ${data.function?.replace(/[EP]$/, "")} ${kind}.`]);
      if (data.boxes) notes.push(["", "Corpo personalizzato: nel file la valvola porta le sue caselle."]);
      const dupes = cfg.boxes.some((b, i) => cfg.boxes.some((c, j) => j > i && sameBox(parseBox(b), parseBox(c))));
      if (dupes) notes.push(["warn", "Due caselle uguali: una posizione non cambia nulla."]);
      if (data.dominant) notes.push(["", `Segnale dominante: con 14 e 12 insieme vince il lato ${data.dominant}.`]);
    }
    msgs.replaceChildren(...notes.map(([cls, t]) => el("li", cls ? { class: cls } : {}, t)));
    // passaggi di ogni posizione, come li vede la simulazione
    table.replaceChildren();
    if (!data) return;
    try {
      const boxes = cfg.boxes.map(parseBox);
      const paths = boxPaths(boxes);
      const thead = el("tr");
      thead.append(el("th", {}, "Posizione"), el("th", {}, "Passaggi in simulazione"));
      table.append(thead);
      boxes.forEach((_, i) => {
        const pos = boxPosition(i, boxes.length);
        const tr = el("tr");
        const pairs = paths[pos] ?? [];
        tr.append(el("td", {}, boxes.length === 1 ? "unica" : POSITION_NAMES[pos]!), el("td", {}, pairs.length ? pairs.map(([a, b]) => `${a}–${b}`).join(", ") : "tutte chiuse"));
        table.append(tr);
      });
    } catch { /* caselle non leggibili: c'è già il messaggio */ }
  }
  apply.addEventListener("click", () => {
    if (!result) return;
    const name = saveBox.checked ? (cfg.label.trim() || result.function || "Valvola") : null;
    close();
    opts.onApply(result, name);
  });

  document.body.append(overlay);
  update();
  desc.focus();
  return close;
}
