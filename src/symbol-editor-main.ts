// Punto d'ingresso dell'editor dei simboli grafici (editor-simboli.html).
import "./ui/style.css";
import "./ui/symbol-editor.css";
import { startSymbolEditor } from "./symbol-editor/app";
import { openWorkspaceInfo, savedWorkspace, workspacePermission, workspaceSupported, WORKSPACE_VERSION } from "./ui/workspace";
import { announceLibrary, keepLibrariesInSync, LibrarySync } from "./ui/libraries";

// esposto per i test nel browser (test/e2e/symbol-editor.mjs)
(window as unknown as { symbolEditor: unknown }).symbolEditor = startSymbolEditor();

// archivio dei simboli nella cartella di lavoro, se è stata scelta nell'editor degli schemi e il permesso c'è
async function useWorkspace() {
  if (!workspaceSupported()) return;
  const h = await savedWorkspace();
  if (!h || (await workspacePermission(h)) !== "granted") return;
  const info = await openWorkspaceInfo(h);
  keepLibrariesInSync(new LibrarySync(h, info.id, localStorage, announceLibrary, info.version > WORKSPACE_VERSION));
  document.body.dataset.workspace = h.name;
}
useWorkspace().catch(() => { /* resta nel browser */ });
