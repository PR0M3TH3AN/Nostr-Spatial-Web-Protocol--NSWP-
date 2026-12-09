// A choir's parts played a window at a time, as the kit's Choir plays them (music-windows.ts: each served part held as it
// came, each five-second cluster decoded on its own with the second before it as pre-roll, placed on the audio clock to
// meet the next at one sample), against each part decoded whole and played by one source, as the kit played it before.
// Every served part of every work the Cathedral serves, through every join, rendered offline in Chrome, Firefox and
// WebKit at 48 kHz and at 44.1 kHz (a context at another rate than the parts', where each window's source resamples,
// started a moment early and muted until its first sample), from the start and joined mid-work as the jukebox joins a
// visitor. Checks:
//   A. no gap: never a run of silence over a millisecond where the part played whole has sound;
//   (WebKit's offline renderer now and then drops a render quantum, 128 samples, however a part is played: a part with a
//   gap or a difference is rendered again, twice at most, and each redo is said; every check is of the last render.)
//   B. at 48 kHz, every part sample for sample as played whole, in every browser: no sample off by more than one 16-bit
//      step (WebKit's decoder gives 16-bit samples), and at most 4 samples in a part off by more than -120 dBFS (a
//      decoder's rounding, a sample here and there: one in the Rose's B1, in every browser), each at one shift for every part and every window of it (so no voice drifts from another,
//      nor across a join): 0 in Firefox and WebKit; in Chrome, which trims a file's codec delay 24 samples long at its
//      start only (NSWP-18), the windows 24 later than the whole. Joined mid-work, the first 10 ms of sound are
//      measured apart (said, not checked): a source started from nothing settles its own way, as it did before;
//   C. at 44.1 kHz, within 10 ms of every join, no difference from the part played whole louder than anywhere else in
//      it, or than -60 dBFS (in Chrome the whole is 22.05 samples early there, which no whole shift meets);
//   D. each part's loudness measured a window at a time, as the Choir measures a player's, within 0.05 LU of the whole's.
//
// Sealed: no name resolves; nothing but the works' parts.json and parts is answered. Firefox and WebKit come from another
// copy of Playwright on this machine whose builds of them are here (PW_OTHER: the folder of that playwright-core).
//
//   PW_OTHER=<…/node_modules/playwright-core> npm run trial -- trials/choir-window-joins.mjs
//   ONLY=chrome WORKS=hymns-doxology-old-hundredth SECONDS=60 npm run trial -- trials/choir-window-joins.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, normalize } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const other = process.env.PW_OTHER ? await import(`${process.env.PW_OTHER}/index.mjs`) : null;

const SITE = "https://192.168.77.9";
const ROOT = join(NSWP, "sites", "cathedral");
const WORKS = process.env.WORKS ? process.env.WORKS.split(",") : readdirSync(join(ROOT, "music")).filter((w) => existsSync(join(ROOT, "music", w, "parts.json")));
const SECONDS = process.env.SECONDS ? Number(process.env.SECONDS) : undefined;
// Where the jukebox joins a visitor mid-work: inside a window, not on a join.
const FROM = 42.37;
const RATES = [48000, 44100];

const results = {};
const fail = [];
const check = (name, ok, detail) => {
  results[name] = ok ? "ok" : { failed: detail ?? true };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("choir-window-joins: over nine minutes, stopped");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const ENGINES = [
  { name: "chrome", type: pw.chromium, opts: { channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] } },
  ...(other
    ? [
        { name: "firefox", type: other.firefox, opts: { headless: true } },
        { name: "webkit", type: other.webkit, opts: { headless: true } },
      ]
    : []),
].filter((e) => !process.env.ONLY || process.env.ONLY.split(",").includes(e.name));
if (!other) console.warn("choir-window-joins: no PW_OTHER, so Chrome only");

const work = mkdtempSync(join(tmpdir(), "window-joins-"));
const asked = new Set();
const seen = {};
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "choir-window-joins-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  for (const e of ENGINES) {
    const browser = await e.type.launch(e.opts);
    try {
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        asked.add(url.origin === SITE ? url.pathname.replace(/\/parts\/[^/]+$/, "/parts/*") : url.origin);
        if (url.origin !== SITE) return route.abort();
        if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>window joins</title><script type="module" src="/entry.js"></script>' });
        if (url.pathname === "/entry.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: readFileSync(join(work, "entry.js")) });
        const on = normalize(join(ROOT, url.pathname));
        if (!url.pathname.startsWith("/music/") || !on.startsWith(join(ROOT, "music")) || !existsSync(on)) return fulfill(route, { status: 404, body: "" });
        return fulfill(route, { status: 200, contentType: on.endsWith(".json") ? "application/json" : "audio/webm", body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (x) => errors.push(String(x)));
      await page.goto(`${SITE}/blank`);
      await page.waitForFunction(() => typeof window.joins === "function", null, { timeout: 30000 });
      const by = (seen[e.name] = { version: browser.version(), "encodes Opus on the device": await page.evaluate(() => window.opusHere()) });
      for (const w of WORKS) {
        const t0 = Date.now();
        by[w] = await page.evaluate((o) => window.joins(o), { work: w, rates: RATES, from: FROM, ...(SECONDS ? { seconds: SECONDS } : {}) });
        console.error(`choir-window-joins: ${e.name} ${w} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      }
      by.errors = errors;
    } finally {
      await browser.close();
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

// Each part, each rate, each browser.
const every = [];
for (const [browser, by] of Object.entries(seen))
  for (const w of WORKS)
    for (const [rate, r] of Object.entries(by[w] ?? {}))
      for (const [part, p] of Object.entries(r.parts)) every.push({ browser, work: w, rate: Number(rate), part, ...p });
const gaps = every.filter((p) => p.gaps || p["joined mid-work"].gaps);
check("A: no gap in any part, from the start or joined mid-work", every.length > 0 && !gaps.length, gaps.slice(0, 5));
const ROUNDED = 4;
const exact = (c) => c.over16bit === 0 && c.over120 <= ROUNDED;
const off48 = every.filter((p) => p.rate === 48000 && (!exact(p) || !exact(p["joined mid-work"])));
const shifts = {};
for (const p of every.filter((x) => x.rate === 48000)) (shifts[p.browser] ??= new Set()).add(p.shift).add(p["joined mid-work"].shift);
const oneShift = Object.values(shifts).every((s) => s.size === 1);
check("B: at 48 kHz every part sample for sample as played whole (none off by a 16-bit step, at most 4 by -120 dBFS), in every browser, at one shift for every part", every.length > 0 && !off48.length && oneShift, { shifts: Object.fromEntries(Object.entries(shifts).map(([k, v]) => [k, [...v]])), off: off48.map((p) => `${p.browser} ${p.work} ${p.part}: ${p.anywhereDb} dB at ${p.worstAt} s, ${p.over120} samples over -120 dBFS (${p.over16bit} over a 16-bit step); joined mid-work ${p["joined mid-work"].anywhereDb} dB at ${p["joined mid-work"].worstAt} s, ${p["joined mid-work"].over120} (${p["joined mid-work"].over16bit}), gaps at ${p["joined mid-work"].gapsAt}`).slice(0, 8) });
const louder = (x) => x.atJoinsDb > Math.max(-60, x.awayDb);
const loud44 = every.filter((p) => p.rate === 44100 && (louder(p) || louder(p["joined mid-work"])));
check("C: at 44.1 kHz no difference at a join louder than anywhere else in the part, or than -60 dBFS", every.length > 0 && !loud44.length, loud44.map((p) => `${p.browser} ${p.work} ${p.part}: ${p.atJoinsDb} dB at joins, ${p.awayDb} dB elsewhere; joined mid-work ${p["joined mid-work"].atJoinsDb} / ${p["joined mid-work"].awayDb}`).slice(0, 8));
const louds = every.filter((p) => p.rate === 48000);
const offLoud = louds.filter((p) => !(Math.abs(p["LUFS, whole"] - p["LUFS, a window at a time"]) <= 0.05));
check("D: each part's loudness a window at a time within 0.05 LU of the whole's", louds.length > 0 && !offLoud.length, offLoud.map((p) => `${p.browser} ${p.work} ${p.part}: ${p["LUFS, whole"]} / ${p["LUFS, a window at a time"]}`).slice(0, 8));
const failedDecodes = Object.entries(seen).flatMap(([b, by]) => WORKS.flatMap((w) => Object.values(by[w] ?? {}).flatMap((r) => (r["windows whose decode failed"] ?? []).map((x) => `${b} ${x}`))));
results["windows whose decode failed (asked again)"] = failedDecodes;
const shortDecodes = Object.entries(seen).flatMap(([b, by]) => WORKS.flatMap((w) => Object.values(by[w] ?? {}).flatMap((r) => (r["windows decoded short"] ?? []).map((x) => `${b} ${x}`))));
results["windows decoded short"] = shortDecodes;
// Parts rendered again: WebKit's offline renderer now and then drops a render quantum (128 samples of silence, the source
// 128 samples late after it), whichever way a part is played; every check is of the last render, and each redo is said.
results["parts rendered again, and why"] = every.filter((p) => p["rendered again"]).map((p) => `${p.browser} ${p.work} ${p.part} at ${p.rate}: ${p["rendered again"].join(" | ")}`);
check("no page errors", Object.values(seen).every((b) => !b.errors?.length), Object.fromEntries(Object.entries(seen).map(([k, b]) => [k, b.errors])));

// What each browser and rate came to: the worst part, and every voice together.
const summary = {};
for (const [browser, by] of Object.entries(seen)) {
  summary[browser] = { version: by.version, "encodes Opus on the device": by["encodes Opus on the device"] };
  for (const rate of RATES) {
    const rows = every.filter((p) => p.browser === browser && p.rate === rate);
    const worst = (k) => Math.max(...rows.map((p) => (k === "mid" ? p["joined mid-work"].anywhereDb : p[k])));
    summary[browser][rate] = {
      parts: rows.length,
      joins: WORKS.reduce((n, w) => n + (by[w]?.[rate]?.joins ?? 0) * Object.keys(by[w]?.[rate]?.parts ?? {}).length, 0),
      "shifts (samples)": [...new Set(rows.map((p) => p.shift))],
      "worst part, anywhere (dBFS)": worst("anywhereDb"),
      "worst part, within 10 ms of a join (dBFS)": worst("atJoinsDb"),
      "worst part, away from the joins (dBFS)": worst("awayDb"),
      "worst part joined mid-work (dBFS)": worst("mid"),
      "worst part joined mid-work, its first 10 ms (dBFS)": Math.max(...rows.map((p) => p["joined mid-work"]["its first 10 ms (dBFS)"] ?? Number.NEGATIVE_INFINITY)),
      gaps: rows.reduce((n, p) => n + p.gaps + p["joined mid-work"].gaps, 0),
      "every voice together, worst work (dBFS)": Math.max(...WORKS.map((w) => by[w]?.[rate]?.["every voice together"]?.anywhereDb ?? Number.NEGATIVE_INFINITY)),
    };
  }
}
results.summary = summary;
results["asked for"] = [...asked];
console.log(JSON.stringify(results, null, 1));
if (process.env.ALL) console.log(JSON.stringify(seen, null, 1));
if (fail.length) {
  console.error(`choir-window-joins: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`choir-window-joins: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
