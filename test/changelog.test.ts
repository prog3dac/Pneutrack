import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_VERSION, noteParts, parseChangelog } from "../src/ui/changelog";
import { CHANGELOG } from "../src/ui/changelogText";

describe("versioni dell'app", () => {
  it("la versione di package.json è la prima del registro delle modifiche", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
    const releases = parseChangelog(CHANGELOG);
    expect(APP_VERSION).toBe(pkg.version);
    expect(releases[0]!.version).toBe(pkg.version);
    expect(releases.every((r) => /^\d+\.\d+\.\d+$/.test(r.version) && r.notes.length > 0)).toBe(true);
  });

  it("legge versioni, date e note su più righe", () => {
    const r = parseChangelog("# T\n\nintro\n\n## 1.2.0 · 2026-01-02\n\n- uno\n  continua\n- due\n\n## 1.1.0 · 2026-01-01\n\n- zero\n");
    expect(r).toEqual([
      { version: "1.2.0", date: "2026-01-02", notes: ["uno continua", "due"] },
      { version: "1.1.0", date: "2026-01-01", notes: ["zero"] },
    ]);
  });
});

it("nelle note grassetto e codice diventano elementi, senza asterischi né apici", () => {
  expect(noteParts("**Uno.** Due `V1` <b>")).toEqual([
    { tag: "b", text: "Uno." }, { tag: null, text: " Due " }, { tag: "code", text: "V1" }, { tag: null, text: " <b>" }]);
  for (const r of parseChangelog(CHANGELOG)) for (const n of r.notes) for (const p of noteParts(n)) expect(p.tag === "code" ? "" : p.text).not.toContain("**");
});
