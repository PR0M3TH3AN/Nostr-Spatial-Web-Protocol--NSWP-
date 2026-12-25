// How long the ground takes behind a small brush on open hillside, over a tunnel, beside a graded room and at a river, on a crowded map of our own.
// node --import tsx trials/forge-beside-caves.mjs [--vulkan]     (after building Forge; DIST=<folder> for another build, ROUNDS=3)
//   PLACES=hill,tunnel,room,river · AIM=700 (ms of pointing before each stroke) · ROUNDS=0 for the first touch of each place alone
//   AHEAD=all, rest (ground is made ahead only while nothing is drawn) or none · PICTURES=1: nothing is timed, but the moment between
//   the finished ground and what follows from it is held for two seconds, and there is a picture of it and of the end.
// Sealed: nothing leaves the page. The map comes from this folder's source, so two builds draw on the same one.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { besideRoom, crowdedCave, heap, overTunnel, riverWood } from "../sites/forge/src/crowded.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const root = process.cwd(), dist = process.env.DIST ?? join(root, "sites/forge/dist"), site = "https://forge.bitblocks.network", rounds = Number(process.env.ROUNDS ?? 3), pictures = process.env.PICTURES === "1", ahead = process.env.AHEAD ?? "all";
const map = JSON.stringify(crowdedCave()), build = JSON.parse(readFileSync(join(dist, "nswp-build.json"), "utf8"));
const app = readFileSync(join(dist, "app.js"), "utf8"), opened = app.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("over 9 minutes"); process.exit(2); }, 540000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.argv.includes("--vulkan") ? GRAPHICS : []), "--mute-audio"] });
let bad = 0;
const check = (what, ok, got) => { console.log(ok ? "ok  " : "FAIL", what, got ?? ""); if (!ok) bad++; };
const mid = (v) => v.length ? Math.round([...v].sort((a, b) => a - b)[v.length >> 1]) : null, most = (v) => v.length ? Math.round(Math.max(...v)) : null;
const rows = [], late = (list, what) => most(list.flatMap((r) => r[what])) + " (" + (list.reduce((n, r) => n + r[what].filter((ms) => ms > 25).length, 0) / list.length).toFixed(1) + ")";
try {
  console.log("build", JSON.stringify(build));
  const all = { hill: ["on the open hill", heap], tunnel: ["over the tunnel", overTunnel], room: ["beside the room", besideRoom], river: ["at the river", riverWood] };
  for (const [place, at] of (process.env.PLACES ?? "hill,tunnel,room,river").split(",").map((name) => all[name])) {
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
    const switched = await ev(([ahead, hold]) => {
      window.__pics = []; window.__gaps = (from, to) => { const all = window.__pics, first = Math.max(0, all.findLastIndex((t) => t <= from)); return all.slice(first).filter((t, i) => !i || t < to).map((t, i, some) => i ? t - some[i - 1] : 0).slice(1); }; const ask = XRSession.prototype.requestAnimationFrame;
      XRSession.prototype.requestAnimationFrame = function (cb) { return ask.call(this, (t, x) => { window.__pics.push(performance.now()); cb(t, x); }); };
      const f = window.__forge.theForge(), { jobs } = f, { run, heights, ahead: fill } = jobs; window.__exact = window.__hill = 0;
      jobs.run = async function (...a) { const out = await run.apply(this, a); for (const m of out) { const t = a[6]?.get?.(m.key); if (t ? t.span === 8 && !t.surface : true) window.__exact++; else if (t.surface) window.__hill++; } return out; };
      // A build from before ground was made ahead has nothing to switch.
      if (fill && ahead !== "all") jobs.ahead = function (...a) { return ahead === "none" || f.stroke ? fill.call(this) : fill.apply(this, a); };
      if (hold) jobs.heights = async function (...a) { const out = await heights.apply(this, a); await new Promise((r) => setTimeout(r, hold)); return out; };
      return !!fill || ahead === "all";
    }, [ahead, pictures ? 2000 : 0]);
    if (!switched) console.log("     this build makes no ground ahead: AHEAD=" + ahead + " changes nothing");
    for (let n = 0; n <= rounds * 2; n++) {
      // The very first one here is told by itself: no stroke was drawn at this place yet. AIM=<ms> points there first, as a hand does.
      const tool = n % 2 ? "add" : "smooth", first = n === 0, before = await ev(() => window.__forge.theForge().recipe().edits.length);
      const drew = await ev(([tool, x, z, n, aim]) => new Promise((done) => {
        const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top;
        f.setMode(tool); f.radiusM = 2.5; f.volume = false;
        // The way is worked out before: near a cave a height takes long, and that time isn't the ground's.
        const way = Array.from({ length: 31 }, (_, i) => { const a = x - 4 + i * 8 / 30, b = z - 2 + (n % 3) + Math.sin(i / 6); return new V(a, top(a * 1000, b * 1000) / 1000, b); });
        window.__forge.strokes(true); window.__pics.length = window.__exact = window.__hill = 0;
        const point = (p = way[0]) => { f.brush.position.copy(p); f.brush.visible = true; }, aims = setInterval(() => point(), 11);
        setTimeout(() => {
          clearInterval(aims);
          const t0 = window.__from = performance.now(); if (!f.begin(way[0].clone(), "mouse")) return done(false); window.__points = [performance.now() - t0];
          const tick = () => { const s = performance.now() - t0; if (s < 1500) { point(way[Math.floor(s / 50)]); const n = f.stroke?.s.pointsMm.length, was = performance.now(); f.extend(way[Math.floor(s / 50)].clone()); if (f.stroke?.s.pointsMm.length !== n) window.__points.push(performance.now() - was); return setTimeout(tick, 11); } window.__let = performance.now(); void f.end();
            // It goes on pointing where the line ended, as a hand does: a helper may hear of the new ground then.
            window.__aims = setInterval(() => point(way.at(-1)), 11); done(true); };
          setTimeout(tick, 11);
        }, aim);
      }), [tool, at[0], at[2], n, Number(process.env.AIM ?? 700)]);
      if (!drew) { check(place + ": a stroke begins", false); break; }
      if (pictures) {
        const name = join(SHOTS, "forge-ground-" + place.split(" ").at(-1) + "-" + n + "-"); mkdirSync(SHOTS, { recursive: true });
        const between = await until(() => ev(() => { const end = window.__forge.strokes().ends.at(-1); return end?.shown !== undefined ? "over" : end?.ground !== undefined && "between"; }), 30000);
        check(place + ": the finished ground is seen before the rest, stroke " + n, between === "between", between);
        await page.screenshot({ path: name + "between.png" });
      }
      const got = await until(() => ev(() => { const s = window.__forge.strokes(), end = s.ends.at(-1); return end?.shown !== undefined ? { behind: s.batches.filter((b) => b.shown !== undefined).map((b) => b.shown - b.asked), points: window.__points, ground: (end.ground ?? end.shown) - end.released, after: end.shown - end.released, work: end.workMs, exact: window.__exact, hill: window.__hill, aimed: window.__gaps(0, window.__from), held: window.__gaps(window.__from, window.__let) } : null; }), 60000);
      if (!got) { check(place + ": a stroke is finished", false); break; }
      await page.waitForTimeout(Math.max(0, 800 - await ev(() => performance.now() - window.__forge.strokes().ends.at(-1).shown)));
      // From the picture it lands in, for 0.7 s.
      const landed = await ev(() => { clearInterval(window.__aims); const { shown } = window.__forge.strokes().ends.at(-1); return window.__gaps(shown, shown + 700); });
      rows.push({ place, tool, first, ...got, landed });
      if (pictures) await page.screenshot({ path: join(SHOTS, "forge-ground-" + place.split(" ").at(-1) + "-" + n + "-end.png") });
      else if (n === 1) { mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, "forge-beside-caves-" + place.split(" ").at(-1) + ".png") }); }
      await settle(); await ev(() => window.__nswpTest.controls.run("forge-undo"));
      if (!await until(() => ev((b) => window.__forge.theForge().ready && window.__forge.theForge().recipe().edits.length === b, before), 30000)) { check(place + ": Undo", false); break; }
      await settle(); await page.waitForTimeout(400);
    }
    const here = rows.filter((r) => r.place === place);
    const count = (what) => Math.min(...here.map((r) => r[what])) + " to " + Math.max(...here.map((r) => r[what]));
    // Otherwise the figures would say nothing about the place they stand for.
    check(place + (at === heap ? ": mostly hillside pieces" : ": every stroke needed exact pieces"), here.length === rounds * 2 + 1 && here.every((r) => at === heap ? r.hill > r.exact * 3 : r.exact > 0), "exact " + count("exact") + ", hillside " + count("hill"));
    const line = (what, list) => list.length && console.log("     " + place + " · " + what + ": first seen after " + mid(list.map((r) => r.behind[0] ?? NaN)) + ", behind the hand " + mid(list.flatMap((r) => r.behind)) + " ms, longest " + most(list.flatMap((r) => r.behind)) + " | finished ground seen after " + mid(list.map((r) => r.ground)) + ", longest " + most(list.map((r) => r.ground)) + " | finished after " + mid(list.map((r) => r.after)) + ", longest " + most(list.map((r) => r.after)) + " | the page's work: first point " + most(list.map((r) => r.points[0])) + ", a later one " + mid(list.flatMap((r) => r.points.slice(1))) + ", longest " + most(list.flatMap((r) => r.points.slice(1))) + " | longest picture (and how many over 25 ms a stroke) while pointing " + late(list, "aimed") + ", from the landing on " + late(list, "landed") + ", while held " + most(list.flatMap((r) => r.held)) + " | helpers' work " + mid(list.map((r) => r.work ?? 0)) + " | each stroke behind " + list.map((r) => mid(r.behind)).join());
    line("the very first, Smooth", here.filter((r) => r.first)); line("Smooth", here.filter((r) => !r.first && r.tool === "smooth")); line("Raise", here.filter((r) => r.tool === "add"));
    check(place + ": no page errors", !errors.length, errors.join(" ; ")); await ctx.close();
  }
  mkdirSync(SHOTS, { recursive: true }); writeFileSync(process.env.OUT ?? join(SHOTS, "forge-beside-caves.json"), JSON.stringify({ build, ahead, aim: Number(process.env.AIM ?? 700), rows }));
} finally { await browser.close(); }
process.exitCode = bad ? 1 : 0;
