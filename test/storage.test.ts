// Archivio dei progetti: due schede sullo stesso progetto non si sovrascrivono a vicenda.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BrowserStore, ConflictError, projectFromStorageEvent, type Project, type Store } from "../src/ui/storage";
import { FolderStore, openWorkspaceInfo, WorkspaceStore } from "../src/ui/workspace";
import { emptyCircuit } from "../src/model/circuit";
import { MemDir } from "./helpers/memfs";

const at = (updatedAt: string, name = "A"): Project =>
  ({ id: "p1", name, createdAt: "2026-12-01T10:00:00.000Z", updatedAt, circuit: emptyCircuit(name) });
const T1 = "2026-12-01T10:00:00.000Z", T2 = "2026-12-01T10:00:01.000Z", T3 = "2026-12-01T10:00:02.000Z", T4 = "2026-12-01T10:00:03.000Z";

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k),
  });
});

const folder = async () => { const root = new MemDir("Lavoro"); return new FolderStore(root, await openWorkspaceInfo(root)); };
const stores: [string, () => Promise<Store>][] = [["browser", async () => new BrowserStore()], ["cartella", folder]];

describe.each(stores)("salvataggio con controllo della versione: %s", (_name, make) => {
  it("scrive se la versione è quella di partenza, altrimenti si ferma senza toccare l'altra", async () => {
    const s = await make();
    await s.put(at(T1));
    await s.put(at(T2, "scheda 1"), T1);
    await expect(s.put(at(T3, "scheda 2"), T1)).rejects.toBeInstanceOf(ConflictError);
    expect((await s.get("p1")).name).toBe("scheda 1");
    await s.put(at(T3, "scheda 2")); // senza versione di partenza sovrascrive
    expect((await s.get("p1")).name).toBe("scheda 2");
  });
  it("un progetto eliminato altrove si riscrive", async () => {
    const s = await make();
    await s.put(at(T2), T1);
    expect((await s.get("p1")).updatedAt).toBe(T2);
  });
});

describe("cartella di lavoro con la memoria del browser di riserva", () => {
  it("un conflitto non finisce nel browser", async () => {
    const f = await folder(), b = new BrowserStore(), w = new WorkspaceStore(f, b, {}, () => {});
    await f.put(at(T2));
    await expect(w.put(at(T3), T1)).rejects.toBeInstanceOf(ConflictError);
    expect(w.warning).toBe("");
    expect(await b.list()).toEqual([]);
  });
  it("dopo un salvataggio di riserva torna nella cartella senza un falso conflitto, ma vede quelli veri", async () => {
    const f = await folder(), w = new WorkspaceStore(f, new BrowserStore(), {}, () => {});
    await w.put(at(T1));
    const broken = vi.spyOn(f, "put").mockRejectedValueOnce(new Error("disco scollegato"));
    await w.put(at(T2), T1);
    expect(w.warning).not.toBe("");
    broken.mockRestore();
    await w.put(at(T3), T2);
    expect((await f.get("p1")).updatedAt).toBe(T3);

    vi.spyOn(f, "put").mockRejectedValueOnce(new Error("disco scollegato"));
    await w.put(at(T4), T3);
    vi.restoreAllMocks();
    await f.put(at("2026-12-02T10:00:00.000Z", "altro computer"));
    await expect(w.put(at("2026-12-03T10:00:00.000Z"), T4)).rejects.toBeInstanceOf(ConflictError);
  });
});

it("riconosce il progetto salvato da un'altra scheda", () => {
  const p = at(T1);
  expect(projectFromStorageEvent({ key: "pneutrack.project.p1", newValue: JSON.stringify(p) })).toEqual(p);
  expect(projectFromStorageEvent({ key: "altro", newValue: "{}" })).toBeNull();
  expect(projectFromStorageEvent({ key: "pneutrack.project.p1", newValue: null })).toBeNull();
  expect(projectFromStorageEvent({ key: "pneutrack.project.p1", newValue: "{" })).toBeNull();
});
