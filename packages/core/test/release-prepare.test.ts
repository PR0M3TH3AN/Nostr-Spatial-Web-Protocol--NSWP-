import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error a plain script, with no types of its own
import { cutVersion, nextVersion, notePlugin, stampPlugin } from "../../../scripts/release-prepare.mjs";
// @ts-expect-error a plain script, with no types of its own
import { firstVisitSaid, weighFirstVisit } from "../../../scripts/first-visit.mjs";

/**
 * `npm run release:prepare` does everything of a release up to the deploy (docs/backlog/one-command-release.md), and
 * must stop at the first step that doesn't exit 0, with a non-zero exit of its own, and never deploy. This runs the
 * script where it can push, merge and build nothing: stand-ins for `git`, `gh` and `npm` that write down what they
 * were asked and answer as a release that goes well would, except for the one step a case tells them to fail.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "../../..");
const base = mkdtempSync(join(tmpdir(), "nswp-release-prepare-test-"));
afterAll(() => rmSync(base, { recursive: true, force: true }));
const SHA = "a".repeat(40);

/** A place with the three main folders side by side, the stand-ins on a path of their own, and a log of what was asked. */
function place(name: string, withPlugin = false) {
  const dir = join(base, name);
  const bin = join(dir, "bin");
  const nswp = join(dir, "repos", "Nostr-Spatial-Web-Protocol--NSWP-");
  for (const d of [bin, nswp, join(dir, "repos", "bitportal"), join(dir, "repos", "nswp-world-template"), join(dir, "work")]) mkdirSync(d, { recursive: true });
  const log = join(dir, "asked.log");
  writeFileSync(log, "");
  // NSWP's main folder with the kit's plugin in it, where the archive is packed.
  if (withPlugin) {
    mkdirSync(join(nswp, "plugins", "bitportal-kit"), { recursive: true });
    writeFileSync(join(nswp, "plugins", "bitportal-kit", "plugin.json"), "{}");
  }
  // One stand-in for all three: it writes down what it was asked, fails where it is told to, and otherwise answers.
  // A shell script, not a Node one: a release asks some seventy of these, and a Node stand-in cost 50 ms or more to start
  // each time, so a whole release took up to 4.7 s of a test's 5 s while it was measuring nothing about time, and failed
  // at a load near 10 (it stopped 0.115.0's deploy). Started by the shell, each is gone in a millisecond or two.
  // An environment variable that is unset takes the default; one set to "" says "".
  writeFileSync(
    join(bin, "stand.sh"),
    `cmd="$1"; shift
asked="$cmd $*"
printf '%s\\n' "$asked" >> '${log}'
if [ -n "\${FAIL_AT-}" ]; then case "$asked" in "$FAIL_AT"*) echo "stand-in: told to fail at $FAIL_AT" >&2; exit 1 ;; esac; fi
say() { printf '%s\\n' "$1"; }
has() { want="$1"; shift; for x in "$@"; do [ "$x" = "$want" ] && return 0; done; return 1; }
if [ "$cmd" = git ]; then
  case "$1 \${2-}" in
    "worktree list") printf 'worktree %s\\nHEAD %s\\nbranch refs/heads/main\\n' '${nswp}' '${SHA}' ;;
    "branch --show-current") if [ -n "\${ON_BRANCH+x}" ]; then say "$ON_BRANCH"; else say main; fi ;;
    status*) say "\${DIRTY-}" ;;
    show*scripts/sdk-entries.mjs) if [ -n "\${PORTAL_ENTRIES+x}" ]; then say "$PORTAL_ENTRIES"; else say 'export function sdkEntries(e) { return Object.values(e ?? {}); }'; fi ;;
    show*packages/sdk/package.json) if [ -n "\${KIT_PACKAGE+x}" ]; then say "$KIT_PACKAGE"; else say '{"exports":{".":"./src/index.ts","./three":"./src/three.ts"}}'; fi ;;
    show*) say 'export const KIT_VERSION = "0.83.0";' ;;
    rev-parse*) if has --short "$@"; then say '${SHA.slice(0, 7)}'; else say '${SHA}'; fi ;;
    log*) say '${SHA}' ;;
    diff*) say "\${PLUGIN_CHANGED-}" ;;
    "worktree add")
      # A checkout, as far as the script reads one: a changelog with something under Next, and the kit's number.
      at="$5"
      mkdir -p "$at/packages/core/src"
      printf '# What changed\\n\\n## Next\\n\\n- Something new.\\n\\n## 0.83.0\\n\\n- Something older.\\n' > "$at/CHANGELOG.md"
      printf 'export const KIT_VERSION = "0.83.0";\\n' > "$at/packages/core/src/constants.ts"
      if [ -n "\${PLUGIN-}" ]; then
        mkdir -p "$at/plugins/bitportal-kit/skills/bitportal-kit"
        printf '%s' '{"name":"bitportal-kit","version":"0.2.0","description":"Teaches. Written for kit 0.110.0."}' > "$at/plugins/bitportal-kit/plugin.json"
        printf 'This plugin was written for kit **0.110.0**.\\n' > "$at/plugins/bitportal-kit/skills/bitportal-kit/SKILL.md"
      fi ;;
  esac
elif [ "$cmd" = gh ]; then
  case "$1 \${2-}" in
    "pr create") say 'https://github.example/pull/1' ;;
    "pr view") if has state,mergeCommit "$@"; then say '{"state":"MERGED","mergeCommit":{"oid":"${SHA}"}}'; else printf '{"mergeable":"%s","headRefOid":"%s","state":"OPEN"}\\n' "\${MERGEABLE-MERGEABLE}" "\${HEAD_SEEN-${SHA}}"; fi ;;
  esac
elif [ "$cmd" = npm ] && [ "$*" = "run build" ] && [ -n "\${PORTAL_BUILDS-}" ] && [ "\${PWD##*/}" = bitportal ]; then
  # BitPortal's page and its one script: its own size, and what the kit vendored into it brings.
  mkdir -p dist/walk/cyberspace
  printf '<script type="module" src="/walk.js"></script>' > dist/walk/cyberspace/index.html
  if [ -f dist/walk.js ]; then cp '${join(dir, "new.js")}' dist/walk.js; else cp '${join(dir, "old.js")}' dist/walk.js; fi
elif [ "$cmd" = npm ] && [ "$*" = "run check" ]; then
  if [ -n "\${CHECK_SAYS+x}" ]; then say "$CHECK_SAYS"; else say 'check: all as the template has it'; fi
fi
`,
  );
  for (const cmd of ["git", "gh", "npm", "vercel"]) {
    writeFileSync(join(bin, cmd), `#!/bin/sh\nexec /bin/sh "${join(bin, "stand.sh")}" ${cmd} "$@"\n`);
    chmodSync(join(bin, cmd), 0o755);
  }
  // Letters gzip can't shorten much: one in sixteen different each time, so half a byte each.
  const noise = (n: number) => `export const x = "${Array.from({ length: n }, (_, i) => ((Math.imul(i + 1, 2654435761) >>> 13) % 16).toString(16)).join("")}";`;
  writeFileSync(join(dir, "old.js"), noise(20_000));
  writeFileSync(join(dir, "new.js"), noise(60_000));
  const go = (args: string[], env: Record<string, string> = {}) => {
    const ran = spawnSync(process.execPath, [join(root, "scripts", "release-prepare.mjs"), ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, PATH: `${bin}:${process.env.PATH ?? ""}`, NSWP_RELEASE_WORK: join(dir, "work"), NSWP_RELEASE_POLL_MS: "5", NSWP_RELEASE_WAIT_MS: "200", ...env },
      timeout: 60_000,
    });
    return { status: ran.status, out: `${ran.stdout}\n${ran.stderr}`, asked: readFileSync(log, "utf8").trim().split("\n"), left: readdirSync(join(dir, "work")) };
  };
  return { go };
}
const after = (asked: string[], line: string) => asked.slice(asked.findIndex((l) => l.startsWith(line)) + 1);

describe("npm run release:prepare", () => {
  it("goes through every step in order, merges only the commit it gated, and never deploys", () => {
    const r = place("all").go([]);
    expect(r.out).toContain("Kit 0.83.0 -> 0.84.0");
    expect(r.out).toContain("nothing is deployed");
    expect(r.status).toBe(0);
    const order = ["npm run template:parity -- --template", "npm run gate", "git commit -m Kit 0.84.0", "git push -u origin kit-0.84.0", "gh pr create", "gh pr merge kit-0.84.0 --merge --match-head-commit " + SHA, "git pull --ff-only origin main", "npm run vendor -- --only nswp", "npm run gate", "gh pr merge", "npm run vendor", "npm run check", "gh pr merge", "git pull --ff-only origin main", "git pull --ff-only origin main", "npm run release:all"];
    let at = 0;
    for (const want of order) {
      const found = r.asked.findIndex((l, i) => i >= at && l.startsWith(want));
      expect(found, `"${want}" after line ${at}`).toBeGreaterThanOrEqual(0);
      at = found + 1;
    }
    // Nothing of a deploy, ever: no Vercel, no --go, no --lock-plumbing.
    expect(r.asked.some((l) => l.startsWith("vercel") || l.includes("--go") || l.includes("--lock-plumbing"))).toBe(false);
    // It works in a folder of its own, and takes it away.
    expect(r.left).toEqual([]);
  }, 90_000);

  it("stops at the first step that doesn't exit 0, with an exit of 1, and runs nothing after it", () => {
    const gate = place("gate").go([], { FAIL_AT: "npm run gate" });
    expect(gate.status).toBe(1);
    expect(gate.out).toContain("Stopped:");
    expect(after(gate.asked, "npm run gate").filter((l) => !l.startsWith("git worktree remove") && !l.startsWith("git branch -D"))).toEqual([]);
    expect(gate.asked.some((l) => l.startsWith("git push") || l.startsWith("gh "))).toBe(false);

    const merge = place("merge").go([], { FAIL_AT: "gh pr merge" });
    expect(merge.status).toBe(1);
    expect(after(merge.asked, "gh pr merge").some((l) => l.startsWith("npm run vendor") || l.startsWith("git pull") || l.startsWith("npm run release:all"))).toBe(false);

    const vendor = place("vendor").go([], { FAIL_AT: "npm run vendor -- --only nswp" });
    expect(vendor.status).toBe(1);
    expect(after(vendor.asked, "npm run vendor -- --only nswp").some((l) => l.startsWith("npm ") || l.startsWith("gh ") || l.startsWith("git push") || l.startsWith("git pull"))).toBe(false);
  }, 90_000);

  it("checks our page against the template's first: a difference not written down stops it before anything is cut", () => {
    const r = place("parity").go([], { FAIL_AT: "npm run template:parity" });
    expect(r.status).toBe(1);
    expect(r.asked.find((l) => l.startsWith("npm run template:parity"))).toContain("--ref origin/main");
    // Nothing after it: no worktree, no build, no gate, no push, no pull request.
    expect(after(r.asked, "npm run template:parity").filter((l) => !l.startsWith("git worktree remove") && !l.startsWith("git branch -D"))).toEqual([]);
    expect(r.left).toEqual([]);
  }, 90_000);

  it("asks BitPortal's own list of the kit's entries first: an entry it doesn't know stops it before anything is cut", () => {
    // BitPortal's sdk-entries.mjs in little: it knows two entries, and throws for any other, in its own words.
    const PORTAL_ENTRIES = `export const SDK_TAKEN = ["./three"]; export const SDK_LEFT = { ".": "the world's own" };
export function sdkEntries(exported) { const unknown = Object.keys(exported).filter((n) => !SDK_TAKEN.includes(n) && !(n in SDK_LEFT)); if (unknown.length) throw new Error("The kit has an entry this site's vendor script doesn't know: " + unknown.join(", ")); return SDK_TAKEN.map((n) => exported[n]); }`;
    const known = place("entries-known").go([], { PORTAL_ENTRIES });
    expect(known.status).toBe(0);
    expect(known.out).toContain("BitPortal's vendor script knows every entry the kit has");
    const r = place("entries-new").go([], { PORTAL_ENTRIES, KIT_PACKAGE: JSON.stringify({ exports: { ".": "./src/index.ts", "./three": "./src/three.ts", "./keep-open": "./src/keep-open.ts" } }) });
    expect(r.status).toBe(1);
    expect(r.out).toContain("BitPortal's vendor step would stop: The kit has an entry this site's vendor script doesn't know: ./keep-open");
    // Before anything was cut: no worktree, no install, no version.
    expect(r.asked.some((l) => l.startsWith("git worktree add"))).toBe(false);
    expect(r.asked.some((l) => l.startsWith("npm ci"))).toBe(false);
    expect(r.left).toEqual([]);
  }, 90_000); // it spawns the script, as its neighbours do: 5 s timed out at load 11 and stopped kit 0.115.0's deploy

  it("runs BitPortal's own check of the menu's rows first: a row it hasn't decided on stops it before anything is cut", () => {
    const good = place("rows-known").go([]);
    expect(good.status).toBe(0);
    expect(good.out).toContain("BitPortal has decided on every row of the kit's menu");
    // With the kit as main has it, and before the version is built, gated or pushed. Then once more, from the merge.
    const row = good.asked.findIndex((l) => l === "npm exec -- vitest run test/exact-press.test.ts");
    const vendored = good.asked.flatMap((l, i) => (l === "npm run vendor -- --only nswp" ? [i] : []));
    expect(vendored).toHaveLength(2);
    expect(vendored[0]).toBeLessThan(row);
    expect(row).toBeLessThan(good.asked.indexOf("npm run gate"));
    expect(vendored[1]).toBeGreaterThan(good.asked.findIndex((l) => l.startsWith("gh pr merge")));

    for (const args of [[], ["--dry-run"]]) {
      const r = place(`rows-new-${args.length}`).go(args, { FAIL_AT: "npm exec -- vitest run test/exact-press.test.ts" });
      expect(r.status).toBe(1);
      expect(r.out).toContain("src/shared/exact-press.ts");
      expect(r.out).toContain("Nothing was cut");
      expect(after(r.asked, "npm exec -- vitest run test/exact-press.test.ts").filter((l) => !l.startsWith("git worktree remove") && !l.startsWith("git branch -D"))).toEqual([]);
      expect(r.asked.some((l) => l.startsWith("npm run gate") || l.startsWith("git commit") || l.startsWith("git push") || l.startsWith("gh "))).toBe(false);
      expect(r.left).toEqual([]);
    }
  }, 90_000);

  it("says how much more code a first visit downloads, before anything is cut, and never stops for it", () => {
    const r = place("visit").go(["--dry-run"], { PORTAL_BUILDS: "1" });
    expect(r.status).toBe(0);
    expect(r.out).toMatch(/BitPortal's first visit downloads \d+ KB of code, \d+ KB more than with the kit it has \(\d+ KB\)/);
    const [was, now] = r.asked.flatMap((l, i) => (l === "npm run build" ? [i] : []));
    const vendored = r.asked.indexOf("npm run vendor -- --only nswp");
    expect(was).toBeLessThan(vendored);
    expect(now).toBeGreaterThan(vendored);
    expect(now).toBeLessThan(r.asked.indexOf("npm run gate"));
    // Nothing built to weigh: said, and the release goes on. A BitPortal that doesn't build with this kit stops it.
    const none = place("visit-none").go(["--dry-run"]);
    expect(none.status).toBe(0);
    expect(none.out).toContain("how much a first visit grows couldn't be told");
    const broken = place("visit-broken").go([], { FAIL_AT: "npm run build" });
    expect(broken.status).toBe(1);
    expect(broken.asked.some((l) => l.startsWith("npm run gate") || l.startsWith("git push") || l.startsWith("gh "))).toBe(false);
  }, 90_000);

  it("merges nothing when GitHub shows another commit, a conflict, or never shows it mergeable", () => {
    for (const env of [{ HEAD_SEEN: "b".repeat(40) }, { MERGEABLE: "CONFLICTING" }, { MERGEABLE: "UNKNOWN" }]) {
      const r = place(`pr-${Object.values(env)[0]!.slice(0, 6)}`).go([], env);
      expect(r.status).toBe(1);
      expect(r.out).toContain("Nothing was merged");
      expect(r.asked.some((l) => l.startsWith("gh pr merge"))).toBe(false);
      expect(after(r.asked, "gh pr create").some((l) => l.startsWith("npm run vendor"))).toBe(false);
    }
  }, 90_000);

  it("touches nothing where a main folder isn't on main, or isn't clean", () => {
    for (const env of [{ ON_BRANCH: "some-work" }, { DIRTY: " M src/main.ts" }]) {
      const r = place(`state-${Object.keys(env)[0]}`).go([], env);
      expect(r.status).toBe(1);
      expect(r.out).toContain("Nothing of it was touched");
      expect(r.asked.some((l) => l.startsWith("git worktree add") || l.startsWith("npm ") || l.startsWith("git fetch") || l.startsWith("git pull"))).toBe(false);
    }
  }, 90_000);

  it("stops where the template's check says its plumbing differs, and never locks it", () => {
    const r = place("plumbing").go([], { CHECK_SAYS: "warn: src/plumbing/ differs from the template (door.ts). That's allowed." });
    expect(r.status).toBe(1);
    expect(r.out).toContain("differs from the template");
    expect(after(r.asked, "npm run check").some((l) => l.startsWith("git push") || l.startsWith("gh ") || l.startsWith("git commit") || l.includes("--lock-plumbing"))).toBe(false);
  }, 90_000);

  it("in a rehearsal builds and gates the version, and pushes, merges and pulls nothing", () => {
    const r = place("dry").go(["--dry-run", "--patch"]);
    expect(r.status).toBe(0);
    expect(r.out).toContain("Kit 0.83.0 -> 0.83.1");
    expect(r.out).toContain("would run: git push -u origin kit-0.83.1");
    expect(r.asked.some((l) => l.startsWith("npm run gate"))).toBe(true);
    expect(r.asked.some((l) => l.startsWith("git push") || l.startsWith("gh ") || l.startsWith("git pull") || l.startsWith("npm run release:all"))).toBe(false);
    // BitPortal's kit is vendored once, for its check of the rows, and never for a commit.
    expect(r.asked.filter((l) => l.startsWith("npm run vendor"))).toHaveLength(1);
    expect(after(r.asked, "npm run gate").some((l) => l.startsWith("npm run vendor"))).toBe(false);
    expect(r.left).toEqual([]);
  }, 90_000);

  it("cuts the kit's plugin for the kit: what changed said, its version stamped, and packed from the merged main, never published", () => {
    const r = place("plugin", true).go([], { PLUGIN: "1", PLUGIN_CHANGED: "plugins/bitportal-kit/skills/make-an-item/SKILL.md\nplugins/bitportal-kit/names-not-kit.json\nplugins/bitportal-kit/README.md" });
    expect(r.status).toBe(0);
    expect(r.out).toContain("The kit's plugin, cut for kit 0.84.0 (`plugins/bitportal-kit/`, version 0.84.0): changed since kit 0.83.0: make-an-item, its README.");
    expect(r.out).toContain('the kit\'s plugin says "Cut for kit 0.84.0", version 0.84.0');
    // Since the commit that made the last kit; stamped before the gate, which holds its names to the kit; packed after
    // NSWP's main folder is built at the merge; never published (no tessera, ever).
    expect(r.asked.find((l) => l.startsWith("git log"))).toContain('KIT_VERSION = "0.83.0"');
    const order = ["git diff --name-only " + SHA, "npm run gate", "gh pr merge kit-0.84.0", "npm run build", "npm run plugin:pack", "npm run vendor -- --only nswp"];
    let at = 0;
    for (const want of order) {
      const found = r.asked.findIndex((l, i) => i >= at && l.startsWith(want));
      expect(found, `"${want}" after line ${at}`).toBeGreaterThanOrEqual(0);
      at = found + 1;
    }
    expect(r.asked.some((l) => l.includes("tessera"))).toBe(false);
    // Nothing changed in it: said so, and nothing new to publish.
    const same = place("plugin-same").go([], { PLUGIN: "1" });
    expect(same.status).toBe(0);
    expect(same.out).toContain("nothing in it changed since kit 0.83.0, so there is nothing new to publish");
  }, 90_000);

  it("refuses what it doesn't understand", () => {
    const r = place("odd").go(["--go"]);
    expect(r.status).toBe(1);
    expect(r.asked.filter(Boolean)).toEqual([]);
  }, 90_000);
});

describe("the weight of a first visit", () => {
  it("counts what the page's scripts import plainly, once each, and nothing that is fetched later", async () => {
    const dist = join(base, "weigh");
    mkdirSync(join(dist, "walk", "cyberspace"), { recursive: true });
    mkdirSync(join(dist, "chunks"));
    writeFileSync(join(dist, "walk", "cyberspace", "index.html"), '<script src="/early.js"></script><link rel="modulepreload" href="/chunks/a.js"><script type="module" src="/walk/main.js"></script><script src="https://elsewhere.example/x.js"></script>');
    writeFileSync(join(dist, "early.js"), "window.early = 1;");
    writeFileSync(join(dist, "walk", "main.js"), 'import { a } from "../chunks/a.js"; import "../chunks/b.js"; import("../chunks/later.js"); import("/shell/menu.js"); console.log(a);');
    writeFileSync(join(dist, "chunks", "a.js"), "export const a = 1;");
    writeFileSync(join(dist, "chunks", "b.js"), 'export { a } from "./a.js";');
    writeFileSync(join(dist, "chunks", "later.js"), 'import "./only-later.js";');
    writeFileSync(join(dist, "chunks", "only-later.js"), "window.later = 1;");
    const before = readdirSync(dist);
    const w = await weighFirstVisit(dist);
    expect(w.files).toEqual(["chunks/a.js", "chunks/b.js", "early.js", "walk/main.js"]);
    expect(w.bytes).toBe(w.files.reduce((n: number, f: string) => n + gzipSync(readFileSync(join(dist, f))).length, 0));
    expect(readdirSync(dist)).toEqual(before);
    await expect(weighFirstVisit(join(base, "nowhere"))).rejects.toThrow();
  });
  it("says it in words: more, less, or as before", () => {
    const at = (kb: number) => ({ bytes: kb * 1024 });
    expect(firstVisitSaid(at(1057.3), at(1037.6))).toBe("BitPortal's first visit downloads 1,057 KB of code, 19 KB more than with the kit it has (1,038 KB)");
    expect(firstVisitSaid(at(1040), at(1057))).toContain("1,040 KB of code, 17 KB less than");
    expect(firstVisitSaid(at(1040.2), at(1040))).toBe("BitPortal's first visit downloads 1,040 KB of code, as before");
    expect(firstVisitSaid(at(900))).toBe("BitPortal's first visit downloads 900 KB of code");
  });
});

describe("the kit's plugin cut for a kit", () => {
  it("stamps its version and its words, and says what changed first under the release's heading", () => {
    const dir = join(base, "stamp");
    const plugin = join(dir, "plugins", "bitportal-kit");
    mkdirSync(join(plugin, "skills", "bitportal-kit"), { recursive: true });
    writeFileSync(join(plugin, "plugin.json"), JSON.stringify({ name: "bitportal-kit", version: "0.2.0", description: "Teaches a coding agent. Written for kit 0.110.0." }));
    writeFileSync(join(plugin, "README.md"), "This is version 0.2.0, written for kit 0.110.0, from what is written down today.\n");
    writeFileSync(join(plugin, "skills", "bitportal-kit", "SKILL.md"), "## The kit version\n\nThis plugin was written for kit **0.110.0**. Compare it.\n");
    stampPlugin(dir, "0.116.0");
    expect(JSON.parse(readFileSync(join(plugin, "plugin.json"), "utf8"))).toEqual({ name: "bitportal-kit", version: "0.116.0", description: "Teaches a coding agent. Cut for kit 0.116.0." });
    expect(readFileSync(join(plugin, "README.md"), "utf8")).toBe("This is version 0.116.0, cut for kit 0.116.0, from what is written down today.\n");
    expect(readFileSync(join(plugin, "skills", "bitportal-kit", "SKILL.md"), "utf8")).toContain("This plugin was cut for kit **0.116.0**. Compare it.");
    // Again at the next kit: the same lines, the new number.
    stampPlugin(dir, "0.117.0");
    expect(readFileSync(join(plugin, "skills", "bitportal-kit", "SKILL.md"), "utf8")).toContain("cut for kit **0.117.0**");
    expect(JSON.parse(readFileSync(join(plugin, "plugin.json"), "utf8")).description).toBe("Teaches a coding agent. Cut for kit 0.117.0.");
    // A first skill with no line to say it in: stopped, not guessed.
    writeFileSync(join(plugin, "skills", "bitportal-kit", "SKILL.md"), "Nothing about the kit here.\n");
    expect(() => stampPlugin(dir, "0.118.0")).toThrow(/no "cut for kit/);

    writeFileSync(join(dir, "CHANGELOG.md"), "# What changed\n\n## Next\n\n## 0.116.0\n\n- New.\n\n## 0.115.0\n\n- Old.\n");
    notePlugin(dir, "0.116.0", "0.115.0", ["plugins/bitportal-kit/skills/write-a-scene/SKILL.md", "plugins/bitportal-kit/skills/write-a-scene/SKILL.md", "plugins/bitportal-kit/plugin.json"]);
    expect(readFileSync(join(dir, "CHANGELOG.md"), "utf8")).toContain("## 0.116.0\n\n- **The kit's plugin, cut for kit 0.116.0** (`plugins/bitportal-kit/`, version 0.116.0): changed since kit 0.115.0: write-a-scene. Its archive");
    expect(() => notePlugin(dir, "0.120.0", "0.116.0", [])).toThrow(/no 0.120.0 heading/);
  });
});

describe("the version change itself", () => {
  it("counts the next minor, or the next patch", () => {
    expect(nextVersion("0.83.0")).toBe("0.84.0");
    expect(nextVersion("0.83.4", true)).toBe("0.83.5");
    expect(nextVersion("soon")).toBeNull();
  });

  it("puts the number under Next, with what was there, and in KIT_VERSION", () => {
    const dir = join(base, "cut");
    mkdirSync(join(dir, "packages", "core", "src"), { recursive: true });
    writeFileSync(join(dir, "CHANGELOG.md"), "# What changed\n\n## Next\n\n- New.\n\n## 0.83.0\n\n- Old.\n");
    writeFileSync(join(dir, "packages", "core", "src", "constants.ts"), 'export const KIT_VERSION = "0.83.0";\n');
    cutVersion(dir, "0.84.0");
    expect(readFileSync(join(dir, "CHANGELOG.md"), "utf8")).toBe("# What changed\n\n## Next\n\n## 0.84.0\n\n- New.\n\n## 0.83.0\n\n- Old.\n");
    expect(readFileSync(join(dir, "packages", "core", "src", "constants.ts"), "utf8")).toContain('KIT_VERSION = "0.84.0"');
    // Nothing under Next now: nothing to release. And a number already there isn't cut twice.
    expect(() => cutVersion(dir, "0.85.0")).toThrow(/nothing to release/);
    expect(existsSync(join(dir, "CHANGELOG.md"))).toBe(true);
  });
});
