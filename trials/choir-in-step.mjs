// A choir kept to its room's timeline (music-in-step.ts, `InStep`; `PartPlayer.moveTo`; `Choir.start(…, { keep })`):
// each served part of a work played a window at a time as the kit's Choir plays it, and moved on the clock mid-work as
// a choir that has slipped from its room is moved back. Three moves: 0.3 s earlier (a page that fell behind, as a
// stall under load leaves it), 0.08 s later, and 0.1 s later just after a window's edge (where the window that now
// starts after the move's moment is begun from its pre-roll). Rendered offline in Chrome at 48 kHz and 44.1 kHz,
// against the part decoded whole and played by one source for each stretch between the moves, each on its own clock.
// Checks:
//   A. every move took effect, at its moment;
//   B. no gap: away from each move's moment (its dip, 4 ms either side), never a run of silence over a millisecond
//      where the part played whole has sound;
//   C. at 48 kHz, away from each move's moment, every part sample for sample as the whole on its moved clock: at most 4
//      samples off by one 16-bit step (a decoder's rounding), at one shift for every part;
//   D. at 44.1 kHz (where the part decoded whole is off from the windows by a fraction of a sample, which no whole shift
//      meets: choir-window-joins.mjs), away from each move's moment, no difference louder than the same part's played a
//      window at a time with no move at all (0.5 dB over at most), or than -60 dBFS.
//
// Sealed: no name resolves; nothing but the work's parts.json and parts is answered.
//
//   npm run trial -- trials/choir-in-step.mjs
//   WORK=christmas-what-child-is-this SECONDS=40 npm run trial -- trials/choir-in-step.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const ROOT = join(NSWP, "sites", "cathedral");
const WORK = process.env.WORK ?? "hymns-doxology-old-hundredth";
const SECONDS = Number(process.env.SECONDS ?? 32);
const RATES = [48000, 44100];
const MOVES = [
  { at: 7.3, by: -0.3 },
  { at: 14.6, by: 0.08 },
  { at: 20, by: 0.1, edge: true },
];

const results = {};
const fail = [];
const check = (name, ok, detail) => {
  results[name] = ok ? "ok" : { failed: detail ?? true };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("choir-in-step: over six minutes, stopped");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "in-step-"));
let seen = null;
let version = "";
const errors = [];
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "choir-in-step-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
  try {
    version = browser.version();
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== SITE) return route.abort();
      if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>in step</title><script type="module" src="/entry.js"></script>' });
      if (url.pathname === "/entry.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: readFileSync(join(work, "entry.js")) });
      const on = normalize(join(ROOT, url.pathname));
      if (!url.pathname.startsWith("/music/") || !on.startsWith(join(ROOT, "music")) || !existsSync(on)) return fulfill(route, { status: 404, body: "" });
      return fulfill(route, { status: 200, contentType: on.endsWith(".json") ? "application/json" : "audio/webm", body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    page.on("pageerror", (x) => errors.push(String(x)));
    await page.goto(`${SITE}/blank`);
    await page.waitForFunction(() => typeof window.inStep === "function", null, { timeout: 30000 });
    seen = await page.evaluate((o) => window.inStep(o), { work: WORK, rates: RATES, seconds: SECONDS, moves: MOVES });
  } finally {
    await browser.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const every = Object.entries(seen ?? {}).flatMap(([rate, parts]) => Object.entries(parts).map(([part, p]) => ({ rate: Number(rate), part, ...p })));
const unmoved = every.filter((p) => p.moves.length !== MOVES.length);
check("A: every move took effect, at its moment", every.length > 0 && !unmoved.length, unmoved.map((p) => `${p.rate} ${p.part}: ${JSON.stringify(p.moves)}`));
const gaps = every.filter((p) => p.gaps);
check("B: no gap away from each move's moment", every.length > 0 && !gaps.length, gaps.map((p) => `${p.rate} ${p.part}: ${p.gaps}`));
const at48 = every.filter((p) => p.rate === 48000);
const shifts = [...new Set(at48.map((p) => p.shift))];
const off48 = at48.filter((p) => p.over16bit > 4);
check("C: at 48 kHz, away from each move's moment, every part sample for sample as the whole on its moved clock, at one shift", at48.length > 0 && !off48.length && shifts.length === 1, { shifts, off: off48.map((p) => `${p.part}: ${p.awayDb} dB at ${p.worstAt} s, ${p.over16bit} samples over a 16-bit step`) });
const at44 = every.filter((p) => p.rate === 44100);
const off44 = at44.filter((p) => p.awayDb > Math.max(-60, p.unmovedDb + 0.5));
check("D: at 44.1 kHz, away from each move's moment, no difference louder than the part's with no move", at44.length > 0 && !off44.length, off44.map((p) => `${p.part}: ${p.awayDb} dB moved, ${p.unmovedDb} dB with no move`));
check("no page errors", errors.length === 0, errors);
const summary = { chrome: version, work: WORK, seconds: SECONDS, moves: MOVES };
for (const rate of RATES) {
  const rows = every.filter((p) => p.rate === rate);
  summary[rate] = {
    parts: rows.length,
    "moments (s, the first part's)": rows[0]?.moves.map((m) => m.cut),
    "shifts (samples)": [...new Set(rows.map((p) => p.shift))],
    "worst part, away from the moves (dBFS)": Math.max(...rows.map((p) => p.awayDb)),
    "worst part, before the first move / after it (dBFS)": [Math.max(...rows.map((p) => p.beforeDb)), Math.max(...rows.map((p) => p.afterDb))],
    "worst part with no move at all (dBFS)": Math.max(...rows.map((p) => p.unmovedDb)),
    "worst part, over each move's dip (dBFS, a fade: said)": Math.max(...rows.map((p) => p.atMovesDb)),
    gaps: rows.reduce((n, p) => n + p.gaps, 0),
  };
}
results.summary = summary;
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`choir-in-step: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`choir-in-step: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
