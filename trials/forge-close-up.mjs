// What the close-up detail costs in the guard room, part by part, on one build: grain, holes with depth, relief shading, wall
// damage, and reflections in tiles and a wet floor.
//
//   sh trials/forge-close-up.sh          builds, runs this, prints what to send back, and opens the room
//   LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-close-up.mjs [dist] [out]
//
// Each part is held against the same evening room without any, right before and right after it, and the list is gone through
// there and back. The failing bulb is held steady. One pixel is read after every frame, so that the graphics chip has finished it. All of
// it speaks for this machine and this many pixels. Most of it is only there from close by, so there are three views: with the
// broken wall filling the picture, over the wet floor, and as a visitor sees the room from the door.
//
// Every line is written down as it comes. Pictures come last, and one that fails is left out and said so.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, SOFTWARE } from "./lib.mjs";
import { guardRoom, newShadows, picture } from "./forge-atmosphere-page.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/close-up");
mkdirSync(out, { recursive: true });
// CHECK=/path/to/chromium tries the script itself in a browser without a graphics chip. Its times mean nothing and say so.
const check = process.env.CHECK, frames = +(process.env.FRAMES ?? (check ? 1 : 36)), before = check ? 3 : 16;
const dim = { lamps: "evening", flicker: "steady", typed: "m", comfort: "gentle", tube: "full", shafts: 25, spot: "full", mask: "leaves", window: "full", dust: "full", deskLamp: true };
const none = { grain: false, depth: false, relief: false, damage: "off", mirror: "off", cheaper: false, distance: 100 };
const full = { grain: true, depth: true, relief: true, damage: "shapes", mirror: "full", cheaper: false, distance: 100 };
const list = [
  ["Fine grain", { grain: true }],
  ["Grain, holes and joints with depth", { grain: true, depth: true }],
  ["  the same with relief shading", { grain: true, depth: true, relief: true }],
  ["Wall damage as real shapes", { damage: "shapes" }],
  ["  the same painted flat", { damage: "flat" }],
  ["Wet floor and glaze, room and lamps", { mirror: "full", damage: "shapes" }],
  ["  lamps only", { mirror: "light", damage: "shapes" }],
  ["Everything", full],
  ["Everything, cheaper", { ...full, cheaper: true, mirror: "light", distance: 75 }],
].filter(([name]) => !check || /^(Grain|Everything)/.test(name)).map(([name, set]) => [name, { ...none, ...set }]);
// Where one stands, x and z, and where one looks.
const views = [["an arm's length from the broken wall", [6.3, 6.55, 292, 2]], ["over the wet floor", [4.35, 7.0, 285, -40]], ["the room from the door", [4.4, 7.2, 285, -6]]];
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const said = [], say = (line) => { said.push(line); console.log(line); writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n"); };
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };

const browser = await chromium.launch({ ...(check ? { executablePath: check } : { channel: "chrome" }), headless: true, args: [...SEALED(), ...(check ? [...SOFTWARE, "--no-sandbox"] : GRAPHICS), "--mute-audio",
  // Without a graphics chip, drawing as fast as it can leaves nothing for the bake beside it.
  ...(check ? [] : ["--disable-frame-rate-limit", "--disable-gpu-vsync"])] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: check ? { width: 240, height: 160 } : { width: 1128, height: 752 }, deviceScaleFactor: check ? 1 : 2 });
  // A bare Chromium has no speech to ask for, and closes a page that asks.
  if (check) await ctx.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  const { page, errors } = await guardRoom(ctx, dist);
  const [chip, w, h] = await page.evaluate(() => {
    const gl = window.__forge.theForge().renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight];
  });
  say(`The guard room's close-up detail in the evening's light, build ${git("rev-parse", "--short", "HEAD")}`);
  say(`${chip ?? "graphics chip not known"}, drawn ${w} x ${h}`);
  if (check) say("CHECK ONLY: drawn without a graphics chip. These times mean nothing.");
  else assert.ok(!/swiftshader|llvmpipe|software/i.test(chip ?? ""), "Chrome draws in software here, so nothing was timed");
  const go = ([x, z, yaw, pitch]) => page.evaluate(([x, z, yaw, pitch]) => { const kit = window.__nswpTest; kit.teleport(x, z); kit.face(yaw, pitch); }, [x, z, yaw, pitch]);
  const time = async (set, n = frames) => {
    const gaps = await page.evaluate(async ({ set, n, before }) => {
      const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4);
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve)), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const close = f.group.userData.close, evening = f.group.userData.evening;
      close.held = set;
      const since = performance.now();
      for (let i = 0; i < before; i++) {
        await frame(); finish();
        if (i > 1 && !(evening.effects.settled && close.room.ready(set))) { i = 0; if (performance.now() - since > 90000) throw Error("The room was not ready within a minute and a half"); }
      }
      const gaps = [];
      let from = performance.now(), drawn = kit.framesDrawn();
      for (let i = 0; i < n; i++) {
        await frame(); finish();
        const now = performance.now(), count = kit.framesDrawn();
        if (count > drawn) { gaps.push((now - from) / (count - drawn)); from = now; drawn = count; }
      }
      return gaps;
    }, { set, n, before });
    assert.ok(gaps.length >= n / 2, "Too few frames were drawn to time");
    return median(gaps);
  };
  console.log("Baking the room's light and shadows, about half a minute ...");
  await go(views[0][1]);
  await newShadows(page, dim);
  // Its pictures of itself, the damage's shapes and every shader once, before the clock.
  for (const [, set] of [...list, ["", none]]) await time(set, 1);
  const all = [];
  for (const view of check ? views.slice(0, 1) : views) {
    await go(view[1]);
    const runs = list.map(() => []), bare = [];
    for (const order of check ? [list] : [list, [...list].reverse()]) {
      let a = await time(none);
      bare.push(a);
      for (const row of order) {
        const t = await time(row[1]), b = await time(none);
        bare.push(b);
        runs[list.indexOf(row)].push(t - (a + b) / 2);
        a = b;
      }
    }
    say(`${view[0][0].toUpperCase() + view[0].slice(1)}: ${mean(bare).toFixed(1)} ms a frame without any of it`);
    list.forEach(([name], i) => {
      const apart = Math.abs(runs[i][0] - runs[i].at(-1));
      say(`  ${name}: ${mean(runs[i]) >= 0 ? "adds" : "saves"} ${Math.abs(mean(runs[i])).toFixed(1)} ms${apart > 1.5 ? ` (its two runs differ by ${apart.toFixed(1)})` : ""}`);
      all.push({ view: view[0], name, bare: mean(bare), runs: runs[i] });
    });
    writeFileSync(join(out, "times.json"), JSON.stringify(all));
  }
  if (errors.length) say(`The page complained: ${[...new Set(errors)].slice(0, 3).join(" | ")}`);
  for (const [name, set, at] of [["wall", full, views[0][1]], ["wall-without", none, views[0][1]], ["floor", full, views[1][1]], ["room", full, views[2][1]]]) {
    try {
      await go(at);
      await time(set, 1);
      await picture(page, join(out, name + ".png"));
    } catch (e) { say(`No picture of ${name}: ${String(e.message ?? e).split("\n")[0]}`); }
  }
  say("Done.");
} catch (e) {
  say(`It stopped: ${String(e.message ?? e).split("\n")[0]}`);
  process.exitCode = 1;
} finally { await browser.close(); }
