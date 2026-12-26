import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const supervisor = fileURLToPath(new URL("./trials-child.py", import.meta.url));

// Both streams go straight to the same file, including the last line on process.exit().
export async function execute(command, { cwd, env, log, timeout, signal }) {
  signal.throwIfAborted();
  const start = Date.now();
  const fd = openSync(log, "w", 0o600);
  let child;
  try {
    child = spawn("python3", [supervisor, ...command], { cwd, env, stdio: ["ignore", fd, fd] });
  } finally {
    closeSync(fd);
  }
  const stop = () => child.kill("SIGTERM");
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; stop(); }, timeout);
  signal.addEventListener("abort", stop, { once: true });
  try {
    const code = await new Promise((resolve, reject) => {
      child.once("error", reject);
      child.once("exit", resolve);
    });
    return { code, timedOut, ms: Date.now() - start, log };
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
}

function list(dir) {
  try { return readdirSync(dir); } catch { return []; }
}
// Linux includes guest and guest_nice in user and nice already. I/O wait
// contributes to elapsed ticks, but only the idle field counts as quiet.
export function cpuSample(stat) {
  const [label, ...fields] = stat.split("\n", 1)[0].trim().split(/\s+/);
  const ticks = fields.slice(0, 8).map(Number);
  if (label !== "cpu" || ticks.length !== 8 || ticks.some(n => !Number.isSafeInteger(n) || n < 0))
    throw new Error("cannot read CPU counters from /proc/stat");
  return { idle: ticks[3], total: ticks.reduce((a, b) => a + b), cpus: stat.match(/^cpu\d+\s/gm)?.length ?? 1 };
}

export function idlePercent(before, after) {
  const idle = after.idle - before.idle, total = after.total - before.total;
  if (total <= 0 || idle < 0 || idle > total) throw new Error("invalid CPU interval in /proc/stat");
  return 100 * idle / total;
}

export function pressure() {
  const sensors = [];
  for (const base of ["/sys/class/thermal", "/sys/class/hwmon"]) {
    for (const device of list(base).filter(d => /^(thermal_zone|hwmon)\d+$/.test(d))) {
      for (const file of list(join(base, device)).filter(f => /^temp(\d+_input)?$/.test(f))) {
        try {
          const value = Number(readFileSync(join(base, device, file), "utf8")) / 1000;
          if (value > 0 && value < 150) sensors.push(value);
        } catch { /* optional sensor */ }
      }
    }
  }
  return { temp: sensors.length ? Math.max(...sensors) : null, ...cpuSample(readFileSync("/proc/stat", "utf8")) };
}

const clock = () => Math.floor(performance.now());

// A wall clock for the whole row. Overlapping workers count once. When a slot
// waits while another is testing, the row is still doing useful test work.
export function rowTimer(now = clock) {
  const start = now();
  let last = start;
  const active = { testMs: 0, waitMs: 0, buildMs: 0 };
  const totals = { waitMs: 0, buildMs: 0, testMs: 0, otherMs: 0 };
  function tick() {
    const end = now();
    const phase = Object.keys(active).find(key => active[key]) ?? "otherMs";
    totals[phase] += end - last;
    last = end;
  }
  return {
    async during(key, work) {
      tick();
      active[key]++;
      try { return await work(); }
      finally { tick(); active[key]--; }
    },
    read() {
      tick();
      return { ...totals, ms: last - start };
    },
  };
}

export function quietFor(entry, phase, jobs) {
  if (entry.sensitive) return "measurement";
  if (entry.reason || phase !== "first" || jobs === 1) return "alone";
  return "pool";
}

// A fresh window for every solo start. A measurement must also pass the
// short check so a burst in the last five seconds cannot hide in the mean.
export async function cool({ temp, load, signal }, kind, { read = pressure, now = clock, pause = sleep } = {}) {
  signal.throwIfAborted();
  const start = now();
  const step = kind === "pool" ? 1000 : 5000;
  const count = kind === "measurement" ? 4 : 1;
  const samples = [read()];
  let result;
  for (;;) {
    const remaining = 600_000 - (now() - start);
    if (remaining < step) {
      if (remaining > 0) await pause(remaining, undefined, { signal });
      break;
    }
    const next = now() + step;
    do {
      await pause(next - now(), undefined, { signal });
    } while (now() < next);
    signal.throwIfAborted();
    const current = read();
    samples.push(current);
    if (samples.length < count + 1) continue;
    const idle = idlePercent(samples[0], current);
    const recent = idlePercent(samples.at(-2), current);
    samples.shift();
    const busy = current.cpus * (100 - idle) / 100;
    const ready = kind === "pool" ? busy <= load : recent >= 85 && (count === 1 || idle >= 95);
    result = { kind, waitMs: now() - start, idle, seconds: step * count / 1000, recent, temp: current.temp };
    if (ready && current.temp <= temp && result.waitMs <= 600_000) return result;
  }
  const figure = result ? `${result.idle.toFixed(2)}% idle over ${result.seconds}s, last ${step / 1000}s ${result.recent.toFixed(2)}%, ${result.temp ?? "unknown"} °C` : "no full CPU sample";
  return { ...result, waitMs: now() - start, error: `No quiet after ten minutes (${figure})` };
}

// Keep the failed checks AND what was printed for them. A matching count alone
// cannot identify a failure. Unknown output is compared verbatim.
export function evidence(output) {
  const text = output.replace(/\x1b\[[\d;]*m/g, "").trim();
  const assertion = text.search(/^AssertionError \[ERR_ASSERTION\]:/m);
  if (assertion >= 0) return text.slice(assertion).split(/\n\s+at /, 1)[0];
  if (!text || /(?:^|\n)(?:Traceback |node:|file:\/\/|\w*Error:|\s+at \S+ \()|\b(?:EADDRINUSE|ECONNREFUSED|ENOENT|ERR_MODULE_NOT_FOUND)\b/m.test(text)) return null;
  const failures = [];
  for (const match of text.matchAll(/^\{.*\}$|^\{[^\n]*\n[\s\S]*?^\}$/gm)) {
    try {
      for (const [name, value] of Object.entries(JSON.parse(match[0]))) {
        if (value && typeof value === "object" && Object.hasOwn(value, "failed")) failures.push({ check: name, failed: value.failed });
      }
    } catch { /* a console object, not JSON */ }
  }
  // Multiline FAILED lists, per-check FAIL/✗ lines, and the final named summary.
  const lines = text.split("\n");
  const at = lines.findIndex(s => /^(?:FAILED:?|FAILED: \d.*|.*\d+ (?:checks )?failed:)$/i.test(s.trim()));
  const marked = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*(?:FAIL(?:ED)?[: ]|✗|✘|❌)/.test(lines[i])) continue;
    marked.push(lines[i]);
    while (i + 1 < lines.length && /^(?:\s+|[}\]])/.test(lines[i + 1])) marked.push(lines[++i]);
  }
  if (at >= 0 && at + 1 < lines.length) failures.push(lines.slice(at));
  if (marked.length) failures.push(marked);
  if (!failures.length && /^(?:[\w-]+: )?\d+(?: of \d+)? (?:checks )?failed[:.!]?$/i.test(lines.at(-1))) return null;
  return JSON.stringify(failures.length ? failures : text);
}

export async function attempt(cwd, name, folder, options) {
  const shots = join(folder, "pictures");
  const tmp = join(folder, "tmp");
  for (const dir of [shots, tmp]) mkdirSync(dir, { recursive: true });
  const log = join(folder, "output.log");
  const args = name === "test:forge"
    ? ["npm", "run", "test:forge", "--", "--maxWorkers=1"]
    : [process.execPath, ...(options.tsx ? ["--import", "tsx"] : []), `trials/${name}.mjs`, ...options.args];
  if (name === "jukebox-board") args.push(shots);
  const env = { ...options.env, TMPDIR: tmp, SHOTS: shots };
  let result;
  try {
    result = await execute(args, { ...options, cwd, env, log });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  const output = statSync(log).size <= 16 * 1024 * 1024 ? readFileSync(log, "utf8") : "";
  const failure = !result.timedOut && result.code === 1 ? evidence(output) : null;
  return { ...result, shots, failure };
}

const passed = a => !a.timedOut && a.code === 0;

// Keep check names, field names, words, units and figure positions. Compare
// the original evidence first so normalising numbers can never establish "old".
function numericParts(failure) {
  let data;
  try { data = JSON.parse(failure); } catch { data = failure; }
  const values = [];
  function split(value) {
    if (Array.isArray(value)) return value.map(split);
    if (value && typeof value === "object")
      return Object.entries(value).map(([key, v]) => [key, key === "check" ? v : split(v)]);
    if (typeof value === "number") {
      values.push(String(value));
      return { number: true };
    }
    if (typeof value !== "string") return value;
    const parts = [];
    let from = 0;
    for (const m of value.matchAll(/(?<![\w.#])[-+]?(?:\d*\.\d+|\d+)(?:e[-+]?\d+)?(?=(?:ms|s|px|fps|hz)?\b|[^\w])/gi)) {
      // Keep numbered checks and labels distinct from their measured values.
      if (/\b(?:check|step|test|case)\s+$/i.test(value.slice(Math.max(0, m.index - 24), m.index))
          || value[m.index + m[0].length] === ":") continue;
      parts.push(value.slice(from, m.index));
      values.push(m[0]);
      from = m.index + m[0].length;
    }
    return { words: [...parts, value.slice(from)] };
  }
  return { shape: JSON.stringify(split(data)), values };
}

function changedFigures(attempts) {
  if (attempts.length !== 4 || attempts.some(a => a.code !== 1 || a.timedOut || !a.failure)) return;
  const parts = attempts.map(a => numericParts(a.failure));
  if (parts.some(p => p.shape !== parts[0].shape)) return;
  const changes = [];
  for (const [i, first] of parts[0].values.entries()) {
    const column = parts.map(p => p.values[i]);
    if (column.some(n => n !== first)) changes.push(column);
  }
  if (changes.length) return changes;
}

function judge(attempts) {
  const [first, retry, base1, base2] = attempts;
  if (passed(first)) return { status: "green" };
  if (!retry) return { status: "unclear" };
  if (passed(retry)) return { status: first.code === 3 ? "unclear" : "unsteady" };
  if (!first.failure || !base1 || !base2) return { status: "unclear" };
  if (first.failure === retry.failure) {
    if (passed(base1) && passed(base2)) return { status: "new" };
    if (base1.failure === first.failure && base2.failure === first.failure) return { status: "old" };
  }
  const figures = changedFigures(attempts);
  return figures ? { status: "same check, other figure", figures } : { status: "unclear" };
}

export const verdict = attempts => judge(attempts).status;

export function exitCode(rows) {
  return rows.some(r => !["green", "old", "unsteady"].includes(r.status)) ? 1 : 0;
}

// The pool drains completely before any measurements or reruns. No concurrent
// waiter can start another job while the comparison build is being made.
export async function schedule(rows, jobs, run, signal) {
  const parallel = rows.filter(r => !r.reason);
  async function next(row, phase) {
    signal.throwIfAborted();
    row.attempts.push(await run(row.name, phase));
    Object.assign(row, judge(row.attempts));
  }
  let i = 0;
  async function worker() {
    while (i < parallel.length) await next(parallel[i++], "first");
  }
  const pool = await Promise.allSettled(Array.from({ length: Math.min(jobs, parallel.length) }, worker));
  for (const result of pool) if (result.status === "rejected") throw result.reason;
  for (const row of rows) if (row.reason) await next(row, "first");
  for (const row of rows) {
    if (row.status === "green" || row.attempts[0].error) continue;
    await next(row, "retry");
    if (row.status === "unsteady" || row.attempts.at(-1).error) continue;
    await next(row, "against-1");
    if (row.attempts.at(-1).error) continue;
    await next(row, "against-2");
  }
}
