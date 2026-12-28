// One yardstick for every version of the Forge's lit guard room: the same places, the same steps, the same questions, whoever built the light.
//
//   DIST=<tour build> LOOK=live NAME=join OUT=<folder> LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-light-yardstick.mjs
//
// DIST is a finished build with --quest-tour. LOOK is what is switched on: live (as one arrives), none (no lamp shadows), new (light and
// shadows made beforehand), evening (new, with flicker held steady) or close (evening, with the walls' close-up detail). A build that
// doesn't have it says so and stops. Where the room arrives with finished light (place-light.ts), live is that light, and there is no none and no new.
// PARTS=still,route,same,pace. SIZE=laptop (2256 x 1504) or quest (as many pixels as both eyes of a Quest 3S).
//
// still: a picture's time at four places. route: through both doorways and back in steps of 10 cm, one picture a step, so that a slow
// version draws the very same pictures as a quick one: first on a page just opened, then again. same: the light at places on the way,
// reached from both sides, and what still changes while one stands there. pace: the same way by the clock at 1.4 m a second beside an empty page,
// as somebody walks. One pixel is read after each picture except in pace, so that the graphics chip has finished it.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const dist = resolve(process.env.DIST ?? "sites/forge/dist"), look = process.env.LOOK ?? "live", name = process.env.NAME ?? "build";
const out = resolve(process.env.OUT ?? ".shots/light-yardstick"), parts = (process.env.PARTS ?? "still,route,same,pace").split(",");
assert.ok(["live", "none", "new", "evening", "close"].includes(look), "LOOK is live, none, new, evening or close");
mkdirSync(out, { recursive: true });
const size = process.env.SIZE === "quest" ? { width: 1680, height: 880 } : { width: 1128, height: 752 };
// x and z in metres. Into the corridor, to its end, back, and to the desk again.
const corners = [[4.5, 7.2], [4.5, 6], [0, 6], [0, -3], [0, 6], [4.5, 6], [4.5, 7.2]];
const places = [["desk", 4.5, 6.9, 285], ["bunk", 4.4, 7.2, 355], ["doorway", 1.2, 6, 90], ["corridor", 0, 0, 0]];
const said = [], result = { name, look, size: process.env.SIZE ?? "laptop" };
const say = (line) => { said.push(line); console.log(line); };
const sorted = (a) => [...a].sort((x, y) => x - y), at = (a, p) => sorted(a)[Math.min(a.length - 1, Math.floor(a.length * p))];
const line = (a) => `middle ${at(a, .5).toFixed(1)}, one in ten over ${at(a, .9).toFixed(1)}, longest ${Math.max(...a).toFixed(0)} ms; ${a.filter((t) => t > 50).length} over 50 and ${a.filter((t) => t > 100).length} over 100 ms of ${a.length}`;

/** In the page. `__stand` and `__route` are the same for every build: they only use the kit's own test hooks. */
const tools = ({ corners }) => {
  const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4);
  const Y = window.__yard = {};
  Y.frame = () => new Promise((go) => requestAnimationFrame(go));
  Y.finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  Y.stand = (x, z, yaw, tilt = -6) => { kit.teleport(x, z); kit.face(yaw, tilt); };
  // One entry a picture: 10 cm on, or 7.5 degrees round at a corner.
  Y.route = [];
  let facing;
  for (let i = 1; i < corners.length; i++) {
    const [x0, z0] = corners[i - 1], [x1, z1] = corners[i], far = Math.hypot(x1 - x0, z1 - z0), steps = Math.round(far / .1);
    const to = Math.atan2(-(x1 - x0), -(z1 - z0)) * 180 / Math.PI;
    if (facing !== undefined) {
      const turn = ((to - facing) % 360 + 540) % 360 - 180, n = Math.ceil(Math.abs(turn) / 7.5);
      for (let k = 1; k <= n; k++) Y.route.push([x0, z0, facing + turn * k / n]);
    }
    for (let k = 1; k <= steps; k++) Y.route.push([x0 + (x1 - x0) * k / steps, z0 + (z1 - z0) * k / steps, to]);
    facing = to;
  }
  /** Goes on until a picture was really drawn, and gives its time. */
  Y.picture = async (from) => {
    const had = kit.framesDrawn();
    do { await Y.frame(); Y.finish(); } while (kit.framesDrawn() === had && performance.now() - from < 5000);
    return performance.now();
  };
  /** How bright the picture is, in 48 x 32 fields, each 0 to 255 for red, green and blue. Read inside a frame, before it is thrown away. */
  Y.see = () => new Promise((done, fail) => {
    const { renderer } = f, own = renderer.render;
    const late = setTimeout(() => { renderer.render = own; fail(Error("No picture was drawn to look at")); }, 20000);
    renderer.render = function (scene, camera) {
      own.call(renderer, scene, camera);
      if (renderer.getRenderTarget()) return;
      renderer.render = own; clearTimeout(late);
      const c = new OffscreenCanvas(48, 32).getContext("2d", { willReadFrequently: true });
      c.imageSmoothingQuality = "high"; c.drawImage(renderer.domElement, 0, 0, 48, 32);
      done([...c.getImageData(0, 0, 48, 32).data].filter((_, i) => i % 4 < 3));
    };
  });
};
/** Switches the light on and waits until nothing is left to work out. Says what a build lacks. */
const light = async (look) => {
  const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, data = f.group.userData, since = performance.now(), Y = window.__yard;
  const dim = { lamps: "evening", flicker: "steady", typed: "m", comfort: "gentle", tube: "full", shafts: 25, spot: "full", mask: "leaves", window: "full", dust: "full", deskLamp: true };
  const full = { grain: true, depth: true, relief: true, damage: "shapes", mirror: "off", cheaper: false, distance: 100 };
  const made = ["new", "evening", "close"].includes(look);
  // Light that was finished with the build: nothing is worked out on the page, and nothing switches it off.
  const placed = !!rooms.place?.ready;
  if (placed && (look === "none" || look === "new")) return { lacks: "other light than the finished one" };
  if (made && !placed && !rooms.mask) return { lacks: "light made beforehand" };
  if (look === "none") rooms.enabled = false;
  if (made && !placed) { rooms.enabled = true; rooms.baked = true; rooms.sharp = true; }
  if (look === "evening" || look === "close") { if (!data.evening) return { lacks: "the evening" }; data.evening.held = dim; }
  if (look === "close") { if (!data.close) return { lacks: "close-up detail" }; data.close.held = full; }
  const there = () => (look === "none" || rooms.ready) && (!made || placed || rooms.mask.ready && rooms.mask.lighted && rooms.near.ready) &&
    (look !== "evening" && look !== "close" || data.evening.effects?.baked && data.evening.effects.settled) && (look !== "close" || data.close.room.ready(full));
  let good = 0;
  while (good < 30) {
    await Y.frame();
    good = there() ? good + 1 : 0;
    if (made && !placed && rooms.mask.failed) return { lacks: "a finished bake: " + rooms.mask.why };
    if (performance.now() - since > 240000) return { lacks: "light that is ready within four minutes" };
  }
  const { memory } = f.renderer.info;
  return { placed, readyMs: Math.round(performance.now() - since), textures: memory.textures, shapes: memory.geometries, fine: !!f.blockout.coatings.fine?.on };
};

async function open(browser, errors) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: size, deviceScaleFactor: 2 });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 90000 });
  await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.rooms.ready, null, { timeout: 60000 });
  await page.evaluate(tools, { corners });
  const ready = await page.evaluate(light, look);
  if (ready.lacks) { say(`${name}: this build has no ${ready.lacks}. LOOK=${look} can't be measured in it.`); process.exitCode = 1; await ctx.close(); return; }
  return { ctx, page, ready };
}

const errors = [], fast = ["--disable-frame-rate-limit", "--disable-gpu-vsync"], more = [...GRAPHICS, "--mute-audio"];
let browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...more, ...fast] });
try {
  let here = await open(browser, errors);
  if (here) {
    let { ctx, page, ready } = here;
    const [chip, w, h] = await page.evaluate(() => {
      const gl = window.__forge.theForge().renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight];
    });
    assert.ok(!/swiftshader|llvmpipe|software/i.test(chip ?? ""), "Chrome draws in software here, so nothing was timed");
    Object.assign(result, { chip, drawn: [w, h], ready });
    say(`${name} · ${look} · ${w} x ${h} · ${chip}`);
    say(`  light ready after ${(ready.readyMs / 1000).toFixed(1)} s, ${ready.textures} textures, ${ready.shapes} shapes, fine surfaces ${ready.fine ? "on" : "OFF: not like the others"}`);

    // The route goes first, while the page has not seen the corridor yet.
    if (parts.includes("route")) for (const pass of ["first", "again"]) {
      const times = await page.evaluate(async () => {
        const Y = window.__yard, times = [];
        Y.stand(...Y.route[0]); for (let i = 0; i < 20; i++) await Y.picture(performance.now());
        let before = performance.now();
        for (const step of Y.route) { Y.stand(...step); const now = await Y.picture(before); times.push(now - before); before = now; }
        return times;
      });
      (result.route ??= {})[pass] = times.map((t) => +t.toFixed(1));
      say(`  route, ${pass}: ${line(times)}`);
    }
    if (parts.includes("still")) for (const [place, x, z, yaw] of places) {
      const seen = await page.evaluate(async ([x, z, yaw]) => {
        const Y = window.__yard, times = [];
        Y.stand(x, z, yaw);
        // Long enough for a lamp to change over and for what is made quietly afterwards.
        const since = performance.now(); while (performance.now() - since < 2500) await Y.picture(performance.now());
        let before = performance.now();
        for (let i = 0; i < 60; i++) { const now = await Y.picture(before); times.push(now - before); before = now; }
        const fields = await Y.see();
        return { times, bright: fields.reduce((a, b) => a + b, 0) / fields.length };
      }, [x, z, yaw]);
      (result.still ??= {})[place] = { times: seen.times.map((t) => +t.toFixed(1)), bright: +seen.bright.toFixed(1) };
      say(`  still, ${place}: ${line(seen.times)}; brightness ${seen.bright.toFixed(0)} of 255`);
    }
    if (parts.includes("same")) {
      // Each place is reached over the last 3 m of the route there and of the route back. The view is the same at both ends.
      const rows = await page.evaluate(async () => {
        const Y = window.__yard, rows = [], wait = async (ms) => { const since = performance.now(); while (performance.now() - since < ms) await Y.frame(); };
        const walk = async (points) => { for (const [x, z] of points) { Y.stand(x, z, 90); await wait(60); } };
        const between = (a, b) => Array.from({ length: 30 }, (_, i) => [a[0] + (b[0] - a[0]) * (i + 1) / 30, a[1] + (b[1] - a[1]) * (i + 1) / 30]);
        const apart = (a, b) => { const d = a.map((v, i) => Math.abs(v - b[i])); return { mean: d.reduce((x, y) => x + y, 0) / d.length, over: 100 * d.filter((v) => v > 12).length / d.length }; };
        for (const [name, x, z, yaw, from, back] of [["inside the door", 1.2, 6, 85, [4.2, 6], [-.4, 6]], ["the doorway", .6, 6, 85, [3.6, 6], [0, 4]], ["the corridor", 0, 2, 0, [0, 5], [0, -1]], ["the corridor, looking back", 0, 2, 180, [0, 5], [0, -1]]]) {
          const seen = [];
          for (const start of [from, back, from]) {
            Y.stand(...start, yaw); await wait(1500);
            await walk(between(start, [x, z]));
            Y.stand(x, z, yaw); await wait(150);
            const first = await Y.see(); await wait(3000);
            seen.push({ first, last: await Y.see() });
          }
          // The third arrival repeats the first: what differs there is the measure's own noise.
          rows.push({ name, ways: apart(seen[0].last, seen[1].last), noise: apart(seen[0].last, seen[2].last), after: seen.map((s) => apart(s.first, s.last)).sort((a, b) => b.mean - a.mean)[0] });
        }
        return rows;
      });
      result.same = rows;
      for (const r of rows) say(`  same light, ${r.name}: from the two sides ${r.ways.mean.toFixed(1)} of 255 apart, ${r.ways.over.toFixed(1)} % of the picture over 12 (the same side twice: ${r.noise.mean.toFixed(1)}, ${r.noise.over.toFixed(1)} %); while standing it still moves by ${r.after.mean.toFixed(1)}, ${r.after.over.toFixed(1)} %`);
    }
    await page.screenshot({ path: join(out, `${name}-${look}.png`), timeout: 60000 }).catch(() => say("  no picture could be taken"));
    await ctx.close();

    if (parts.includes("pace")) {
      await browser.close();
      browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...more] });
      const blank = await (await browser.newContext({ viewport: size, deviceScaleFactor: 2 })).newPage();
      const empty = await blank.evaluate(() => new Promise((done) => { const t = []; let was = 0; const go = (now) => { if (was) t.push(now - was); was = now; t.length < 180 ? requestAnimationFrame(go) : done(t); }; requestAnimationFrame(go); }));
      await blank.context().close();
      here = await open(browser, errors);
      if (here) {
        ({ ctx, page } = here);
        const walk = await page.evaluate(async () => {
          const Y = window.__yard, kit = window.__nswpTest, times = [], step = 1000 * .1 / 1.4;
          Y.stand(...Y.route[0]); for (let i = 0; i < 60; i++) await Y.frame();
          const start = performance.now(); let was = start, drawn = kit.framesDrawn();
          for (;;) {
            await Y.frame();
            const now = performance.now(), n = kit.framesDrawn(), i = Math.floor((now - start) / step);
            if (n > drawn) { times.push(now - was); was = now; drawn = n; }
            if (i >= Y.route.length) return { times, seconds: (now - start) / 1000 };
            Y.stand(...Y.route[i]);
          }
        });
        result.pace = { empty: empty.map((t) => +t.toFixed(1)), walk: walk.times.map((t) => +t.toFixed(1)), seconds: walk.seconds };
        say(`  walked in ${walk.seconds.toFixed(0)} s: ${(walk.times.length / walk.seconds).toFixed(1)} pictures a second beside ${(1000 / at(empty, .5)).toFixed(0)} of an empty page; ${line(walk.times)}`);
        await ctx.close();
      }
    }
    if (errors.length) { say(`  the page complained: ${[...new Set(errors)].slice(0, 3).join(" | ")}`); process.exitCode = 1; }
  }
} finally { await browser.close(); }
const file = join(out, `${name}-${look}-${result.size}-${Date.now()}`);
writeFileSync(file + ".json", JSON.stringify(result)); writeFileSync(file + ".txt", said.join("\n") + "\n");
