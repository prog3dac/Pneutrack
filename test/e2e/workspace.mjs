// Test end-to-end della cartella di lavoro nel browser (Chrome): la finestra di scelta della cartella è
// sostituita da una cartella privata del browser (OPFS), che ha la stessa interfaccia della File System
// Access API. Si verificano copia dal browser, file .pneutrack, rinomina, eliminazione e riavvio.
// Uso: npm run build && npm run preview &
//      node test/e2e/workspace.mjs http://127.0.0.1:4173/Pneutrack/
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const url = process.argv[2] || "http://127.0.0.1:4173/Pneutrack/";
const browser = await chromium.launch(
  process.env.PNEUTRACK_CHROMIUM ? { executablePath: process.env.PNEUTRACK_CHROMIUM } : {});
const context = await browser.newContext({ viewport: { width: 1400, height: 820 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await context.addInitScript(() => {
  window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro", { create: true });
  // finestra «Salva con nome» del sistema: salva nella cartella da cui parte, con il nome proposto
  window.showSaveFilePicker = async (o) => {
    window.__lastSave = { start: o.startIn?.name ?? null, name: o.suggestedName };
    if (!o.startIn) throw new DOMException("nessuna cartella", "AbortError");
    return o.startIn.getFileHandle(o.suggestedName, { create: true });
  };
});
/** Ripete una funzione asincrona nella pagina finché restituisce true (waitForFunction non attende le promesse). */
async function until(pg, fn, arg, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await pg.evaluate(fn, arg).catch(() => false)) return;
    if (Date.now() > end) throw new Error(`attesa scaduta: ${fn.toString().slice(0, 120)}`);
    await new Promise((r) => setTimeout(r, 200));
  }
}
const ready = () => page.waitForFunction(() => document.body.dataset.ready === "1");
/** nomi dei file in una sottocartella della cartella di lavoro */
const files = (path) => page.evaluate(async (path) => {
  let d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro");
  for (const p of path) d = await d.getDirectoryHandle(p);
  const out = [];
  for await (const h of d.values()) out.push(h.name);
  return out.sort();
}, path);
const readFile = (path) => page.evaluate(async (path) => {
  let d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro");
  for (const p of path.slice(0, -1)) d = await d.getDirectoryHandle(p);
  return JSON.parse(await (await (await d.getFileHandle(path.at(-1))).getFile()).text());
}, path);

await page.goto(url);
await ready();
assert.equal(await page.evaluate(() => window.pneutrack.store), "browser");

// un progetto salvato nel browser con una versione precedente
const old = { id: "pvecchio", name: "Pressa vecchia", createdAt: "2026-11-01T10:00:00.000Z", updatedAt: "2026-11-02T10:00:00.000Z",
  circuit: { format: "pneutrack/circuit", version: 1, name: "Pressa vecchia",
    components: [{ id: "V1", type: "valve_3_2" }], connections: [], layout: {} } };
await page.evaluate((p) => localStorage.setItem("pneutrack.project." + p.id, JSON.stringify(p)), old);

// scelta della cartella dal menu File: il progetto viene copiato e resta anche nel browser
await page.click("#file-menu summary");
assert.equal(await page.isVisible("#btn-workspace"), true, "voce «Scegli cartella di lavoro…»");
await page.click("#btn-workspace");
await page.waitForFunction(() => window.pneutrack.store === "folder");
assert.deepEqual(await files([]), ["Schemi", "pneutrack-cartella.json"], "librerie vuote: niente file");
assert.equal((await readFile(["pneutrack-cartella.json"])).format, "pneutrack/workspace");
assert.deepEqual(await files(["Schemi"]), ["Pressa_vecchia.pneutrack"]);
const copied = await readFile(["Schemi", "Pressa_vecchia.pneutrack"]);
assert.equal(copied.format, "pneutrack/project");
assert.deepEqual(copied.circuit, old.circuit, "copia identica");
assert.ok(await page.evaluate(() => localStorage.getItem("pneutrack.project.pvecchio") !== null), "copia nel browser conservata");

// un progetto nuovo salvato finisce nella cartella
await page.selectOption("#examples", { index: 1 });
await page.waitForTimeout(300);
await page.evaluate(() => window.pneutrack.saveProject());
const name = await page.evaluate(() => window.pneutrack.doc.name);
const schemi = await files(["Schemi"]);
assert.equal(schemi.length, 2, `file: ${schemi}`);
assert.equal(await page.evaluate(() => window.pneutrack.storeWarning), "");
assert.equal(await page.isVisible("#save-state.saved"), true);

// rinomina e eliminazione dalla finestra Progetti
await page.click("#file-menu summary");
await page.click("[data-act=projects]");
await page.waitForSelector("#projects-list li[data-id=pvecchio]");
assert.equal(await page.isVisible("#projects-workspace [data-dact=workspace-off]"), true);
await page.click("#projects-list li[data-id=pvecchio] [data-pact=rename]");
await page.fill(".rename-input", "Pressa nuova");
await page.keyboard.press("Enter");
await until(page, async () => {
  const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Schemi");
  const names = [];
  for await (const h of d.values()) names.push(h.name);
  return names.includes("Pressa_nuova.pneutrack") && !names.includes("Pressa_vecchia.pneutrack"); // il vecchio sparisce
});
await page.click("#projects-list li[data-id=pvecchio] [data-pact=delete]");
await page.click("#projects-list li[data-id=pvecchio] [data-pact=delete-yes]");
await page.waitForFunction(() => !document.querySelector("#projects-list li[data-id=pvecchio]"));
assert.deepEqual(await files(["Schemi", "Eliminati"]), ["Pressa_nuova.pneutrack"], "eliminato = spostato in Eliminati");

// al riavvio la cartella resta (permesso già dato) e torna l'ultimo progetto; quello eliminato non torna
await page.reload();
await ready();
assert.equal(await page.evaluate(() => window.pneutrack.store), "folder");
assert.equal(await page.evaluate(() => window.pneutrack.doc.name), name);
assert.deepEqual((await files(["Schemi"])).filter((n) => n.endsWith(".pneutrack")).length, 1);

// librerie: dal browser al file e dal file (altro computer) al browser, che aggiorna la palette
await page.evaluate(() => localStorage.setItem("pneutrack.blocks.v1", JSON.stringify([{ name: "Gruppo prova", components: [], connections: [] }])));
await until(page, async () => {
  try {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Librerie");
    return JSON.parse(await (await (await d.getFileHandle("blocchi.json")).getFile()).text()).blocks.length === 1;
  } catch { return false; }
});
assert.deepEqual(await files(["Librerie"]), ["blocchi.json"]);
await page.evaluate(async () => {
  const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Librerie");
  const w = await (await d.getFileHandle("Da fuori.cmptrack", { create: true })).createWritable();
  const items = [{ t: "rect", id: 1, x: 0, y: 0, w: 2, h: 2, rx: 0, fill: "none", dash: false }, { t: "port", id: 2, x: 0, y: 2, name: "1", kind: "supply", dir: "down" }];
  await w.write(JSON.stringify({ format: "pneutrack/component", version: 1, component: { name: "Da fuori", items, iso: "", saved: "" } }));
  await w.close();
});
await page.waitForFunction(() => (localStorage.getItem("pneutrack.symbols.v1") || "").includes("Da fuori"), null, { timeout: 15000 });
await page.waitForFunction(() => document.querySelectorAll('.palette-group[data-cat="I miei componenti"] .library-item').length === 1, null, { timeout: 15000 });
// un simbolo dell'editor diventa Simboli/<nome>.sbltrack
await page.evaluate(() => localStorage.setItem("pneutrack.editor-symbols.v1", JSON.stringify([{ name: "Base", iso: "", saved: "", items: [{ t: "circle", id: 1, x: 0, y: 0, r: 1, fill: "none", dash: false }] }])));
await until(page, async () => {
  try {
    const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Simboli");
    return JSON.parse(await (await (await d.getFileHandle("Base.sbltrack")).getFile()).text()).symbol.name === "Base";
  } catch { return false; }
});

// un file di libreria cancellato a mano resta cancellato e la libreria si svuota anche nel browser
await page.evaluate(async () => {
  const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Librerie");
  await d.removeEntry("blocchi.json");
});
await page.waitForFunction(() => localStorage.getItem("pneutrack.blocks.v1") === "[]", null, { timeout: 15000 });
await page.waitForTimeout(3500); // un altro giro di allineamento
assert.deepEqual(await files(["Librerie"]), ["Da fuori.cmptrack"], "blocchi.json non torna");

// le esportazioni partono dalla cartella Esportazioni
await page.click("#file-menu summary");
await page.click("[data-act=export]");
await page.waitForFunction(() => window.__lastSave);
assert.equal(await page.evaluate(() => window.__lastSave.start), "Esportazioni");
await until(page, async () => {
  const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Esportazioni");
  for await (const h of d.values()) if (h.name.endsWith(".pneutrack")) return true;
  return false;
});

// l'editor dei simboli usa la stessa cartella, e «Esporta file…» / «Esporta SVG» partono da Simboli
const editor = await context.newPage();
await editor.goto(new URL("editor-simboli.html", url).href);
await editor.waitForFunction(() => document.body.dataset.workspace === "Lavoro", null, { timeout: 15000 });
await editor.click("#se-save");
await editor.waitForFunction(() => window.__lastSave);
assert.equal(await editor.evaluate(() => window.__lastSave.start), "Simboli");
await editor.evaluate(() => { window.__lastSave = null; });
await editor.click("#se-svg");
await editor.waitForFunction(() => window.__lastSave);
await until(editor, async () => {
  const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Lavoro")).getDirectoryHandle("Simboli");
  const n = [];
  for await (const h of d.values()) n.push(h.name);
  return n.some((x) => x.endsWith(".sbltrack") && x !== "Base.sbltrack") && n.some((x) => x.endsWith(".svg"));
});
await editor.close();

// ritorno alla memoria del browser: i file restano, il progetto aperto è anche nel browser
await page.click("#file-menu summary");
await page.click("[data-act=projects]");
await page.click("#projects-workspace [data-dact=workspace-off]");
await page.waitForFunction(() => window.pneutrack.store === "browser");
assert.deepEqual((await files(["Schemi"])).filter((n) => n.endsWith(".pneutrack")).length, 1);
const id = await page.evaluate(() => window.pneutrack.project.id);
assert.ok(await page.evaluate((id) => localStorage.getItem("pneutrack.project." + id) !== null, id));

assert.deepEqual(errors, [], `errori nella pagina: ${errors.join("; ")}`);
await browser.close();
console.log("cartella di lavoro: ok");
