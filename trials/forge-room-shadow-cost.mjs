// Lamp shadows in the guard room: live, baked and none on one build, one route and one view.
//
//   sh trials/forge-room-shadow-cost.sh            builds, runs this and the two walks, and prints what to send back
//   LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-room-shadow-cost.mjs [dist] [out]
//
// Live is the room light as it is. Baked reads each lamp's shadow from one texture (sites/forge/src/room-mask.ts), with
// doors and all that moves still live. None leaves the lamps lit without shadows: the least that either can come down to.
// Each view goes there and back (live, baked, none, none, baked, live), twice, and one pixel is read after every frame
// so that the graphics chip has finished it. That costs time of its own, so these compare the three on this machine.
// They are no frame rate, and nothing here speaks for a headset.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/lamp-shadows");
mkdirSync(out, { recursive: true });
const turns = ["live", "baked", "none", "none", "baked", "live"], rounds = 2, frames = 40;
// The laptop's own window in the lit walk, and as many pixels as both eyes of a Quest 3S together (two of 1680 x 1760).
const sizes = [["laptop window, 2256 x 1504", 1128, 752, 2], ["as many pixels as a Quest 3S, 3360 x 1760", 1680, 880, 2]];
const views = [["still", false], ["turning", true]];
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], ninth = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length * .9)];
const said = [], say = (line) => { said.push(line); console.log(line); };
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--disable-frame-rate-limit", "--disable-gpu-vsync"] });
try {
  say(`Lamp shadows in the guard room, build ${git("rev-parse", "--short", "HEAD")}`);
  const result = [], pictures = {};
  for (const [name, width, height, scale] of sizes) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width, height }, deviceScaleFactor: scale });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    const page = await ctx.newPage(), errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + "/?tour=guard");
    await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 60000 });
    await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.rooms.ready, null, { timeout: 30000 });
    const [chip, w, h] = await page.evaluate(() => {
      const gl = window.__forge.theForge().renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight];
    });
    if (!result.length) say(chip ?? "graphics chip not known");
    // Software drawing says nothing about any of this.
    assert.ok(!/swiftshader|llvmpipe|software/i.test(chip ?? ""), "Chrome draws in software here, so nothing was timed");
    await page.evaluate(() => { window.__forge.theForge().blockout.coatings.shade.rooms.baked = true; });
    await page.waitForFunction(() => { const m = window.__forge.theForge().blockout.coatings.shade.rooms.mask; return m.ready || m.failed; }, null, { timeout: 180000 });
    const bake = await page.evaluate(() => { const m = window.__forge.theForge().blockout.coatings.shade.rooms.mask; return m.baked ? { ms: m.baked.ms, bytes: m.baked.bytes, rooms: m.baked.rooms.length } : null; });
    assert.ok(bake, "The lamp shadows could not be baked");
    if (!result.length) say(`Bake: ${(bake.ms / 1000).toFixed(1)} s in the background for ${bake.rooms} rooms, ${(bake.bytes / 1e6).toFixed(0)} MB on the graphics chip`);
    say(`${name} (drawn ${w} x ${h})`);
    for (const [view, turning] of views) {
      const times = { live: [], baked: [], none: [] };
      for (let round = 0; round < rounds; round++) for (const how of turns) {
        const gaps = await page.evaluate(async ({ how, turning, frames, first }) => {
          const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms, kit = window.__nswpTest;
          rooms.enabled = how !== "none"; rooms.baked = how === "baked";
          const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
          const gl = f.renderer.getContext(), pixel = new Uint8Array(4), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
          kit.face(275, -6);
          const until = performance.now() + 8000, fine = f.blockout.coatings.fine;
          while (performance.now() < until && ((how !== "none" && !rooms.ready) || (how === "baked" && !rooms.mask.ready) || (first && fine && !fine.on))) { await frame(); finish(); }
          if (how === "baked" && !rooms.mask.ready) return "The baked shadows weren't in place: " + rooms.mask.why;
          for (let i = 0; i < 20; i++) { await frame(); finish(); }
          const gaps = [];
          let before = performance.now(), drawn = kit.framesDrawn();
          for (let i = 0; i < frames; i++) {
            if (turning) kit.face(275 + 48 * Math.sin(i * Math.PI / 15), -6);
            await frame(); finish();
            const now = performance.now(), count = kit.framesDrawn();
            // A callback without a new picture is no frame.
            if (count > drawn) { gaps.push((now - before) / (count - drawn)); before = now; drawn = count; }
          }
          return gaps;
        }, { how, turning, frames, first: !turning && !round && !times.live.length });
        assert.ok(Array.isArray(gaps), String(gaps));
        assert.ok(gaps.length >= frames / 2, "Too few frames were drawn to time");
        times[how].push(median(gaps));
        result.push({ size: name, view, how, round, median: median(gaps), p90: ninth(gaps), gaps });
      }
      const [live, baked, none] = ["live", "baked", "none"].map((how) => times[how].reduce((a, b) => a + b, 0) / times[how].length);
      const apart = Math.max(...Object.values(times).map((t) => (Math.max(...t) - Math.min(...t)) / Math.max(...t))) * 100;
      say(`  ${view}: live ${live.toFixed(1)} ms, baked ${baked.toFixed(1)} ms, none ${none.toFixed(1)} ms. Baked is ${(live - baked).toFixed(1)} ms under live and ${(baked - none).toFixed(1)} ms over none` +
        (apart > 15 ? ` (runs of one kind differ by up to ${apart.toFixed(0)}%, so repeat this with nothing else running)` : ""));
    }
    if (!pictures.live) for (const how of ["live", "baked", "none"]) {
      await page.evaluate(async (how) => {
        const f = window.__forge.theForge(), rooms = f.blockout.coatings.shade.rooms;
        rooms.enabled = how !== "none"; rooms.baked = how === "baked";
        window.__nswpTest.face(330, -10);
        for (let i = 0; i < 60; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      }, how);
      const file = join(out, how + ".png");
      await page.screenshot({ path: file });
      pictures[how] = file;
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
  writeFileSync(join(out, "times.json"), JSON.stringify(result));
  // How far the two pictures are apart, counted on a blank page.
  const blank = await (await browser.newContext()).newPage();
  const [mean, over] = await blank.evaluate(async (files) => {
    const pixels = async (data) => {
      const image = await createImageBitmap(await (await fetch("data:image/png;base64," + data)).blob());
      const c = new OffscreenCanvas(image.width, image.height).getContext("2d");
      c.drawImage(image, 0, 0);
      return c.getImageData(0, 0, image.width, image.height).data;
    };
    const [a, b] = await Promise.all(files.map(pixels));
    let sum = 0, over = 0;
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
      sum += d; if (d > 25) over++;
    }
    return [4 * sum / a.length, 400 * over / a.length];
  }, [pictures.live, pictures.baked].map((f) => readFileSync(f).toString("base64")));
  say(`Pictures, live against baked: ${mean.toFixed(1)} of 255 apart on average, ${over.toFixed(1)}% of pixels over 25 apart`);
} finally { await browser.close(); }
writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n");
