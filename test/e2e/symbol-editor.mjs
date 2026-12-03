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

// rettangolo trascinando
await page.click('#se-tools [data-t="rect"]');
await page.mouse.move(...at(-200, 100));
await page.mouse.down();
await page.mouse.move(...at(-120, 160), { steps: 4 });
await page.mouse.up();
assert.ok((await items()).some((i) => i.t === "rect"), "rettangolo disegnato");

// linea a più punti: clic, clic, doppio clic
await page.click('#se-tools [data-t="line"]');
const lines0 = (await items()).filter((i) => i.t === "line").length;
await page.mouse.click(...at(200, 100));
await page.mouse.click(...at(260, 100));
await page.mouse.dblclick(...at(260, 160));
const lines = (await items()).filter((i) => i.t === "line");
assert.equal(lines.length, lines0 + 1, "linea chiusa col doppio clic");
assert.equal(lines.at(-1).pts.length, 3, "tre punti");

// salvataggio JSON e SVG, poi riapertura del JSON
const n = (await items()).length;
const [json] = await Promise.all([page.waitForEvent("download"), page.click("#se-save")]);
assert.match(json.suggestedFilename(), /\.json$/);
const saved = JSON.parse(await readFile(await json.path(), "utf8"));
assert.equal(saved.editor.items.length, n, "file JSON completo");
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

assert.deepEqual(errors, []);
await browser.close();
console.log("editor dei simboli: ok");
