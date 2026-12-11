// A choir's figures are seen with what is heard (docs/backlog/music-in-sync.md, fix 3; the owner, 2026-12-09: "there is
// a delay and sync issues with audio from the players in the cathedral"). Each singer's face changes where its note or
// syllable begins or ends; this reads, at each change, where the music is as it leaves the speakers (the browser's own
// `getOutputTimestamp`), and gives how far the change is from the edge it is for: below 0, the face moved before the
// sound was heard.
//
//   A. The faces change (a few hundred times over the watch).
//   B. Each change is within 40 ms of the sound it goes with, as heard (median and nine in ten), not ahead of it by
//      the way out to the speakers.
//   C. Over Bluetooth, made up: the sound held 250 ms more on its way out (a delay before the speakers) and the
//      browser's outputLatency saying so. The same, within 40 ms. (The owner listens over Bluetooth, 2026-12-10.)
//   Printed, not judged: the same 250 ms with the browser saying only 50 ms of it, as some under-report. The faces
//   can only go by what the browser says, so they come early by what it leaves out (about 200 ms).
//   D. That under-told Bluetooth with the visitor's "Sound comes late? Nudge" at +200 ms, the 200 ms the browser left
//      out: the same as B, within 40 ms.
//
// A real AudioContext in a desk's Chrome (headless): its own way out to the speakers is what the browser says
// (`outputLatency`, `baseLatency`); a headset's or Bluetooth's is more, and the kit takes whatever the browser says.
// Sealed: nothing but the page's own site is answered.
//
//   npm run trial -- trials/choir-heard.mjs <a work's folder holding performance.json>
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const FROM = process.argv[2];
if (!FROM || !existsSync(join(FROM, "performance.json"))) throw new Error("Name a work's folder holding its performance.json (as nswp music add writes it).");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
/** How long the choir is watched, in seconds. */
const SECONDS = Number(process.env.SECONDS ?? 20);
/** How far from the sound a face may change, as heard, in ms. */
const WITHIN = 40;

const results = {};
let failed = 0;
const check = (what, ok, detail) => {
  results[what] = ok ? "ok" : { failed: detail };
  if (!ok) failed++;
};
const q = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1) : NaN;
};

const work = mkdtempSync(join(tmpdir(), "choir-heard-"));
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "choir-heard-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--autoplay-policy=no-user-gesture-required"] });
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== SITE) return route.abort();
      if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>heard</title><script type="module" src="/entry.js"></script>' });
      if (url.pathname === "/entry.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: readFileSync(join(work, "entry.js")) });
      return fulfill(route, { status: 404, body: "" });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${SITE}/blank`);
    await page.waitForFunction(() => document.title === "ready");
    // The way out as it is here; then Bluetooth made up, 250 ms more, the browser saying so (C); then the same with the
    // browser saying only 50 ms of it (D: some browsers under-report, and the figures can only go by what it says).
    // Then that with the visitor's nudge making up what it left out (D).
    for (const [name, delayMs, saysMs, nudgeMs] of [["here", 0, 0, 0], ["Bluetooth, told", 250, 250, 0], ["Bluetooth, under-told", 250, 50, 0], ["Bluetooth, under-told, nudged +200 ms", 250, 50, 200]]) {
    const seen = await page.evaluate((o) => window.go(o), { performance, seconds: name === "here" ? SECONDS : Math.min(SECONDS, 12), delayMs, saysMs, nudgeMs });
    // Only changes once the work has begun: each singer's first face, set in the lead-in before it (where it is less
    // than 0), goes with no sound.
    seen.changes = seen.changes.filter((c) => c.scheduled >= 0);
    // Each change against the nearest edge of its own singer's, as heard: + after the sound, − before it.
    const gaps = seen.changes.map((c) => {
      let best = Infinity;
      for (const e of seen.edges[c.singer]) if (Math.abs(c.heard - e) < Math.abs(best)) best = c.heard - e;
      return best * 1000;
    });
    const scheduledGaps = seen.changes.map((c) => {
      let best = Infinity;
      for (const e of seen.edges[c.singer]) if (Math.abs(c.scheduled - e) < Math.abs(best)) best = c.scheduled - e;
      return best * 1000;
    });
    const key = (k) => (name === "here" ? k : `${name}: ${k}`);
    results[key("the way out, as the browser says (ms)")] = { base: seen.latency.base === null ? null : +(seen.latency.base * 1000).toFixed(1), output: seen.latency.output === null ? null : +(seen.latency.output * 1000).toFixed(1), byOutputTimestamp: q(seen.latency.outputTimestampMs, 0.5) };
    results[key("each face change less its sound, as heard (ms)")] = { n: gaps.length, tenth: q(gaps, 0.1), median: q(gaps, 0.5), nineTenths: q(gaps, 0.9) };
    results[key("each face change less its sound, as scheduled (ms)")] = { n: scheduledGaps.length, median: q(scheduledGaps, 0.5) };
    const mid = q(gaps, 0.5);
    const held = Math.abs(mid) <= WITHIN && Math.abs(q(gaps, 0.1)) <= WITHIN && Math.abs(q(gaps, 0.9)) <= WITHIN;
    if (name === "here") {
      check("A. the faces change with the singing", gaps.length > 50 && errors.length === 0, { n: gaps.length, errors });
      check(`B. each face changes with its sound as heard: median within ${WITHIN} ms, and nine in ten within ${WITHIN} ms either side`, held, results[key("each face change less its sound, as heard (ms)")]);
    } else if (nudgeMs) check(`D. over Bluetooth that says ${saysMs} of its ${delayMs} ms, with the visitor's nudge of +${nudgeMs} ms, the same: median within ${WITHIN} ms, nine in ten within ${WITHIN} ms`, held, results[key("each face change less its sound, as heard (ms)")]);
    else if (saysMs === delayMs) check(`C. over Bluetooth (${delayMs} ms more, the browser saying so), the same: median within ${WITHIN} ms, nine in ten within ${WITHIN} ms`, held, results[key("each face change less its sound, as heard (ms)")]);
    // Not judged: what is left over where the browser under-reports, printed (the faces come early by what it leaves out).
    }
  } finally {
    await browser.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
console.log(failed ? `choir-heard: ${failed} failed: ${Object.keys(results).filter((k) => results[k]?.failed).join("; ")}` : "choir-heard: each face changes with the sound it goes with, as heard.");
process.exit(failed ? 1 : 0);
