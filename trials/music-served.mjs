// Parts a world serves made (protocol/18-performances.md, "Parts a world serves made"): the time to the first whole
// chord in the choir's own voices, a part of every section, with the parts the world serves (made once by
// `nswp music make`) against the same parts made on the visitor's device, on a desk and on an upright phone.
//
// The world: the Grove's own built site, the work brought in by `nswp music add --from` and named under `music`, the
// build's own music step (scripts/music-site.mjs) run on a copy, as trials/music-make.mjs does; then `nswp music make`
// for its parts (or PARTS=<a work folder holding parts.json and parts/ already made, to save its few minutes). The page
// is the kit's own `makeSingerParts` (trials/music-make-entry.ts), under the site's own built rules.
//
// Each visit is a fresh browser profile, so nothing is kept from an earlier one, over a link the trial paces itself (each
// file waits its turn on one shared line, at the rate and delay below; nothing listens on this machine):
//   desk:  1280×800, its own CPU, 50 Mbit/s, 20 ms
//   phone: 390×844 upright, touch, CPU slowed 4× (Chrome's own throttling), 9 Mbit/s, 150 ms
// and, served, a second visit in the same profile: every part from what the browser kept.
// The device's own making, on the phone, is waited for at most DEVICE_WAIT seconds (default 480).
//
//   npm run build && npm run trial -- trials/music-served.mjs <a folder holding the work's four files> [work id]
//   MODES=served npm run trial -- …   only the served visits (the making on the device takes minutes)
//   WAYS=phone MODES=device …         one way, one mode
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
const WORK = process.argv[3] ?? "hymns-doxology-old-hundredth";
if (!FROM || !existsSync(join(FROM, "data.json"))) throw new Error("Name a folder holding the work's four files (work.json, timeline.json, render.json, data.json).");
const PAGE = "https://music.test";
const MODES = (process.env.MODES ?? "served,device").split(",");
const DEVICE_WAIT = Number(process.env.DEVICE_WAIT ?? 480);
const RUN_WAYS = (process.env.WAYS ?? "desk,phone").split(",");
const SECTIONS = (JSON.parse(readFileSync(join(FROM, "render.json"), "utf8")).choir?.parts ?? []).map((p) => ({ id: p.id, singers: p.singers.map((x) => x.id) }));
const DIST = join(NSWP, "sites", "grove", "dist");
const CLI = join(NSWP, "packages", "cli", "dist", "nswp.mjs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".webm": "audio/webm" };
const WAYS = {
  desk: { context: { viewport: { width: 1280, height: 800 } }, cpu: 1, mbit: 50, ms: 20 },
  phone: { context: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 }, cpu: 4, mbit: 9, ms: 150 },
};
if (!existsSync(DIST)) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// The world, as music-make.mjs makes it, and its parts made.
const { serveMusic } = await import(join(NSWP, "scripts", "music-site.mjs"));
const world = mkdtempSync(join(tmpdir(), "music-served-world-"));
const own = JSON.parse(readFileSync(join(NSWP, "sites", "grove", "world.json"), "utf8"));
writeFileSync(join(world, "world.json"), `${JSON.stringify({ ...own, music: [WORK] }, null, 2)}\n`);
execFileSync(process.execPath, [CLI, "music", "add", WORK, "--world", world, "--from", FROM], { encoding: "utf8" });
let made = "";
if (process.env.PARTS) {
  const from = resolve(process.env.PARTS);
  cpSync(join(from, "parts"), join(world, "music", WORK, "parts"), { recursive: true });
  cpSync(join(from, "parts.json"), join(world, "music", WORK, "parts.json"));
  made = `copied from ${from}`;
} else {
  made = execFileSync(process.execPath, [CLI, "music", "make", WORK, "--world", world, "--kit", join(NSWP, "packages", "sdk", "assets", "music")], { encoding: "utf8" });
}
const checked = execFileSync(process.execPath, [CLI, "music", "check", WORK, "--world", world], { encoding: "utf8" });
check("nswp music check: the work and its made parts as pinned", /made parts, each as pinned/.test(checked), checked);
const list = JSON.parse(readFileSync(join(world, "music", WORK, "parts.json"), "utf8"));
results.parts = { count: list.parts.length, mb: +(list.parts.reduce((n, p) => n + p.bytes, 0) / 1e6).toFixed(2), each: +(list.parts[0].bytes / 1e6).toFixed(2), bitrate: list.bitrate, made: made.split("\n").filter((l) => /parts\/:/.test(l)).join(" ").trim() || made.trim().split("\n").pop() };
const site = mkdtempSync(join(tmpdir(), "music-served-site-"));
cpSync(DIST, site, { recursive: true });
serveMusic("grove", { ...own, music: [WORK] }, world, site);
check("the build serves the made parts with the work", existsSync(join(site, "music", WORK, "parts.json")) && list.parts.every((p) => existsSync(join(site, "music", WORK, p.file))), null);
// The Grove's own rules, WebAssembly turned on as a world with "webassembly": true writes them (the device's making needs it).
const rulesFor = siteRules(site);

const page = mkdtempSync(join(tmpdir(), "music-served-page-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "music-make-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(page, "make.js")}`], { stdio: "inherit" });
writeFileSync(join(page, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/make.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
/** One visit: when each section's first part came, and what was fetched. */
async function visit(way, served, ctx = null) {
  const w = WAYS[way];
  const own = !ctx;
  ctx ??= await browser.newContext({ ignoreHTTPSErrors: true, ...w.context });
  const fetched = [];
  const elsewhere = new Set();
  let lineFree = 0;
  await ctx.unroute("**/*").catch(() => {});
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const p = url.pathname;
    const file = p === "/" || p === "/make.js" ? join(page, p === "/" ? "index.html" : p) : join(site, p);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    const body = readFileSync(file);
    // One shared line: a file waits for those before it, then for its own bytes at the line's rate, after the delay.
    const now = Date.now();
    const start = Math.max(now + w.ms, lineFree);
    lineFree = start + (body.length * 8) / (w.mbit * 1000);
    await new Promise((ok) => setTimeout(ok, lineFree - now));
    fetched.push(p);
    const headers = { ...rulesFor(p) };
    for (const k of Object.keys(headers)) if (/^content-security-policy$/i.test(k)) headers[k] = headers[k].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'");
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers, body });
  });
  const tab = await ctx.newPage();
  const cdp = await ctx.newCDPSession(tab);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: w.cpu });
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await tab.goto(`${PAGE}/`);
  await tab.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
  await tab.evaluate(([work, s]) => window.makeTrial.begin(work, { served: s }), [WORK, served]);
  const wait = served ? 120 : DEVICE_WAIT;
  await tab
    .waitForFunction((sections) => {
      const s = window.makeTrial.state();
      return !!s.failed || sections.every((sec) => s.parts.some((p) => sec.includes(p.id)));
    }, SECTIONS.map((x) => x.singers), { timeout: wait * 1000, polling: 250 })
    .catch(() => {});
  // Served: wait for every part too (a few seconds more), so the whole choir's time is said.
  if (served) await tab.waitForFunction(() => window.makeTrial.state().progress?.made === window.makeTrial.state().progress?.total && window.makeTrial.state().progress?.total > 0, null, { timeout: 120000, polling: 250 }).catch(() => {});
  const s = await tab.evaluate(() => window.makeTrial.state());
  const whole = SECTIONS.every((sec) => s.parts.some((p) => sec.singers.includes(p.id)));
  const chord = whole ? Math.max(...SECTIONS.map((sec) => Math.min(...s.parts.filter((p) => sec.singers.includes(p.id)).map((p) => p.at)))) : null;
  const out = { chord, all: s.progress?.made === s.progress?.total ? Math.max(...s.parts.map((p) => p.at)) : null, parts: s.parts.length, total: s.progress?.total ?? null, fromWorld: s.progress?.fromWorld ?? 0, kept: s.progress?.keptBytes ?? 0, order: s.parts.map((p) => p.id).join(" "), engine: fetched.some((p) => p.startsWith("/music/kit/")), partsFetched: fetched.filter((p) => p.endsWith(".webm")).length, failed: s.failed, errors, elsewhere: [...elsewhere] };
  await tab.close();
  if (own && !served) await ctx.close();
  return { out, ctx };
}

try {
  for (const way of RUN_WAYS) {
    if (MODES.includes("served")) {
      const first = await visit(way, true);
      const second = await visit(way, true, first.ctx);
      await first.ctx.close();
      results[`${way} served`] = first.out;
      results[`${way} served, again`] = second.out;
      console.log(`${way}, served: first whole chord at ${first.out.chord} s, every voice at ${first.out.all} s (${first.out.order}); again: ${second.out.chord} s, ${second.out.partsFetched} fetched`);
      check(`${way}: a whole chord in the choir's own voices from the world's made parts`, first.out.chord !== null && first.out.fromWorld === first.out.total, first.out);
      check(`${way}: every voice served, and the music engine never loaded`, first.out.all !== null && !first.out.engine, first.out);
      check(`${way}: one voice of each section came first`, SECTIONS.every((sec) => first.out.order.split(" ").slice(0, SECTIONS.length).some((id) => sec.singers.includes(id))), first.out.order);
      check(`${way}: again, every part from what the browser kept, none fetched`, second.out.partsFetched === 0 && second.out.all !== null, second.out);
      check(`${way}: served, no page errors, nothing from elsewhere`, !first.out.errors.length && !first.out.elsewhere.length && !first.out.failed, first.out);
    }
    if (MODES.includes("device")) {
      const d = await visit(way, false);
      results[`${way} made on the device`] = d.out;
      console.log(`${way}, made on the device: first whole chord at ${d.out.chord ?? `more than ${DEVICE_WAIT}`} s (${d.out.order})`);
      check(`${way}: made on the device, its parts come from the engine (a world without made parts, as today)`, d.out.engine && d.out.partsFetched === 0 && !d.out.failed, d.out);
    }
  }
} finally {
  await browser.close();
  for (const d of [world, site, page]) rmSync(d, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `music-served: ${fail.length} failed: ${fail.join("; ")}` : "music-served: every check passed.");
process.exit(fail.length ? 1 : 0);
