// Cartella in memoria per i test, con l'interfaccia della File System Access API.
import type { DirEntry, FileEntry } from "../../src/ui/workspace";

// --- cartella in memoria con l'interfaccia della File System Access API --------------------------------

let clock = 1;
export class MemFile implements FileEntry {
  kind = "file" as const;
  constructor(public name: string, public text = "", public lastModified = clock++) {}
  async getFile() { const t = this.text, m = this.lastModified; return { text: async () => t, lastModified: m }; }
  async createWritable() {
    let buf = "";
    return { write: async (d: string) => { buf += d; }, close: async () => { this.text = buf; this.lastModified = clock++; } };
  }
}
export class MemDir implements DirEntry {
  kind = "directory" as const;
  items = new Map<string, MemFile | MemDir>();
  broken = false;
  constructor(public name: string) {}
  private check() { if (this.broken) throw new Error("disco scollegato"); }
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    this.check();
    let d = this.items.get(name);
    if (!d && o?.create) this.items.set(name, d = new MemDir(name));
    if (!(d instanceof MemDir)) throw new DOMException("not found", "NotFoundError");
    return d;
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    this.check();
    let f = this.items.get(name);
    if (!f && o?.create) this.items.set(name, f = new MemFile(name));
    if (!(f instanceof MemFile)) throw new DOMException("not found", "NotFoundError");
    return f;
  }
  async removeEntry(name: string) { this.check(); this.items.delete(name); }
  async *values() { this.check(); yield* [...this.items.values()]; }
  dir(name: string) { return this.items.get(name) as MemDir; }
  files(name = "Schemi") { return [...(this.dir(name)?.items.keys() ?? [])].sort(); }
}

