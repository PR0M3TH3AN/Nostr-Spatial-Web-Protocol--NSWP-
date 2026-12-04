import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a plain script of the repository's, with no types of its own.
import { outsidePaths } from "../../../scripts/engine-paths.mjs";

const root = join(__dirname, "..", "..", "..");
type Found = { line: number; path: string };

describe("the engine script's module paths", () => {
  it("are the repository's own in what is committed, the main copy and the Godot add-on's", () => {
    for (const f of ["engines/nswp-engine.js", "engines/godot/addons/nswp/web/nswp-engine.js"]) {
      expect(outsidePaths(readFileSync(join(root, f), "utf8")) as Found[], f).toEqual([]);
    }
  });

  it("names a path outside the repository wherever it would be: above its root, a home or temporary folder, a drive, a worktree", () => {
    const built = [
      "  // node_modules/@noble/hashes/_u64.js",
      "  // packages/sdk/src/engine.ts",
      "  // ../../../../../../home/user/Documents/GitHub/NSWP/.claude/worktrees/busy/node_modules/@noble/hashes/_u64.js",
      "  // /Users/someone/nswp/node_modules/three/build/three.module.js",
      "  // /tmp/scratch/nswp/packages/core/dist/index.js",
      "  // C:/work/nswp/node_modules/x/index.js",
      "  // node_modules/.claude/worktrees/x/y.js",
      '  const say = "// ../not/a/comment.js";',
      "  // a comment of the kit's own, in words: ../ and /tmp/ mean nothing here",
    ].join("\n");
    expect((outsidePaths(built) as Found[]).map((f) => f.line)).toEqual([3, 4, 5, 6, 7]);
  });
});
