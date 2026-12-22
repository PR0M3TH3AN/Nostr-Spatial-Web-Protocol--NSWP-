// The checks a pull request runs (fleet rule 16): the type check, the gate's static checks, the tests of the files it
// changed and the tests that read a changed file no test imports (READ_BY), against
// origin/main. Not the full gate, which runs once, at a release. Light enough to take no lock (rule 14): run it as
// often as you like.
//
//   npm run check:changed              against origin/main (fetch it first for the newest)
//   npm run check:changed -- <ref>     against another
//
// It exits with the first failure's code, or 0 when both pass. Read it from the script itself: piped through `| tail`,
// a shell gives tail's exit.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Files that no test imports but some tests read, each with those tests. `vitest related` follows imports only, so a
 * change to one of these alone ran nothing: #1783 added `./voice` to the kit's exports, and the test of the kit's
 * entries, which reads that list, stayed red on main until #1785. A file a test reads goes here with that test.
 */
export const READ_BY = {
  "packages/sdk/package.json": ["packages/sdk/test/entries.test.ts", "packages/sdk/test/pins.test.ts", "packages/sdk/test/arrive-immersive.test.ts"],
};

/**
 * The tests that read a changed file's text, found rather than listed: a test that reads files (`readFileSync`) and
 * names the file, its last part in quotes or after a slash (`src("index.ts")`, `join(sdk, "src", "index.ts")`,
 * `"../src/index.ts"`). Many tests hold source text to a line the owner drew; a list kept by hand fell behind them:
 * #1799 changed `packages/sdk/src/index.ts`, `bridge.test.ts` holds its words, and nothing ran it until kit 0.164.0's
 * gate. It may run a test or two more than needed (two `index.ts`), never one fewer that names the file.
 */
export function readersOf(changed, tests) {
  const found = new Set();
  for (const f of changed) {
    if (/\.test\.ts$/.test(f)) continue;
    const name = f.split("/").pop();
    const named = new RegExp(`["'\`/]${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`);
    for (const t of tests) if (t.text.includes("readFileSync") && named.test(t.text)) found.add(t.file);
  }
  return [...found];
}

/** What `template:parity` reads here: a pull request that changes one of these answers for what the template then lacks. */
export const PARITY_READS = ["sites/shared/world.ts", "scripts/template-parity.mjs", "scripts/template-parity.json"];

/** The repository's tests, as vitest collects them (vitest.config.mjs's TEST_FILES), with their text. */
const repoTests = () =>
  execFileSync("git", ["ls-files", "--", ":(glob)packages/*/test/**/*.test.ts"], { cwd: root, encoding: "utf8" })
    .split("\n")
    .filter(Boolean)
    .map((file) => ({ file, text: readFileSync(join(root, file), "utf8") }));

/**
 * The tests to run for what changed beyond those that import a changed code file (vitest's): those READ_BY names, and
 * those found to read one (`readersOf`).
 */
export function readTests(changed, tests = repoTests()) {
  return [...new Set([...changed.flatMap((f) => READ_BY[f] ?? []), ...readersOf(changed, tests)])].sort();
}

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] === fileURLToPath(import.meta.url)) main();

function main() {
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
  // The gate's two static checks, under a second each, every time: a trial launching an unsealed browser (#1789) and a
  // test file vitest wouldn't collect stopped kit 0.163.0's gate, and neither is a test any change imports.
  for (const [words, script] of [["every trial's browser sealed (check-trials-sealed)", "scripts/check-trials-sealed.mjs"], ["the test files where vitest collects them (check-test-files)", "scripts/check-test-files.mjs"]]) {
    const status = step(words, "node", [script]);
    failed ||= status;
  }
  // What the world template's page still owes ours, every time (a third of a second): our page used the pointer's line for
  // three releases before 0.175.0's gate stopped on it (2026-12-22). It fails a pull request only that changed what it
  // reads; for any other it is there to read.
  const parity = step("what the world template's page owes ours (template:parity)", "node", ["scripts/template-parity.mjs"]);
  if (changed.some((f) => PARITY_READS.includes(f))) failed ||= parity;
  else if (parity) console.log("  Not this change's doing, so it doesn't fail here. The next release's gate stops on it.");
  if (code.length) {
    const tests = step(`the tests of what changed (vitest related, ${code.length} files)`, "npx", ["vitest", "related", "--run", "--passWithNoTests", ...code]);
    failed ||= tests;
  } else console.log("\nNo code changed: no tests to run for it.");
  const reading = readTests(changed).filter((f) => existsSync(join(root, f)));
  if (reading.length) {
    const tests = step(`the tests that read what changed (${reading.length}: ${reading.map((f) => f.split("/").pop()).join(", ")})`, "npx", ["vitest", "run", ...reading]);
    failed ||= tests;
  }
  console.log(failed ? `\ncheck:changed failed (exit ${failed})` : "\ncheck:changed passed");
  process.exit(failed);
}
