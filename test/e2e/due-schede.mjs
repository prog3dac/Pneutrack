// Lo stesso progetto aperto in due schede: nessuna modifica si perde.
// Uso: npm run build && npm run preview &
//      node test/e2e/due-schede.mjs http://127.0.0.1:4173/Pneutrack/
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const url = process.argv[2] || "http://127.0.0.1:4173/Pneutrack/";
const browser = await chromium.launch(
  process.env.PNEUTRACK_CHROMIUM ? { executablePath: process.env.PNEUTRACK_CHROMIUM } : {});
const context = await browser.newContext({ viewport: { width: 1400, height: 820 } });
const errors = [];
const open = async () => {
  const p = await context.newPage();
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url);
  await p.waitForFunction(() => document.body.dataset.ready === "1");
  return p;
};
const count = (p) => p.evaluate(() => window.pneutrack.doc.components.length);
const add = (p, y) => p.evaluate((y) => { window.pneutrack.addComponent("pressure_gauge", { x: 0, y }); }, y);
const saved = (p) => p.waitForFunction(() => window.pneutrack.project && !window.pneutrack.isDirty());
const projects = (p) => p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("pneutrack.project."))
  .map((k) => JSON.parse(localStorage.getItem(k))).map((x) => [x.name, x.circuit.components.length]).sort((x, y) => x[1] - y[1]));
/** le due schede modificano prima che l'altra salvi */
const both = async (a, b) => {
  await b.evaluate(() => { window.pneutrack.addComponent("pressure_gauge", { x: 200, y: 900 }); });
  await a.evaluate(async () => {
    window.pneutrack.addComponent("pressure_gauge", { x: 0, y: 900 });
    window.pneutrack.addComponent("pressure_gauge", { x: 0, y: 1000 });
    await window.pneutrack.saveProject();
  });
  await b.waitForSelector("#conflict-dialog:not([hidden])");
};

const a = await open();
await add(a, 0);
await a.evaluate(() => window.pneutrack.saveProject({ asNew: true, name: "Pressa" }));
const b = await open();
assert.equal(await count(b), 1, "la seconda scheda riapre il progetto");

// la scheda ferma si aggiorna da sola
await add(a, 200);
await saved(a);
await b.waitForFunction(() => window.pneutrack.doc.components.length === 2);
assert.equal(await b.evaluate(() => window.pneutrack.isDirty()), false);

// modifiche in entrambe: copia
await both(a, b);
assert.match(await b.textContent("#save-state"), /modificato in un'altra scheda/);
assert.deepEqual(await projects(a), [["Pressa", 4]], "niente è stato sovrascritto");
await b.click("#conflict-dialog [data-cact=copy]");
await saved(b);
assert.deepEqual(await projects(a), [["Pressa (altra scheda)", 3], ["Pressa", 4]]);

// modifiche in entrambe: apre l'altra versione, e Ctrl+Z torna alla propria
await b.close();
const id = await a.evaluate(() => window.pneutrack.project.id);
await a.evaluate((id) => localStorage.setItem("pneutrack.session.v1", id), id);
const c = await open();
if (await c.evaluate(() => window.pneutrack.project.id) !== id) {
  await c.click("#file-menu summary");
  await c.click('#file-menu [data-act="projects"]');
  await c.click(`#projects-list li[data-id="${id}"] [data-pact="open"]`);
  await c.waitForFunction((id) => window.pneutrack.project.id === id, id);
}
await both(a, c);
await c.click("#conflict-dialog [data-cact=reload]");
await c.waitForFunction(() => window.pneutrack.doc.components.length === 6);
assert.equal(await c.evaluate(() => window.pneutrack.isDirty()), false);

// modifiche in entrambe e si passa a un altro schema: le proprie diventano una copia
await c.evaluate(() => { window.pneutrack.addComponent("pressure_gauge", { x: 200, y: 1200 }); });
await a.evaluate(async () => { window.pneutrack.addComponent("pressure_gauge", { x: 0, y: 1200 }); await window.pneutrack.saveProject(); });
await c.selectOption("#examples", "ciclo_automatico_finecorsa");
await c.waitForFunction(() => window.pneutrack.project === null);
assert.equal((await projects(a)).length, 3, "le modifiche di questa scheda sono in un progetto a parte");
assert.deepEqual((await projects(a)).find(([n]) => n === "Pressa"), ["Pressa", 7]);

assert.deepEqual(errors, []);
await browser.close();
console.log("due schede: ok");
