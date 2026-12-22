// Does the world template's page do for a visitor what the kit's own worlds' page does? (docs/backlog/
// the-template-keeps-up-with-our-worlds.md.) Pieces of the controls work ran in our page and never reached the
// template's: `setMoving`, the frame guard, the second press, the held view kept clear, typing in a headset. This
// fails the day our page starts using a part of the kit the template's page doesn't, unless that difference is
// written down, with its reason and the date it was accepted, in scripts/template-parity.json.
//
// It reads text only, and runs nothing of the template:
//   - the options our page (sites/shared/world.ts) and the template's (src/plumbing/boot.ts) hand the kit's
//     createXrInput, createPresence, createConsole and createFps, by name, and those of the objects inside them
//     (`createPresence.arrival.jump`);
//   - every `controls.<call>(` each page makes;
//   - what each hands a world's own code: our `WorldKit` against the template's `SceneContext`, by name;
//   - what each imports from the kit (`nswp-sdk`, `nswp-sdk/three`, …), by name, types left out: a kit function our page
//     uses and the template's doesn't (the touch pad's `createTouchPad` showed only through its calls);
//   - the calls each makes on what it imports from the kit (`arrival.mainPlace`, `portal.main`): the template held
//     `arrival` and `portal` and had no door to the main place until its 294, which only these showed.
// Only what ours has and the template's doesn't counts. An exception that is no longer needed is said, not failed.
// One written down with `"owed": true` is no decision to differ: the template is to take it, and each run says so.
// (The touch pad, crouching and keeping a game's page open sat among the decided ones from 2026-12-02 to 2026-12-22,
// and are in the template since its 325.)
//
// A name is held to the template only from the release after the one that added it. The template can take a part of
// the kit only once it has the kit that has it, which is after the release that brings it; until the next release it
// is owed, listed for the template's catch-up, and nothing fails on it. So the template is held to our page as it was
// at the release before the one this checkout has committed (`heldPage`): read from what is committed, never from the
// working tree, so a release's cut (its KIT_VERSION rewritten and not yet committed, as release:prepare does before its
// gate) is judged as its step 0 was, and main's gate is never red between a release and the template's catch-up. A name
// the template still lacks a whole release later fails. Before that, from the release that brings it, it is said to be due:
// the pointer's line sat unsaid from kit 0.173.1 until 0.175.0's gate stopped on it (2026-12-22). `npm run check:changed`
// runs this for every pull request, so that it is said there.
//
//   npm run template:parity                                  the sibling ../nswp-world-template, its origin/main
//   npm run template:parity -- --template <folder> [--ref <ref>]
//
// With no --ref it reads the template's `origin/main` as last fetched (`git show`, nothing is fetched), and says
// which commit that is and when it was fetched; where something is lacking, how to have a newer one. Where there is no sibling template folder, it says "skipped" and exits 0: the gate runs it
// when there is one. `npm run release:prepare` runs it first, against the template's origin/main as it fetched it,
// before anything is cut, pushed or merged.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const CALLS = ["createXrInput", "createPresence", "createConsole", "createFps"];

/**
 * The text of a JavaScript or TypeScript file with what can't hold a name blanked out (strings, template literals,
 * comments, regular expressions), the same length, so that brackets can be counted on what is left.
 */
export function blank(text) {
  const out = text.split("");
  let i = 0;
  let prev = "";
  const fill = (from, to) => {
    for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " ";
  };
  while (i < text.length) {
    const c = text[i];
    const n = text[i + 1];
    if (c === "/" && n === "/") {
      const end = text.indexOf("\n", i);
      const to = end < 0 ? text.length : end;
      fill(i, to);
      i = to;
      continue;
    }
    if (c === "/" && n === "*") {
      const end = text.indexOf("*/", i + 2);
      const to = end < 0 ? text.length : end + 2;
      fill(i, to);
      i = to;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      let k = i + 1;
      while (k < text.length && text[k] !== c) k += text[k] === "\\" ? 2 : 1;
      fill(i + 1, k);
      i = k + 1;
      prev = c;
      continue;
    }
    // A regular expression: a slash where a value starts.
    if (c === "/" && (prev === "" || "(,=:[!&|?{};".includes(prev))) {
      let k = i + 1;
      let inClass = false;
      while (k < text.length && text[k] !== "\n") {
        if (text[k] === "\\") k += 2;
        else if (text[k] === "[") (inClass = true), k++;
        else if (text[k] === "]") (inClass = false), k++;
        else if (text[k] === "/" && !inClass) break;
        else k++;
      }
      fill(i + 1, k);
      i = k + 1;
      prev = "/";
      continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out.join("");
}

/**
 * The names of an object literal's properties, beginning at the `{` at `start` in blanked text, and of the object
 * literals inside it (a property's value, or what an arrow gives back: `arrival: () => ({ … })`), as dotted paths. A
 * spread's object (`...(x ? { a } : {})`) counts as the object's own. A function's body counts for nothing.
 */
export function keysOf(code, start) {
  const names = new Set();
  /** Each open bracket: its character, whether it is an object literal, and the path its properties go under. */
  const stack = [];
  let i = start;
  let lastSig = "";
  let lastWord = "";
  /** The property whose value is being read, for each object literal open: its name and the stack depth it is at. */
  const pending = [];
  const pathFor = (depth) => {
    const p = pending.filter((x) => x.depth < depth).map((x) => x.name);
    return p;
  };
  while (i < code.length) {
    const c = code[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "{") {
      const arrowBody = lastSig === ">" && code.slice(0, i).trimEnd().endsWith("=>");
      const top = stack[stack.length - 1];
      // An object literal where a value begins; a block after `=>` or at the start of a statement isn't one.
      const literal = stack.length === 0 || (!arrowBody && "(,:?[=".includes(lastSig) && (!top || top.literal || top.ch !== "{"));
      const inLiteral = stack.length === 0 || stack.every((s) => s.literal || s.ch !== "{");
      stack.push({ ch: "{", literal: literal && inLiteral });
      lastSig = "{";
      i++;
      continue;
    }
    if (c === "(" || c === "[") {
      stack.push({ ch: c, literal: true });
      lastSig = c;
      i++;
      continue;
    }
    if (c === "}" || c === ")" || c === "]") {
      stack.pop();
      // A property's value ends where its object does.
      while (pending.length && pending[pending.length - 1].depth > stack.length) pending.pop();
      lastSig = c;
      i++;
      if (stack.length === 0) break;
      continue;
    }
    if (c === ",") {
      while (pending.length && pending[pending.length - 1].depth >= stack.length) pending.pop();
      lastSig = ",";
      i++;
      continue;
    }
    const word = /^[A-Za-z_$][\w$]*/.exec(code.slice(i, i + 64));
    if (word) {
      const w = word[0];
      const top = stack[stack.length - 1];
      const after = code.slice(i + w.length).trimStart()[0] ?? "";
      // A property of an object literal: just after `{` or `,`, and followed by `:`, `,`, `}` or `(`, with every
      // bracket open around it an object literal or a call's or spread's parentheses.
      const isKey = top && top.ch === "{" && top.literal && (lastSig === "{" || lastSig === ",") && ":,}(?".includes(after) && stack.every((s) => s.literal);
      if (isKey && w !== "async") {
        const path = [...pathFor(stack.length), w].join(".");
        names.add(path);
        if (after === ":") pending.push({ name: w, depth: stack.length });
      }
      lastWord = w;
      lastSig = w[w.length - 1];
      i += w.length;
      continue;
    }
    lastSig = c;
    void lastWord;
    i++;
  }
  return names;
}

/** What a page hands each of the kit's calls, and the controls calls it makes. */
export function pageNames(text) {
  const code = blank(text);
  const names = new Set();
  for (const call of CALLS) {
    for (const m of code.matchAll(new RegExp(`\\b${call}\\(`, "g"))) {
      // The options are the argument that is an object literal: the first `{` at the call's own level.
      let k = m.index + m[0].length;
      let depth = 0;
      for (; k < code.length; k++) {
        const ch = code[k];
        if (ch === "(" || ch === "[") depth++;
        else if (ch === ")" || ch === "]") {
          if (depth === 0) break;
          depth--;
        } else if (ch === "{" && depth === 0) break;
      }
      if (code[k] !== "{") continue;
      for (const key of keysOf(code, k)) names.add(`${call}.${key}`);
    }
  }
  for (const m of code.matchAll(/\bcontrols\s*\.\s*([A-Za-z]+)\s*\(/g)) names.add(`controls.${m[1]}`);
  return names;
}

/**
 * What a page imports from the kit (`nswp-sdk` and its entries), by name: values only, a type's import left out. The
 * template's page names the kit's newer entries by their file (`../../vendor/nswp/sdk/music.js`): the same import.
 */
export function kitImports(text) {
  const names = new Set();
  for (const m of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](nswp-sdk(?:\/[\w-]+)?|(?:\.\.\/)+vendor\/nswp\/sdk\/[\w-]+\.js)["']/g)) {
    for (const part of m[1].split(",")) {
      const n = part.trim();
      if (!n || n.startsWith("type ")) continue;
      names.add(`import.${n.split(/\s+as\s+/)[0].trim()}`);
    }
  }
  return names;
}

/**
 * The calls a page makes on what it imports from the kit, by name: `arrival.mainPlace(` gives `arrival.mainPlace`.
 * A kit object our page asks something of and the template's doesn't (the template had `arrival` and `portal`, and
 * made no door to the main place: no `arrival.mainPlace()` and no `portal.main(`) shows only here.
 */
export function kitCalls(text) {
  const code = blank(text);
  const names = new Set();
  for (const imported of kitImports(text)) {
    const name = imported.slice("import.".length);
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) continue;
    for (const m of code.matchAll(new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}\\s*\\.\\s*([A-Za-z_$][\\w$]*)\\s*\\(`, "g"))) names.add(`${name}.${m[1]}`);
  }
  return names;
}

/** The members an interface names, by name: its own lines, two spaces in. */
export function interfaceNames(text, name) {
  const at = text.indexOf(`export interface ${name} {`);
  if (at < 0) return null;
  const end = text.indexOf("\n}", at);
  const body = text.slice(at, end);
  const names = new Set();
  for (const m of body.matchAll(/^ {2}(?:readonly\s+)?([A-Za-z_$][\w$]*)\??\s*[:(<]/gm)) names.add(`kit.${m[1]}`);
  return names;
}

/**
 * Ours against the template's: what ours has that the template's doesn't, less what is written down. With `released`
 * (our page's names at the release the template is held to, `heldPage`), a name ours gained since is `owed` by the
 * template's catch-up, not `missing`. With `latest` (our page's names at the newest release), the owed ones that release
 * already has are `due`: the template can take them now, and the next release's gate stops on them.
 */
export function compare(ours, theirs, exceptions, released = null, latest = null) {
  const excepted = new Map(exceptions.map((e) => [e.name, e]));
  const missing = [...ours].filter((n) => !theirs.has(n)).sort();
  const unwritten = missing.filter((n) => !excepted.has(n));
  const owed = released ? unwritten.filter((n) => !released.has(n)) : [];
  return {
    missing: released ? unwritten.filter((n) => released.has(n)) : unwritten,
    owed,
    due: latest ? owed.filter((n) => latest.has(n)) : [],
    excepted: missing.filter((n) => excepted.has(n)),
    waiting: missing.filter((n) => excepted.get(n)?.owed === true),
    stale: exceptions.filter((e) => !missing.includes(e.name)).map((e) => e.name),
  };
}

/** The names a page's text gives: the options it hands the kit, its controls calls, `WorldKit`, its kit imports and the calls it makes on them. */
export function namesOfOurs(text) {
  return new Set([...pageNames(text), ...(interfaceNames(text, "WorldKit") ?? []), ...kitImports(text), ...kitCalls(text)]);
}

/** The KIT_VERSION a constants.ts says, or null. */
const versionIn = (text) => /KIT_VERSION = "(\d+\.\d+\.\d+)"/.exec(text ?? "")?.[1] ?? null;
const gitIn = (dir, args) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 24 });

/**
 * The page the template is held to now, and why: our page (`sites/shared/world.ts`) at the release before the one
 * HEAD has committed. HEAD's KIT_VERSION is read from HEAD, never from the working tree (mid-release it is rewritten
 * and not yet committed); its release is the first commit that set it; the release before is the version that commit's
 * parent had, and the first commit that set that. Null where any of it can't be read: then everything lacking is held
 * to, as before.
 */
export function heldPage(dir = root) {
  try {
    const at = (rev) => gitIn(dir, ["show", `${rev}:packages/core/src/constants.ts`]);
    const setBy = (version) => gitIn(dir, ["log", "--format=%H", "-S", `KIT_VERSION = "${version}"`, "HEAD", "--", "packages/core/src/constants.ts"]).trim().split("\n").filter(Boolean).at(-1) ?? null;
    const committed = versionIn(at("HEAD"));
    if (!committed) return null;
    const released = setBy(committed);
    if (!released) return null;
    const before = versionIn(at(`${released}^`));
    const held = before ? setBy(before) : null;
    if (!before || !held) return null;
    const page = (rev) => gitIn(dir, ["show", `${rev}:sites/shared/world.ts`]);
    return { version: before, commit: held.slice(0, 8), since: committed, text: page(held), latest: page(released) };
  } catch {
    return null;
  }
}

/**
 * Which copy of the template is read, in words, and how to have a newer one: nothing is fetched here, so what it lacks
 * may be in the template's main already. Null where `ref` isn't there. Read from its working files, with no `ref`.
 */
export function templateRead(folder, ref) {
  const ask = (...args) => {
    try {
      return gitIn(folder, args).trim();
    } catch {
      return "";
    }
  };
  const at = ask("rev-parse", "--short=8", "--verify", ref ?? "HEAD");
  if (ref && !at) return null;
  const fetchHead = ask("rev-parse", "--path-format=absolute", "--git-path", "FETCH_HEAD");
  const when = fetchHead && existsSync(fetchHead) ? statSync(fetchHead).mtime : null;
  const two = (n) => String(n).padStart(2, "0");
  const fetched = when ? `, last fetched ${when.getFullYear()}-${two(when.getMonth() + 1)}-${two(when.getDate())} ${two(when.getHours())}:${two(when.getMinutes())}` : "";
  if (ref?.startsWith(at)) return { words: `commit ${at}`, newer: "name a newer one, or leave --ref out" };
  if (ref) return { words: `${ref} at ${at}${ref.startsWith("origin/") ? fetched : ""}`, newer: `git -C ${folder} fetch origin` };
  const behind = Number(ask("rev-list", "--count", "HEAD..origin/main")) || 0;
  return { words: `its working files${at ? `, on ${at}` : ""}${behind ? `, ${behind} behind its origin/main` : ""}`, newer: "bring that folder to the template's newest main" };
}

/** Each exception says what, why, and when it was accepted. */
export function checkExceptions(list) {
  const bad = [];
  for (const e of list) {
    if (!e || typeof e.name !== "string" || !e.name) bad.push(`an exception with no name: ${JSON.stringify(e)}`);
    else if (typeof e.reason !== "string" || e.reason.trim().length < 8) bad.push(`${e.name}: no reason`);
    else if (e.owed !== undefined && e.owed !== true) bad.push(`${e.name}: "owed" is true, or left out`);
    else if (typeof e.accepted !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.accepted)) bad.push(`${e.name}: no date it was accepted (YYYY-MM-DD)`);
  }
  return bad;
}

function main() {
  // Beside NSWP's main folder (the first worktree git lists), wherever this is run from: an agent's worktree has no
  // template beside it.
  let main = root;
  try {
    main = /^worktree (.+)$/m.exec(execFileSync("git", ["-C", root, "worktree", "list", "--porcelain"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))?.[1] ?? root;
  } catch {
    /* not a git checkout: beside this folder */
  }
  const folder = opt("--template") ?? join(main, "..", "nswp-world-template");
  if (!existsSync(join(folder, ".git")) && !existsSync(join(folder, "src", "plumbing", "boot.ts"))) {
    console.log(`template:parity: skipped. There is no world template beside this repository (${folder}). It runs where one is.`);
    return 0;
  }
  const ref = opt("--ref") ?? (opt("--template") ? null : "origin/main");
  const theirsFile = (path) => {
    if (!ref) return readFileSync(join(folder, path), "utf8");
    return execFileSync("git", ["-C", folder, "show", `${ref}:${path}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 24 });
  };
  const read = templateRead(folder, ref);
  if (!read) {
    console.error(`template:parity: the template at ${folder} has no ${ref} to read.`);
    return 1;
  }
  const oursWorld = readFileSync(join(root, "sites", "shared", "world.ts"), "utf8");
  const ours = namesOfOurs(oursWorld);
  // Our page at the release before the one committed: what it had then is what the template can be held to now.
  const last = heldPage();
  const theirsBoot = theirsFile("src/plumbing/boot.ts");
  const theirsKit = interfaceNames(theirsFile("src/plumbing/types.ts"), "SceneContext");
  if (!theirsKit) {
    console.error("template:parity: the template's src/plumbing/types.ts has no SceneContext to read.");
    return 1;
  }
  const theirs = new Set([...pageNames(theirsBoot), ...theirsKit, ...kitImports(theirsBoot), ...kitCalls(theirsBoot)]);
  const exceptions = JSON.parse(readFileSync(join(root, "scripts", "template-parity.json"), "utf8")).exceptions ?? [];
  const bad = checkExceptions(exceptions);
  if (bad.length) {
    for (const b of bad) console.error(`✘ scripts/template-parity.json: ${b}`);
    return 1;
  }
  const r = compare(ours, theirs, exceptions, last ? namesOfOurs(last.text) : null, last ? namesOfOurs(last.latest) : null);
  console.log(`template:parity: our page against the template's (${folder}, ${read.words}): ${ours.size} names of ours, ${r.excepted.length} written down as differences.`);
  if (!last) console.log("! The page the template is held to couldn't be read: everything the template lacks is held to it, as before.");
  else console.log(`  The template is held to our page at kit ${last.version} (${last.commit}); what came since (in ${last.since} or after) is owed.`);
  for (const n of r.due) console.log(`! ${n}: in kit ${last?.since}, and the template's page hasn't taken it. Bring it across now: the gate of the release after ${last?.since} stops on it.`);
  for (const n of r.owed.filter((n) => !r.due.includes(n))) console.log(`~ ${n}: new in our page since kit ${last?.version}: owed by the template's catch-up, and held to it from the release after the one that brings it.`);
  for (const n of r.waiting) console.log(`~ ${n}: written down as owed: ${exceptions.find((e) => e.name === n).reason.replace(/^Owed: /, "")}`);
  for (const n of r.stale) console.log(`! ${n}: written down as a difference, but the template has it now (or ours no longer uses it). Take it out of scripts/template-parity.json.`);
  // What it lacks may have been taken already, in a newer template than the one read here.
  const older = `  Read from the template's ${read.words.replace(/^its /, "")}. If its main is newer, it may have this already: ${read.newer}, then run this again.`;
  if (r.due.length && !r.missing.length) console.log(older);
  if (r.missing.length) {
    for (const n of r.missing) console.error(`✘ ${n}: our page uses it and the template's doesn't. Bring it across (src/plumbing/), or write it down in scripts/template-parity.json with its reason and the date.`);
    console.error(older);
    return 1;
  }
  console.log(`✔ the template's page has everything ours does, but what is written down${r.waiting.length ? `; ${r.waiting.length} of those it is still owed` : ""}.`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(main());
