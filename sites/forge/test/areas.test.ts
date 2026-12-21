import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { expect, it } from "vitest";
// @ts-expect-error a plain script beside the site, with no types of its own
import { areas, sharedFiles, outputs } from "../areas.mjs";

type Area = { id: string; src: string[]; tests: string[] };
const site = join(__dirname, "..");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  return statSync(path).isDirectory() ? walk(path) : [path];
});
const owners = (list: (a: Area) => string[]) => {
  const map = new Map<string, string[]>();
  for (const a of areas as Area[]) for (const f of list(a)) map.set(f, [...(map.get(f) ?? []), a.id]);
  return map;
};
const fix = "Give it one area in sites/forge/areas.mjs, then run `node sites/forge/areas.mjs`.";

it("gives every Forge source file exactly one area, apart from the five shared files", () => {
  const files = walk(join(site, "src")).map((f) => relative(join(site, "src"), f).split("\\").join("/"));
  const owned = owners((a) => a.src);
  const problems = files.filter((f) => !sharedFiles.includes(f) && (owned.get(f)?.length ?? 0) !== 1)
    .map((f) => `${f}: ${owned.get(f)?.join(", ") ?? "no area"}`);
  const missing = [...owned.keys()].filter((f) => !files.includes(f));
  expect(problems, fix).toEqual([]);
  expect(missing, "Listed in sites/forge/areas.mjs but not in src").toEqual([]);
  expect(sharedFiles.filter((f: string) => owned.has(f))).toEqual([]);
});

it("gives every Forge test exactly one area", () => {
  const tests = readdirSync(join(site, "test")).filter((f) => f.endsWith(".test.ts")).map((f) => f.slice(0, -8));
  const owned = owners((a) => a.tests);
  const problems = tests.filter((t) => (owned.get(t)?.length ?? 0) !== 1).map((t) => `${t}: ${owned.get(t)?.join(", ") ?? "no area"}`);
  const missing = [...owned.keys()].filter((t) => !tests.includes(t));
  expect(problems, fix).toEqual([]);
  expect(missing, "Listed in sites/forge/areas.mjs but not in test").toEqual([]);
});

it("keeps the agent files and AREAS.md as areas.mjs writes them", () => {
  const stale = [...(outputs(join(site, "../..")) as Map<string, string>)]
    .filter(([path, text]) => { try { return readFileSync(path, "utf8") !== text; } catch { return true; } })
    .map(([path]) => relative(join(site, "../.."), path));
  expect(stale, "Run `node sites/forge/areas.mjs` and commit what it writes").toEqual([]);
});
