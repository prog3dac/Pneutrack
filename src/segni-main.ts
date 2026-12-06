// Punto d'ingresso dell'archivio dei segni base (segni-base.html).
import "./ui/style.css";
import "./ui/catalog.css";
import { filterArchive, renderArchive } from "./symbol-editor/archive";

const list = document.getElementById("seg-list")!;
const q = document.getElementById("seg-q") as HTMLInputElement;
const count = document.getElementById("seg-count")!;
list.innerHTML = renderArchive();
const total = list.querySelectorAll(".seg-card").length;
const update = () => {
  const n = filterArchive(list, q.value);
  count.textContent = q.value.trim() ? `${n} di ${total}` : `${total} segni`;
};
q.oninput = update;
update();
