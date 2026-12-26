// npm run trials -- game-standard solid-benches (docs/trials-row.md)
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { affected, catalogue } from "./trials-plan.mjs";
import { attempt, cool, execute, exitCode, quietFor, rowTimer, schedule } from "./trials-run.mjs";

const script = fileURLToPath(import.meta.url);
const root = dirname(dirname(script));
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const paths = (...args) => git(...args).split("\0").filter(Boolean);
const commit = ref => git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").trim();

export function parse(argv) {
  const string = { type: "string" };
  const { values: v, positionals } = parseArgs({ args: argv, allowPositionals: true, options: {
    at: string, against: string, jobs: string, timeout: string, temp: string, load: string,
    site: string, vulkan: { type: "boolean" }, changed: { type: "boolean" },
  } });
  function number(key, fallback, max) {
    const value = Number(v[key] ?? fallback);
    if (!(value > 0 && value <= max && Number.isInteger(value))) throw new Error(`invalid --${key}`);
    return value;
  }
  const names = [...new Set(positionals.map(name => {
    if (/^(?:\.\/)?sites\/forge\/test\/?$/.test(name)) return "test:forge";
    return name.replace(/^(?:\.\/)?trials\//, "").replace(/\.mjs$/, "");
  }))];
  if ((!names.length && !v.changed) || names.some(n => n !== "test:forge" && !/^[\w-]+$/.test(n)))
    throw new Error("usage: npm run trials -- [--changed] [--jobs 3] [--at ref] [--against ref] trial …");
  if (v.site !== undefined && !/^[\w-]+$/.test(v.site)) throw new Error("invalid --site");
  return { names, vulkan: !!v.vulkan, at: v.at, against: v.against ?? "origin/main", changed: !!v.changed,
    jobs: number("jobs", 3, 64), timeout: number("timeout", 1500, 86400) * 1000,
    temp: number("temp", 85, 120), load: number("load", availableParallelism(), 1024), site: v.site };
}

// Archives give us committed source without switching a branch, carrying stale
// dist folders forward or leaving worktree registrations on interruption.
function snapshot(cwd, sha, edits) {
  mkdirSync(cwd);
  const tar = cwd + ".tar";
  git("archive", "--format=tar", "--output=" + tar, sha);
  execFileSync("tar", ["-xf", tar, "-C", cwd]);
  rmSync(tar);
  for (const file of edits) {
    const src = join(root, file), dest = join(cwd, file);
    if (!existsSync(src)) rmSync(dest, { force: true });
    else {
      if (!lstatSync(src).isFile()) throw new Error(`expected a regular source file: ${file}`);
      mkdirSync(dirname(dest), { recursive: true });
      copyFileSync(src, dest);
    }
  }
}

function trialEnv() {
  // No inherited one-off site, profile, output, relay or test-mode overrides.
  const env = {};
  for (const key of ["PATH", "HOME", "LANG", "DISPLAY", "XAUTHORITY", "XDG_RUNTIME_DIR", "WAYLAND_DISPLAY",
    "BITBLOCKS_HEAVY_HELD", "PLAYWRIGHT_BROWSERS_PATH", "NODE_EXTRA_CA_CERTS", "LOCAL_HOST", "GODOT",
    "TEMPLATE_DIST", "BITPORTAL_ART", "SESSIONS_BITLOGIN", "SESSIONS_AGENTS", "LISTING", "PW_OTHER"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  env.TEMPLATE_DIST ??= resolve(root, "../nswp-world-template/dist");
  env.BITPORTAL_ART ??= resolve(root, "../bitportal-art");
  return env;
}

// Cache promises, including failed builds, by revision for the lifetime of a
// row. Build the comparator only when a retry is still red.
export function oncePerRevision(prepare) {
  const prepared = new Map();
  return id => {
    if (!prepared.has(id)) prepared.set(id, prepare(id));
    return prepared.get(id);
  };
}

export async function runRow(options, report, scratch, signal, head, timer) {
  const { at, against, names, changed, jobs } = options;
  const base = commit(against);
  const edits = at === undefined ? [
    ...paths("diff", "--name-only", "-z", "--no-renames", head),
    ...paths("ls-files", "-z", "--others", "--exclude-standard", "--", "trials", "scripts", "sites", "packages", "engines")
      .filter(f => /\.(?:[cm]?[jt]s|html|css|json|gd|gdshader|svg|png|webp|glb)$/.test(f)),
  ] : [];
  const here = edits.length ? head + "-working" : head;
  Object.assign(report, { at: here, against: base, edits });
  const cwd = join(scratch, here);
  await timer.during("buildMs", () => snapshot(cwd, head, edits));
  const all = catalogue(cwd);
  const entries = new Map(all.map(e => [e.name, e]));
  const wanted = new Set(names);
  if (changed) {
    report.changed = [...new Set([...paths("diff", "--name-only", "-z", "--no-renames", base, head), ...edits])];
    for (const entry of affected(all, report.changed)) wanted.add(entry.name);
  }
  for (const name of wanted) {
    const e = entries.get(name);
    if (!e) throw new Error(`unknown or non-local trial: ${name}`);
    if (e.timed && !e.reason) throw new Error(`add ${name} to the list in scripts/trials-plan.mjs`);
    report.rows.push({ name, reason: e.reason, status: "unclear", attempts: [] });
  }
  if (!wanted.size) return;
  const worlds = new Set((report.changed ?? []).map(file => /^sites\/(\w[\w-]*)\//.exec(file)?.[1])
    .filter(name => name === "forge" || (name && name !== "template-demo" && existsSync(join(cwd, "sites", name, "world.json")))));
  const site = options.site ?? (worlds.size === 1 ? [...worlds][0] : "gallery");
  report.site = site;
  const env = trialEnv();
  const limits = { ...options, signal, env };
  const extra = {
    forge: name => entries.get(name).sites.has("forge") || (site === "forge" && ["perf", "draw-budget"].includes(name)),
    "quest-hands": name => name === "quest-hands",
    "echo-check": name => name === "echo-check",
    godot: name => /engines.{1,8}godot.{1,8}dist/.test(entries.get(name).text),
  };
  const wait = kind => timer.during("waitMs", () => cool(limits, kind));
  const build = oncePerRevision(id => timer.during("buildMs", async () => {
    const dir = join(scratch, id);
    if (id !== here) snapshot(dir, id, []);
    if (!readFileSync(join(root, "package-lock.json")).equals(readFileSync(join(dir, "package-lock.json"))))
      throw new Error(`dependencies differ for ${id}, cannot reuse this checkout's node_modules`);
    // Keep workspace symlinks relative so @nswp/core resolves to THIS build.
    execFileSync("cp", ["-a", "--reflink=auto", join(root, "node_modules"), join(dir, "node_modules")]);
    const steps = [
      ["sealed", process.execPath, "scripts/check-trials-sealed.mjs"],
      ["build", "npm", "run", "build"],
    ];
    const failed = new Map();
    if ([...wanted].some(extra.forge))
      steps.push(["forge", process.execPath, "sites/forge/build.mjs"]);
    for (const page of ["quest-hands", "echo-check"]) {
      if (wanted.has(page)) steps.push([page, process.execPath, `scripts/${page}.mjs`]);
    }
    if ([...wanted].some(extra.godot))
      steps.push(["godot", "npm", "run", "build:godot"]);
    for (const [label, ...cmd] of steps) {
      const admission = await wait("pool");
      if (admission.error) throw new Error(admission.error);
      console.log(label, id);
      const log = join(report.folder, id + "-" + label + ".log");
      const result = await execute(cmd, { cwd: dir, log, signal, env, timeout: 1200_000 });
      report.builds.push({ ...result, admission });
      if (result.code !== 0 || result.timedOut) {
        const problem = `${label} failed, see ${log}`;
        if (!extra[label]) throw new Error(problem);
        failed.set(label, problem);
        console.error(problem);
      }
    }
    return { dir, failed };
  }));
  await build(here);
  await schedule(report.rows, jobs, async (name, phase) => {
    const comparison = phase.startsWith("against");
    const folder = join(report.folder, name, phase);
    const id = comparison ? base : here;
    let prepared;
    try {
      prepared = await build(id);
    } catch (error) {
      signal.throwIfAborted();
      return { phase, id, error: error.message };
    }
    const { dir, failed } = prepared;
    for (const [label, error] of failed) if (extra[label](name)) return { phase, id, error };
    try {
      const file = name === "test:forge" ? join(dir, "sites/forge/vitest.config.mjs") : join(dir, "trials", name + ".mjs");
      if (!existsSync(file)) throw new Error(`no ${name} on ${id}`);
      const source = readFileSync(file, "utf8");
      const vars = { ...env };
      if (name === "template-hands") vars.TEMPLATE = process.env.TEMPLATE ?? resolve(root, "../nswp-world-template");
      if (name === "cathedral-choir-levels" && process.env.BEFORE) vars.BEFORE = resolve(process.env.BEFORE);
      if (name === "forge-newer-worlds") {
        if (!process.env.OLD || !process.env.NEW) throw new Error("needs OLD and NEW pointing to Forge builds");
        vars.OLD = resolve(process.env.OLD);
        vars.NEW = resolve(process.env.NEW);
      }
      if (source.includes("server.address().port") && source.includes(".listen(")) {
        if (name === "voice") vars.VOICE_PORT = "0";
        else vars.PORT = "0";
      }
      const args = [];
      if (options.vulkan && source.includes("--vulkan")) args.push("--vulkan");
      if (["draw-budget", "perf"].includes(name)) args.push("--site=" + site);
      if (/const FROM = process\.argv\[2\]/.test(source)) {
        const input = ["music-make", "music-served"].includes(name) ? "TRIAL_MUSIC" : "TRIAL_WORK";
        if (!process.env[input]) throw new Error(`needs ${input} pointing to the input folder`);
        args.push(resolve(process.env[input]));
      }
      const kind = quietFor(entries.get(name), phase, jobs);
      const admission = await wait(kind);
      if (admission.error) {
        console.error(name, phase, admission.error);
        return { phase, id, admission, error: admission.error };
      }
      console.log(phase, name);
      const tsx = /--import tsx|(?:import\(|from )["'][^"']+\.ts["']/.test(entries.get(name).text + source);
      const result = await timer.during("testMs", () => attempt(dir, name, folder, { ...limits, env: vars, args, tsx }));
      return { phase, id, admission, ...result };
    } catch (error) {
      signal.throwIfAborted();
      return { phase, id, error: error.message };
    }
  }, signal);
}

export function reportPrefix(head) {
  return head.slice(0, 12) + "-row-";
}

export function tableRow({ name, status, attempts, figures }) {
  return {
    trial: name, result: status,
    seconds: Math.round(attempts.reduce((n, a) => n + (a.ms ?? 0), 0) / 1000),
    attempts: attempts.map(a => a.error ? "?" : a.timedOut ? "timeout" : a.code ?? "signal").join(" "),
    detail: figures?.map(values => values.join(" / ")).join(", ") ?? attempts.at(-1)?.error ?? "",
  };
}

async function main() {
  const options = parse(process.argv.slice(2));
  const out = join(root, ".shots", "rows");
  mkdirSync(out, { recursive: true });
  const head = commit(options.at ?? "HEAD");
  const folder = mkdtempSync(join(out, reportPrefix(head)));
  const scratch = mkdtempSync(join(tmpdir(), "nswp-row-"));
  const report = { folder, options, rows: [], builds: [] };
  const controller = new AbortController();
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"])
    process.on(sig, () => controller.abort(new Error(`interrupted by ${sig}`)));
  console.log(folder);
  const timer = rowTimer();
  try {
    await runRow(options, report, scratch, controller.signal, head, timer);
    controller.signal.throwIfAborted();
    process.exitCode = exitCode(report.rows);
  } catch (error) {
    report.error = error.message;
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    Object.assign(report, timer.read());
    const file = join(folder, "report.json");
    writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
    console.table(report.rows.map(tableRow));
    const seconds = ms => (ms / 1000).toFixed(1) + "s";
    console.log(`${report.rows.length} trials in ${seconds(report.ms)}. Waiting ${seconds(report.waitMs)}, building ${seconds(report.buildMs)}, testing ${seconds(report.testMs)}. ${file}`);
    rmSync(scratch, { recursive: true, force: true });
  }
}

if (process.argv[1] === script) main().catch(e => { console.error(e.message); process.exitCode = 1; });
