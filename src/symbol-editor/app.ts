/**
 * Editor dei simboli grafici: interfaccia (pagina editor-simboli.html).
 * Si disegnano forme in M sulla griglia, si inseriscono gli elementi della ISO 1219-1 sezione 8 e si salva
 * come simbolo (base per altri disegni, solo nell'editor) o come componente (con le porte complete: va nella
 * palette dello schema). Vedi `library.ts`.
 */
import {
  type Item, type Motion, type PortItem, type Pt, type SymbolDoc, type TextAlign, type TextItem, MOTION_LABEL, TEXT_ALIGN_LABEL, TEXT_LINE, cleanText, textLines, withAlign, PORT_DIR_LABEL, defaultStep, motionOffset, PORT_KIND_LABEL, PORT_NAMES, R2, nearestSide, port, TEXT_SIZE, addItems, arc, arcPts, bbox, bboxAll,
  checks, circle, emptyDoc, esc, line, loadDoc, mapItem, poly, rect, rotateItem, saveDoc, shapeSvg, svgString, text, thumbSvg,
  translate, triPts, unwrap, gridCenter, snapItems, arrow, arrowLength, lineLength, regroup, setArrowField, setLineField, wholeGroups, withGroups, mergeItems, splitItems, unitsOf,
} from "./model";
import { ISO_ELEMENTS, ISO_SECTIONS, type IsoElement, buildElement } from "./iso-elements";
import { type CmdState, type Command, ICON, barHtml, canRun, commandForKey, keyLabel } from "./commands";
import { PORT_ORDER, SYMBOL_CLIP_KEY, makeSymbolClip, parseSymbolClip, pasteItems, storeSymbolClip, storedSymbolClip } from "./clipboard";
import {
  type ElementKind, type SavedSymbol, ELEMENT_FILES, LIBRARY_KEY, archiveFile, componentErrors, docSource, elementFile, mergeLibrary, parseArchive,
  readLibrary, splitLegacyArchive, upsertSymbol, writeLibrary,
} from "./library";
import { saveFile, SYMBOLS_DIR } from "../ui/savefile";

export const STORAGE_KEY = "pneutrack-editor-simboli";

type Tool = "select" | "pan" | "line" | "rect" | "circle" | "arc" | "tri" | "arrow" | "text" | "port" | "place";
type Draft =
  | { t: "line"; pts: Pt[] }
  | { t: "rect" | "circle" | "arrow" | "tri"; a: Pt }
  | { t: "marquee"; a: Pt }
  | { t: "arcC"; c: Pt }
  | { t: "arcE"; c: Pt; r: number; a0: number };

/** strumenti a sinistra: nome con il tasto (suggerimento) e icona 20×20 */
const TOOLS: [Tool, string, string][] = [
  ["select", "Seleziona (V)", `<path d="M5 3v13l3.5-3.5L11 18l2.2-1-2.5-5.3H16z"/>`],
  ["pan", "Mano: sposta la vista (spazio)", `<path d="M7 10V4.5a1.2 1.2 0 0 1 2.4 0V9M9.4 9V3.3a1.2 1.2 0 0 1 2.4 0V9M11.8 9V4.3a1.2 1.2 0 0 1 2.4 0V10M14.2 10V7a1.2 1.2 0 0 1 2.4 0v5a6 6 0 0 1-6 6h-.6a5 5 0 0 1-4-2l-3-4a1.2 1.2 0 0 1 1.9-1.5L7 12.5"/>`],
  ["line", "Linea (L): clic per i punti, doppio clic o Invio per chiudere", `<path d="M3 16 9 6l4 7 4-9"/><circle cx="3" cy="16" r="1.2"/><circle cx="9" cy="6" r="1.2"/><circle cx="13" cy="13" r="1.2"/><circle cx="17" cy="4" r="1.2"/>`],
  ["rect", "Rettangolo (R)", `<rect x="3" y="5" width="14" height="10"/>`],
  ["circle", "Cerchio (C)", `<circle cx="10" cy="10" r="6.5"/>`],
  ["arc", "Arco (O): centro, inizio, fine", `<path d="M3 15a7 7 0 0 1 14 0"/><path d="M10 15h.01" stroke-width="2.6"/>`],
  ["tri", "Triangolo (G)", `<path d="M10 3.5 17 16H3z"/>`],
  ["arrow", "Freccia (A)", `<path d="M3.5 16.5 12 8"/><path d="M16.5 3.5 9.5 6 14 10.5z" fill="currentColor"/>`],
  ["text", "Testo (T)", `<path d="M4 5V3.5h12V5M10 3.5V17M7.5 17h5"/>`],
  ["port", "Porta (P): punto di collegamento sui nodi di 1M", `<path d="M2 10h7"/><circle cx="11.5" cy="10" r="2.5" fill="currentColor"/><path d="M14 10h4" stroke-dasharray="1.5 1.5"/>`],
];
const TOOL_NAME: Record<Tool, string> = {
  select: "selezione", pan: "sposta vista", line: "linea", rect: "rettangolo", circle: "cerchio", arc: "arco",
  tri: "triangolo", arrow: "freccia", text: "testo", port: "porta", place: "inserisci",
};
const KIND: Record<Item["t"], string> = { arrow: "Freccia", line: "Linea", rect: "Rettangolo", circle: "Cerchio", poly: "Poligono", text: "Testo", arc: "Arco", port: "Porta" };
const KEY_TOOL: Record<string, Tool> = { v: "select", l: "line", r: "rect", c: "circle", o: "arc", g: "tri", a: "arrow", t: "text", p: "port" };


export interface SymbolEditor {
  readonly doc: SymbolDoc;
  readonly elements: IsoElement[];
  /** comandi della barra e della tastiera */
  readonly commands: Command[];
  /** il comando si può usare ora (es. «paste» con gli appunti pieni) */
  canRun(id: string): boolean;
  svg(): string;
}

export interface SymbolEditorOptions {
  /** comandi in più (es. Taglia, Copia, Incolla): vanno nella barra se il loro id è in BAR_LAYOUT */
  extraCommands?: (api: EditorApi) => Command[];
}

/** ciò che un comando aggiunto da fuori può leggere e fare sull'editor */
export interface EditorApi {
  doc(): SymbolDoc;
  selected(): Item[];
  /** salva lo stato per Annulla: va chiamato prima di cambiare il disegno */
  pushHistory(): void;
  /** aggiunge forme al disegno e le seleziona */
  insert(items: Item[]): void;
  /** forme selezionate tolte dal disegno */
  deleteSelected(): void;
  /** ridisegna foglio, pannelli e barra */
  refresh(): void;
  status(msg: string): void;
}

export function startSymbolEditor(root: Document = document, opts: SymbolEditorOptions = {}): SymbolEditor {
  const $ = <T extends Element = HTMLElement>(s: string) => root.querySelector(s) as T;
  const cv = $<SVGSVGElement>("#se-cv");
  const main = $("#se-main");
  const textBox = $<HTMLTextAreaElement>("#se-text");

  let doc: SymbolDoc = emptyDoc();
  let sel = new Set<number>();
  let tool: Tool = "select";
  let snap = 0.5;
  const view = { x: 140, y: 140, s: 26 };
  const hist: string[] = [], redoStack: string[] = [];
  let pending: IsoElement | null = null;
  let draft: Draft | null = null;
  let cursor = { x: 0, y: 0 };
  let drag: { k: "pan"; sx: number; sy: number; vx: number; vy: number } | { k: "move"; last: Pt; moved: boolean } | { k: "marq" } | { k: "shape" } | null = null;
  let spaceDown = false;
  let lastDown: { id: number | null; t: number } = { id: null, t: -1e9 };
  /** anteprima delle parti mobili: caselle di cui scorre la valvola e frazione di corsa del pistone */
  let preview = { shift: 0, frac: 0 };
  /** testo in modifica sul foglio: nuovo in un punto o esistente */
  let editing: { at: Pt; id: number | null; al: TextAlign } | null = null;

  const snapv = (v: number) => R2(Math.round(v / snap) * snap);
  const pushH = () => { hist.push(JSON.stringify(doc)); if (hist.length > 150) hist.shift(); redoStack.length = 0; };
  const undo = () => { const s = hist.pop(); if (!s) return; redoStack.push(JSON.stringify(doc)); doc = JSON.parse(s); sel.clear(); refresh(); };
  const redo = () => { const s = redoStack.pop(); if (!s) return; hist.push(JSON.stringify(doc)); doc = JSON.parse(s); sel.clear(); refresh(); };
  const selected = () => doc.items.filter((i) => sel.has(i.id));
  const replaceSelected = (f: (it: Item) => Item) => { doc.items = doc.items.map((i) => (sel.has(i.id) ? f(i) : i)); };
  const insert = (items: Item[]) => { sel = new Set(addItems(doc, items)); };

  /* ===== Disegno ===== */
  function draw() {
    const W = cv.clientWidth, H = cv.clientHeight;
    const x0 = -view.x / view.s, y0 = -view.y / view.s, x1 = (W - view.x) / view.s, y1 = (H - view.y) / view.s;
    let g = "";
    for (let x = Math.floor(x0); x <= x1; x++) g += `<line class="${x % 2 ? "g2" : "g1"}" x1="${x}" y1="${y0}" x2="${x}" y2="${y1}"/>`;
    for (let y = Math.floor(y0); y <= y1; y++) g += `<line class="${y % 2 ? "g2" : "g1"}" x1="${x0}" y1="${y}" x2="${x1}" y2="${y}"/>`;
    g += `<path class="origin" d="M-.4 0H.4M0 -.4V.4"/>`;
    let it = "";
    for (const i of doc.items) {
      if (editing && editing.id === i.id) continue;
      const off = i.mv ? motionOffset(doc.anim, doc.items, i.mv, preview.shift, preview.frac) : [0, 0];
      const tr = off[0] || off[1] ? ` transform="translate(${off[0]} ${off[1]})"` : "";
      const cls = [sel.has(i.id) ? "sel" : "", i.mv ? `mv mv-${i.mv}` : ""].filter(Boolean).join(" ");
      it += `<g data-id="${i.id}" class="${cls}"${tr}>${shapeSvg(i, 0.1, "currentColor")}${shapeSvg(i, 0, "", true)}</g>`;
    }
    let ov = "";
    const D = `class="draft"`;
    if (draft) {
      const c: Pt = [cursor.x, cursor.y];
      if (draft.t === "line" && draft.pts.length) ov += `<polyline ${D} points="${draft.pts.concat([c]).map((p) => p.join(",")).join(" ")}"/>`;
      if (draft.t === "rect") ov += `<rect ${D} x="${Math.min(draft.a[0], c[0])}" y="${Math.min(draft.a[1], c[1])}" width="${Math.abs(c[0] - draft.a[0])}" height="${Math.abs(c[1] - draft.a[1])}"/>`;
      if (draft.t === "circle") ov += `<circle ${D} cx="${draft.a[0]}" cy="${draft.a[1]}" r="${Math.hypot(c[0] - draft.a[0], c[1] - draft.a[1])}"/>`;
      if (draft.t === "marquee") ov += `<rect class="marquee" x="${Math.min(draft.a[0], c[0])}" y="${Math.min(draft.a[1], c[1])}" width="${Math.abs(c[0] - draft.a[0])}" height="${Math.abs(c[1] - draft.a[1])}"/>`;
      if (draft.t === "arrow" || draft.t === "tri") ov += `<line ${D} x1="${draft.a[0]}" y1="${draft.a[1]}" x2="${c[0]}" y2="${c[1]}"/>`;
      if (draft.t === "tri") ov += `<polygon ${D} points="${triPts(draft.a, c).map((p) => p.join(",")).join(" ")}"/>`;
      if (draft.t === "arcC") ov += `<line ${D} x1="${draft.c[0]}" y1="${draft.c[1]}" x2="${c[0]}" y2="${c[1]}"/>`;
      if (draft.t === "arcE") {
        const a1 = Math.atan2(c[1] - draft.c[1], c[0] - draft.c[0]) * 180 / Math.PI;
        ov += `<polyline ${D} points="${arcPts(draft.c[0], draft.c[1], draft.r, draft.a0, unwrap(draft.a0, a1), 30).map((p) => p.join(",")).join(" ")}"/>`;
      }
    }
    if (tool !== "select" && tool !== "pan") ov += `<circle class="cursor" cx="${cursor.x}" cy="${cursor.y}" r=".15"/>`;
    cv.innerHTML = `<g transform="translate(${view.x} ${view.y}) scale(${view.s})">${g}${it}${ov}</g>`;
    $("#se-status").textContent = `x ${cursor.x}M  y ${cursor.y}M  ·  ${doc.items.length} forme  ·  zoom ${Math.round(view.s / 26 * 100)}%  ·  strumento: ${TOOL_NAME[tool]}${tool === "place" && pending ? ": " + pending.id : ""}`;
    placeTextBox();
    syncBar();
  }

  /* ===== Testo sul foglio ===== */
  function placeTextBox() {
    if (!editing) return;
    const size = TEXT_SIZE * view.s;
    textBox.style.left = `${view.x + editing.at[0] * view.s}px`;
    textBox.style.top = `${view.y + editing.at[1] * view.s - size * 1.15}px`;
    textBox.style.fontSize = `${Math.max(10, size)}px`;
    textBox.style.lineHeight = String(TEXT_LINE);
    // la casella si allinea come il testo: x è l'inizio, il centro o la fine delle righe
    textBox.style.textAlign = editing.al === "middle" ? "center" : editing.al === "end" ? "right" : "left";
    textBox.style.transform = editing.al === "middle" ? "translateX(-50%)" : editing.al === "end" ? "translateX(-100%)" : "";
    fitTextBox();
  }
  /** la casella cresce con le righe e con la riga più lunga */
  function fitTextBox() {
    const lines = textLines(textBox.value);
    textBox.rows = Math.max(1, lines.length);
    textBox.cols = Math.max(10, ...lines.map((l) => l.length + 1));
  }
  function startText(at: Pt, existing?: TextItem) {
    if (editing) commitText();
    editing = { at: existing ? [existing.x, existing.y] : at, id: existing ? existing.id : null, al: existing?.al ?? "start" };
    textBox.value = existing ? existing.s : "";
    textBox.hidden = false;
    draw();
    textBox.focus();
    textBox.select();
  }
  function commitText() {
    if (!editing) return;
    // si tolgono gli spazi in coda a ogni riga e le righe vuote in testa e in coda; quelle in mezzo restano
    const e = editing, s = cleanText(textBox.value);
    editing = null;
    textBox.hidden = true;
    if (e.id === null) {
      if (s) { pushH(); insert([text(e.at[0], e.at[1], s)]); }
    } else {
      const old = doc.items.find((i) => i.id === e.id);
      if (old && old.t === "text" && s !== old.s) {
        pushH();
        doc.items = s ? doc.items.map((i) => (i.id === e.id ? { ...old, s } : i)) : doc.items.filter((i) => i.id !== e.id);
        sel = s ? new Set([e.id]) : new Set();
      }
    }
    refresh();
  }
  function cancelText() { if (!editing) return; editing = null; textBox.hidden = true; draw(); }
  textBox.addEventListener("input", fitTextBox);
  textBox.addEventListener("keydown", (e) => {
    // Invio conferma, Maiusc+Invio (o Alt+Invio) va a capo
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) { e.preventDefault(); commitText(); }
    else if (e.key === "Escape") { e.preventDefault(); cancelText(); }
    e.stopPropagation();
  });
  textBox.addEventListener("blur", () => commitText());

  /* ===== Strumenti ===== */
  function buildTools() {
    $("#se-tools").innerHTML = TOOLS.map(([k, n, ic]) => {
      const key = Object.entries(KEY_TOOL).find(([, t]) => t === k)?.[0];
      return `<button type="button" data-t="${k}" title="${esc(n)}" aria-label="${esc(n)}"><svg viewBox="0 0 20 20" aria-hidden="true">${ic}</svg>${key ? `<kbd>${key.toUpperCase()}</kbd>` : ""}</button>`;
    }).join("");
    root.querySelectorAll<HTMLButtonElement>("#se-tools button").forEach((b) => (b.onclick = () => setTool(b.dataset.t as Tool)));
    markTool();
  }
  function markTool() { root.querySelectorAll<HTMLButtonElement>("#se-tools button").forEach((b) => b.classList.toggle("on", b.dataset.t === tool)); }
  function setTool(t: Tool) {
    if (editing) commitText();
    tool = t; draft = null;
    if (t !== "place") pending = null;
    markTool(); draw();
  }

  const wpt = (e: { clientX: number; clientY: number }): Pt => {
    const r = cv.getBoundingClientRect();
    return [(e.clientX - r.left - view.x) / view.s, (e.clientY - r.top - view.y) / view.s];
  };
  /** forma sotto il puntatore; si cerca per coordinate perché il foglio viene ridisegnato tra un clic e l'altro */
  const itemAt = (e: MouseEvent): number | null => {
    const hit = root.elementFromPoint(e.clientX, e.clientY) ?? (e.target as Element | null);
    const el = hit?.closest?.("[data-id]") as HTMLElement | null;
    return el ? Number(el.dataset.id) : null;
  };

  cv.addEventListener("pointerdown", (e) => {
    if (editing) { commitText(); return; }
    try { cv.setPointerCapture(e.pointerId); } catch { /* niente */ }
    const [wx, wy] = wpt(e), p: Pt = [snapv(wx), snapv(wy)];
    cursor = { x: p[0], y: p[1] };
    if (e.button === 1 || tool === "pan" || spaceDown) { drag = { k: "pan", sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; return; }
    if (tool === "select") {
      const id = itemAt(e);
      // doppio clic su un testo: si modifica sul foglio. Si riconosce qui perché il foglio viene
      // ridisegnato a ogni clic e il browser non sempre invia "dblclick"
      const now = e.timeStamp, dbl = id !== null && lastDown.id === id && now - lastDown.t < 450;
      lastDown = { id, t: dbl ? -1e9 : now };
      const hitIt = dbl ? doc.items.find((i) => i.id === id) : undefined;
      if (hitIt?.t === "text") { e.preventDefault(); sel = new Set([hitIt.id]); startText([hitIt.x, hitIt.y], hitIt); return; }
      if (id !== null) { // un elemento unico (gruppo) si seleziona tutto
        const unit = withGroups(doc.items, [id]);
        if (e.shiftKey) { if (sel.has(id)) for (const u of unit) sel.delete(u); else for (const u of unit) sel.add(u); }
        else if (!sel.has(id)) sel = unit;
        pushH(); drag = { k: "move", last: p, moved: false };
      } else {
        if (!e.shiftKey) sel.clear();
        draft = { t: "marquee", a: [wx, wy] }; drag = { k: "marq" };
      }
      panels(); draw(); return;
    }
    if (tool === "place" && pending) { pushH(); insert(buildElement(pending, p[0], p[1], doc.items)); setTool("select"); panels(); return; }
    if (tool === "line") { // clic: un punto; doppio clic (o Invio) chiude la linea
      if (!draft || draft.t !== "line") draft = { t: "line", pts: [] };
      const lp = draft.pts[draft.pts.length - 1];
      if (lp && lp[0] === p[0] && lp[1] === p[1] && e.timeStamp - lastDown.t < 450) { finishLine(); return; }
      lastDown = { id: null, t: e.timeStamp };
      draft.pts.push(p); draw(); return;
    }
    if (tool === "rect" || tool === "circle" || tool === "arrow" || tool === "tri") { draft = { t: tool, a: p }; drag = { k: "shape" }; draw(); return; }
    if (tool === "arc") { // 3 clic: centro, inizio (raggio e angolo), fine (angolo)
      if (!draft || (draft.t !== "arcC" && draft.t !== "arcE")) draft = { t: "arcC", c: p };
      else if (draft.t === "arcC") {
        const r = Math.hypot(p[0] - draft.c[0], p[1] - draft.c[1]);
        if (r > 0) draft = { t: "arcE", c: draft.c, r: R2(r), a0: Math.atan2(p[1] - draft.c[1], p[0] - draft.c[0]) * 180 / Math.PI };
      } else {
        const a1 = unwrap(draft.a0, Math.atan2(p[1] - draft.c[1], p[0] - draft.c[0]) * 180 / Math.PI);
        pushH(); insert([arc(draft.c[0], draft.c[1], draft.r, draft.a0, a1)]); draft = null; panels();
      }
      draw(); return;
    }
    if (tool === "text") { e.preventDefault(); startText(p); return; }
    if (tool === "port") { // le porte stanno sui nodi di 1M, come le porte dei componenti sullo schema
      const at: Pt = [Math.round(wx), Math.round(wy)];
      const used = new Set(doc.items.filter((i): i is PortItem => i.t === "port").map((i) => i.name));
      const name = PORT_ORDER.find((n) => !used.has(n)) ?? "1";
      pushH(); insert([port(at[0], at[1], name, nearestSide(doc.items, at))]);
      showTab("se-prop"); refresh(); return;
    }
  });
  cv.addEventListener("pointermove", (e) => {
    const [wx, wy] = wpt(e), p: Pt = [snapv(wx), snapv(wy)];
    cursor = { x: p[0], y: p[1] };
    if (drag?.k === "pan") { view.x = drag.vx + e.clientX - drag.sx; view.y = drag.vy + e.clientY - drag.sy; }
    else if (drag?.k === "move") {
      const dx = p[0] - drag.last[0], dy = p[1] - drag.last[1];
      if (dx || dy) { replaceSelected((i) => translate(i, dx, dy)); drag.last = p; drag.moved = true; }
    }
    draw();
  });
  cv.addEventListener("pointerup", (e) => {
    const [wx, wy] = wpt(e), p: Pt = [snapv(wx), snapv(wy)];
    if (drag?.k === "shape" && draft && "a" in draft) {
      const a = draft.a;
      let items: Item[] = [];
      if (draft.t === "rect" && p[0] !== a[0] && p[1] !== a[1]) items = [rect(Math.min(a[0], p[0]), Math.min(a[1], p[1]), Math.abs(p[0] - a[0]), Math.abs(p[1] - a[1]))];
      else if (draft.t === "circle" && Math.hypot(p[0] - a[0], p[1] - a[1]) > 0) items = [circle(a[0], a[1], R2(Math.hypot(p[0] - a[0], p[1] - a[1])))];
      else if (draft.t === "tri" && (p[0] !== a[0] || p[1] !== a[1])) items = [poly(triPts(a, p))];
      else if (draft.t === "arrow" && (p[0] !== a[0] || p[1] !== a[1])) items = [arrow(a, p)];
      if (items.length) { pushH(); insert(items); }
      draft = null; panels();
    }
    if (drag?.k === "marq" && draft?.t === "marquee") {
      const a = draft.a, x0 = Math.min(a[0], wx), x1 = Math.max(a[0], wx), y0 = Math.min(a[1], wy), y1 = Math.max(a[1], wy);
      const inside = new Set<number>();
      for (const i of doc.items) { const b = bbox(i); if (b[0] >= x0 && b[2] <= x1 && b[1] >= y0 && b[3] <= y1) inside.add(i.id); }
      for (const id of wholeGroups(doc.items, inside)) sel.add(id); // un elemento unico entra solo se è dentro tutto
      draft = null; panels();
    }
    if (drag?.k === "move" && !drag.moved) hist.pop();
    if (drag?.k === "move") panels();
    drag = null; draw();
  });
  function finishLine() {
    if (draft?.t !== "line") return;
    const pts = draft.pts.filter((p, i, a) => i === 0 || p[0] !== a[i - 1]![0] || p[1] !== a[i - 1]![1]);
    if (pts.length > 1) { pushH(); insert([line(pts)]); }
    draft = null; panels(); draw();
  }
  cv.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = e.deltaY < 0 ? 1.15 : 1 / 1.15, ns = Math.min(160, Math.max(6, view.s * k));
    view.x = mx - (mx - view.x) * ns / view.s; view.y = my - (my - view.y) * ns / view.s; view.s = ns; draw();
  }, { passive: false });

  root.addEventListener("keydown", (e) => {
    const a = root.activeElement;
    if (a && /INPUT|SELECT|TEXTAREA/.test(a.tagName)) return;
    if (e.code === "Space") { spaceDown = true; e.preventDefault(); }
    const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
    // Ctrl+C / Ctrl+X: la copia si fa qui; l'evento "copy"/"cut" che segue la mette anche negli appunti del sistema.
    // Ctrl+V: l'evento "paste" legge gli appunti del sistema; se il browser non lo invia si incolla dalla memoria.
    if (mod && !e.shiftKey && !e.altKey && (k === "c" || k === "x")) { keyClip = k === "c" ? copySel() : cutSel(); later(() => { keyClip = undefined; }); return; }
    if (mod && !e.shiftKey && !e.altKey && k === "v") { pastePending = true; later(() => { if (pastePending) { pastePending = false; paste(); } }); return; }
    const cmd = commandForKey(commands, e);
    if (cmd) { e.preventDefault(); if (canRun(cmd, cmdState())) cmd.run(); return; }
    if (k === "enter" || k === "escape") {
      if (draft) { if (k === "enter" && draft.t === "line") finishLine(); else { draft = null; draw(); } }
      else if (k === "escape") { sel.clear(); setTool("select"); panels(); }
      else if (k === "enter") { const s = selected(); if (s.length === 1 && s[0]!.t === "text") startText([s[0]!.x, s[0]!.y], s[0] as TextItem); }
      return;
    }
    const t = KEY_TOOL[k];
    if (t && !mod && !e.altKey) { setTool(t); return; }
    const st = e.shiftKey ? 1 : snap;
    const dm = ({ arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] } as Record<string, Pt>)[k];
    if (dm && sel.size) { pushH(); replaceSelected((i) => translate(i, dm[0], dm[1])); draw(); panels(); e.preventDefault(); }
  });
  root.addEventListener("keyup", (e) => { if (e.code === "Space") spaceDown = false; });

  /* ===== Appunti: copia e incolla, anche tra simboli diversi ===== */
  /** testo copiato da Ctrl+C/Ctrl+X in attesa dell'evento del browser (undefined: nessuno) */
  let keyClip: string | null | undefined;
  let pastePending = false;
  const later = (f: () => void) => setTimeout(f, 0);
  const forms = (n: number) => (n === 1 ? "1 forma" : `${n} forme`);
  /** le forme selezionate, con gli elementi unici interi, in ordine di disegno */
  const clipSource = () => { const ids = withGroups(doc.items, sel); return doc.items.filter((i) => ids.has(i.id)); };
  /** copia la selezione negli appunti dell'editor; restituisce il testo per quelli del sistema */
  function copySel(): string | null {
    if (editing) return null;
    const clip = makeSymbolClip(clipSource(), doc.name);
    if (!clip) { status("Niente da copiare: seleziona una o più forme."); return null; }
    const t = storeSymbolClip(clip);
    status(`Copiat${clip.items.length === 1 ? "a" : "e"} ${forms(clip.items.length)}: apri un altro simbolo e incolla con Ctrl+V.`);
    panels();
    return t;
  }
  function cutSel(): string | null {
    const t = copySel();
    if (t) { delSel(); status("Tagliato: incolla con Ctrl+V, anche in un altro simbolo."); }
    return t;
  }
  /** incolla gli appunti (dal sistema se validi, altrimenti dalla memoria del browser) e seleziona le forme nuove */
  function paste(text?: string | null) {
    if (editing) return;
    const clip = parseSymbolClip(text) ?? storedSymbolClip();
    if (!clip) { status("Niente da incollare: copia prima delle forme con Ctrl+C."); return; }
    const r = pasteItems(clip, doc.items);
    pushH(); insert(r.items); setTool("select"); refresh();
    const notes = [r.dx ? `spostate di ${r.dx} M in basso a destra` : "nello stesso punto dell'originale",
      ...r.renamed.map(([a, b]) => `porta ${a} già presente, rinumerata ${b}`)];
    status(`Incollat${r.items.length === 1 ? "a" : "e"} ${forms(r.items.length)}: ${notes.join("; ")}.`);
  }
  const typing = () => { const a = root.activeElement; return !!a && /INPUT|SELECT|TEXTAREA/.test(a.tagName); };
  root.addEventListener("copy", (e) => {
    if (typing() || root.getSelection?.()?.toString()) return;
    const t = keyClip !== undefined ? keyClip : copySel();
    keyClip = undefined;
    if (t && e.clipboardData) { e.clipboardData.setData("text/plain", t); e.preventDefault(); }
  });
  root.addEventListener("cut", (e) => {
    if (typing() || root.getSelection?.()?.toString()) return;
    const t = keyClip !== undefined ? keyClip : cutSel();
    keyClip = undefined;
    if (t && e.clipboardData) { e.clipboardData.setData("text/plain", t); e.preventDefault(); }
  });
  root.addEventListener("paste", (e) => {
    if (typing()) return;
    pastePending = false;
    e.preventDefault();
    paste(e.clipboardData?.getData("text/plain"));
  });
  const cmdButton = (id: string) => {
    const c = commands.find((x) => x.id === id)!, k = c.keys?.[0];
    return `<button data-cmd="${id}" title="${esc(c.title + (k ? ` (${keyLabel(k)})` : ""))}"${canRun(c, cmdState()) ? "" : " disabled"}>${c.label}</button>`;
  };

  function delSel() { if (!sel.size) return; pushH(); doc.items = doc.items.filter((i) => !sel.has(i.id)); sel.clear(); refresh(); }
  function dup() {
    if (!sel.size) return;
    pushH();
    insert(regroup(selected().map((i) => translate(i, 1, 1)), doc.items));
    refresh();
  }
  function xform(kind: "h" | "v" | "r" | "r45") {
    if (!sel.size) return;
    pushH();
    const b = bboxAll(selected());
    let cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    // centro sulla griglia (sul mezzo passo per lo specchio): ciò che è sui nodi resta sui nodi; le porte su 1M
    if (kind !== "r45") {
      const q = selected().some((i) => i.t === "port") ? Math.max(1, snap) : snap;
      cx = gridCenter(cx, q, kind !== "r"); cy = gridCenter(cy, q, kind !== "r");
    }
    if (kind === "r" || kind === "r45") replaceSelected((i) => rotateItem(i, kind === "r" ? 90 : 45, cx, cy));
    else replaceSelected((i) => mapItem(i, kind === "h" ? (x: number, y: number): Pt => [2 * cx - x, y] : (x: number, y: number): Pt => [x, 2 * cy - y]));
    refresh();
  }

  /** Unisci: la selezione (almeno due forme o elementi) diventa un'unione che si muove tutta insieme. */
  function mergeSel() {
    const r = mergeItems(doc.items, sel);
    if (!r) { status("Per unire seleziona almeno due forme o elementi."); return; }
    pushH();
    doc.items = r.items;
    sel = withGroups(doc.items, sel);
    refresh();
    status(`Unione di ${r.units} parti: si seleziona e si sposta tutta insieme. Dividi (Ctrl+Maiusc+G) la riporta com'era.`);
  }
  /** Dividi: scioglie l'unione selezionata (solo l'ultima); gli elementi ISO restano interi. */
  function splitSel() {
    const r = splitItems(doc.items, sel);
    if (!r) { status(sel.size ? "Nella selezione non ci sono unioni: gli elementi ISO non si dividono." : "Seleziona un'unione da dividere."); return; }
    pushH();
    doc.items = r.items;
    refresh();
    status(r.unions === 1 ? "Unione divisa: le parti tornano come prima di Unisci." : `${r.unions} unioni divise: le parti tornano come prima di Unisci.`);
  }

  /** Allinea alla griglia le forme selezionate (senza selezione tutte), spostandole senza deformarle. */
  function snapSel() {
    if (!doc.items.length) return;
    const ids = sel.size ? new Set(withGroups(doc.items, sel)) : undefined;
    const next = snapItems(doc.items, snap, ids);
    const moved = next.filter((i, n) => i !== doc.items[n]).length;
    if (!moved) { status(sel.size ? "La selezione è già sulla griglia" : "Il disegno è già sulla griglia"); return; }
    pushH();
    doc.items = next;
    refresh();
    status(`${moved} ${moved > 1 ? "forme allineate" : "forma allineata"} alla griglia di ${String(snap).replace(".", ",")} M`);
  }

  /* ===== Pannelli ===== */
  function refresh() { panels(); draw(); }
  function panels() { propPanel(); chkPanel(); syncBar(); }
  function propPanel() {
    const p = $("#se-prop"), its = selected();
    let h = `<div class="se-row"><label for="se-dname">Nome simbolo</label><input type="text" id="se-dname" value="${esc(doc.name)}"></div>` +
      `<div class="se-row"><label for="se-diso">Rif. ISO</label><input type="text" id="se-diso" value="${esc(doc.meta.iso)}" placeholder="es. 8.5.29 212V1"></div>`;
    if (!its.length) h += `<p><small>Nessuna forma selezionata. Clic su una forma per modificarla; trascina sul vuoto per selezionarne più di una. Doppio clic su un testo per cambiarlo.</small></p>` +
      `<div class="se-actions">${cmdButton("paste")}` +
      (doc.items.length ? ` <button data-x="g" title="Sposta tutte le forme sul nodo più vicino del passo griglia, senza deformarle (Maiusc+G)">Allinea tutto alla griglia</button>` : "") + `</div>`;
    else {
      const shapes = its.filter((i) => i.t !== "port");
      const mvNow = shapes.length && shapes.every((i) => i.mv === shapes[0]!.mv) ? (shapes[0]!.mv ?? "") : shapes.length ? "mixed" : "";
      const mvSel = shapes.length ? `<div class="se-row"><label>movimento</label><select id="se-mv">` +
        (mvNow === "mixed" ? `<option value="mixed" selected>diversi</option>` : "") +
        `<option value="" ${mvNow === "" ? "selected" : ""}>fermo</option>` +
        (Object.entries(MOTION_LABEL) as [Motion, string][]).map(([k, t]) => `<option value="${k}" ${mvNow === k ? "selected" : ""}>${t}</option>`).join("") +
        `</select></div>` : "";
      const un = unitsOf(doc.items, sel), onePart = un.units === 1 && its.length === shapes.length;
      const title = onePart && un.unions ? `Unione (${shapes.length} forme)` + (shapes.some((i) => (i.u?.length ?? 0) > 1) ? ", con unioni dentro" : "")
        : onePart && un.elements ? `Elemento unico (${shapes.length} forme)`
        : `${its.length} selezionat${its.length > 1 ? "e" : "a"}`;
      h += `<div class="se-box"><b>${title}</b><div class="se-actions">${un.units > 1 ? cmdButton("merge") + " " : ""}${un.unions ? cmdButton("split") + " " : ""}<button data-x="h">Specchia ↔</button> <button data-x="v">Specchia ↕</button> <button data-x="r">Ruota 90°</button> <button data-x="r45">Ruota 45°</button> <button data-x="g" title="Sposta le forme sul nodo più vicino del passo griglia, senza deformarle (Maiusc+G)">Allinea alla griglia</button> <button data-x="d">Duplica</button> ${cmdButton("copy")} ${cmdButton("cut")} ${cmdButton("paste")} <button data-x="x" class="danger">Elimina</button></div>${mvSel}</div>`;
      if (its.length === 1) {
        const i = its[0]!, rec = i as unknown as Record<string, unknown>;
        const f = (k: string, l: string, t = "number", st = 0.25) =>
          `<div class="se-row"><label>${l}</label><input data-k="${k}" type="${t}" ${t === "number" ? `step="${st}"` : ""} value="${esc(rec[k])}"></div>`;
        h += `<div class="se-box"><b>${KIND[i.t]}</b>`;
        if (i.t === "rect") h += f("x", "x (M)") + f("y", "y (M)") + f("w", "larghezza (M)") + f("h", "altezza (M)") + f("rx", "raggio angoli");
        if (i.t === "circle") h += f("x", "centro x") + f("y", "centro y") + f("r", "raggio (M)");
        if (i.t === "arc") h += f("x", "centro x") + f("y", "centro y") + f("r", "raggio (M)") + f("a0", "angolo inizio °", "number", 5) + f("a1", "angolo fine °", "number", 5);
        if (i.t === "arrow") {
          const fa = (k: string, l: string, v: number, st = 0.25) => `<div class="se-row"><label>${l}</label><input data-k="${k}" type="number" step="${st}" value="${v}"></div>`;
          h += fa("ax", "coda x", i.a[0]) + fa("ay", "coda y", i.a[1]) + fa("bx", "punta x", i.b[0]) + fa("by", "punta y", i.b[1]) +
            fa("len", "lunghezza (M)", arrowLength(i)) + fa("hl", "altezza punta (M)", i.hl) +
            `<div class="se-row"><label>punta</label><select data-k="head"><option value="solid" ${i.head === "solid" ? "selected" : ""}>piena</option><option value="none" ${i.head !== "solid" ? "selected" : ""}>vuota</option></select></div>` +
            `<div class="se-row"><label>doppia punta</label><input data-k="both" type="checkbox" ${i.both ? "checked" : ""}></div>`;
        }
        if (i.t === "text") {
          h += `<div class="se-row"><label>testo</label><textarea data-k="s" rows="${Math.min(6, Math.max(2, textLines(i.s).length))}">${esc(i.s)}</textarea></div>` +
            `<div class="se-row"><label>allineamento</label><select data-k="al">${(Object.entries(TEXT_ALIGN_LABEL) as [TextAlign, string][])
              .map(([o, t]) => `<option value="${o}" ${o === (i.al ?? "start") ? "selected" : ""}>${t}</option>`).join("")}</select></div>` +
            f("x", "x") + f("y", "y") + f("size", "altezza (M)") +
            `<small>Più righe: Maiusc+Invio nella casella sul foglio, Invio qui. x e y sono sulla prima riga.</small>`;
        }
        if (i.t === "port") {
          const sel = (k: string, l: string, opts: [string, string][], v: string) =>
            `<div class="se-row"><label>${l}</label><select data-k="${k}">${opts.map(([o, t]) => `<option value="${o}" ${o === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
          h += sel("name", "numero ISO 5599", PORT_NAMES.map((n) => [n, n]), i.name) +
            sel("kind", "tipo", Object.entries(PORT_KIND_LABEL), i.kind) +
            sel("dir", "linea esce", Object.entries(PORT_DIR_LABEL), i.dir) +
            f("x", "x (M)", "number", 1) + f("y", "y (M)", "number", 1) +
            `<small>Le porte stanno sui nodi della griglia di 1M. Il numero è quello che compare sullo schema.</small>`;
        }
        if (i.t !== "text" && i.t !== "port") h += `<div class="se-row"><label>tratteggio</label><input data-k="dash" type="checkbox" ${i.dash ? "checked" : ""}></div>`;
        if (i.t === "rect" || i.t === "circle" || i.t === "poly") h += `<div class="se-row"><label>riempimento</label><select data-k="fill"><option value="none" ${i.fill !== "solid" ? "selected" : ""}>nessuno</option><option value="solid" ${i.fill === "solid" ? "selected" : ""}>pieno</option></select></div>`;
        if (i.t === "line") {
          const fl = (k: string, l: string, v: number) => `<div class="se-row"><label>${l}</label><input data-k="${k}" type="number" step="0.25" value="${v}"></div>`;
          const a = i.pts[0]!, b = i.pts[i.pts.length - 1]!, two = i.pts.length === 2;
          h += fl("ax", two ? "inizio x" : "primo punto x", a[0]) + fl("ay", two ? "inizio y" : "primo punto y", a[1]) +
            fl("bx", two ? "fine x" : "ultimo punto x", b[0]) + fl("by", two ? "fine y" : "ultimo punto y", b[1]) +
            fl("len", two ? "lunghezza (M)" : "lunghezza totale (M)", lineLength(i)) +
            (two ? "" : `<small>La lunghezza cambia l'ultimo tratto.</small><br>`);
        }
        if (i.t === "line" || i.t === "poly") h += `<small>${i.pts.length} punti: ${i.pts.map((q) => `(${q[0]}; ${q[1]})`).join(" ")}</small>`;
        h += "</div>";
      }
    }
    h += motionBox();
    p.innerHTML = h;
    bindMotion(p);
    $<HTMLInputElement>("#se-dname").onchange = (e) => { pushH(); doc.name = (e.target as HTMLInputElement).value; };
    $<HTMLInputElement>("#se-diso").onchange = (e) => { pushH(); doc.meta.iso = (e.target as HTMLInputElement).value; };
    p.querySelectorAll<HTMLButtonElement>("[data-x]").forEach((b) => (b.onclick = () => {
      const x = b.dataset.x;
      if (x === "h" || x === "v" || x === "r" || x === "r45") xform(x); else if (x === "g") snapSel(); else if (x === "d") dup(); else delSel();
    }));
    p.querySelectorAll<HTMLButtonElement>("[data-cmd]").forEach((b) => (b.onclick = () => runCmd(b.dataset.cmd!)));
    if (its.length === 1) {
      const id = its[0]!.id;
      p.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("[data-k]").forEach((el) => (el.onchange = () => {
        const k = el.dataset.k!;
        const v = el instanceof HTMLInputElement && el.type === "checkbox" ? el.checked
          : el instanceof HTMLInputElement && el.type === "number" ? (Number.isFinite(parseFloat(el.value)) ? parseFloat(el.value) : 0) : el.value;
        if (k === "s" && !cleanText(String(v))) { refresh(); return; } // un testo vuoto non si accetta: resta quello di prima
        pushH();
        doc.items = doc.items.map((i) => (i.id !== id ? i : i.t === "arrow" ? setArrowField(i, k, v)
          : i.t === "line" && k !== "dash" ? setLineField(i, k, v)
          : i.t === "text" && k === "al" ? withAlign(i, v as TextAlign)
          : i.t === "text" && k === "s" ? { ...i, s: cleanText(String(v)) }
          : ({ ...i, [k]: v } as Item)));
        if (its[0]!.t === "arrow" || its[0]!.t === "line") refresh(); else draw();
      }));
    }
  }
  /* ===== Parti mobili (animazione in simulazione) ===== */
  function motionBox(): string {
    const spool = doc.items.some((i) => i.mv === "spool"), rod = doc.items.some((i) => i.mv === "rod");
    let h = `<div class="se-box"><b>Parti mobili</b><br><small>In simulazione le forme marcate «${MOTION_LABEL.spool}» scorrono ` +
      `di una casella quando la valvola commuta, quelle «${MOTION_LABEL.rod}» seguono la corsa. Disegna il simbolo in posizione di riposo, con lo stelo dentro.</small>`;
    if (!spool && !rod) return h + `<p><small>Nessuna parte mobile: seleziona le caselle o il pistone e lo stelo e scegli il movimento.</small></p></div>`;
    if (spool) h += `<div class="se-row"><label>passo casella (M)</label><input id="se-step" type="number" step="0.5" min="0.5" value="${doc.anim?.step ?? defaultStep(doc.items)}"></div>`;
    if (rod) {
      h += `<div class="se-row"><label>corsa disegnata (M)</label><input id="se-stroke" type="number" step="0.5" min="0" value="${doc.anim?.stroke ?? 0}"></div>` +
        `<div class="se-row"><label>lo stelo esce</label><select id="se-sdir">${Object.entries(PORT_DIR_LABEL).map(([k, t]) => `<option value="${k}" ${(doc.anim?.dir ?? "right") === k ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></div>`;
    }
    const b = (id: string, t: string, on: boolean) => `<button data-pv="${id}" class="${on ? "on" : ""}">${t}</button>`;
    h += `<div class="se-actions">Anteprima: ${b("0", "riposo", !preview.shift && !preview.frac)}` +
      (spool ? ` ${b("s1", "14 comandato →", preview.shift === 1)} ${b("s-1", "← 12 comandato (3 posizioni)", preview.shift === -1)}` : "") +
      (rod ? ` ${b("r1", "stelo fuori", preview.frac === 1)}` : "") + `</div></div>`;
    return h;
  }
  function bindMotion(p: HTMLElement) {
    const mv = p.querySelector<HTMLSelectElement>("#se-mv");
    if (mv) mv.onchange = () => {
      if (mv.value === "mixed") return;
      pushH();
      const v = mv.value as Motion | "";
      replaceSelected((i) => {
        if (i.t === "port") return i;
        const c = { ...i } as Item;
        if (v) c.mv = v; else delete c.mv;
        return c;
      });
      refresh();
    };
    const num = (id: string, k: "step" | "stroke") => {
      const el = p.querySelector<HTMLInputElement>(id);
      if (el) el.onchange = () => {
        const v = parseFloat(el.value);
        pushH();
        doc.anim = { ...doc.anim };
        if (Number.isFinite(v) && v > 0) doc.anim[k] = R2(v); else delete doc.anim[k];
        refresh();
      };
    };
    num("#se-step", "step"); num("#se-stroke", "stroke");
    const dir = p.querySelector<HTMLSelectElement>("#se-sdir");
    if (dir) dir.onchange = () => { pushH(); doc.anim = { ...doc.anim, dir: dir.value as PortItem["dir"] }; refresh(); };
    p.querySelectorAll<HTMLButtonElement>("[data-pv]").forEach((b) => (b.onclick = () => {
      const v = b.dataset.pv!;
      preview = v === "0" ? { shift: 0, frac: 0 } : v === "r1" ? { shift: 0, frac: 1 } : { shift: Number(v.slice(1)), frac: 0 };
      refresh();
    }));
  }

  function chkPanel() {
    const c = checks(doc), ce = componentErrors(doc.items);
    $("#se-chk").innerHTML = !doc.items.length ? "<small>Disegna o inserisci un elemento.</small>"
      : `<small>Controlli di base sulle quote. Non sostituiscono la verifica sulla norma.</small>` +
        c.err.map((t) => `<p class="se-err">✗ ${esc(t)}</p>`).join("") +
        c.ok.map((t) => `<p class="se-ok">✓ ${esc(t)}</p>`).join("") + c.warn.map((t) => `<p class="se-warn">• ${esc(t)}</p>`).join("") +
        (ce.length ? `<p class="se-warn" id="se-chk-cmp">• Si salva come simbolo, non ancora come componente: ${esc(ce.filter((t) => !c.err.includes(t)).join(" ") || "correggi gli errori delle porte.")}</p>`
          : `<p class="se-ok" id="se-chk-cmp">✓ Porte complete: si può salvare come componente.</p>`);
  }

  /* ===== Libreria ISO ===== */
  const thumbs = new Map<IsoElement, string>();
  function libPanel(q = "") {
    q = q.toLowerCase();
    let html = "", last = "";
    ISO_ELEMENTS.forEach((e, i) => {
      if (q && !(e.n + " " + e.id + " " + e.cl).toLowerCase().includes(q)) return;
      const sec = e.cl.split(".").slice(0, 2).join(".");
      if (sec !== last) { html += `<div class="se-cat">${sec} ${ISO_SECTIONS[sec] ?? ""}</div>`; last = sec; }
      let th = thumbs.get(e);
      if (!th) { th = thumbSvg(buildElement(e)); thumbs.set(e, th); }
      html += `<button class="se-el" data-i="${i}">${th}<span><b>${e.cl} · ${e.id}</b><br>${esc(e.n)}${e.note ? `<i>${esc(e.note)}</i>` : ""}</span></button>`;
    });
    $("#se-list").innerHTML = html || "<p><small>Nessun risultato.</small></p>";
    root.querySelectorAll<HTMLButtonElement>("#se-list .se-el").forEach((el) => (el.onclick = () => {
      pending = ISO_ELEMENTS[Number(el.dataset.i)] ?? null;
      setTool("place");
    }));
  }
  $<HTMLInputElement>("#se-q").oninput = (e) => libPanel((e.target as HTMLInputElement).value);
  function showTab(id: string) {
    root.querySelectorAll<HTMLButtonElement>("#se-tabs button").forEach((x) => x.classList.toggle("on", x.dataset.p === id));
    root.querySelectorAll<HTMLElement>(".se-pane").forEach((p) => p.classList.toggle("on", p.id === id));
    if (id === "se-chk") chkPanel();
    if (id === "se-arc") arcPanel();
  }
  root.querySelectorAll<HTMLButtonElement>("#se-tabs button").forEach((b) => (b.onclick = () => showTab(b.dataset.p!)));

  /* ===== Archivio: componenti (palette dello schema) e simboli (base per altri disegni) ===== */
  splitLegacyArchive();
  const library: Record<ElementKind, SavedSymbol[]> = { component: readLibrary(undefined, "component"), symbol: readLibrary(undefined, "symbol") };
  const KINDS: ElementKind[] = ["component", "symbol"];
  function arcRows(kind: ElementKind): string {
    return library[kind].map((s, i) => {
      const ports = s.items.filter((it): it is PortItem => it.t === "port").map((p) => p.name);
      return `<div class="se-arc-row"><button class="se-el" data-open="${kind}:${i}" title="Apri nell'editor">${thumbSvg(s.items)}` +
        `<span><b>${esc(s.name)}</b><br>${ports.length ? `porte ${esc(ports.join(", "))}` : "senza porte"}${s.iso ? `<i>${esc(s.iso)}</i>` : ""}</span></button>` +
        `<button data-place="${kind}:${i}" title="Inserisci nel disegno aperto come pezzo (un'unione); le porte con un numero già usato si rinumerano">Inserisci</button>` +
        `<button class="danger" data-del="${kind}:${i}" title="Togli dall'archivio">×</button></div>`;
    }).join("");
  }
  function arcPanel() {
    $("#se-arc-cmp").innerHTML = arcRows("component") || "<p><small>Nessun componente. Disegna, metti le porte e usa «Salva come componente».</small></p>";
    $("#se-arc-sym").innerHTML = arcRows("symbol") || "<p><small>Nessun simbolo. Usa «Salva come simbolo» per tenere un disegno da riusare.</small></p>";
    $("#se-arc-cmp-count").textContent = String(library.component.length);
    $("#se-arc-sym-count").textContent = String(library.symbol.length);
    $("#se-arc-count").textContent = String(library.component.length + library.symbol.length);
    const pick = (v: string | undefined): [ElementKind, SavedSymbol] | null => {
      const [k, i] = (v ?? "").split(":");
      const kind = k === "symbol" ? "symbol" : "component", s = library[kind][Number(i)];
      return s ? [kind, s] : null;
    };
    root.querySelectorAll<HTMLButtonElement>("#se-arc [data-open]").forEach((b) => (b.onclick = () => {
      const p = pick(b.dataset.open);
      if (!p) return;
      pushH();
      doc = loadDoc({ name: p[1].name, items: p[1].items, meta: { iso: p[1].iso, note: "" }, anim: p[1].anim });
      sel.clear(); fit(); panels(); status(`Aperto il ${ELEMENT_FILES[p[0]].label} «${p[1].name}».`);
    }));
    root.querySelectorAll<HTMLButtonElement>("#se-arc [data-place]").forEach((b) => (b.onclick = () => {
      const p = pick(b.dataset.place);
      if (p) placePiece(p[1]);
    }));
    root.querySelectorAll<HTMLButtonElement>("#se-arc [data-del]").forEach((b) => (b.onclick = () => {
      const p = pick(b.dataset.del);
      if (!p) return;
      library[p[0]] = library[p[0]].filter((x) => x !== p[1]);
      writeLibrary(library[p[0]], undefined, p[0]); arcPanel(); status(`«${p[1].name}» tolto dai ${p[0] === "symbol" ? "simboli" : "componenti"}.`);
    }));
  }
  /** Un simbolo o componente dell'archivio come pezzo del disegno aperto: stesse quote, tenuto insieme da un'unione. */
  function placePiece(s: SavedSymbol) {
    const r = pasteItems({ format: "pneutrack/symbol-clipboard", v: 1, from: s.name, items: s.items }, doc.items);
    pushH();
    insert(r.items);
    const m = mergeItems(doc.items, sel);
    if (m) { doc.items = m.items; sel = withGroups(doc.items, sel); }
    if (s.anim) doc.anim = { ...s.anim, ...doc.anim };
    setTool("select"); refresh();
    const notes = [r.dx ? `spostato di ${r.dx} M in basso a destra` : "con le sue quote",
      ...r.renamed.map(([a, b]) => `porta ${a} già presente, rinumerata ${b}`)];
    status(`Inserito «${s.name}»: ${notes.join("; ")}. Dividi (Ctrl+Maiusc+G) lo scompone.`);
  }
  /** Salva il disegno come simbolo (anche senza porte) o come componente (porte complete, va nella palette). */
  function saveAs(kind: ElementKind) {
    const name = doc.name.trim();
    if (!doc.items.some((i) => i.t !== "port")) { status("Niente da salvare: disegna il simbolo."); return; }
    if (!name) { status("Dai un nome (scheda Proprietà) prima di salvare."); showTab("se-prop"); return; }
    if (kind === "component") {
      const err = componentErrors(doc.items);
      if (err.length) { status(`Non salvato come componente: ${err[0]} Puoi salvarlo come simbolo.`); showTab("se-chk"); return; }
    }
    const r = upsertSymbol(library[kind], { name, items: structuredClone(doc.items), iso: doc.meta.iso, saved: new Date().toISOString(),
      ...(doc.anim ? { anim: { ...doc.anim } } : {}) });
    if (!writeLibrary(r.list, undefined, kind)) { status("Memoria del browser piena: non salvato."); return; }
    library[kind] = r.list;
    arcPanel(); showTab("se-arc");
    const where = kind === "component" ? (document.body.dataset.workspace ? ` (Librerie/…${ELEMENT_FILES.component.ext})` : "") + ": è nella palette dello schema"
      : (document.body.dataset.workspace ? ` (Simboli/…${ELEMENT_FILES.symbol.ext})` : "") + ": resta nell'editor, come base per altri disegni";
    status(`«${name}» ${r.replaced ? "aggiornato" : "salvato"} come ${ELEMENT_FILES[kind].label}${where}.`);
  }
  $("#se-save-sym").onclick = () => saveAs("symbol");
  $("#se-save-cmp").onclick = () => saveAs("component");
  $("#se-arc-export").onclick = () => download("archivio-editor-simboli.json", archiveFile(library.component, library.symbol), "application/json");
  const arcIn = $<HTMLInputElement>("#se-arc-file");
  $("#se-arc-import").onclick = () => arcIn.click();
  arcIn.onchange = () => {
    const files = [...(arcIn.files ?? [])];
    if (!files.length) return;
    Promise.all(files.map((f) => f.text().then((t) => { try { return parseArchive(JSON.parse(t)); } catch { return null; } }))).then((all) => {
      const n = { component: [0, 0], symbol: [0, 0] } as Record<ElementKind, [number, number]>;
      for (const a of all) {
        if (!a) continue;
        for (const kind of KINDS) {
          const incoming = kind === "component" ? a.components : a.symbols;
          if (!incoming.length) continue;
          const r = mergeLibrary(library[kind], incoming);
          library[kind] = r.list; n[kind][0] += r.added; n[kind][1] += r.replaced;
        }
      }
      const tot = (k: ElementKind) => n[k][0] + n[k][1];
      if (!tot("component") && !tot("symbol")) { status("Nel file non ci sono simboli o componenti validi."); return; }
      for (const kind of KINDS) if (tot(kind)) writeLibrary(library[kind], undefined, kind);
      arcPanel();
      status(`Importati ${tot("component")} componenti (${n.component[0]} nuovi) e ${tot("symbol")} simboli (${n.symbol[0]} nuovi); quelli con lo stesso nome sono sostituiti.`);
    });
    arcIn.value = "";
  };
  // archivio cambiato in un'altra scheda o letto dalla cartella di lavoro
  addEventListener("storage", (e) => {
    for (const kind of KINDS) if (e.key === LIBRARY_KEY[kind]) { library[kind] = readLibrary(undefined, kind); arcPanel(); }
  });

  /* ===== File ===== */
  const fname = () => (doc.name || "simbolo").replace(/[^\w-]+/g, "_");
  /** Salva nella cartella di lavoro (finestra del sistema da `Simboli`) o scarica il file. */
  function download(name: string, body: string, type: string) {
    saveFile({ name, data: body, type, folder: SYMBOLS_DIR })
      .then((r) => { if (r === "saved") status(`Salvato ${name}`); })
      .catch((e: Error) => status(`Salvataggio non riuscito: ${e.message}`));
  }
  function fit() {
    const b = bboxAll(doc.items), W = cv.clientWidth, H = cv.clientHeight, w = b[2] - b[0] + 8, h = b[3] - b[1] + 8;
    view.s = Math.min(60, Math.max(8, Math.min(W / w, H / h)));
    view.x = W / 2 - (b[0] + b[2]) / 2 * view.s; view.y = H / 2 - (b[1] + b[3]) / 2 * view.s;
    draw();
  }
  const fileIn = $<HTMLInputElement>("#se-file");
  $("#se-svg").onclick = () => download(fname() + ".svg", svgString(doc), "image/svg+xml");
  $("#se-save").onclick = () => download(fname() + ELEMENT_FILES.symbol.ext,
    elementFile({ name: doc.name.trim() || "Simbolo", items: doc.items, iso: doc.meta.iso, saved: new Date().toISOString(), ...(doc.anim ? { anim: doc.anim } : {}) }, "symbol"),
    "application/json");
  $("#se-open").onclick = () => fileIn.click();
  fileIn.onchange = () => {
    const f = fileIn.files?.[0];
    if (!f) return;
    f.text().then((t) => {
      try { const d = loadDoc(docSource(JSON.parse(t)).doc); pushH(); doc = d; sel.clear(); fit(); panels(); }
      catch (er) { status(`Impossibile aprire il file: ${(er as Error).message}`); }
    });
    fileIn.value = "";
  };
  $("#se-new").onclick = () => { if (!doc.items.length) return; pushH(); doc = emptyDoc(); sel.clear(); refresh(); status("Disegno svuotato: Annulla lo riporta indietro."); };
  $<HTMLSelectElement>("#se-snap").onchange = (e) => { snap = Number((e.target as HTMLSelectElement).value); };
  addEventListener("resize", draw);
  function status(msg: string) { const s = $("#se-msg"); s.textContent = msg; s.hidden = false; setTimeout(() => { s.hidden = true; }, 4000); }

  // bozza salvata nel browser (si riapre con la pagina)
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s && !location.hash) { const d = loadDoc(JSON.parse(s)); if (d.items.length) doc = d; }
  } catch { /* bozza illeggibile: si parte vuoti */ }
  setInterval(() => { try { localStorage.setItem(STORAGE_KEY, saveDoc(doc)); } catch { /* memoria piena */ } }, 3000);

  /* ===== Comandi: barra in alto e tastiera ===== */
  function selectAll() { if (!doc.items.length) return; sel = new Set(doc.items.map((i) => i.id)); if (tool !== "select") setTool("select"); refresh(); }
  /** zoom attorno al centro del foglio */
  function zoom(k: number) {
    const W = cv.clientWidth / 2, H = cv.clientHeight / 2, ns = Math.min(160, Math.max(6, view.s * k));
    view.x = W - (W - view.x) * ns / view.s; view.y = H - (H - view.y) * ns / view.s; view.s = ns; draw();
  }
  const hasSel = (s: CmdState) => s.sel > 0;
  const api: EditorApi = {
    doc: () => doc, selected, pushHistory: pushH, insert, deleteSelected: delSel, refresh, status,
  };
  const commands: Command[] = [
    { id: "undo", label: "Annulla", title: "Annulla l'ultima modifica", icon: ICON.undo, keys: [{ key: "z", mod: true }], enabled: (s) => s.canUndo, run: undo },
    { id: "redo", label: "Ripeti", title: "Ripeti la modifica annullata", icon: ICON.redo, keys: [{ key: "y", mod: true }, { key: "z", mod: true, shift: true }], enabled: (s) => s.canRedo, run: redo },
    { id: "cut", label: "Taglia", title: "Toglie le forme selezionate e le copia, per incollarle altrove", icon: ICON.cut, keys: [{ key: "x", mod: true }], enabled: hasSel, run: () => { cutSel(); } },
    { id: "copy", label: "Copia", title: "Copia le forme selezionate: si possono incollare in un altro simbolo", icon: ICON.copy, keys: [{ key: "c", mod: true }], enabled: hasSel, run: () => { copySel(); } },
    { id: "paste", label: "Incolla", title: "Incolla le forme copiate, anche da un altro simbolo", icon: ICON.paste, keys: [{ key: "v", mod: true }], enabled: (s) => !!s.clip, run: () => paste() },
    { id: "duplicate", label: "Duplica", title: "Copia la selezione spostata di 1M in basso a destra", icon: ICON.duplicate, keys: [{ key: "d", mod: true }], enabled: hasSel, run: dup },
    { id: "delete", label: "Elimina", title: "Elimina le forme selezionate", icon: ICON.delete, keys: [{ key: "delete" }, { key: "backspace" }], enabled: hasSel, danger: true, run: delSel },
    { id: "merge", label: "Unisci", title: "Unisce le forme e gli elementi selezionati in un'unione che si muove tutta insieme", icon: ICON.merge, keys: [{ key: "g", mod: true }], enabled: (s) => (s.units ?? 0) > 1, run: mergeSel },
    { id: "split", label: "Dividi", title: "Divide l'unione selezionata nelle parti di prima (gli elementi ISO restano interi)", icon: ICON.split, keys: [{ key: "g", mod: true, shift: true }], enabled: (s) => (s.unions ?? 0) > 0, run: splitSel },
    { id: "select-all", label: "Seleziona tutto", title: "Seleziona tutte le forme del disegno", icon: ICON.selectAll, keys: [{ key: "a", mod: true }], enabled: (s) => s.items > 0, run: selectAll },
    { id: "rotate90", label: "Ruota 90°", title: "Ruota la selezione di 90° in senso orario, sulla griglia", icon: ICON.rotate90, enabled: hasSel, run: () => xform("r") },
    { id: "rotate45", label: "Ruota 45°", title: "Ruota la selezione di 45° in senso orario", icon: ICON.rotate45, enabled: hasSel, run: () => xform("r45") },
    { id: "mirror-h", label: "Specchia ↔", title: "Specchia la selezione sinistra ↔ destra", icon: ICON.mirrorH, enabled: hasSel, run: () => xform("h") },
    { id: "mirror-v", label: "Specchia ↕", title: "Specchia la selezione alto ↕ basso", icon: ICON.mirrorV, enabled: hasSel, run: () => xform("v") },
    { id: "snap-grid", label: "Su griglia", title: "Porta sul nodo più vicino del passo griglia le forme selezionate (senza selezione: tutte), senza deformarle", icon: ICON.snap, keys: [{ key: "g", shift: true }], enabled: (s) => s.items > 0, run: snapSel },
    { id: "zoom-out", label: "Riduci", title: "Zoom indietro", icon: ICON.zoomOut, keys: [{ key: "-" }], run: () => zoom(1 / 1.25) },
    { id: "zoom-in", label: "Ingrandisci", title: "Zoom avanti", icon: ICON.zoomIn, keys: [{ key: "+" }], run: () => zoom(1.25) },
    { id: "fit", label: "Adatta", title: "Inquadra tutto il disegno", icon: ICON.fit, keys: [{ key: "0" }], run: fit },
    ...(opts.extraCommands?.(api) ?? []),
  ];
  const cmdState = (): CmdState => {
    const u = unitsOf(doc.items, sel);
    return { sel: sel.size, items: doc.items.length, canUndo: hist.length > 0, canRedo: redoStack.length > 0, clip: !!storedSymbolClip(), units: u.units, unions: u.unions };
  };
  function runCmd(id: string) {
    if (editing) commitText();
    const c = commands.find((x) => x.id === id);
    if (c && canRun(c, cmdState())) c.run();
  }
  const cmdBar = $("#se-cmds");
  function buildBar() {
    cmdBar.innerHTML = barHtml(commands);
    cmdBar.querySelectorAll<HTMLButtonElement>("[data-cmd]").forEach((b) => (b.onclick = () => runCmd(b.dataset.cmd!)));
  }
  /** pulsanti spenti quando il comando non si può usare */
  function syncBar() {
    const s = cmdState();
    cmdBar.querySelectorAll<HTMLButtonElement>("[data-cmd]").forEach((b) => {
      const c = commands.find((x) => x.id === b.dataset.cmd);
      const off = !!c && !canRun(c, s);
      if (b.disabled !== off) b.disabled = off;
    });
  }

  void main;
  buildTools(); buildBar(); libPanel(); panels(); arcPanel(); draw();
  if (doc.items.length) fit();
  // appunti cambiati in un'altra scheda: il pulsante Incolla si attiva
  addEventListener("storage", (e) => { if (e.key === SYMBOL_CLIP_KEY) { panels(); syncBar(); } });
  return { get doc() { return doc; }, elements: ISO_ELEMENTS, commands,
    canRun: (id: string) => { const c = commands.find((x) => x.id === id); return !!c && canRun(c, cmdState()); }, svg: () => svgString(doc) };
}
