import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error: a plain script of the repository's, with no types of its own.
import { gatedHere, recordGated } from "../../../scripts/release-gated.mjs";

/**
 * The full gate runs once, at a release (fleet rule 16): release:prepare records the tree it passed on, and
 * release:all skips its own tests where NSWP's main folder holds that very tree (scripts/release-gated.mjs).
 */
let dir: string;
let keep: string;
const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "nswp-gated-"));
  // Kept outside the repository, as on the machine: a file inside it would be a change of its own.
  keep = mkdtempSync(join(tmpdir(), "nswp-gated-record-"));
  process.env.NSWP_GATED_AT = join(keep, "release-gated.json");
  git("init", "-q");
  git("config", "user.email", "test@example.invalid");
  git("config", "user.name", "Test");
  writeFileSync(join(dir, "a.txt"), "one\n");
  git("add", "-A");
  git("commit", "-q", "-m", "first");
});
afterEach(() => {
  delete process.env.NSWP_GATED_AT;
  rmSync(dir, { recursive: true, force: true });
  rmSync(keep, { recursive: true, force: true });
});

describe("what a release's full gate passed on", () => {
  it("is nothing until it is recorded", () => {
    expect(gatedHere(dir)).toBeNull();
  });

  it("matches the same files at another commit: the merge of the version's pull request", () => {
    const record = recordGated(dir, "1.2.3");
    git("commit", "-q", "--allow-empty", "-m", "the merge, holding the same files");
    expect(gatedHere(dir)).toMatchObject({ tree: record.tree, version: "1.2.3" });
  });

  it("doesn't match once anything differs: committed, or not yet committed", () => {
    recordGated(dir, "1.2.3");
    writeFileSync(join(dir, "a.txt"), "two\n");
    expect(gatedHere(dir)).toBeNull();
    git("commit", "-q", "-am", "something else merged meanwhile");
    expect(gatedHere(dir)).toBeNull();
  });
});
