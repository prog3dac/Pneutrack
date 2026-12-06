import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import { pwa } from "./tools/pwa";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

// GitHub Pages serve il sito da https://prog3dac.github.io/Pneutrack/.
// BASE=./ produce una build con percorsi relativi (pagina pubblicata altrove).
export default defineConfig({
  base: process.env.BASE ?? "/Pneutrack/",
  build: {
    outDir: "dist",
    // editor, catalogo dei simboli, editor dei simboli grafici e archivio dei segni base
    rollupOptions: { input: { main: "index.html", simboli: "simboli.html", editorSimboli: "editor-simboli.html", segniBase: "segni-base.html" } },
  },
  // numero di versione dell'app, mostrato nell'intestazione
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  // app installabile: service worker con tutti i file della build (tools/pwa.ts)
  plugins: [pwa(pkg.version)],
});
