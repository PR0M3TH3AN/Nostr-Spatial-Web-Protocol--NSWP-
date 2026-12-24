/**
 * What a browser may keep for good is named file by file, so a missing file's "not found" is never kept
 * (packages/core/src/kept-files.ts).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { KEPT_FOR_GOOD, keptForGood } from "../src/kept-files.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const fits = (sources: string[], path: string) => sources.some((s) => new RegExp(`^${s}$`).test(path));

describe("files kept for good", () => {
  it("names the files that are there, and no other", () => {
    const rules = keptForGood("chunks", ["voice-EMAVHXAW.js", "lib-DC5U25ML.js"]);
    expect(rules).toEqual(["/chunks/(lib-DC5U25ML\\.js|voice-EMAVHXAW\\.js)"]);
    expect(fits(rules, "/chunks/voice-EMAVHXAW.js")).toBe(true);
    for (const path of ["/chunks/voice-AAAAAAAA.js", "/chunks/voice-EMAVHXAWxjs", "/chunks/", "/voice-EMAVHXAW.js", "/chunks/x/voice-EMAVHXAW.js"]) expect(fits(rules, path), path).toBe(false);
  });

  it("leaves out every file whose name doesn't change with it", () => {
    const hash = "0a".repeat(32);
    expect(keptForGood("previews", [`${hash}.webp`, "index.json", "app.js", "lib-DC5U25ML.js.LEGAL.txt", `${hash.slice(1)}.webp`])).toEqual([`/previews/(${hash}\\.webp)`]);
    expect(keptForGood("chunks", ["app.js", "menu.js"])).toEqual([]);
    expect(keptForGood("chunks", [])).toEqual([]);
  });

  it("splits many files over several rules, and loses none", () => {
    const names = Array.from({ length: 90 }, (_, i) => `${i.toString(16).padStart(2, "0").repeat(32)}.webp`);
    const rules = keptForGood("previews", names);
    expect(rules.length).toBeGreaterThan(5);
    for (const rule of rules) expect(rule.length).toBeLessThan(1100);
    for (const name of names) expect(rules.filter((r) => fits([r], `/previews/${name}`)).length, name).toBe(1);
  });

  it("is how our own builds say it: none keeps a whole folder for good", () => {
    expect(KEPT_FOR_GOOD).toContain("immutable");
    for (const script of ["build-sites.mjs", "build-godot-example.mjs"]) expect(readFileSync(join(root, "scripts", script), "utf8"), script).not.toContain("immutable");
  });
});
