import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { keepChunks } from "../keep-chunks.mjs";
import { CHUNK, keepForGood, KEPT_FOR_GOOD, PREVIEW, SHEETS } from "../kept-for-good.mjs";

let work = "";
beforeEach(() => { work = mkdtempSync(join(tmpdir(), "forge-chunks-")); });
afterEach(() => rmSync(work, { recursive: true, force: true }));
const build = (name: string, files: Record<string, string>) => {
  mkdirSync(join(work, name, "chunks"), { recursive: true });
  for (const [f, body] of Object.entries(files)) writeFileSync(join(work, name, "chunks", f), body);
  return join(work, name);
};
const chunks = (dir: string) => Object.fromEntries(readdirSync(join(dir, "chunks")).sort().map(f => [f, readFileSync(join(dir, "chunks", f), "utf8")]));

it("keeps what only the build before has, and what that one had kept itself", () => {
  const one = build("one", { "a-1.js": "a", "b-1.js": "b" }), two = build("two", { "a-1.js": "a", "b-2.js": "bb" });
  expect(keepChunks(one, two)).toEqual({ kept: 1, same: 1, bytes: 1 });
  expect(chunks(two)).toEqual({ "a-1.js": "a", "b-1.js": "b", "b-2.js": "bb" });
  expect(chunks(one)).toEqual({ "a-1.js": "a", "b-1.js": "b" });
  const three = build("three", { "a-3.js": "a3" });
  expect(keepChunks(two, three).kept).toBe(3);
  expect(Object.keys(chunks(three))).toEqual(["a-1.js", "a-3.js", "b-1.js", "b-2.js"]);
  // Run twice, it has nothing left to do.
  expect(keepChunks(two, three)).toEqual({ kept: 0, same: 3, bytes: 0 });
});

it("stops before copying anything where one name has two contents", () => {
  const one = build("one", { "a-1.js": "a", "z-1.js": "old" }), two = build("two", { "z-1.js": "new" });
  expect(() => keepChunks(one, two)).toThrow(/z-1\.js/);
  expect(chunks(two)).toEqual({ "z-1.js": "new" });
});

it("refuses a folder that is no built Forge, an empty one, and one folder given twice", () => {
  const one = build("one", { "a-1.js": "a" });
  expect(() => keepChunks(join(work, "nothing"), one)).toThrow(/missing/);
  expect(() => keepChunks(one, join(work, "nothing"))).toThrow(/missing/);
  expect(() => keepChunks(build("empty", {}), one)).toThrow(/empty/);
  expect(() => keepChunks(one, one)).toThrow(/one folder/);
});

// Vercel sends a rule's headers with a 404 too: one that covers a whole folder keeps "not found" in a browser for a year.
it("lets browsers keep the files that are in the build, by name, and none that is missing", () => {
  const names = Array.from({ length: 60 }, (_, i) => "chunk-" + String(i).padStart(8, "A") + ".js"), picture = "ab".repeat(32) + ".webp";
  const dir = build("kept", Object.fromEntries([...names, "chunk-AAAAAAA1.js.LEGAL.txt", "plain.js"].map((n) => [n, "x"])));
  mkdirSync(join(dir, "previews"));
  writeFileSync(join(dir, "previews", picture), "x");
  const rules = [...keepForGood(dir, "previews", PREVIEW), ...keepForGood(dir, "chunks", CHUNK), ...keepForGood(dir, "nothing", CHUNK)];
  const kept = (path: string) => rules.filter((r) => new RegExp("^" + r.source + "$").test(path)).length;
  expect([...names.map((n) => "/chunks/" + n), "/previews/" + picture].map(kept)).toEqual([...names, picture].map(() => 1));
  for (const missing of ["/chunks/none-ABCDEFGH.js", "/chunks/chunk-AAAAAAA1.js.LEGAL.txt", "/chunks/plain.js", "/chunks/chunk-AAAAAAA1xjs", "/chunks/chunk-AAAAAAA1.js/more", "/chunks/", "/previews/" + "cd".repeat(32) + ".webp"])
    expect(kept(missing), missing).toBe(0);
  expect(rules.every((r) => r.source.length < 1100 && r.headers[0].value === KEPT_FOR_GOOD)).toBe(true);
  // And the build writes no other rule of that kind.
  expect(readFileSync(join(import.meta.dirname, "../build.mjs"), "utf8")).not.toContain("immutable\"");
});

it("keeps the walls' pictures for good by the hash in their name, and nothing beside them", () => {
  const out = join(work, "sheets");
  mkdirSync(join(out, "walls"), { recursive: true });
  for (const name of ["sheets-0123456789abcdef.bin", "sheets.bin", "note.txt"]) writeFileSync(join(out, "walls", name), "x");
  expect(keepForGood(out, "walls", SHEETS)).toEqual([{ source: "/walls/(sheets-0123456789abcdef\\.bin)", headers: [{ key: "Cache-Control", value: KEPT_FOR_GOOD }] }]);
});
