// Reads a quest-run.mjs folder (or several) into one line each: VrApi's once-a-second figures inside the run's steps,
// the kit meter's frame times, and whether VR was entered for real (Performance, 2026-12-16).
//   node quest-read.mjs <out dir>...
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const r1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
// A VrApi line: "<epoch secs> ... VrApi : FPS=72/72,Prd=..,Tear=0,Early=0,Stale=2,...,CPU4/GPU=3/3,...,Temp=..C/..C,TW=1.2ms,App=6.8ms,GD=..,CPU&GPU=..,LCnt=..,GPU%=0.62,CPU%=0.41(W0.55),..."
function vrapi(line) {
  const m = line.match(/^\s*(\d+\.\d+).*?FPS=(\d+)\/(\d+)(.*)$/);
  if (!m) return null;
  const rest = m[4];
  const num = (re) => { const x = rest.match(re); return x ? Number(x[1]) : null; };
  const lv = rest.match(/CPU\d*\/GPU=(\d+)\/(\d+)/);
  return { t: Number(m[1]) * 1000, fps: Number(m[2]), hz: Number(m[3]), stale: num(/Stale=(\d+)/), cpuLevel: lv ? Number(lv[1]) : null, gpuLevel: lv ? Number(lv[2]) : null, gpuPct: num(/GPU%=([\d.]+)/), cpuPct: num(/CPU%=([\d.]+)/), appMs: num(/App=([\d.]+)ms/), twMs: num(/TW=([\d.]+)ms/), temp: num(/Temp=([\d.]+)C/) };
}
for (const dir of process.argv.slice(2)) {
  const meta = JSON.parse(readFileSync(join(dir, "meta.json"), "utf8"));
  const rows = existsSync(join(dir, "vrapi.txt")) ? readFileSync(join(dir, "vrapi.txt"), "utf8").split("\n").map(vrapi).filter(Boolean) : [];
  const from = meta.steps[0]?.at ?? meta.marks.vr ?? 0, to = meta.steps.at(-1)?.end ?? Infinity;
  const inRun = rows.filter((r) => r.t >= from && r.t <= to);
  const col = (k) => inRun.map((r) => r[k]).filter((x) => x != null);
  let meter = null;
  try { meter = JSON.parse(readFileSync(join(dir, "meter.json"), "utf8")); } catch {}
  const out = {
    run: `${meta.run}-${meta.round}-${meta.browser}`, version: meta.version, enteredVr: meta.enteredVr && inRun.length > 0, how: meta.how,
    seconds: inRun.length, hz: q(col("hz"), 0.5), fpsP50: q(col("fps"), 0.5), fpsP5: q(col("fps"), 0.05), stalePerMin: r1((col("stale").reduce((a, b) => a + b, 0) / Math.max(1, inRun.length)) * 60),
    cpuLevel: [Math.min(...col("cpuLevel")), Math.max(...col("cpuLevel"))], gpuLevel: [Math.min(...col("gpuLevel")), Math.max(...col("gpuLevel"))],
    gpuPct: r1(mean(col("gpuPct")) * (Math.max(...col("gpuPct")) <= 1 ? 100 : 1)), cpuPct: r1(mean(col("cpuPct")) * (Math.max(...col("cpuPct")) <= 1 ? 100 : 1)),
    appMsP50: q(col("appMs"), 0.5), appMsP95: q(col("appMs"), 0.95), twMsP50: q(col("twMs"), 0.5), tempStart: col("temp")[0] ?? null, tempEnd: col("temp").at(-1) ?? null,
    meter: meter ? JSON.stringify(meter).slice(0, 600) : null,
    notes: meta.notes,
  };
  if (!out.enteredVr) out.discarded = "VR was not entered for real";
  console.log(JSON.stringify(out));
}
