// The checks a pull request runs (fleet rule 16): the type check, and the tests of the files it changed, against
// origin/main. Not the full gate, which runs once, at a release. Light enough to take no lock (rule 14): run it as
// often as you like.
//
//   npm run check:changed              against origin/main (fetch it first for the newest)
//   npm run check:changed -- <ref>     against another
//
// It exits with the first failure's code, or 0 when both pass. Read it from the script itself: piped through `| tail`,
// a shell gives tail's exit.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const base = process.argv.slice(2).find((a) => !a.startsWith("-")) ?? "origin/main";
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);

// Changed since where this branch left `base`, and what is changed here and not yet committed.
const changed = [...new Set([...git("diff", "--name-only", "--diff-filter=ACMR", `${base}...HEAD`), ...git("diff", "--name-only", "--diff-filter=ACMR", "HEAD"), ...git("ls-files", "--others", "--exclude-standard")])];
const code = changed.filter((f) => /^(packages|sites|scripts|engines)\/.*\.(ts|mts|mjs|js)$/.test(f) && !/(^|\/)(dist|node_modules)\//.test(f) && !/\.min\.js$/.test(f) && !/^engines\/.*nswp-engine\.js$/.test(f) && existsSync(join(root, f)));
console.log(`check:changed against ${base}: ${changed.length} files changed, ${code.length} of them code`);

const step = (words, cmd, args) => {
  console.log(`\n── ${words}`);
  const done = spawnSync(cmd, args, { cwd: root, stdio: "inherit" });
  const status = done.status ?? 1;
  console.log(status === 0 ? `✔ ${words}` : `✘ ${words} (exit ${status})`);
  return status;
};

let failed = step("the type check", "npm", ["run", "typecheck"]);
if (code.length) {
  const tests = step(`the tests of what changed (vitest related, ${code.length} files)`, "npx", ["vitest", "related", "--run", "--passWithNoTests", ...code]);
  failed ||= tests;
} else console.log("\nNo code changed: no tests to run for it.");
console.log(failed ? `\ncheck:changed failed (exit ${failed})` : "\ncheck:changed passed");
process.exit(failed);
