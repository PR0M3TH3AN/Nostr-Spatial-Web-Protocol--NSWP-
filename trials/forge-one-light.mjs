// The same light in every world: pictures of our levels with a part of the engine's light and without it, from the same spot in the
// same page, at noon, dusk and night, and what each costs the graphics chip. No server, no login, nothing saved, nothing leaves this
// machine. After a build with --tree-gen --quest-tour, run with tsx, through the machine's lock:
//   node --import tsx trials/forge-one-light.mjs pictures <dist> <out> [level …]    probes and sun shadows off, then on
//   node --import tsx trials/forge-one-light.mjs garage <dist> <out>                "Garage at night" (forge-garage-scene.mjs)
// HEADSET=1: the page takes itself for a Quest's own browser (flat). HOURS=720,1050,0. TIME=1 also times A,B,B,A. PART=probes|shadows|both.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { garage, garageAtNight } from "./forge-garage-scene.mjs";

const [what = "pictures", site = join(ROOT, "sites/forge/dist"), out = join(ROOT, ".shots/one-light"), ...only] = process.argv.slice(2);
const HOURS = (process.env.HOURS ?? "720,1050,0").split(",").map(Number), PART = process.env.PART ?? "both", worn = !!process.env.HEADSET;
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.0 Chrome/146.0.0.0 VR Safari/537.36";
/** Which way to turn at `from` to look at `to`, both x and z. */
const toward = (from, to) => Math.atan2(from[0] - to[0], from[1] - to[1]) * 180 / Math.PI;
const from = (at, to, pitch = 0) => [...at, toward(at, to), pitch];
/** Level: page, and where to stand: x, z, turn, tilt. Without a place: as one arrives. */
const levels = {
  garage: { path: "/?example=pump-dusk", recipe: () => garageAtNight(), views: { inside: from([-2.4, -5.6], [1.4, 1], -4), yard: from([-2.2, 8.6], [1.2, 0], -2) } },
  cabin: { path: "/?tour=cabin" }, lantern: { path: "/?tour=lantern" }, guard: { path: "/?tour=guard" }, "pump-dusk": { path: "/?tour=pump-dusk" },
  woodland: { path: "/?tour=woodland" }, orchard: { path: "/?tour=orchard" }, "lantern-tarn": { path: "/?tour=lantern-tarn" }, daylight: { path: "/?tour=daylight" }, crowded: { path: "/?tour=crowded-1" },
  "split-falls": { path: "/?tour=split-falls" }, bellwater: { path: "/?tour=bellwater" },
};
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("127.0.0.1"), ...GRAPHICS, "--mute-audio"] });

/** In the page: what the pictures and the times are made of. */
const inside = () => {
  const f = window.__forge.theForge(), r = f.renderer, gl = r.getContext(), kit = window.__nswpTest, b = f.blockout, ext = gl.getExtension("EXT_disjoint_timer_query_webgl2"), wait = (ms) => new Promise(g => setTimeout(g, ms));
  const main = (then) => new Promise((done, fail) => { const draw = r.render, late = setTimeout(() => { r.render = draw; fail(Error("no main picture")); }, 60000);
    r.render = function (scene, camera) { if (scene !== f.kit.scene || camera !== f.kit.drawnWith.camera) return draw.call(this, scene, camera); r.render = draw; clearTimeout(late); try { done(then(() => draw.call(r, scene, camera))); } catch (e) { fail(e); } }; });
  const read = () => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, d = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); return d; };
  const kept = {};
  const png = async (d) => { const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, up = new Uint8ClampedArray(d.length); for (let y = 0; y < h; y++) up.set(d.subarray(4 * w * (h - 1 - y), 4 * w * (h - y)), 4 * w * y); for (let i = 3; i < up.length; i += 4) up[i] = 255;
    const c = new OffscreenCanvas(w, h); c.getContext("2d").putImageData(new ImageData(up, w, h), 0, 0); const a = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer()); let s = ""; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s); };
  const light = (d) => { const v = []; for (let i = 0; i < d.length; i += 4 * 17) v.push(.2126 * d[i] + .7152 * d[i + 1] + .0722 * d[i + 2]); const n = v.length, mean = v.reduce((x, y) => x + y, 0) / n; v.sort((x, y) => x - y); return { dark: +v[Math.floor(n * .05)].toFixed(1), middle: +v[n >> 1].toFixed(1), bright: +v[Math.floor(n * .95)].toFixed(1), mean: +mean.toFixed(1) }; };
  const one = window.__one = {
    wait, main, read, kept, png, light,
    async look([x, z, yaw, pitch = 0]) { kit.teleport(x, z); kit.face(yaw, pitch); await wait(900); },
    /** One picture of the world, without the page's bars. `as`: kept under that name for a comparison. */
    async shot(as) { const d = await main((draw) => { draw(); return read(); }); if (as) kept[as] = d; return { png: await png(d), light: light(d) }; },
    /** How far the first is from the second: how many pixels, and by how much on the whole. */
    apart(a, c) { let over = 0, sum = 0; const p = kept[a], q = kept[c]; for (let i = 0; i < p.length; i += 4) { const v = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (v > 3) over++; sum += v; } return { over: +(400 * over / p.length).toFixed(1), mean: +(4 * sum / p.length).toFixed(2) }; },
    async less(a, c, gain = 3) { const d = new Uint8Array(kept[a].length); let lit = 0, sum = 0; for (let i = 0; i < d.length; i++) { const v = Math.max(0, kept[a][i] - kept[c][i]); d[i] = Math.min(255, gain * v); if (i % 4 === 1) { sum += v; if (v > 3) lit++; } } return { png: await png(d), lit: +(400 * lit / d.length).toFixed(1), mean: +(4 * sum / d.length).toFixed(2) }; },
    /** Graphics time of the picture: each way in turn, forth and back. */
    async time(a, c, rounds = 6) {
      const q = [], ways = { a, c };
      for (let n = 0; n < rounds; n++) for (const name of ["a", "c", "c", "a"]) { await one.set(ways[name]); await main((draw) => { draw(); for (let i = 0; i < 5; i++) { const t = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, t); draw(); gl.endQuery(ext.TIME_ELAPSED_EXT); q.push([name, t]); } gl.flush(); }); await wait(60); }
      while (!gl.getQueryParameter(q.at(-1)[1], gl.QUERY_RESULT_AVAILABLE)) await wait(30);
      const torn = gl.getParameter(ext.GPU_DISJOINT_EXT), of = (name) => { const l = q.filter(([m]) => m === name).map(([, t]) => gl.getQueryParameter(t, gl.QUERY_RESULT) / 1e6).sort((x, y) => x - y); return { ms: +l[l.length >> 1].toFixed(2), low: +l[Math.floor(l.length * .1)].toFixed(2), high: +l[Math.floor(l.length * .9)].toFixed(2) }; };
      return { torn, a: of("a"), c: of("c") };
    },
    /** The parts on or off. A build from before has the probes as a view of the editor. */
    async set({ probes, shadows }) {
      const p = b.coatings.shade.probes, a = b.atmosphere;
      if ("here" in p) p.here = probes; else f.previewMode.choose("game", probes ? "bounce" : "off");
      a.shadowsHere = shadows;
    },
    /** Until the probes that belong here are in the picture, and stay as they are. */
    async probed(most = 9000) { const p = b.coatings.shade.probes, stop = performance.now() + most; while (performance.now() < stop) { if (p.resting ? p.resting() : p.ready && !p.pending && !p.collect) break; await wait(100); } await wait(300); },
    hour(minutes) { const s = b.state, a = s.atmosphere; if (!a) return false; const next = { ...s, atmosphere: { ...a, minutes } }; b.atmosphere.apply(next, b.water.sky, b.water.sunlight); return true; },
    busy() { const p = b.planting, rooms = b.coatings.shade.rooms; return Object.entries({ ground: !f.ready, landing: f.switching, refining: f.refining, crossing: f.kit.crossingActive?.(), fine: b.settling, cards: p.cards.taking, trees: p.generated.taking || p.generated.arrived.size, fading: p.fading.size, mirror: f.surroundings?.busy, room: rooms.running && !rooms.ready, programs: !b.coatings.shade.programs.settled }).filter(([, on]) => !!on).map(([n]) => n); },
  };
};
export async function openLevel(path, { recipe, viewport = { width: 1280, height: 800 } } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport, ...(worn && { userAgent: QUEST }) }), errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  await serveForge(ctx, resolve(site));
  if (recipe) await ctx.route("**/pump-dusk.json*", route => route.fulfill({ contentType: "application/json", body: JSON.stringify(recipe) }));
  await ctx.addInitScript(() => { if (window === top) localStorage.setItem("kit:seen", "1"); });
  const page = await ctx.newPage();
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
  await page.goto(origin + path, { waitUntil: "load" });
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__forge?.theForge?.()?.ready, undefined, { timeout: 90000 });
  const said = await page.evaluate(() => window.__nswpTest.state["forge-error"]);
  if (said) throw Error(path + " did not open: " + said);
  await page.evaluate(inside);
  const rest = async (most = 45) => { let busy = [], calm = 0; for (let t = 0; calm < 3 && t < most; t++) { await page.waitForTimeout(500); busy = await page.evaluate(() => window.__one.busy()); calm = busy.length ? 0 : calm + 1; } return busy; };
  const busy = await rest();
  const save = (name, { png }) => { const file = join(out, name + ".png"); writeFileSync(file, Buffer.from(png, "base64")); return file; };
  return { ctx, page, errors, rest, save, busy, ev: (fn, arg) => page.evaluate(fn, arg) };
}

const report = {};
const clock = (m) => ({ 720: "noon", 1050: "dusk", 0: "night" })[m] ?? "at" + m;
try {
  if (what === "pictures") for (const [name, { path, recipe, views = { arrival: null } }] of Object.entries(levels)) {
    if (only.length ? !only.includes(name) : false) continue;
    const l = await openLevel(path, { recipe: recipe?.() });
    if (l.busy.length) console.log(name, "still busy:", l.busy.join());
    const has = await l.ev(() => !!window.__forge.theForge().blockout.state.atmosphere);
    for (const [view, at] of Object.entries(views)) for (const hour of has ? HOURS : [null]) {
      if (at) await l.ev((at) => window.__one.look(at), at);
      if (hour !== null) await l.ev((m) => window.__one.hour(m), hour);
      const id = [name, view, hour === null ? "own" : clock(hour)].join("-"), ways = { before: { probes: PART === "shadows", shadows: PART === "probes" }, after: { probes: true, shadows: true } };
      const row = report[id] = {};
      for (const [way, on] of Object.entries(ways)) {
        await l.ev((on) => window.__one.set(on), on); await l.rest(20); if (on.probes) await l.ev(() => window.__one.probed());
        const s = await l.ev((as) => window.__one.shot(as), way); l.save(id + "-" + way, s); row[way] = s.light;
      }
      row.apart = await l.ev(() => window.__one.apart("after", "before"));
      if (process.env.TIME) row.ms = await l.ev(([a, c]) => window.__one.time(a, c), [ways.before, ways.after]);
      console.log(id, JSON.stringify(row));
    }
    if (l.errors.length) console.log(name, "ERRORS", l.errors.slice(0, 4));
    await l.ctx.close();
  }
  if (what === "garage") {
    const views = { inside: levels.garage.views.inside, yard: levels.garage.views.yard, "far-tree": from([6.8, 13.6], [1, 0]), "behind-wall": from([-9.4, 1], [-5.2, -4.4]) };
    const l = await openLevel(levels.garage.path, { recipe: garageAtNight() });
    const shots = async (kind) => { for (const [name, at] of Object.entries(views)) { await l.ev((at) => window.__one.look(at), at); await l.rest(12); await l.ev(() => window.__one.probed(3000)); const s = await l.ev((as) => window.__one.shot(as), kind + name); l.save(`garage-${name}-${kind}`, s); report[`${name}-${kind}`] = s.light; } };
    await shots("today");
    await l.ev(() => window.__nswpTest.controls.run("fg-access-room-light")); await l.rest(); await shots("room-light");
    await l.ev(() => window.__nswpTest.controls.run("fg-access-room-light")); await l.rest();
    await l.ev(() => { window.__lamps = window.__forge.theForge().blockout.lights.map(o => o.color.clone()); for (const o of window.__forge.theForge().blockout.lights) o.color.setRGB(0, 0, 0); });
    await shots("dark");
    for (const name of Object.keys(views)) for (const kind of ["today", "room-light"]) { const s = await l.ev(([a, c]) => window.__one.less(a, c), [kind + name, "dark" + name]); l.save(`garage-${name}-lamp-only-${kind}`, s); report[`${name}-lamp-only-${kind}`] = { lit: s.lit, mean: s.mean }; }
    console.log(JSON.stringify(report, null, 1), l.errors.slice(0, 4), garage.lamp);
    await l.ctx.close();
  }
  writeFileSync(join(out, what + ".json"), JSON.stringify(report, null, 1));
} finally { await browser.close(); }
