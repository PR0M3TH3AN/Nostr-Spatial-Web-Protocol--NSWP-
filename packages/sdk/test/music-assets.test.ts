import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The archive's engine as the kit carries it (packages/sdk/assets/music/, served at music/kit/ by a world that
 * performs; protocol/18-performances.md, "Where the sound comes from"): every file as its provenance says, each
 * third-party piece with its licence beside it, the owner's words quoted, FluidSynth never bundled.
 */
const root = join(import.meta.dirname, "..");
const dir = join(root, "assets", "music");
const prov = JSON.parse(readFileSync(join(dir, "provenance.json"), "utf8")) as {
  said: { when: string; said: string; about: string }[];
  files: { path: string; bytes: number; sha256: string; licence: string; from: string }[];
};
/** Every file under `base`, by its path from `base`. */
const walk = (base: string, d = base): string[] => readdirSync(d).flatMap((n) => (statSync(join(d, n)).isDirectory() ? walk(base, join(d, n)) : [relative(base, join(d, n))]));

describe("the archive's engine in the kit", () => {
  it("is every file its provenance lists, the same bytes, and nothing else", () => {
    const listed = prov.files.map((f) => f.path).sort();
    expect(walk(dir).filter((p) => p !== "provenance.json").sort()).toEqual(listed);
    for (const f of prov.files) {
      const body = readFileSync(join(dir, f.path));
      expect(body.length, f.path).toBe(f.bytes);
      expect(createHash("sha256").update(body).digest("hex"), f.path).toBe(f.sha256);
      expect(f.licence.length, f.path).toBeGreaterThan(0);
    }
  });

  it("carries each licence beside its piece: the render library's in its owner's words, Chimera's, FluidSynth's", () => {
    expect(readFileSync(join(dir, "render", "LICENSE"), "utf8").split("\n").slice(0, 3)).toEqual(["MIT License", "", "Copyright (c) thePR0M3TH3AN"]);
    expect(readFileSync(join(dir, "engine", "CHIMERA-LICENSE.txt"), "utf8")).toMatch(/^MIT License/);
    expect(readFileSync(join(dir, "engine", "FLUIDSYNTH-LICENSE.txt"), "utf8")).toMatch(/GNU LESSER GENERAL PUBLIC LICENSE/);
    expect(readFileSync(join(dir, "engine", "FLUIDSYNTH-NOTICE.txt"), "utf8")).toMatch(/unmodified/);
    // The copyright holder's name only as he gave it, quoted with the day.
    expect(prov.said).toContainEqual(expect.objectContaining({ when: "2026-12-04", said: "thePR0M3TH3AN" }));
    expect(prov.said.map((s) => s.said)).toEqual(expect.arrayContaining(["yes copy whatever files you need", "go with your recommendations"]));
  });

  it("carries no soundfont (a world takes its own with nswp music add), and no source of the kit bundles FluidSynth", () => {
    expect(walk(dir).some((p) => p.endsWith(".sf2"))).toBe(false);
    const sources = walk(join(root, "src")).filter((p) => p.endsWith(".ts"));
    for (const p of sources) expect(readFileSync(join(root, "src", p), "utf8"), p).not.toMatch(/(import|from)\s*[("'][^"']*fluidsynth/);
  });
});
