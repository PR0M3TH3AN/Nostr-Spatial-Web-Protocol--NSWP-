// What a release's full gate passed on, kept for the release's next step (fleet rule 16: the full gate runs once, at a
// release). `npm run release:prepare` runs the full gate on the version's commit and records the tree it passed on;
// `npm run release:all` then skips its own test step where NSWP's main folder holds that very tree, and runs it where
// it doesn't.
//
// It is the tree that is compared, not the commit: release:all runs at the merge of the version's pull request, a
// commit of its own, which holds the same files when nothing else merged meanwhile. Kept outside the repository, on
// this machine, where both scripts run (`NSWP_GATED_AT` moves it, for a test).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const gatedAt = () => process.env.NSWP_GATED_AT ?? join(homedir(), ".cache", "nswp", "release-gated.json");
const git = (dir, ...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

/** Say that the full gate passed on what `dir` holds now, committed: its tree, its commit, the version. */
export function recordGated(dir, version) {
  const record = { tree: git(dir, "rev-parse", "HEAD^{tree}"), commit: git(dir, "rev-parse", "HEAD"), version, at: new Date().toISOString() };
  mkdirSync(dirname(gatedAt()), { recursive: true });
  writeFileSync(gatedAt(), `${JSON.stringify(record, null, 2)}\n`);
  return record;
}

/**
 * The record of a full gate that passed on exactly what `dir` holds: the same tree, and nothing uncommitted. Null
 * where there is none, or it was on other files: then the tests are run again.
 */
export function gatedHere(dir) {
  if (!existsSync(gatedAt())) return null;
  let record;
  try {
    record = JSON.parse(readFileSync(gatedAt(), "utf8"));
  } catch {
    return null;
  }
  if (!record || typeof record.tree !== "string") return null;
  if (git(dir, "status", "--porcelain") !== "") return null;
  return git(dir, "rev-parse", "HEAD^{tree}") === record.tree ? record : null;
}
