// Test end-to-end dell'archivio dei segni base (segni-base.html).
// Uso: npm run build && npm run preview &
//      node test/e2e/segni-base.mjs http://127.0.0.1:4173/Pneutrack/
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const base = process.argv[2] || "http://127.0.0.1:4173/Pneutrack/";
const browser = await chromium.launch(
  process.env.PNEUTRACK_CHROMIUM ? { executablePath: process.env.PNEUTRACK_CHROMIUM } : {});
const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));

// si apre dall'editor dei simboli
await page.goto(new URL("editor-simboli.html", base).href);
assert.equal(await page.locator('a[href="segni-base.html"]').count(), 1, "link nell'editor dei simboli");

await page.goto(new URL("segni-base.html", base).href);
await page.waitForSelector(".seg-card");
const cards = page.locator(".seg-card");
assert.equal(await cards.count(), 178, "una scheda per elemento");
assert.equal(await page.locator(".seg-card svg *").count() > 178, true, "ogni scheda ha il disegno");
assert.match(await page.textContent("#seg-count"), /178 segni/);

// ricerca
await page.fill("#seg-q", "2172V1");
assert.equal(await page.locator(".seg-card:visible").count(), 1);
assert.match(await page.textContent("#seg-count"), /1 di 178/);
await page.fill("#seg-q", "molla cilindro");
assert.ok(await page.locator('.seg-card:visible[data-key="8.4.62 2002V3"]').count() === 1);
assert.equal(await page.locator("#seg-sec-8\\.1").isVisible(), false, "le sezioni senza risultati si nascondono");
await page.fill("#seg-q", "");
assert.equal(await page.locator(".seg-card:visible").count(), 178);

await page.screenshot({ path: process.env.SHOT ?? "/tmp/segni-base.png" });
assert.deepEqual(errors, []);
await browser.close();
console.log("archivio dei segni base: ok");
