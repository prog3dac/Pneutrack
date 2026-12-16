// Test end-to-end dell'editor dei simboli grafici (editor-simboli.html).
// Uso: npm run build && npm run preview &
//      node test/e2e/symbol-editor.mjs http://127.0.0.1:4173/Pneutrack/
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] || "http://127.0.0.1:4173/Pneutrack/";
const url = new URL("editor-simboli.html", base).href;
const browser = await chromium.launch(
  process.env.PNEUTRACK_CHROMIUM ? { executablePath: process.env.PNEUTRACK_CHROMIUM } : {});
const context = await browser.newContext({ viewport: { width: 1400, height: 820 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
// l'editor non deve mai usare le finestre del browser (bloccate in molti visualizzatori)
page.on("dialog", (d) => { errors.push(`finestra ${d.type()}: ${d.message()}`); d.dismiss(); });

const items = () => page.evaluate(() => window.symbolEditor.doc.items);
const cv = await (async () => { await page.goto(url); await page.waitForSelector("#se-list .se-el"); return page.locator("#se-cv").boundingBox(); })();
const at = (dx, dy) => [cv.x + cv.width / 2 + dx, cv.y + cv.height / 2 + dy];

// libreria: tutte le 178 figure della sezione 8, con ricerca
assert.equal(await page.locator("#se-list .se-el").count(), 178, "elementi ISO in elenco");
await page.fill("#se-q", "2172V1");
assert.equal(await page.locator("#se-list .se-el").count(), 1, "ricerca per codice");

// inserimento di un elemento: clic in libreria, poi clic sul foglio
await page.click("#se-list .se-el");
await page.mouse.click(...at(-100, -60));
assert.equal((await items()).length, 2, "2172V1 = linea + barra");

// testo: strumento T, clic sul foglio, casella sul foglio, Invio
await page.keyboard.press("Escape");
await page.click('#se-tools [data-t="text"]');
await page.mouse.click(...at(60, 40));
await page.waitForSelector("#se-text:not([hidden])");
assert.equal(await page.evaluate(() => document.activeElement?.id), "se-text", "casella di testo attiva");
await page.keyboard.type("P1");
await page.keyboard.press("Enter");
assert.equal(await page.isHidden("#se-text"), true, "casella chiusa dopo Invio");
let texts = (await items()).filter((i) => i.t === "text");
assert.equal(texts.length, 1, "testo inserito");
assert.equal(texts[0].s, "P1");
assert.equal(texts[0].size, 1.25, "altezza ISO 2,5 mm");
assert.ok(await page.locator("#se-cv text", { hasText: "P1" }).count() === 1, "testo disegnato");

// Esc annulla, un testo vuoto non si inserisce
await page.mouse.click(...at(120, 40));
await page.keyboard.type("annullato");
await page.keyboard.press("Escape");
await page.mouse.click(...at(120, 80));
await page.keyboard.press("Enter");
assert.equal((await items()).filter((i) => i.t === "text").length, 1, "Esc e testo vuoto non aggiungono nulla");

// clic altrove sul foglio conferma il testo in corso
await page.mouse.click(...at(-60, 100));
await page.keyboard.type("Q");
await page.mouse.click(...at(150, -100));
texts = (await items()).filter((i) => i.t === "text");
assert.deepEqual(texts.map((t) => t.s).sort(), ["P1", "Q"], "clic fuori conferma");
await page.keyboard.press("Escape"); // il clic che conferma non apre una nuova casella: Esc torna alla selezione
assert.equal(await page.isHidden("#se-text"), true);

// modifica: doppio clic su un testo con lo strumento selezione
await page.click('#se-tools [data-t="select"]');
const box = await page.locator("#se-cv text", { hasText: "P1" }).boundingBox();
await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForSelector("#se-text:not([hidden])");
assert.equal(await page.inputValue("#se-text"), "P1", "casella con il testo da modificare");
await page.fill("#se-text", "P2");
await page.keyboard.press("Enter");
texts = (await items()).filter((i) => i.t === "text");
assert.deepEqual(texts.map((t) => t.s).sort(), ["P2", "Q"], "testo modificato");

// annulla e ripeti
await page.keyboard.press("Control+z");
assert.ok((await items()).some((i) => i.t === "text" && i.s === "P1"), "annulla");
await page.keyboard.press("Control+y");
assert.ok((await items()).some((i) => i.t === "text" && i.s === "P2"), "ripeti");

// testo su più righe: Maiusc+Invio va a capo, Invio conferma
{
  const b = await page.locator("#se-cv text", { hasText: "P2" }).boundingBox();
  await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  await page.waitForSelector("#se-text:not([hidden])");
  await page.keyboard.press("End");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("Riga 2");
  assert.equal(await page.isVisible("#se-text"), true, "Maiusc+Invio non chiude la casella");
  await page.keyboard.press("Enter");
  const t = (await items()).find((i) => i.t === "text" && i.s.startsWith("P2"));
  assert.equal(t?.s, "P2\nRiga 2", "testo su due righe");
  const lines = await page.locator("#se-cv text", { hasText: /^(P2|Riga 2)$/ }).evaluateAll((els) => els.map((e) => +e.getAttribute("y")));
  assert.equal(lines.length, 2, "una riga per <text>");
  assert.ok(Math.abs(lines[1] - lines[0] - 1.75) < 1e-6, "righe a 1,4 × 1,25M");
  // in Proprietà: casella su più righe e allineamento
  await page.click('#se-tools [data-t="select"]');
  const b2 = await page.locator("#se-cv text", { hasText: "P2" }).boundingBox();
  await page.mouse.click(b2.x + b2.width / 2, b2.y + b2.height / 2);
  const tabBefore = await page.getAttribute("#se-tabs button.on", "data-p");
  await page.click('#se-tabs [data-p="se-prop"]');
  assert.equal(await page.inputValue('#se-prop textarea[data-k="s"]'), "P2\nRiga 2", "testo nel pannello");
  await page.selectOption('#se-prop select[data-k="al"]', "middle");
  assert.equal((await items()).find((i) => i.id === t.id)?.al, "middle", "allineamento al centro");
  assert.equal(await page.locator("#se-cv text", { hasText: "Riga 2" }).getAttribute("text-anchor"), "middle");
  await page.fill('#se-prop textarea[data-k="s"]', "P2");
  await page.dispatchEvent('#se-prop textarea[data-k="s"]', "change");
  await page.selectOption('#se-prop select[data-k="al"]', "start");
  const back = (await items()).find((i) => i.id === t.id);
  assert.equal(back.s, "P2", "torna su una riga");
  assert.equal("al" in back, false, "a sinistra non si salva");
  await page.click(`#se-tabs [data-p="${tabBefore}"]`);
  await page.keyboard.press("Escape");
}

// rettangolo trascinando
await page.click('#se-tools [data-t="rect"]');
await page.mouse.move(...at(-200, 100));
await page.mouse.down();
await page.mouse.move(...at(-120, 160), { steps: 4 });
await page.mouse.up();
assert.ok((await items()).some((i) => i.t === "rect"), "rettangolo disegnato");

// rotazione di 45°: il rettangolo selezionato diventa un poligono di 4 vertici; annulla lo riporta
{
  const id = (await items()).find((i) => i.t === "rect").id;
  await page.click('#se-tabs [data-p="se-prop"]');
  await page.click('#se-prop [data-x="r45"]');
  const p = (await items()).find((i) => i.id === id);
  assert.equal(p.t, "poly", "rettangolo ruotato di 45°");
  assert.equal(p.pts.length, 4);
  await page.keyboard.press("Control+z");
  assert.equal((await items()).find((i) => i.id === id).t, "rect", "annulla la rotazione");
}

// allinea alla griglia: il rettangolo spostato fuori griglia torna sul nodo senza cambiare misura; annulla
{
  const r0 = (await items()).find((i) => i.t === "rect");
  await page.evaluate((id) => {
    const it = window.symbolEditor.doc.items.find((i) => i.id === id);
    it.x += 0.3; it.y += 0.2;
  }, r0.id);
  await page.click('#se-prop [data-x="g"]');
  const r1 = (await items()).find((i) => i.id === r0.id);
  assert.deepEqual([r1.x % 0.5, r1.y % 0.5, r1.w, r1.h], [0, 0, r0.w, r0.h], "rettangolo sulla griglia, stessa misura");
  await page.keyboard.press("Control+z");
  assert.equal((await items()).find((i) => i.id === r0.id).x, r0.x + 0.3, "annulla l'allineamento");
  // annulla toglie la selezione: Maiusc+G e il pulsante del pannello valgono per tutto il disegno
  assert.ok(await page.locator('#se-prop [data-x="g"]', { hasText: "Allinea tutto" }).count(), "senza selezione: tutto il disegno");
  await page.keyboard.press("Shift+G");
  assert.equal((await items()).find((i) => i.id === r0.id).x % 0.5, 0, "Maiusc+G");
  await page.keyboard.press("Control+z");
}

// barra dei comandi in alto: pulsanti spenti senza selezione, Seleziona tutto, Ruota 90°, Annulla, zoom
{
  const bar = (id) => page.locator(`#se-cmds [data-cmd="${id}"]`);
  for (const id of ["undo", "redo", "cut", "copy", "paste", "duplicate", "delete", "select-all", "merge", "split", "rotate90", "rotate45", "mirror-h", "mirror-v", "snap-grid", "zoom-out", "zoom-in", "fit"])
    assert.equal(await bar(id).count(), 1, `pulsante ${id} nella barra`);
  await page.keyboard.press("Escape");
  assert.ok(await bar("rotate90").isDisabled(), "Ruota spento senza selezione");
  await bar("select-all").click();
  const all = await page.evaluate(() => window.symbolEditor.doc.items.length);
  assert.ok(await bar("rotate90").isEnabled(), "Ruota acceso con la selezione");
  const r0 = (await items()).find((i) => i.t === "rect");
  await bar("rotate90").click();
  const r1 = (await items()).find((i) => i.id === r0.id);
  assert.deepEqual([r1.w, r1.h], [r0.h, r0.w], "Ruota 90° dalla barra");
  await bar("undo").click();
  assert.deepEqual((await items()).find((i) => i.id === r0.id), r0, "Annulla dalla barra");
  assert.ok(await bar("redo").isEnabled(), "Ripeti acceso dopo Annulla");
  await page.keyboard.press("Control+a");
  assert.equal(await page.evaluate(() => window.symbolEditor.doc.items.length), all);
  await bar("duplicate").click();
  assert.equal((await items()).length, all * 2, "Duplica dalla barra");
  await page.keyboard.press("Control+z");
  // Copia e Incolla dalla barra
  await page.keyboard.press("Control+a");
  await bar("copy").click();
  assert.ok(await bar("paste").isEnabled(), "Incolla acceso dopo Copia");
  await bar("paste").click();
  assert.equal((await items()).length, all * 2, "Incolla dalla barra");
  await page.keyboard.press("Control+z");
  // Unisci e Dividi dalla barra e da tastiera: le forme non cambiano, le porte restano fuori, Dividi riporta com'era
  assert.ok(await bar("split").isDisabled(), "Dividi spento senza unioni");
  await page.keyboard.press("Control+a");
  const before = await items();
  assert.ok(await bar("merge").isEnabled(), "Unisci acceso con più parti");
  await bar("merge").click();
  const merged = await items();
  assert.ok(merged.filter((i) => i.t !== "port").every((i) => i.u?.length === 1), "unione su tutte le forme");
  assert.ok(merged.filter((i) => i.t === "port").every((i) => !i.u), "porte fuori dall'unione");
  assert.deepEqual(merged.map(({ u, ...r }) => r), before.map(({ u, ...r }) => r), "Unisci non sposta le forme");
  assert.match(await page.textContent("#se-prop"), /Unione/, "Proprietà dice «Unione»");
  assert.ok(await bar("merge").isDisabled(), "una sola parte: Unisci spento");
  assert.ok(await bar("split").isEnabled(), "Dividi acceso sull'unione");
  await page.keyboard.press("Control+Shift+g");
  assert.deepEqual(await items(), before, "Dividi (Ctrl+Maiusc+G) riporta com'era");
  await page.keyboard.press("Control+g");
  assert.ok((await items()).some((i) => i.u), "Unisci da tastiera (Ctrl+G)");
  await page.keyboard.press("Control+z");
  assert.deepEqual(await items(), before, "Annulla dopo Unisci");
  const zoom = async () => Number((await page.textContent("#se-status")).match(/zoom (\d+)%/)[1]);
  const z0 = await zoom();
  await bar("zoom-in").click();
  assert.ok(await zoom() > z0, "Ingrandisci");
  await page.keyboard.press("-");
  assert.equal(await zoom(), z0, "tasto − riduce");
  await page.keyboard.press("Escape");
}

// linea a più punti: clic, clic, doppio clic
await page.click('#se-tools [data-t="line"]');
const lines0 = (await items()).filter((i) => i.t === "line").length;
await page.mouse.click(...at(200, 100));
await page.mouse.click(...at(260, 100));
await page.mouse.dblclick(...at(260, 160));
const lines = (await items()).filter((i) => i.t === "line");
assert.equal(lines.length, lines0 + 1, "linea chiusa col doppio clic");
assert.equal(lines.at(-1).pts.length, 3, "tre punti");

// freccia: un solo oggetto, con lunghezza e punta nelle Proprietà
await page.click('#se-tools [data-t="arrow"]');
const nArr = (await items()).length;
await page.mouse.move(...at(-200, -150));
await page.mouse.down();
await page.mouse.move(...at(-96, -150), { steps: 4 });
await page.mouse.up();
let all = await items();
assert.equal(all.length, nArr + 1, "la freccia è una forma sola");
assert.equal(all.at(-1).t, "arrow");
await page.click('#se-tools [data-t="select"]');
await page.click('#se-tabs [data-p="se-prop"]');
await page.fill('#se-prop [data-k="len"]', "6");
await page.dispatchEvent('#se-prop [data-k="len"]', "change");
const arr = (await items()).find((i) => i.t === "arrow");
assert.equal(Math.hypot(arr.b[0] - arr.a[0], arr.b[1] - arr.a[1]), 6, "lunghezza cambiata dal campo");

// segno base ISO con più forme: un clic lo seleziona tutto, si sposta ed elimina tutto insieme
await page.click('#se-tabs [data-p="se-lib"]');
await page.fill("#se-q", "F024V1");
await page.click("#se-list .se-el");
await page.mouse.click(...at(150, -150));
await page.fill("#se-q", "");
all = await items();
const unit = all.slice(-3);
assert.ok(unit.every((i) => i.g && i.g === unit[0].g), "coppia 8.3.21 = un elemento unico");
await page.keyboard.press("Escape");
const axis = await page.locator(`#se-cv [data-id="${unit[0].id}"]`).boundingBox();
await page.mouse.click(axis.x + axis.width / 2, axis.y + axis.height / 2);
await page.click('#se-tabs [data-p="se-prop"]');
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#se-cv g.sel")].map((g) => Number(g.dataset.id)).sort((a, b) => a - b)),
  unit.map((i) => i.id).sort((a, b) => a - b), "clic su una parte seleziona tutto l'elemento");
assert.match(await page.textContent("#se-prop"), /Elemento unico \(3 forme\)/);
await page.keyboard.press("ArrowRight");
const movedUnit = (await items()).filter((i) => i.g === unit[0].g);
assert.equal(movedUnit.length, 3);
assert.equal(movedUnit[0].pts[0][0], unit[0].pts[0][0] + 0.5, "si sposta tutto insieme");
assert.equal(movedUnit[1].a[0], unit[1].a[0] + 0.5);
await page.keyboard.press("Delete");
assert.equal((await items()).filter((i) => i.g === unit[0].g).length, 0, "si elimina tutto insieme");

// linea ISO 8.1.2: la lunghezza si cambia dalle Proprietà, il tratteggio resta
await page.click('#se-tabs [data-p="se-lib"]');
await page.fill("#se-q", "422V1");
await page.click("#se-list .se-el");
await page.mouse.click(...at(150, -150));
await page.fill("#se-q", "");
await page.keyboard.press("Escape");
const dashed = (await items()).at(-1);
assert.equal(dashed.t, "line");
const dl = await page.locator(`#se-cv [data-id="${dashed.id}"]`).boundingBox();
await page.mouse.click(dl.x + dl.width / 2, dl.y + dl.height / 2);
await page.click('#se-tabs [data-p="se-prop"]');
await page.fill('#se-prop [data-k="len"]', "10");
await page.dispatchEvent('#se-prop [data-k="len"]', "change");
const dashed2 = (await items()).find((i) => i.id === dashed.id);
assert.equal(dashed2.pts[1][0] - dashed2.pts[0][0], 10, "linea lunga 10M");
assert.equal(dashed2.dash, dashed.dash, "tratteggio invariato");
await page.keyboard.press("Delete");

// «Esporta file…» (simbolo .sbltrack) e SVG, poi riapertura del file
const n = (await items()).length;
const [json] = await Promise.all([page.waitForEvent("download"), page.click("#se-save")]);
assert.match(json.suggestedFilename(), /\.sbltrack$/);
const saved = JSON.parse(await readFile(await json.path(), "utf8"));
assert.equal(saved.format, "pneutrack/symbol");
assert.equal(saved.symbol.items.length, n, "file del simbolo completo");
const [svg] = await Promise.all([page.waitForEvent("download"), page.click("#se-svg")]);
assert.match(svg.suggestedFilename(), /\.svg$/);
assert.match(await readFile(await svg.path(), "utf8"), /<svg[^>]+width="[\d.]+mm"/);
await page.click("#se-new");
assert.equal((await items()).length, 0, "Nuovo svuota il disegno");
await page.setInputFiles("#se-file", await json.path());
await page.waitForFunction((k) => window.symbolEditor.doc.items.length === k, n);

// la bozza resta dopo il ricaricamento
await page.waitForTimeout(3300);
await page.reload();
await page.waitForSelector("#se-list .se-el");
assert.equal((await items()).length, n, "bozza riaperta");

// ===== porte e archivio =====
// si riparte da una pagina pulita: vista iniziale (origine a 140 px, 26 px per M) e archivio vuoto
const S = (x, y) => [cv.x + 140 + x * 26, cv.y + 140 + y * 26];
await page.click("#se-new");
await page.evaluate(() => localStorage.clear());
await page.reload();
await page.waitForSelector("#se-list .se-el");
await page.click('#se-tools [data-t="rect"]');
await page.mouse.move(...S(-2, -2)); await page.mouse.down(); await page.mouse.move(...S(2, 2), { steps: 4 }); await page.mouse.up();
await page.click('#se-tools [data-t="line"]');
await page.mouse.click(...S(0, 2)); await page.mouse.dblclick(...S(0, 3));
await page.click('#se-tools [data-t="line"]');
await page.mouse.click(...S(0, -2)); await page.mouse.dblclick(...S(0, -3));
// porte: un clic sul foglio, numero proposto 1 poi 2, lato dal bordo più vicino
await page.click('#se-tools [data-t="port"]');
await page.mouse.click(...S(0.2, 3.1)); // si aggancia al nodo di 1M
await page.mouse.click(...S(0, -3));
let ports = (await items()).filter((i) => i.t === "port");
assert.deepEqual(ports.map((p) => [p.name, p.x, p.y, p.dir, p.kind]), [["1", 0, 3, "down", "supply"], ["2", 0, -3, "up", "work"]]);
assert.equal(await page.locator("#se-cv g.port text").allTextContents().then((t) => t.join(",")), "1,2", "numeri delle porte sul foglio");
// numero doppio: errore nei controlli e il simbolo non si salva
await page.selectOption('#se-prop select[data-k="name"]', "1");
await page.click('#se-tabs [data-p="se-chk"]');
assert.match(await page.textContent("#se-chk"), /La porta 1 compare 2 volte/);
await page.click("#se-save-cmp");
assert.match(await page.textContent("#se-msg"), /Non salvato come componente/);
assert.equal(await page.textContent("#se-arc-count"), "0");
assert.match(await page.textContent("#se-chk"), /Si salva come simbolo, non ancora come componente/);
await page.keyboard.press("Control+z");
await page.click('#se-tabs [data-p="se-prop"]');
await page.fill("#se-dname", "Valvola di prova");
await page.press("#se-dname", "Tab");
await page.click('#se-tabs [data-p="se-chk"]');
assert.match(await page.textContent("#se-chk"), /si può salvare come componente/);
await page.click("#se-save-cmp");
assert.equal(await page.textContent("#se-arc-count"), "1", "componente nell'archivio");
assert.equal(await page.textContent("#se-arc-cmp-count"), "1");
assert.match(await page.textContent("#se-msg"), /salvato come componente/);
// l'archivio si esporta e si reimporta
const [arc] = await Promise.all([page.waitForEvent("download"), page.click("#se-arc-export")]);
const arcData = JSON.parse(await readFile(await arc.path(), "utf8"));
assert.equal(arcData.format, "pneutrack/editor-archive");
assert.equal(arcData.components[0].name, "Valvola di prova");
assert.deepEqual(arcData.symbols, []);
await page.click('#se-arc [data-del="component:0"]');
assert.equal(await page.textContent("#se-arc-count"), "0");
await page.setInputFiles("#se-arc-file", await arc.path());
await page.waitForFunction(() => document.querySelector("#se-arc-count").textContent === "1");

// parti mobili: il rettangolo scorre con la valvola, l'anteprima lo sposta di un passo (4M)
await page.click('#se-tools [data-t="select"]');
await page.click('#se-tabs [data-p="se-prop"]');
await page.mouse.click(...S(-2, 0)); // lato sinistro del rettangolo
await page.selectOption("#se-mv", "spool");
const rectId = (await items()).find((i) => i.t === "rect").id;
assert.equal((await items()).find((i) => i.t === "rect").mv, "spool");
assert.equal(await page.inputValue("#se-step"), "4", "passo proposto dalla larghezza della casella");
await page.click('[data-pv="s1"]');
assert.equal(await page.getAttribute(`#se-cv [data-id="${rectId}"]`, "transform"), "translate(4 0)");
await page.click('[data-pv="0"]');
assert.equal(await page.getAttribute(`#se-cv [data-id="${rectId}"]`, "transform"), null);
await page.keyboard.press("Control+z"); // il simbolo nell'archivio resta quello di prima

// ===== il simbolo nello schema =====
const app = await context.newPage();
app.on("pageerror", (e) => errors.push(`schema: ${e.message}`));
app.on("dialog", (d) => { errors.push(`finestra ${d.type()}: ${d.message()}`); d.dismiss(); });
await app.goto(base);
await app.waitForFunction(() => document.body.dataset.ready === "1");
const mine = app.locator('.palette-group[data-cat="I miei componenti"] .library-item');
assert.equal(await mine.count(), 1, "il componente è nella palette");
await mine.first().click();
const doc = () => app.evaluate(() => JSON.parse(JSON.stringify(window.pneutrack.doc)));
let d = await doc();
const X = d.components.find((c) => c.type === "custom_symbol");
assert.ok(X, "componente inserito");
assert.equal(X.symbol.name, "Valvola di prova", "il componente tiene una copia del disegno");
assert.equal(await app.locator(`[data-port="${X.id}.1"]`).count(), 1, "porta 1 sullo schema");
assert.equal(await app.locator(`[data-port="${X.id}.2"] .port-label`).textContent(), "2", "numero della porta 2");
// le porte stanno sulla griglia dello schema (10 unità) e 3M sopra e sotto il centro
const lay = d.layout[X.id];
// collegato a un'alimentazione: la simulazione non parte, l'errore nomina il simbolo
await app.evaluate(() => window.pneutrack.addComponent("pressure_source", { x: 200, y: 400 }));
d = await doc();
const P = d.components.find((c) => c.type === "pressure_source");
await app.evaluate(([a, b]) => window.pneutrack.connect(a, b), [`${P.id}.1`, `${X.id}.1`]);
await app.waitForFunction(() => window.pneutrack.analysis.issues.some((i) => i.code === "NOT_SIMULATED"));
const msg = await app.evaluate(() => window.pneutrack.analysis.issues.find((i) => i.code === "NOT_SIMULATED").message);
assert.match(msg, /«Valvola di prova».*solo grafico/);
await app.evaluate(() => window.pneutrack.startSim());
assert.equal(await app.evaluate(() => window.pneutrack.sim), null, "simulazione bloccata");
assert.match(await app.textContent("#toast"), /prima di simulare/);
assert.ok(Number.isInteger(lay.x / 10) && Number.isInteger(lay.y / 10), "centro sulla griglia");

// «si comporta come»: dai dati del componente si sceglie uno strozzatore (porte 1 e 2 come il disegno)
await app.evaluate(() => window.pneutrack.addComponent("silencer", { x: 600, y: 200 }));
d = await doc();
const SL = d.components.find((c) => c.type === "silencer");
await app.evaluate(([a, b]) => window.pneutrack.connect(a, b), [`${X.id}.2`, `${SL.id}.1`]);
// doppio clic su un punto del simbolo non coperto da altro (come in test/e2e/editor.mjs)
const pt = await app.evaluate((id) => {
  const h = document.querySelector(`[data-component="${id}"] .halo`).getBoundingClientRect();
  for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
    const x = h.x + h.width * fx, y = h.y + h.height * fy;
    if (document.elementFromPoint(x, y)?.closest("[data-component]")?.dataset.component === id) return { x, y };
  }
  return { x: h.x + h.width / 2, y: h.y + h.height / 2 };
}, X.id);
await app.mouse.dblclick(pt.x, pt.y);
await app.waitForSelector('.props-dialog select[name="behaves_as"]');
const opts = await app.locator('.props-dialog select[name="behaves_as"] option').allTextContents();
assert.ok(opts.some((o) => /Strozzatore bidirezionale/.test(o)), `scelte: ${opts}`);
assert.ok(!opts.some((o) => /Cilindro|3\/2|5\/2/.test(o)), `solo i componenti con le porte 1 e 2: ${opts}`);
const val = await app.locator('.props-dialog select[name="behaves_as"] option', { hasText: "Strozzatore bidirezionale" }).first().getAttribute("value");
await app.selectOption('.props-dialog select[name="behaves_as"]', val);
await app.waitForFunction((id) => window.pneutrack.doc.components.find((c) => c.id === id)?.type === "flow_control_valve", X.id);
assert.ok(await app.locator('.props-dialog [name="param-opening"]').count() > 0, "i dati dello strozzatore");
await app.click('.props-dialog [data-act="props-ok"]');
d = await doc();
const XV = d.components.find((c) => c.id === X.id);
assert.equal(XV.symbol.name, "Valvola di prova", "il disegno resta");
await app.waitForFunction(() => !window.pneutrack.analysis.issues.some((i) => i.code === "NOT_SIMULATED"));
assert.deepEqual(await app.evaluate(() => window.pneutrack.analysis.issues.filter((i) => i.severity === "error").map((i) => i.message)), []);
await app.evaluate(() => window.pneutrack.startSim());
assert.ok(await app.evaluate(() => window.pneutrack.sim !== null), "ora la simulazione parte");
await app.evaluate(() => window.pneutrack.stopSim());

// la palette si aggiorna quando l'editor dei simboli salva in un'altra scheda
await page.click('#se-tabs [data-p="se-arc"]');
await page.click('#se-arc [data-open="component:0"]');
await page.click('#se-tabs [data-p="se-prop"]');
await page.fill("#se-dname", "Secondo simbolo");
await page.press("#se-dname", "Tab");
await page.click("#se-save-cmp");
await app.waitForFunction(() => document.querySelectorAll('.palette-group[data-cat="I miei componenti"] .library-item').length === 2);

// ===== simbolo senza porte: resta nell'editor, non va nella palette, si inserisce come pezzo =====
// disegno vuoto e vista iniziale (la bozza vuota si salva, poi si ricarica)
await page.click("#se-new");
await page.waitForTimeout(3300);
await page.reload();
await page.waitForSelector("#se-list .se-el");
await page.click('#se-tools [data-t="rect"]');
await page.mouse.move(...S(4, 0)); await page.mouse.down(); await page.mouse.move(...S(6, 1), { steps: 3 }); await page.mouse.up();
await page.click('#se-tools [data-t="circle"]');
await page.mouse.move(...S(5, -2)); await page.mouse.down(); await page.mouse.move(...S(6, -2), { steps: 3 }); await page.mouse.up();
await page.click('#se-tabs [data-p="se-prop"]');
await page.fill("#se-dname", "Base senza porte");
await page.press("#se-dname", "Tab");
await page.click("#se-save-cmp");
assert.match(await page.textContent("#se-msg"), /Nessuna porta/);
await page.click("#se-save-sym");
assert.match(await page.textContent("#se-msg"), /salvato come simbolo/);
assert.equal(await page.textContent("#se-arc-sym-count"), "1");
await page.waitForTimeout(300);
assert.equal(await app.locator('.palette-group[data-cat="I miei componenti"] .library-item').count(), 2, "il simbolo non va nella palette");
await page.click('#se-arc [data-open="component:0"]');
const before = (await items()).length;
await page.click('#se-arc [data-place="symbol:0"]');
const placed = await items();
assert.equal(placed.length, before + 2, "rettangolo e cerchio inseriti");
assert.match(await page.textContent("#se-msg"), /Inserito «Base senza porte»/);
const newOnes = placed.slice(before);
assert.ok(newOnes.every((i) => i.u?.length === 1 && i.u[0] === newOnes[0].u[0]), "il pezzo inserito è un'unione");
assert.deepEqual([newOnes[0].x, newOnes[0].y], [4, 0], "con le sue quote");

// ===== copia e incolla da un simbolo a un altro =====
// un punto della forma che risponde al clic (il bordo, non coperto da altro)
const hitPoint = (id) => page.evaluate((id) => {
  const r = document.querySelector(`#se-cv [data-id="${id}"]`).getBoundingClientRect();
  for (let k = 0; k <= 40; k++) for (const [x, y] of [[r.x + 1, r.y + r.height * k / 40], [r.x + r.width * k / 40, r.y + 1], [r.right - 1, r.y + r.height * k / 40]]) {
    if (document.elementFromPoint(x, y)?.closest("[data-id]")?.dataset.id === String(id)) return [x, y];
  }
  throw new Error(`forma ${id} non cliccabile`);
}, id);
await page.click('#se-tabs [data-p="se-arc"]');
await page.click('#se-arc [data-open="component:0"]'); // «Secondo simbolo»
await page.click('#se-tabs [data-p="se-prop"]');
const srcRect = (await items()).find((i) => i.t === "rect");
await page.mouse.click(...await hitPoint(srcRect.id));
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("#se-cv g.sel")].map((g) => Number(g.dataset.id))), [srcRect.id], "rettangolo selezionato");
await page.keyboard.press("Control+c");
assert.match(await page.textContent("#se-msg"), /Copiata 1 forma/);
assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("pneutrack.symbol-clipboard.v1")).items[0].t), "rect", "appunti nella memoria del browser");
// un altro simbolo: si svuota il disegno e si incolla
await page.click("#se-new");
assert.equal((await items()).length, 0);
await page.keyboard.press("Control+v");
let pasted = await items();
assert.equal(pasted.length, 1, "incollato nel simbolo nuovo");
assert.deepEqual([pasted[0].t, pasted[0].x, pasted[0].y, pasted[0].w, pasted[0].h], ["rect", srcRect.x, srcRect.y, srcRect.w, srcRect.h], "nello stesso punto, stesse quote");
assert.match(await page.textContent("#se-msg"), /nello stesso punto/);
// di nuovo: la copia si scala di 1M; il pulsante Incolla in Proprietà fa lo stesso
await page.click('#se-prop [data-cmd="paste"]');
pasted = await items();
assert.equal(pasted.length, 2);
assert.deepEqual([pasted[1].x, pasted[1].y], [srcRect.x + 1, srcRect.y + 1], "seconda copia spostata di 1M");
assert.ok(await page.evaluate(() => window.symbolEditor.canRun("copy")), "la copia incollata è selezionata");
// Ctrl+X: la forma esce dal disegno e resta negli appunti; Ctrl+Z la riporta
await page.keyboard.press("Control+x");
assert.equal((await items()).length, 1, "tagliata");
await page.keyboard.press("Control+z");
assert.equal((await items()).length, 2, "annullato il taglio");
// incolla dagli appunti del sistema (testo copiato da un'altra scheda o da un altro browser)
await page.evaluate(() => {
  const dt = new DataTransfer();
  dt.setData("text/plain", JSON.stringify({ format: "pneutrack/symbol-clipboard", v: 1, from: "altro", items: [{ t: "circle", id: 1, x: 7, y: 7, r: 1, fill: "none", dash: false }] }));
  document.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }));
});
pasted = await items();
assert.deepEqual(pasted.map((i) => i.t), ["rect", "rect", "circle"], "incollato il cerchio degli appunti del sistema");
// nella casella del nome Ctrl+V resta del browser: il disegno non cambia
await page.click("#se-dname");
await page.keyboard.press("Control+v");
assert.equal((await items()).length, 3, "incolla nelle caselle di testo non tocca il disegno");

assert.deepEqual(errors, []);
await browser.close();
console.log("editor dei simboli: ok");
