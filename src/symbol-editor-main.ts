// Punto d'ingresso dell'editor dei simboli grafici (editor-simboli.html).
import "./ui/style.css";
import "./ui/symbol-editor.css";
import { startSymbolEditor } from "./symbol-editor/app";

// esposto per i test nel browser (test/e2e/symbol-editor.mjs)
(window as unknown as { symbolEditor: unknown }).symbolEditor = startSymbolEditor();
