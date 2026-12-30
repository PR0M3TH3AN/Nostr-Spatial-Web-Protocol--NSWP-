// What a first tunnel press on untouched ground spends its time on, taken apart: the page before it asks, each helper (waiting, unpacking,
// getting ready, the older strokes, the surface), and the page after the answers (scene, plants, lamps, the picture with its shaders).
// The twelve short strokes of forge-real-pace.mjs (PARTS=quick, tunnel 5 m, wood), 8 s of rest before each, then the same twelve again.
//   node --import tsx trials/forge-first-press.mjs     (DIST=<folder>, OUT=<file.json>, WARM=1, STROKES=12, REST=8000, COUNTS=1, AHEAD=1)
// WARM=1: one tunnel stroke elsewhere in the wood first, so that neither the code nor the shaders are new. COUNTS=1: tells no times.
// AHEAD=1: turns on what the build has but keeps off (src/voxel/ahead.ts): helpers with nothing to do write the older strokes into the ground
// under a brush that rests, before the press. Only in the copy this trial serves.
// Sealed: nothing leaves the page.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { crowded } from "../sites/forge/src/crowded.ts";
import { GRAPHICS, SEALED, SHOTS, siteRules } from "./lib.mjs";
const dist = process.env.DIST ?? join(process.cwd(), "sites/forge/dist"), site = "https://forge.bitblocks.network", count = Number(process.env.STROKES ?? 12), rest = Number(process.env.REST ?? 8000), told = !process.env.COUNTS;
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const switched = (text, asks) => {
  if (!process.env.AHEAD) return text;
  const name = asks.exec(text)?.[1], off = name && new RegExp("(?<![\\w$])" + name.replace(/\$/g, "\\$&") + "=\\{open:!1\\}", "g");
  if (!off || text.match(off)?.length !== 1) throw Error("The switch for preparing the ground ahead isn't where this trial looks for it.");
  return text.replace(off, () => name + "={open:!0}");
};
const app = switched(readFileSync(join(dist, "app.js"), "utf8"), /([\w$]+)\.open\|\|[\w$]+-this\.lookedAhead/), opened = app.replace(/groundHere:\s*\(\)\s*=>\s*([\w$]+)\?\./, "theForge:()=>$1,$&");
if (opened === app) throw Error("This build's page has no way in for the trial.");
// At the helper's end: when a question came, how long unpacking it took, and when each answer left.
const clocked = switched(readFileSync(join(dist, "forge-worker.js"), "utf8"), /([\w$]+)\.open&&![\w$]+\.data\.preview&&![\w$]+\.data\.volumeCommit/) + `
;{ const its = self.onmessage, send = self.postMessage.bind(self), now = () => performance.timeOrigin + performance.now(), came = new Map(); self.onmessage = null;
  self.postMessage = (m, t) => { m.__left = now(); m.__came = came.get(m.job); send(m, t); };
  self.addEventListener("message", (e) => { const a = now(), job = e.data.job; if (job !== undefined) came.set(job, [a, now() - a]); its(e); }); }`;
let bad = 0; const rows = [], check = (what, ok, got) => { if (!ok) { console.log("FAIL", what, got ?? ""); bad++; } };
const mid = (v) => v.length ? [...v].sort((a, b) => a - b)[v.length >> 1] : 0, sum = (v) => v.reduce((a, b) => a + b, 0);
setTimeout(() => { console.error("over 14 minutes"); process.exit(2); }, 840000).unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--enable-features=Vulkan", "--mute-audio"] });
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), errors = [], made = JSON.stringify(crowded());
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["data:", "blob:"].includes(u.protocol)) return route.continue();
    if (u.origin !== site) return route.abort();
    if (u.pathname === "/made.json") return route.fulfill({ status: 200, contentType: types[".json"], body: made });
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist) || !existsSync(file)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: types[extname(file)] ?? "application/octet-stream", headers: siteRules(dist)(u.pathname), body: u.pathname === "/app.js" ? opened : u.pathname === "/forge-worker.js" ? clocked : readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.addInitScript(() => {
    const log = window.__log = [], now = () => performance.now(), Real = Worker; let n = 0;
    window.Worker = class extends Real {
      constructor(url, o) { super(url, o); if (!String(url).includes("forge-worker")) return; const w = n++; this.__w = w;
        this.addEventListener("message", (e) => { const m = e.data; log.push({ what: "answer", at: now(), w, job: m.job, key: m.key, field: m.fieldMs, mesh: m.meshMs, came: m.__came && m.__came[0] - performance.timeOrigin, unpack: m.__came?.[1], left: m.__left - performance.timeOrigin, triangles: (m.mesh?.fullCount ?? 0) / 3 }); }); }
      postMessage(m, ...more) { if (this.__w === undefined) return super.postMessage(m, ...more); const at = now(); super.postMessage(m, ...more); log.push({ what: "ask", at, ms: now() - at, w: this.__w, job: m.job, keys: m.keys?.length ?? 0, preview: !!m.preview, ahead: !!m.ahead, whole: !!m.recipe }); }
    };
    const P = WebGL2RenderingContext.prototype, wrap = (k, f) => { const o = P[k]; P[k] = function (...a) { const at = now(), r = o.apply(this, a); f(now() - at, a, at); return r; }; }, gl = window.__gl = { programs: 0, bytes: 0, wait: 0 };
    wrap("linkProgram", () => gl.programs++); wrap("bufferData", (_, a) => { gl.bytes += a[1]?.byteLength ?? 0; }); wrap("getProgramParameter", (ms) => { gl.wait += ms; });
  });
  const until = async (f, ms = 60000) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const got = await Promise.resolve().then(f).catch(() => null); if (got || Date.now() > end) return got; } };
  const settle = () => until(() => ev(() => window.__forge.theForge().ready && window.__nswpTest.state.forge.ready && !window.__forge.adaptive().busy));
  await page.goto(site + "/?recipe=/made.json");
  check("the map opens", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true && window.__forge.theForge().recipe().edits.length > 400), 120000));
  const card = await ev(() => { const f = window.__forge.theForge(), gl = f.renderer.getContext(), x = gl.getExtension("WEBGL_debug_renderer_info"); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); });
  if (/swiftshader|llvmpipe|software/i.test(card)) throw Error("No graphics card: " + card);
  await ev(() => {
    const f = window.__forge.theForge(), log = window.__log, now = () => performance.now(); if (!f.view.active) f.toggleView(true);
    const time = (of, k, more = () => ({})) => { const o = of[k]; if (typeof o !== "function") throw Error("no " + k); of[k] = function (...a) { const extra = more(...a), at = now(); try { return o.apply(this, a); } finally { log.push({ what: k, at, ms: now() - at, ...extra }); } }; };
    let asked = 0;
    // How many of the pieces take the place of hillside: the finished ground's plan has none of that name.
    time(f, "draw", (answers, preview) => ({ preview: !!preview, pieces: answers.length, fresh: answers.filter((a) => !f.tiles?.has(a.key)).length, empty: answers.filter((a) => !a.mesh).length }));
    time(f, "lightLine"); time(f.blockout, "followSoil");
    const plants = f.blockout.planting, before = plants.preview.bind(plants);
    plants.preview = (columns, support, half, ...more) => { asked = 0; const at = now(); before(columns, (x, z) => { asked++; return support(x, z); }, half, ...more); log.push({ what: "plants", at, ms: now() - at, roots: asked, columns: columns.size }); };
    const draw = f.renderer.render.bind(f.renderer), gl = window.__gl;
    f.renderer.render = (...a) => { const at = now(), was = { ...gl }; draw(...a); const ms = now() - at; if (ms > 2 || gl.programs > was.programs || gl.bytes > was.bytes) log.push({ what: "picture", at, ms, programs: gl.programs - was.programs, waited: gl.wait - was.wait, bytes: gl.bytes - was.bytes }); };
    window.__hand = (p, radius) => { f.brush.position.copy(p); f.brush.scale.setScalar(radius); f.brush.visible = true; };
    window.__aim = (at, radius, rest, way, off = f.brush.position.clone().set(at.x + 30, at.y, at.z)) => new Promise((go) => { const from = now(), hold = () => { const t = now() - from; window.__hand(off.clone().lerp(at, Math.min(1, t / way)), radius); if (t < way + rest) return setTimeout(hold, 11); go(); }; hold(); });
  });
  await page.waitForTimeout(1500); await settle();
  const look = async (x, z) => {
    await ev(([x, z]) => { const f = window.__forge.theForge(), y = f.reader(f.recipe()).top(x * 1000, z * 1000) / 1000; f.probeFocus = undefined; f.view.fit(f.camera, false); f.view.zoom(x, y, z, 0.012, [0, 5, 0]); f.brush.position.set(x, y, z); f.brush.scale.setScalar(5); f.brush.visible = true; f.probeFocus = f.detailFocus(f.localEye, undefined); }, [x, z]);
    check("the ground at " + [x, z] + " is as fine as the brush asks", await until(() => ev(() => { const f = window.__forge.theForge(); return f.focus === f.probeFocus && !f.refining && f.ready; }), 30000));
    await page.waitForTimeout(300); await settle();
  };
  const strokes = async (pass, X, Z, n) => {
    const got = await ev(([X, Z, n, rest]) => new Promise((done) => {
      const f = window.__forge.theForge(), V = f.brush.position.constructor, top = f.reader(f.recipe()).top, marks = []; f.setMode("dig"); f.volume = true; f.radiusM = 5; window.__forge.strokes(true); window.__log.length = 0;
      const ways = Array.from({ length: n }, (_, k) => Array.from({ length: 17 }, (_, i) => { const a = X - 21 + (k % 6) * 7 + i / 16 * 6, b = Z + (k < 6 ? -5 : 5); return new V(a, top(a * 1000, b * 1000) / 1000, b); }));
      const next = async (k) => {
        if (k === n) return done(marks);
        await window.__aim(ways[k][0], 5, rest, 120, k ? ways[k - 1][16] : undefined);
        const mark = { pressed: performance.now() }; marks.push(mark);
        const press = () => {
          if (!f.begin(ways[k][0].clone(), "mouse")) { if (performance.now() - mark.pressed > 5000) { mark.refused = true; return next(k + 1); } return setTimeout(press, 16); }
          mark.began = performance.now(); mark.radius = f.stroke?.s.radiusMm;
          const go = () => { const s = performance.now() - mark.began; if (s < 400 && f.stroke) { const to = ways[k][Math.min(16, Math.floor(s / 25))]; window.__hand(to, 5); f.extend(to.clone()); return setTimeout(go, 11); } mark.let = performance.now(); void f.end(); next(k + 1); };
          setTimeout(go, 11);
        };
        press();
      };
      void next(0);
    }), [X, Z, n, rest]);
    check(pass + ": no stroke was refused", got.every((m) => !m.refused));
    check(pass + ": every stroke is 5 m wide", got.every((m) => m.radius === 5000), got.map((m) => m.radius).join(" "));
    const clock = await until(() => ev((n) => { const s = window.__forge.strokes(); return s.ends.length >= n && s.ends.every((e) => e.shown !== undefined) ? { ...s, log: window.__log } : null; }, n), 90000);
    check(pass + ": every stroke is finished", clock); if (!clock) return;
    await settle();
    got.forEach((m, k) => {
      const until = got[k + 1]?.pressed ?? Infinity, b = clock.batches.filter((v) => v.shown !== undefined && v.asked >= m.pressed && v.asked < until).sort((a, b) => a.sent - b.sent)[0];
      if (!b) { rows.push({ pass, stroke: k + 1, none: true }); return console.log(`  ${pass} ${k + 1}: showed nothing in time`); }
      const at = clock.log.filter((l) => l.at >= m.pressed - 1 && l.at <= b.shown + 1), asks = at.filter((l) => l.what === "ask" && l.preview && l.at >= b.sent - 1 && l.at < b.answered), first = Math.min(...asks.map((a) => a.job)), mine = asks.filter((a) => a.job === first);
      const helpers = mine.map((a) => { const of = at.filter((l) => l.what === "answer" && l.job === first && l.w === a.w), last = Math.max(...of.map((l) => l.left)), field = sum(of.map((l) => l.field)), mesh = sum(of.map((l) => l.mesh)), came = of[0]?.came; return { pieces: a.keys, whole: a.whole, wait: came - a.at, unpack: of[0]?.unpack, setup: last - came - (of[0]?.unpack ?? 0) - field - mesh, field, longestField: Math.max(...of.map((l) => l.field)), mesh, left: last, back: Math.max(...of.map((l) => l.at)) - last }; }).filter((h) => h.pieces);
      const busiest = helpers.reduce((a, h) => h.left > a.left ? h : a), one = (what) => at.filter((l) => l.what === what && l.at >= b.answered - 1 && l.at <= b.shown), ms = (what) => sum(one(what).map((l) => l.ms)), drew = one("draw").find((d) => d.preview) ?? {}, pictures = one("picture");
      const ahead = clock.log.filter((l) => l.what === "ask" && l.ahead && l.at >= (got[k - 1]?.let ?? 0) && l.at < m.pressed).length;
      const row = { pass, stroke: k + 1, ahead, press: b.shown - m.pressed, begin: m.began - m.pressed, before: b.sent - m.began, helpers, busiest, answered: b.answered - Math.max(...helpers.map((h) => h.left)), scene: ms("draw"), plants: ms("plants"), rest: b.drawn - b.answered - ms("draw") - ms("plants"), picture: b.shown - b.drawn, drawing: sum(pictures.map((p) => p.ms)), programs: sum(pictures.map((p) => p.programs)), waited: sum(pictures.map((p) => p.waited)), bytes: sum(pictures.map((p) => p.bytes)),
        pieces: drew.pieces, fresh: drew.fresh, empty: drew.empty, roots: sum(one("plants").map((p) => p.roots)), columns: sum(one("plants").map((p) => p.columns)), triangles: Math.round(sum(at.filter((l) => l.what === "answer" && l.job === first).map((l) => l.triangles))), finished: clock.ends[k].shown - clock.ends[k].released };
      rows.push(row);
      const t = (v) => told ? Math.round(v) : "-";
      console.log(`  ${pass} ${k + 1}: press ${t(row.press)} = begin ${t(row.begin)} + before asking ${t(row.before)} + slowest helper (waits ${t(busiest.wait)}, unpacks ${t(busiest.unpack)}, gets ready ${t(busiest.setup)}, older strokes ${t(busiest.field)}, surface ${t(busiest.mesh)}) + back ${t(row.answered)} + scene ${t(row.scene)} + plants ${t(row.plants)} + other ${t(row.rest)} + picture ${t(row.picture)} (drawing ${t(row.drawing)}, waiting for shaders ${t(row.waited)}) || ${row.pieces} pieces, ${row.fresh} in place of hillside, ${row.empty} empty, most for one helper ${Math.max(...helpers.map((h) => h.pieces))}, whole map sent to ${helpers.filter((h) => h.whole).length}, ${row.triangles} triangles, ${row.roots} roots in ${row.columns} columns, ${row.programs} shaders, ${(row.bytes / 1048576).toFixed(1)} MiB to the card, ${row.ahead} made ahead, finished ${t(row.finished)} after letting go`);
    });
  };
  console.log("build", readFileSync(join(dist, "nswp-build.json"), "utf8").trim(), "| card", card.slice(0, 80), "| warm", !!process.env.WARM, "| ahead", !!process.env.AHEAD);
  if (process.env.WARM) { await look(0, -60); await strokes("elsewhere", 0, -60, 2); }
  await look(0, 0); await strokes("first time", 0, 0, count); await page.waitForTimeout(500); await strokes("again", 0, 0, count);
  check("no page errors", !errors.length, errors.join(" ; "));
} catch (e) { check("the trial went through", false, String(e).slice(0, 400)); } finally {
  const out = process.env.OUT ?? join(SHOTS, "forge-first-press.json"); mkdirSync(join(out, ".."), { recursive: true }); writeFileSync(out, JSON.stringify(rows)); await browser.close();
}
console.log(bad ? `${bad} failed` : "all as it should be"); process.exit(bad ? 1 : 0);
