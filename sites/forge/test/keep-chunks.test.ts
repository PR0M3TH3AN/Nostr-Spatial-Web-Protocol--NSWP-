import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { keepChunks } from "../keep-chunks.mjs";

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

// The later rule of two that match wins, so the chunks' has to come after the one for every page.
it("lets browsers keep chunks and previews only, and says so after the rule for everything", () => {
  const text = readFileSync(join(import.meta.dirname, "../build.mjs"), "utf8");
  const at = (source: string) => text.indexOf(`source: "${source}"`);
  expect(at("/((?!item-box\\\\.html$).*)")).toBeGreaterThan(0);
  expect(at("/chunks/(.*)")).toBeGreaterThan(at("/((?!item-box\\\\.html$).*)"));
  expect(text.match(/immutable" \}/g)).toHaveLength(2);
});
