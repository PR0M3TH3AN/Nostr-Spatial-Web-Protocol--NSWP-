// Where a frame of the guard room goes: each part of it switched off by itself (forge-room-switches.mjs), on one build and one view.
//
//   sh trials/forge-room-parts.sh                  builds, runs this, and prints what to send back
//   LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-room-parts.mjs [dist] [out]
//
// The list is gone through there and back. One pixel is read after every frame so that the graphics chip has finished
// it. A part's cost is what a frame gets shorter by without it, beside runs of the whole on both sides of it. Parts that
// share a wait don't add up. All of it speaks for this machine, and nothing here is a headset's time.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { roomSwitches } from "./forge-room-switches.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/room-parts");
mkdirSync(out, { recursive: true });
const frames = +(process.env.FRAMES ?? 30);
// [what it is called, what is set, what it is held against]
const all = [
  ["All of it, without lamp shadows", ["none"]],
  ["  light bounced off walls", ["none", "noBounce"], "none"],
  ["  the four lamps", ["none", "noLamps"], "none"],
  ["  lamps and bounced light together", ["none", "noLamps", "noBounce"], "none"],
  ["  corner darkening and roof map", ["none", "noShade"], "none"],
  ["  fine wall detail", ["none", "noFine"], "none"],
  ["  paint, stains and shine", ["none", "noFinish"], "none"],
  ["  all of these at once", ["none", "noLamps", "noBounce", "noShade", "noFine", "noFinish"], "none"],
  ["  drawn in three's plain lit material instead", ["none", "plainLit"], "none"],
  ["  drawn in one colour without light instead", ["none", "oneColour"], "none"],
  ["  drawn as a single pixel instead", ["none", "onePixel"], "none"],
  ["Added: every seen surface once more", ["none", "twice"], "none"],
  ["Added: the picture's depth first", ["none", "depthFirst"], "none"],
  ["New lamp shadows and baked light", ["new"]],
  ["  the sharp shadow near by", ["new", "noNear"], "new"],
  ["  the baked light", ["new", "noLight"], "new"],
  ["Added: all six faces of the sharp shadow anew", ["new", "redraw"], "new"],
  ["Added: a flickering lamp", ["new", "flicker"], "new"],
  ["Added: the picture's depth first", ["new", "depthFirst"], "new"],
  ["Baked lamp shadows", ["baked"]],
  ["  the sun through the window", ["baked", "noSun"], "baked"],
  ["  finding which light is which lamp", ["baked", "lanes"], "baked"],
  ["  both", ["baked", "noSun", "lanes"], "baked"],
  ["  waiting for the baked picture", ["baked", "smallMask"], "baked"],
  ["Live lamp shadows", ["live"]],
];
// NEW_ONLY=1: just the new lamp shadows and what they are made of.
const only = all.filter(([, set]) => ["new", "none"].includes(set[0]) && (set[0] === "new" || set.length === 1));
const few = all.filter(([, set]) => ["none", "none,noLamps,noBounce", "none,plainLit", "none,oneColour", "none,onePixel", "new"].includes(set.join()));
const pages = [
  ["2256 x 1504, smooth edges as now", 2, true, all],
  ["2256 x 1504, no edge smoothing", 2, false, few],
  ["1128 x 752, a quarter of the pixels", 1, true, few],
].slice(0, process.env.NEW_ONLY ? 1 : 3).map((page) => (process.env.NEW_ONLY ? [...page.slice(0, 3), only] : page));
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const said = [], say = (line) => { said.push(line); console.log(line); writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n"); };
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
try {
  say(`Where a frame of the guard room goes, build ${git("rev-parse", "--short", "HEAD")}`);
  const result = [];
  for (const [name, scale, smooth, list] of pages) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1128, height: 752 }, deviceScaleFactor: scale });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    const page = await ctx.newPage(), errors = [];
    if (!smooth) await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (kind, options) { return get.call(this, kind, options && kind === "webgl2" ? { ...options, antialias: false } : options); };
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + "/?tour=guard&light=old");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 60000 });
    await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.rooms.ready, null, { timeout: 30000 });
    const [chip, w, h, samples] = await page.evaluate(() => {
      const f = window.__forge.theForge(), gl = f.renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight, gl.getParameter(gl.SAMPLES)];
    });
    // As an expression of its own: the page may forbid making code out of text.
    await page.evaluate(`window.parts = (${roomSwitches})(window.__forge.theForge()); 0`);
    if (!result.length) say(chip ?? "graphics chip not known");
    // Software drawing says nothing about any of this.
    assert.ok(!/swiftshader|llvmpipe|software/i.test(chip ?? ""), "Chrome draws in software here, so nothing was timed");
    const time = async (set) => {
      const got = await page.evaluate(async ({ set, frames }) => {
        const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4);
        const frame = () => new Promise((resolve) => requestAnimationFrame(resolve)), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        kit.face(275, -6);
        window.parts.set(set);
        const until = performance.now() + 180000, fine = f.blockout.coatings.fine;
        while (performance.now() < until && (!window.parts.ready(set) || (fine && !fine.on))) { await frame(); finish(); }
        if (!window.parts.ready(set)) return "Not ready: " + set;
        for (let i = 0; i < 24; i++) { await frame(); finish(); }
        const gaps = [];
        let before = performance.now(), drawn = kit.framesDrawn();
        for (let i = 0; i < frames; i++) {
          await frame(); finish();
          const now = performance.now(), count = kit.framesDrawn();
          if (count > drawn) { gaps.push((now - before) / (count - drawn)); before = now; drawn = count; }
        }
        return gaps;
      }, { set, frames });
      assert.ok(Array.isArray(got), String(got));
      assert.ok(got.length >= frames / 2, "Too few frames were drawn to time");
      return median(got);
    };
    say(`${name} (drawn ${w} x ${h}, ${samples} samples a pixel)`);
    // The bake and the first pictures of each kind come before the clock.
    for (const [, set] of list) await time(set);
    const whole = {}, times = new Map(list.map((row) => [row, []]));
    for (const order of [list, [...list].reverse()]) for (const row of order) {
      const [, set, against] = row;
      // The whole right before and after its part, so that a chip that warms up and slows down touches both alike.
      const a = against ? await time([against]) : 0, t = await time(set), b = against ? await time([against]) : 0;
      times.get(row).push([t, against ? (a + b) / 2 - t : 0]);
      result.push({ page: name, set, t, a, b });
    }
    for (const [row, runs] of times) {
      const [t, less] = [0, 1].map((k) => runs.reduce((s, r) => s + r[k], 0) / runs.length), apart = Math.abs(runs[0][1] - runs[1][1]);
      whole[row[1].join()] = t;
      say(row[2] ? `${row[0]}: ${/^Added|^  drawn/.test(row[0]) ? "" : "without it "}${t.toFixed(1)} ms, ${less >= 0 ? "saves " + less.toFixed(1) : "adds " + (-less).toFixed(1)}${apart > 2 ? ` (the two runs differ by ${apart.toFixed(1)})` : ""}` : `${row[0]}: ${t.toFixed(1)} ms`);
    }
    if (list !== few) {
      const layers = await page.evaluate(() => { window.parts.set([]); const gl = window.__forge.theForge().renderer.getContext(); return window.parts.layers(gl, gl.drawingBufferWidth, gl.drawingBufferHeight); });
      say(`Surfaces worked out for each pixel seen: ${layers.toFixed(2)}`);
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  writeFileSync(join(out, "times.json"), JSON.stringify(result));
} finally { await browser.close(); }
