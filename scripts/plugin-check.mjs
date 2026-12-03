// Every name the kit's plugin teaches, held to the kit (docs/plans/kit-plugin-cut.md). A skill in plugins/bitportal-kit/
// that names a command, a call, an import, a file or a field the kit no longer has fails this, as the gate's step.
//
//   npm run plugin:check                         against the sibling ../nswp-world-template, its origin/main
//   npm run plugin:check -- --template <folder>  another checkout of the template, as it is on disk
//
// What is read in a skill (each SKILL.md and the plugin's README): every span in backticks, and every fenced block.
// Each is sorted by its shape, and only these shapes are held to the kit; anything else is prose:
//   `nswp <command>`            a command of the kit's own tool (packages/cli/src/index.ts)
//   `npm run <script>`          a script of the template's package.json, or of NSWP's (front matter `kit:` says which)
//   `ctx.<name>`                a member of the template's scene context (src/plumbing/types.ts, `SceneContext`)
//   `NSWP.<name>`               an export of the engine script (packages/sdk/src/engine.ts)
//   `Nswp.<name>`, `Nswp…`      a function, variable, signal or constant of the Godot add-on's `Nswp`, or one of its classes
//   `name()`, `createX`, `X_Y`  an export of @nswp/core, of an nswp-sdk entry, or of the template's plumbing
//   `nswp-sdk/…`, `@nswp/core`  one of those entries
//   a path                      a file or folder of the template (at origin/main) or of NSWP
// and in fenced blocks: in shell, each `nswp <command>` and `npm run <script>`; in TypeScript and JavaScript, each
// import's entry and names, and each `ctx.<name>`; in JSON, each top-level field of a world's, an item's, a list's,
// a manifest's or a placement's words, against the kit's own type for it.
//
// What counts as the kit's names is read from the kit each time (its sources, as syntax: nothing is built), never
// written down twice. A name a skill uses on purpose though the kit hasn't it (gone, or on main and not released) is
// written down in plugins/bitportal-kit/names-not-kit.json with why and when, as template:parity keeps its
// differences; the check says when one is no longer needed.
//
// It exits 1 when a name isn't the kit's, and 0 otherwise.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PLUGIN = join(ROOT, "plugins", "bitportal-kit");

// ---------------------------------------------------------------- the kit's names

/** A source text with its comments and the insides of its strings blanked, so braces and words in them don't count. */
export function bare(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|`(?:\\.|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (m) => (m.startsWith("/") ? m.replace(/[^\n]/g, " ") : m[0] + m.slice(1, -1).replace(/[^\n]/g, " ") + m.at(-1)));
}

/**
 * Every name a module exports, following `export … from` to the files it names. Read as text (the repository's
 * TypeScript has no compiler interface to read it with): `export function|const|let|class|interface|type|enum Name`,
 * `export { a, b as c } from "…"` and `export * from "…"`.
 */
export function exportsOf(file, seen = new Set()) {
  const out = new Set();
  if (seen.has(file) || !existsSync(file)) return out;
  seen.add(file);
  const text = readFileSync(file, "utf8");
  const plain = bare(text);
  const near = (spec) => {
    const base = resolve(dirname(file), spec.replace(/\.js$/, ""));
    return [`${base}.ts`, `${base}.tsx`, join(base, "index.ts")].find((f) => existsSync(f)) ?? null;
  };
  for (const m of plain.matchAll(/^\s*export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|var|class|interface|type|enum|abstract\s+class)\s+([A-Za-z_$][\w$]*)/gm)) out.add(m[1]);
  // The specifiers are read from the real text at the same place: blanking hid the module's name.
  for (const m of plain.matchAll(/^\s*export\s+(type\s+)?\{([^}]*)\}(\s*from\s*["'])?/gm)) for (const part of m[2].split(",")) {
    const n = part.replace(/^\s*type\s+/, "").trim().split(/\s+as\s+/).pop()?.trim();
    if (n) out.add(n);
  }
  for (const m of plain.matchAll(/^\s*export\s+\*\s+from\s*["']/gm)) {
    const spec = /["']([^"']+)["']/.exec(text.slice(m.index, m.index + m[0].length + 200))?.[1];
    const f = spec?.startsWith(".") ? near(spec) : null;
    if (f) for (const n of exportsOf(f, seen)) out.add(n);
  }
  return out;
}

/** The members of an interface (or a type of an object's shape) in a source text, by its name: its own, one level deep. */
export function membersOf(text, name) {
  const plain = bare(text);
  const out = new Set();
  const head = new RegExp(`(?:interface|type)\\s+${name}\\b[^{=]*(?:=\\s*)?\\{`, "g");
  const m = head.exec(plain);
  if (!m) return out;
  let depth = 1;
  let at = m.index + m[0].length;
  let line = "";
  for (; at < plain.length && depth > 0; at++) {
    const c = plain[at];
    const before = depth;
    if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    if (before === 1 && depth === 1 && (c === ";" || c === "\n" || c === ",")) {
      const k = /^\s*(?:readonly\s+)?(?:get\s+|set\s+)?["']?([A-Za-z_$][\w$-]*)["']?\s*[?(:<]/.exec(line);
      if (k) out.add(k[1]);
      line = "";
    } else if (before === 1) line += c;
  }
  // The members' names are read from the real text: a quoted name was blanked.
  const real = text.slice(m.index, at);
  for (const q of real.matchAll(/^\s*"([\w-]+)"\??\s*:/gm)) out.add(q[1]);
  return out;
}

/** The template, at its origin/main as last fetched (nothing is fetched), or a folder as it is on disk. */
function templateReader(folder, ref) {
  if (!existsSync(folder)) throw new Error(`The template isn't at ${folder}: plugin:check reads its scripts, scene context and files. Put a checkout there, or say --template <folder>.`);
  if (!ref) {
    const files = [];
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        if (name === ".git" || name === "node_modules") continue;
        const at = join(dir, name);
        if (statSync(at).isDirectory()) walk(at);
        else files.push(relative(folder, at));
      }
    };
    walk(folder);
    return { files, read: (path) => readFileSync(join(folder, path), "utf8") };
  }
  const git = (...a) => execFileSync("git", ["-C", folder, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { files: git("ls-tree", "-r", "--name-only", ref).split("\n").filter(Boolean), read: (path) => git("show", `${ref}:${path}`) };
}

/** Where the template is: beside NSWP's main folder (the first worktree git lists), wherever this is run from. */
export function templateFolder(root = ROOT) {
  let main = root;
  try {
    main = /^worktree (.+)$/m.exec(execFileSync("git", ["-C", root, "worktree", "list", "--porcelain"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }))?.[1] ?? root;
  } catch {
    /* not a git checkout: beside this folder */
  }
  return join(main, "..", "nswp-world-template");
}

/** Everything the kit has that a skill may name, read from the kit and the template. */
export function kitNames(o = {}) {
  const root = o.root ?? ROOT;
  const tpl = templateReader(o.template ?? templateFolder(root), o.template ? (o.ref ?? null) : (o.ref ?? "origin/main"));
  // The kit's tool: its commands, each a `case "…":` of its main.
  const cli = new Set([...readFileSync(join(root, "packages", "cli", "src", "index.ts"), "utf8").matchAll(/case "([a-z][a-z-]*)":/g)].map((m) => m[1]));
  const scripts = (text) => new Set(Object.keys(JSON.parse(text).scripts ?? {}));
  const sdk = JSON.parse(readFileSync(join(root, "packages", "sdk", "package.json"), "utf8"));
  const entries = new Map([["@nswp/core", exportsOf(join(root, "packages", "core", "src", "index.ts"))]]);
  for (const [key, file] of Object.entries(sdk.exports ?? {})) entries.set(key === "." ? sdk.name : `${sdk.name}/${key.replace(/^\.\//, "")}`, exportsOf(join(root, "packages", "sdk", file)));
  // The template's own plumbing: what a scene is handed, and what its files export.
  const plumbing = new Set();
  for (const f of tpl.files.filter((f) => /^src\/plumbing\/.*\.ts$/.test(f) && !f.endsWith(".d.ts")))
    for (const m of bare(tpl.read(f)).matchAll(/^\s*export\s+(?:declare\s+)?(?:async\s+)?(?:function|const|let|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm)) plumbing.add(m[1]);
  // The Godot add-on: the `Nswp` autoload's members, and every class it names.
  const addon = join(root, "engines", "godot", "addons", "nswp");
  const gd = existsSync(addon) ? readdirSync(addon).filter((f) => f.endsWith(".gd")) : [];
  const nswpGd = existsSync(join(addon, "nswp.gd")) ? readFileSync(join(addon, "nswp.gd"), "utf8") : "";
  const godot = new Set([...nswpGd.matchAll(/^(?:static )?(?:func|var|signal|const) ([A-Za-z_]\w*)/gm)].map((m) => m[1]));
  const classes = new Set(["Nswp", ...gd.flatMap((f) => [...readFileSync(join(addon, f), "utf8").matchAll(/^class_name (\w+)/gm)].map((m) => m[1]))]);
  const core = readFileSync.bind(null);
  return {
    cli,
    npm: { template: scripts(tpl.read("package.json")), nswp: scripts(readFileSync(join(root, "package.json"), "utf8")) },
    ctx: membersOf(tpl.read("src/plumbing/types.ts"), "SceneContext"),
    entries,
    plumbing,
    engine: exportsOf(join(root, "packages", "sdk", "src", "engine.ts")),
    godot,
    classes,
    templateFiles: tpl.files,
    // What the kit's and the template's scripts read from their environment (`NSWP_TEMPLATE`): a setting, not an export.
    env: new Set([
      ...tpl.files.filter((f) => /^scripts\/.*\.m?js$/.test(f)).flatMap((f) => [...tpl.read(f).matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[1])),
      ...readdirSync(join(root, "scripts")).filter((f) => /\.m?js$/.test(f)).flatMap((f) => [...readFileSync(join(root, "scripts", f), "utf8").matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)].map((m) => m[1])),
    ]),
    nswpHas: (path) => existsSync(join(root, path)),
    // The fields of each kind of words a skill writes out in JSON, from the kit's own types.
    fields: {
      world: membersOf(core(join(root, "packages", "core", "src", "world.ts"), "utf8"), "WorldInput"),
      item: membersOf(core(join(root, "packages", "core", "src", "item.ts"), "utf8"), "ItemInput"),
      list: membersOf(core(join(root, "packages", "core", "src", "list.ts"), "utf8"), "ListInput"),
      manifest: membersOf(core(join(root, "packages", "core", "src", "manifest.ts"), "utf8"), "Manifest"),
      placement: membersOf(core(join(root, "packages", "core", "src", "layout.ts"), "utf8"), "Placement"),
    },
  };
}

// ---------------------------------------------------------------- the skills

/** A skill's front matter, its spans in backticks and its fenced blocks, each with the line it is on. */
export function readSkill(text) {
  const lines = text.split("\n");
  const front = {};
  let i = 0;
  if (lines[0] === "---") {
    for (i = 1; i < lines.length && lines[i] !== "---"; i++) {
      const m = /^([a-z-]+):\s*(.*)$/.exec(lines[i]);
      if (m) front[m[1]] = m[2].trim();
    }
    i++;
  }
  const spans = [];
  const blocks = [];
  let block = null;
  for (; i < lines.length; i++) {
    const line = lines[i];
    const fence = /^\s*```\s*([a-z]*)\s*$/.exec(line);
    if (fence) {
      if (block) {
        blocks.push(block);
        block = null;
      } else block = { lang: fence[1] || "", line: i + 1, text: "" };
      continue;
    }
    if (block) {
      block.text += `${line}\n`;
      continue;
    }
    for (const m of line.matchAll(/`([^`]+)`/g)) spans.push({ line: i + 1, text: m[1] });
  }
  return { front, spans, blocks };
}

const GENERATED = /^(dist|signed|previews|node_modules|release)(\/|$)/;
const PLACEHOLDER = /[<>…]|\.\.\.|\[[^\]]*\]$/;
/** Where a path is the template's: its own folders, and its root files. */
const TEMPLATE_ROOTS = /^(src|scripts|vendor|doors|pictures|sounds|\.github)(\/|$)/;
const NSWP_ROOTS = /^(docs|packages|engines|sites|plugins|protocol|trials|scripts\/(?:gate|release|build|sign-as|save-key|make-items))(\/|\.)/;

/** What a name a skill uses is, by its shape; and whether the kit has it. Null where the shape isn't the kit's. */
export function judge(text, names, kit = "") {
  const t = text.trim();
  if (!t || PLACEHOLDER.test(t)) return null;
  const npmIn = (s) => (kit === "nswp" ? names.npm.nswp.has(s) : kit === "template" ? names.npm.template.has(s) : names.npm.template.has(s) || names.npm.nswp.has(s));
  let m;
  if ((m = /^(?:npx )?nswp ([a-z][a-z-]*)\b/.exec(t))) return names.cli.has(m[1]) ? true : `nswp ${m[1]}: no such command of the kit's nswp tool`;
  if ((m = /^npm run ([a-z][\w:-]*)/.exec(t))) return npmIn(m[1]) ? true : `npm run ${m[1]}: no such script in ${kit === "nswp" ? "NSWP's" : kit === "template" ? "the template's" : "the template's or NSWP's"} package.json`;
  if ((m = /^ctx\.([A-Za-z_]\w*)/.exec(t))) return names.ctx.has(m[1]) ? true : `ctx.${m[1]}: not a member of the template's scene context (SceneContext)`;
  if ((m = /^NSWP\.([A-Za-z_]\w*)/.exec(t))) return names.engine.has(m[1]) ? true : `NSWP.${m[1]}: not an export of the engine script`;
  if ((m = /^Nswp\.([A-Za-z_]\w*)/.exec(t))) return names.godot.has(m[1]) ? true : `Nswp.${m[1]}: not in the Godot add-on's Nswp`;
  if ((m = /^(Nswp[A-Z]\w*)$/.exec(t))) return names.classes.has(m[1]) ? true : `${m[1]}: no such class in the Godot add-on`;
  if (/^(nswp-sdk(\/[\w-]+)?|@nswp\/core)$/.test(t)) return names.entries.has(t) ? true : `${t}: no such entry of the kit`;
  const known = (n) => [...names.entries.values()].some((s) => s.has(n)) || names.plumbing.has(n);
  // A call, undotted, written as the kit's own (`startWorld()`, `worldSaves()`, `createDocent()`): a maker, a starter
  // or a world's. Any other bare call (`moving()`, `teleport()`) is a method of something named nearby, and isn't read.
  if ((m = /^((?:create|add|start|world|make|build)[A-Z]\w*)\((.*)\)$/.exec(t))) return known(m[1]) ? true : `${m[1]}(): not an export of the kit or the template's plumbing`;
  // Written as the kit's: a maker (`createDoorHall`, `addLookEditor`) or a constant (`KIT_VERSION`).
  if (/^(create|add)[A-Z]\w+$/.test(t) || /^[A-Z][A-Z0-9]*_[A-Z0-9_]+$/.test(t)) return known(t) || names.godot.has(t) || names.env.has(t) ? true : `${t}: not an export of the kit, nor a setting its scripts read`;
  // A path: the template's (its own folders) or NSWP's (its docs, packages, engines and sites).
  if (/^\.?[\w@-]+(\/[\w.@*-]*)+\/?$/.test(t) || /^[\w.-]+\.(md|json|ts|mjs|yml)$/.test(t)) {
    if (GENERATED.test(t)) return null;
    const path = t.replace(/\/$/, "");
    if (/^src\/scenes\//.test(path) && !/^src\/scenes\/(home|game)\.ts$/.test(path)) return names.templateFiles.some((f) => f.startsWith("src/scenes/")) ? true : "src/scenes/: no such folder in the template";
    const inTemplate = names.templateFiles.some((f) => f === path || f.startsWith(`${path}/`));
    // The plugin's own files, as its README names them.
    if (/^skills\//.test(path)) return names.nswpHas(`plugins/bitportal-kit/${path}`) ? true : `${t}: no such file in the plugin`;
    if (NSWP_ROOTS.test(path)) return names.nswpHas(path) || inTemplate ? true : `${t}: no such file or folder in NSWP`;
    if (TEMPLATE_ROOTS.test(path)) return inTemplate ? true : `${t}: no such file or folder in the template`;
    // A file at the root of either: the template's `world.json`, NSWP's `CHANGELOG.md`.
    if (!path.includes("/") && /\.(md|json)$/.test(path)) return inTemplate || names.nswpHas(path) || names.nswpHas(`plugins/bitportal-kit/${path}`) ? true : `${t}: no such file in the template, NSWP or the plugin`;
    // Any other path is the builder's own project's (`addons/nswp/` in their Godot project, `sdk/index.js` inside
    // `vendor/nswp/`): not read.
  }
  return null;
}

/** The fields of a JSON block of words the kit reads, by what it is; each one the kit's type for it hasn't. */
export function jsonFields(text, names) {
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    try {
      value = JSON.parse(`{${text}}`);
    } catch {
      return [];
    }
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const keys = Object.keys(value);
  const kind = typeof value.schema === "string" && value.schema.startsWith("nswp/manifest") ? "manifest" : "behaviors" in value || "fits" in value || "rounds" in value ? "item" : "type" in value && "position" in value ? "placement" : Array.isArray(value.worlds) && !("url" in value) ? "list" : "d" in value && "url" in value ? "world" : null;
  if (!kind) return [];
  const out = keys.filter((k) => !names.fields[kind].has(k)).map((k) => `"${k}": not a field of ${kind === "world" ? "a world's words (WorldInput)" : kind === "item" ? "an item's words (ItemInput)" : kind === "list" ? "a list's words (ListInput)" : kind === "manifest" ? "a manifest (Manifest)" : "a placement (Placement)"}`);
  out.checked = keys.length - out.length;
  return out;
}

/** Every name in one skill that isn't the kit's: `{ line, name, why }`. */
export function checkSkill(text, names) {
  const { front, spans, blocks } = readSkill(text);
  const kit = front.kit ?? "";
  const found = [];
  /** How many names were held to the kit, found or not: what the check did. */
  found.checked = 0;
  const say = (line, name, verdict) => {
    if (verdict !== null && verdict !== undefined) found.checked++;
    if (typeof verdict === "string") found.push({ line, name, why: verdict });
  };
  for (const s of spans) say(s.line, s.text, judge(s.text, names, kit));
  for (const b of blocks) {
    const at = (k) => b.line + 1 + k;
    const lines = b.text.split("\n");
    if (["sh", "bash", "shell", ""].includes(b.lang))
      lines.forEach((l, k) => {
        for (const m of l.matchAll(/(?:^|\s|&&\s*)((?:npx )?nswp [a-z][a-z-]*|npm run [a-z][\w:-]*)/g)) say(at(k), m[1], judge(m[1], names, kit));
      });
    if (["ts", "js", "typescript", "javascript"].includes(b.lang)) {
      lines.forEach((l, k) => {
        const imp = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)"/.exec(l);
        if (imp) {
          const from = imp[2];
          const set = names.entries.get(from) ?? (/plumbing\//.test(from) ? names.plumbing : null);
          if (!set && !from.startsWith(".")) say(at(k), from, `${from}: no such entry of the kit`);
          if (set)
            for (const raw of imp[1].split(",")) {
              const n = raw.replace(/^\s*type\s+/, "").split(/\s+as\s+/)[0].trim();
              if (n) say(at(k), n, set.has(n) ? true : `${n}: not an export of ${from}`);
            }
        }
        for (const m of l.matchAll(/\bctx\.([A-Za-z_]\w*)/g)) say(at(k), `ctx.${m[1]}`, judge(`ctx.${m[1]}`, names, kit));
      });
    }
    if (b.lang === "json") {
      const r = jsonFields(b.text, names);
      found.checked += r.checked ?? 0;
      for (const why of r) say(b.line, why.split(":")[0], why);
    }
  }
  return found;
}

// ---------------------------------------------------------------- run

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const opt = (name) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const folder = opt("--template") ?? templateFolder();
  if (!existsSync(folder)) {
    console.log(`plugin:check: skipped. There is no world template beside this repository (${folder}), and most of what the skills name is the template's. It runs where one is.`);
    process.exit(0);
  }
  const names = kitNames({ template: opt("--template") });
  const notKit = JSON.parse(readFileSync(join(PLUGIN, "names-not-kit.json"), "utf8")).names ?? [];
  const files = [join(PLUGIN, "README.md"), ...readdirSync(join(PLUGIN, "skills")).map((d) => join(PLUGIN, "skills", d, "SKILL.md")).filter((f) => existsSync(f))];
  const used = new Set();
  let bad = 0;
  let read = 0;
  let checked = 0;
  for (const f of files) {
    const skill = relative(PLUGIN, f);
    const where = skill.startsWith("skills/") ? skill.split("/")[1] : "README";
    const found = checkSkill(readFileSync(f, "utf8"), names);
    checked += found.checked;
    for (const p of found) {
      const excused = notKit.findIndex((e) => e.skill === where && e.name === p.name);
      if (excused >= 0) {
        used.add(excused);
        continue;
      }
      bad++;
      console.error(`✘ ${relative(ROOT, f)}:${p.line}: ${p.why}`);
    }
    read++;
  }
  notKit.forEach((e, i) => {
    if (!used.has(i)) console.log(`! ${e.skill}: "${e.name}" is written down as not the kit's, but the skill no longer uses it or the kit has it now. Take it out of plugins/bitportal-kit/names-not-kit.json.`);
  });
  if (bad) {
    console.error(`plugin:check: ${bad} name${bad === 1 ? "" : "s"} in the plugin's ${read} files that the kit hasn't. Bring the skill up to the kit, or write the name down in plugins/bitportal-kit/names-not-kit.json with why and the date.`);
    process.exit(1);
  }
  console.log(`✔ plugin:check: all ${checked} names the plugin's ${read} files use are the kit's${used.size ? `, but the ${used.size} written down` : ""}.`);
}
