// How long the ground takes behind a small brush over a tunnel, beside a graded room and at a river, on a crowded map of our own.
// node --import tsx trials/forge-beside-caves.mjs [--vulkan]     (after building Forge; DIST=<folder> for another build, ROUNDS=6)
// Sealed: nothing leaves the page. The map comes from this folder's source, so two builds draw on the same one.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { besideRoom, crowdedCave, overTunnel, riverWood } from "../sites/forge/src/crowded.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", rounds = Number(process.env.ROUNDS ?? 6);
const map = JSON.stringify(crowdedCave()), build = JSON.parse(readFileSync(join(dist, "nswp-build.json"), "utf8"));
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("over 9 minutes"); process.exit(2); }, 540000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : []), "--mute-audio"] });
let bad = 0;
const check = (what, ok, got) => { console.log(ok ? "ok  " : "FAIL", what, got ?? ""); if (!ok) bad++; };
const mid = (v) => v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null, most = (v) => v.length ? Math.round(Math.max(...v)) : null;
const rows = [];
try {
  console.log("build", JSON.stringify(build));
  for (const [place, at] of [["over the tunnel", overTunnel], ["beside the room", besideRoom], ["at the river", riverWood]]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [];
    await ctx.addInitScript(`${readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8")}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const u = new URL(route.request().url());
      if (["data:", "blob:"].includes(u.protocol)) return route.continue();
      if (u.origin !== site) return route.abort();
      if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: map });
      const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
      if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
      return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: u.pathname === "/app.js" ? opened : readFileSync(file) });
    });
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const got = await Promise.resolve().then(f).catch(() => null); if (got || Date.now() > end) return got; } };
    const settle = () => until(() => ev(() => window.__forge.theForge().ready && window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy));
    await page.goto(site + "/?recipe=/made.json");
    check(place + ": the map is there", await until(() => ev((n) => window.__nswpTest?.state?.["forge-ready"] === true && window.__forge.theForge().recipe().edits.length === n, crowdedCave().edits.length), 90000));
    await ev(() => window.__xr.position.set(0, 1.6, 0)); await ev(() => window.__nswpTest.controls.run("vr"));
    check(place + ": in VR", await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000));
    await ev(() => { const f = window.__forge.theForge(); if (!f.view.active) f.toggleView(true); }); await page.waitForTimeout(1500); await settle();
    // Close up, as in the sculpting test's first place.
    await ev(([x, y, z]) => window.__forge.theForge().view.zoom(x, y, z, 0.012, [0, 5, 0]), at); await page.waitForTimeout(3000); await settle();
    await ev(() => {
      window.__pics = []; window.__gaps = (from, to) => window.__pics.filter((t) => t >= from && t < to).map((t, i, all) => i ? t - all[i - 1] : 0); const ask = XRSession.prototype.requestAnimationFrame;
      XRSession.prototype.requestAnimationFrame = function (cb) { return ask.call(this, (t, x) => { window.__pics.push(performance.now()); cb(t, x); }); };
      const jobs = window.__forge.theForge().jobs, run = jobs.run; window.__exact = 0;
      jobs.run = async function (...a) { const out = await run.apply(this, a); for (const m of out) { const t = a[6]?.get?.(m.key); if (t ? t.span === 8 && !t.surface : true) window.__exact++; } return out; };
    });
    for (let n = 0; n <= rounds * 2; n++) {
      // The very first one here is told by itself: no stroke was drawn at this place yet. AIM=<ms> points there first, as a hand does.
      const tool = n % 2 ? "add" : "smooth", first = n === 0, before = await ev(() => window.__forge.theForge().recipe().edits.length);
      const drew = await ev(([tool, x, z, n, aim]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top;
        f.setMode(tool); f.radiusM = 2.5; f.volume = false;
        // The way is worked out before: near a cave a height takes long, and that time isn't the ground's.
        const way = Array.from({ length: 31 }, (_, i) => { const a = x - 4 + i * 8 / 30, b = z - 2 + (n % 3) + Math.sin(i / 6); return new V(a, top(a * 1000, b * 1000) / 1000, b); });
        window.__forge.strokes(true); window.__pics.length = window.__exact = 0;
        const point = (p = way[0]) => { f.brush.position.copy(p); f.brush.visible = true; }, aims = setInterval(() => point(), 11);
        setTimeout(() => {
          clearInterval(aims);
          const t0 = window.__from = performance.now(); if (!f.begin(way[0].clone(), "mouse")) return done(false); window.__points = [performance.now() - t0];
          const tick = () => { const s = performance.now() - t0; if (s < 1500) { point(way[Math.floor(s / 50)]); const n = f.stroke?.s.pointsMm.length, was = performance.now(); f.extend(way[Math.floor(s / 50)].clone()); if (f.stroke?.s.pointsMm.length !== n) window.__points.push(performance.now() - was); return setTimeout(tick, 11); } window.__let = performance.now(); void f.end(); done(true); };
          setTimeout(tick, 11);
        }, aim);
      }), [tool, at[0], at[2], n, Number(process.env.AIM ?? 700)]);
      if (!drew) { check(place + ": a stroke begins", false); break; }
      const got = await until(() => ev(() => { const s = window.__forge.strokes(), end = s.ends.at(-1); return end?.shown !== undefined ? { behind: s.batches.filter((b) => b.shown !== undefined).map((b) => b.shown - b.asked), points: window.__points, ground: (end.ground ?? end.shown) - end.released, after: end.shown - end.released, work: end.workMs, exact: window.__exact, aimed: window.__gaps(0, window.__from), held: window.__gaps(window.__from, window.__let) } : null; }), 60000);
      if (!got) { check(place + ": a stroke is finished", false); break; }
      rows.push({ place, tool, first, ...got });
      if (n === 1) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, "forge-beside-caves-" + place.split(" ").at(-1) + ".png") }); }
      await settle(); await ev(() => window.__nswpTest.controls.run("forge-undo"));
      if (!await until(() => ev((b) => window.__forge.theForge().ready && window.__forge.theForge().recipe().edits.length === b, before), 30000)) { check(place + ": Undo", false); break; }
      await settle(); await page.waitForTimeout(400);
    }
    const here = rows.filter((r) => r.place === place);
    check(place + ": every stroke needed exact pieces", here.length === rounds * 2 + 1 && here.every((r) => r.exact > 0), "at least " + Math.min(...here.map((r) => r.exact)));
    const line = (what, list) => list.length && console.log("     " + place + " · " + what + ": behind the hand " + mid(list.flatMap((r) => r.behind)) + " ms, longest " + most(list.flatMap((r) => r.behind)) + " | finished ground seen after " + mid(list.map((r) => r.ground)) + ", longest " + most(list.map((r) => r.ground)) + " | finished after " + mid(list.map((r) => r.after)) + ", longest " + most(list.map((r) => r.after)) + " | the page's work: first point " + most(list.map((r) => r.points[0])) + ", a later one " + mid(list.flatMap((r) => r.points.slice(1))) + ", longest " + most(list.flatMap((r) => r.points.slice(1))) + " | longest picture while pointing " + most(list.flatMap((r) => r.aimed)) + ", while held " + most(list.flatMap((r) => r.held)) + " | helpers' work " + mid(list.map((r) => r.work ?? 0)) + " | each stroke behind " + list.map((r) => mid(r.behind)).join());
    line("the very first, Smooth", here.filter((r) => r.first)); line("Smooth", here.filter((r) => !r.first && r.tool === "smooth")); line("Raise", here.filter((r) => r.tool === "add"));
    check(place + ": no page errors", !errors.length, errors.join(" ; ")); await ctx.close();
  }
  mkdirSync(SHOTS, { recursive: true }); writeFileSync(process.env.OUT ?? join(SHOTS, "forge-beside-caves.json"), JSON.stringify({ build, rows }));
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
