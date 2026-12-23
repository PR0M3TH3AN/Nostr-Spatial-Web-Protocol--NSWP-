// Hand to ground on Lantern Tarn's table in a made-up headset, by stage. Sealed. OUT=<file.json> ROUNDS=3
// node --import tsx trials/forge-strokes.mjs      (after building Forge; DIST=<folder> for another build)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("latency: over 4 minutes"); process.exit(2); }, 240000).unref();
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
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };

  await page.goto(WORLD + "/");
  check("Forge is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000));
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  await ev(() => window.__nswpTest.controls.run("vr"));
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000));
  await page.waitForTimeout(1500);
  await ev(() => window.__nswpTest.controls.run("fg-test-sculpt"));
  check("Lantern Tarn on the table", await until(() => ev(() => !!window.__forge.performance() && window.__forge.recipe().boundsMm[3] === 320000 && window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => i.id === "fg-sculpt-done"))), 60000));
  const settle = () => until(() => ev(() => window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy), 30000);
  await settle(); await page.waitForTimeout(2500);
  const setup = await ev(() => ({ radiusM: window.__nswpTest.state.forge.radiusM, mode: window.__nswpTest.state.forge.mode, edits: window.__forge.recipe().edits.length, cores: navigator.hardwareConcurrency, detail: window.__forge.terrainDetail(), load: null }));
  // The hand crosses the table at 15 cm a second, back and forth, moved in the page once a frame.
  const stroke = (ms) => ev((ms) => new Promise((done) => {
    const r = window.__xr.controllers.right, aim = (s) => { const u = (s * .15) % .6, x = u < .3 ? u : .6 - u; r.position.set(-.1 + x, 1.35, -.35 - s * .02); r.quaternion.set(-.42, 0, 0, .907); };
    aim(0);
    setTimeout(() => {
      window.__forge.strokes(true); r.updateButtonValue("trigger", 1);
      const t0 = performance.now(), frames = []; let last = t0;
      const tick = (t) => {
        const now = performance.now(); frames.push(now - last); last = now;
        if (now - t0 < ms) { aim((now - t0) / 1000); return setTimeout(tick, 11); }
        r.updateButtonValue("trigger", 0); done({ held: now - t0 });
      };
      setTimeout(tick, 11);
    }, 400);
  }), ms);
  const rows = [], rounds = Number(process.env.ROUNDS ?? 3);
  for (let n = 0; n < rounds; n++) for (const [name, ms] of [["dab", 120], ["2 s", 2000], ["6 s", 6000]]) {
    const before = await ev(() => window.__forge.recipe().edits.length), { held } = await stroke(ms);
    const got = await until(() => ev(() => { const s = window.__forge.strokes(); return s.ends.length && s.ends.every((e) => e.shown !== undefined) ? s : null; }), 45000);
    if (!got) { check(name + " landed", false, JSON.stringify(await ev(() => ({ s: window.__forge.strokes(), f: window.__nswpTest.state.forge }))).slice(0, 600)); continue; }
    await settle(); await page.waitForTimeout(400);
    const points = await ev(() => window.__forge.recipe().edits.at(-1).pointsMm.length), perf = await ev(() => window.__forge.performance());
    rows.push({ name, round: n, held, points, fps: perf?.fps, ...got });
    await ev(() => window.__nswpTest.controls.run("forge-undo"));
    check(name + " undone", await until(() => ev((b) => window.__nswpTest.state.forge.ready && window.__forge.recipe().edits.length === b, before), 30000));
    await settle(); await page.waitForTimeout(400);
  }
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  const mid = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? Math.round(s[s.length >> 1]) : null; }, hi = (v) => v.length ? Math.round(Math.max(...v)) : null;
  console.log("     setup", JSON.stringify(setup));
  for (const name of ["dab", "2 s", "6 s"]) {
    const mine = rows.filter((r) => r.name === name); if (!mine.length) continue;
    const behind = mine.map((r) => r.batches.map((b) => b.shown - b.asked)), e = mine.map((r) => r.ends.at(-1)), all = mine.flatMap((r) => r.batches);
    const third = (k) => mid(mine.flatMap((r) => { const b = r.batches, n = Math.floor(b.length / 3); return (k ? b.slice(-n) : b.slice(0, n)).map((x) => x.shown - x.asked); }));
    console.log(`     ${name}: points ${mine.map((r) => r.points)} | first ground ${mid(mine.flatMap((r) => r.batches[0] ? [r.batches[0].shown - r.ends.at(-1).began] : []))} ms | behind hand median ${mid(behind.flat())}, longest ${hi(behind.flat())} (first third ${third(0)}, last third ${third(1)}) over ${all.length} batches`);
    console.log(`        a batch: waits to send ${mid(all.map((b) => b.sent - b.asked))}, workers ${mid(all.map((b) => b.answered - b.sent))} (their work ${mid(all.map((b) => b.workMs))}, slowest patch ${mid(all.map((b) => b.slowestMs))}), into scene ${mid(all.map((b) => b.drawn - b.answered))}, frame ${mid(all.map((b) => b.shown - b.drawn))}; patches ${mid(all.map((b) => b.patches))}, points ${mid(all.map((b) => b.points))}`);
    console.log(`        after release ${e.map((x) => Math.round(x.shown - x.released))}: queue ${mid(e.map((x) => x.started - x.released))}, prepare ${mid(e.map((x) => x.prepared - x.started))}, workers ${mid(e.map((x) => x.meshed - x.prepared))} (work ${mid(e.map((x) => x.workMs))}, slowest patch ${mid(e.map((x) => x.slowestMs))}, patches ${mid(e.map((x) => x.patches))}), into scene ${mid(e.map((x) => x.drawn - x.meshed))}, rest and frame ${mid(e.map((x) => x.shown - x.drawn))} | from the start ${e.map((x) => Math.round(x.shown - x.began))}`);
  }
  mkdirSync(SHOTS, { recursive: true });
  writeFileSync(process.env.OUT ?? join(SHOTS, "forge-strokes.json"), JSON.stringify({ setup, rows }));
  check("no page errors", !errors.length, errors.join(" ; "));
  process.exitCode = bad ? 1 : 0;
} finally { await browser.close(); }
