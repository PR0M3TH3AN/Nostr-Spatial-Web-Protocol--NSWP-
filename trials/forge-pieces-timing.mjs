// TIMING ONLY, never to be merged. Strokes on worlds that load in pieces, two or more builds of Forge in turns, sealed.
// BUILDS='{"main":"<absolute folder>","new":"<absolute folder>"}' ROUNDS=2 STROKES=5 node --import tsx trials/forge-pieces-timing.mjs
// Prints the whole wait, the longest frame until the ground shows, and until all has settled: middle and worst, in ms.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
process.env.TARN ??= new URL("./forge-pieces-tarn", import.meta.url).pathname;
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
let DIST = "", MAP = ""; const BUILDS = JSON.parse(process.env.BUILDS), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("latency: over 8 minutes"); process.exit(2); }, 480000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0; const refused = new Set(); let sends = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (url.hostname === "collect.relay.bitblocks.network") sends++; return route.abort(); }
    const on = MAP === "tarn" && url.pathname.startsWith("/bellwater640/") ? join(process.env.TARN, url.pathname.slice(14)) : normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!(on.startsWith(DIST) || on.startsWith(process.env.TARN)) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };

  await ev(() => 0).catch(() => {});
  const LT = `window.__long=[]; new PerformanceObserver((l)=>{for(const e of l.getEntries())window.__long.push([e.startTime,e.duration]);}).observe({entryTypes:["longtask"]});`;
  await ctx.addInitScript(LT);
  const rows = []; const med = (v) => { const s = [...v].sort((a, b) => a - b); return Math.round(s[s.length >> 1]); };
  const STROKES = Number(process.env.STROKES ?? 5);
  for (let round = 0; round < Number(process.env.ROUNDS ?? 2); round++) for (const [map, id] of [["bellwater", "fg-region640"], ["tarn", "fg-region640"], ["whole", "fg-bellwater640"]].filter(([m]) => (process.env.MAPS ?? "bellwater,tarn").split(",").includes(m))) for (const [build, dist] of round % 2 ? Object.entries(BUILDS).reverse() : Object.entries(BUILDS)) {
    DIST = dist; MAP = map; const name = build + " " + map;
    await page.goto(WORLD + "/?t=" + Math.random());
    if (!await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)) { check(name + " ready", false); continue; }
    await page.waitForTimeout(1000);
    await ev((id) => window.__nswpTest.controls.run(id), id);
    if (!await until(() => ev((p) => window.__nswpTest.state.forge.ready && window.__forge.recipe().boundsMm[3] === 320000 && !!window.__forge.adaptive().stream === p, map !== "whole"), 60000)) { check(name + " open", false, JSON.stringify(await ev(() => window.__nswpTest.state.forge)).slice(0, 300)); continue; }
    if (map !== "whole") {
      if (!await until(() => ev(() => window.__nswpTest.state.forge.exploring), 30000)) { check(name + " arrived", false); continue; }
      await page.waitForTimeout(500); await ev(() => window.__nswpTest.controls.run("fg-explore"));
    }
    if (!await until(() => ev(() => window.__nswpTest.state.forge.ready && !window.__nswpTest.state.forge.exploring), 30000)) { check(name + " editing", false); continue; }
    const w = page.locator("#forge-welcome button"); if (await w.count() && await w.first().isVisible()) await w.first().click({ timeout: 5000 }).catch(() => {});
    await page.getByLabel("Forge workspace").locator('[data-tool="Raise"]').click({ timeout: 8000 });
    await until(() => ev(() => window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy), 30000);
    await page.waitForTimeout(2000);
    if (!round && process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${build}-${map}.png` });
    for (let n = 0; n < STROKES; n++) {
      const x = 640 + (n % 2) * 30, y = 400; await page.mouse.move(x, y); await page.waitForTimeout(700);
      await ev(() => { window.__forge.strokes(true); window.__long.length = 0; window.__gaps = []; let last = performance.now(); clearInterval(0); window.__run = {}; const run = window.__run; const tick = () => { if (window.__run !== run) return; const t = performance.now(); window.__gaps.push([last, t - last]); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
      await page.mouse.down(); await page.mouse.move(x + 25, y, { steps: 6 }); await page.mouse.up();
      const got = await until(() => ev(() => { const s = window.__forge.strokes(); return s.ends.length && s.ends.every((e) => e.shown !== undefined) ? s.ends.at(-1) : null; }), 20000);
      if (!got) { check(name + " stroke landed", false, JSON.stringify(await ev(() => window.__nswpTest.state.forge)).slice(0, 400)); continue; }
      await until(() => ev(() => window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy), 20000); await page.waitForTimeout(600); await until(() => ev(() => window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy), 20000);
      const settled = await ev((a) => Math.max(...window.__gaps.filter(([s, d]) => s + d > a).map(([, d]) => d)), got.released);
      const frame = await ev(([a, b]) => { const g = window.__gaps.filter(([s, d]) => s + d > a && s < b + 50).map(([, d]) => d); window.__run = null; return Math.max(...g); }, [got.released, got.shown]);
      rows.push({ build, map, round, n, got, frame, settled, load: Number(readFileSync("/proc/loadavg", "utf8").split(" ")[0]) });
    }
  }
  const stat = (v) => { const s = [...v].sort((a, b) => a - b), m = s.length >> 1; return `${Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2)}, worst ${Math.round(s.at(-1))}`; };
  for (const map of ["bellwater", "tarn", "whole"]) for (const build of Object.keys(BUILDS)) { const m = rows.filter((r) => r.build === build && r.map === map); if (!m.length) continue;
    console.log(`${map} ${build} (${m.length}): whole wait ${stat(m.map((r) => r.got.shown - r.got.released))} | longest frame ${stat(m.map((r) => r.frame))} | longest until settled ${stat(m.map((r) => r.settled))} | after drawn ${stat(m.map((r) => r.got.shown - r.got.drawn))} | patches ${[...new Set(m.map((r) => r.got.patches))]} | workers ${stat(m.map((r) => r.got.meshed - r.got.prepared))}`);
    console.log("      frames " + m.map((r) => Math.round(r.frame)).join(" ") + " | waits " + m.map((r) => Math.round(r.got.shown - r.got.released)).join(" ")); }
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(process.env.OUT ?? join(SHOTS, "forge-strokes.json"), JSON.stringify(rows));
  check("no page errors", !errors.length, errors.join(" ; "));
  process.exitCode = bad ? 1 : 0;
} finally { await browser.close(); }
