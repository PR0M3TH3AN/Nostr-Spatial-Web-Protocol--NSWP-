// What flicker, a tube light, a spotlight, light through a window and dust cost in the guard room, one by one, on one build.
//
//   sh trials/forge-atmosphere.sh          builds, runs this, prints what to send back, and opens the room
//   LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-atmosphere.mjs [dist] [out]
//
// Each effect is held against the same dim room without any, right before and right after it, and the list is gone through
// there and back. The lamps have their new shadows all the while (docs/forge-room-shadow-test.md), and nothing is timed while
// a lamp's light on the walls is being put together again. One pixel is read after every frame, so that the graphics chip has finished it. All of it speaks for this
// machine and this many pixels. A see-through beam costs what it covers, so there are two views: one as a visitor sees
// the room, and one from inside the window's light, looking into it, where it fills the picture.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, SOFTWARE } from "./lib.mjs";
import { guardRoom, newShadows } from "./forge-atmosphere-page.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/atmosphere");
mkdirSync(out, { recursive: true });
// CHECK=/path/to/chromium tries the script itself in a browser without a graphics chip. Its times mean nothing and say so.
const check = process.env.CHECK, frames = +(process.env.FRAMES ?? (check ? 1 : 36)), before = check ? 3 : 16;
const dim = { lamps: "evening", flicker: "steady", typed: "m", comfort: "gentle", tube: "off", shafts: 25, spot: "off", mask: "leaves", window: "off", dust: "off" };
const list = [
  ["Flickering bulb", { flicker: "tube" }],
  ["Tube light over the desk", { tube: "full" }],
  ["  the cheaper one", { tube: "light" }],
  ["Spotlight behind leaves", { spot: "full" }],
  ["  the cheaper one", { spot: "light" }],
  ["Light through the window", { window: "full" }],
  ["  the cheaper one", { window: "light" }],
  ["All three lights with dust", { tube: "full", spot: "full", window: "full", dust: "full" }],
  ["Everything", { flicker: "tube", tube: "full", spot: "full", window: "full", dust: "full" }],
  ["Everything, cheaper", { flicker: "tube", tube: "light", spot: "light", window: "light", dust: "light" }],
].filter(([name]) => !check || /^(Tube|Everything)/.test(name)).map(([name, set]) => [name, { ...dim, ...set }]);
const views = [["looking at the desk", 285, -6], ["looking into the window's light, which fills the view", 200, -4]];
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1], mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const said = [], say = (line) => { said.push(line); console.log(line); writeFileSync(join(out, "summary.txt"), said.join("\n") + "\n"); };
const git = (...args) => { try { return execFileSync("git", args, { encoding: "utf8" }).trim(); } catch { return "not known"; } };

const open = async (...args) => {
  const browser = await chromium.launch({ ...(check ? { executablePath: check } : { channel: "chrome" }), headless: true, args: [...SEALED(), ...(check ? [...SOFTWARE, "--no-sandbox"] : GRAPHICS), "--mute-audio", ...args] });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: check ? { width: 240, height: 160 } : { width: 1128, height: 752 }, deviceScaleFactor: check ? 1 : 2 });
  // A bare Chromium has no speech to ask for, and closes a page that asks.
  if (check) await ctx.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
  return { browser, ...await guardRoom(ctx, dist).catch(async (e) => { await browser.close(); throw e; }) };
};
const timed = await open("--disable-frame-rate-limit", "--disable-gpu-vsync");
try {
  const { page, errors } = timed;
  const [chip, w, h] = await page.evaluate(() => {
    const gl = window.__forge.theForge().renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
    return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight];
  });
  say(`The guard room in the evening, build ${git("rev-parse", "--short", "HEAD")}`);
  say(`${chip ?? "graphics chip not known"}, drawn ${w} x ${h}`);
  if (check) say("CHECK ONLY: drawn without a graphics chip. These times mean nothing.");
  else assert.ok(!/swiftshader|llvmpipe|software/i.test(chip ?? ""), "Chrome draws in software here, so nothing was timed");
  const time = async (set, [, yaw, pitch], n = frames) => {
    const gaps = await page.evaluate(async ({ set, yaw, pitch, n, before }) => {
      const f = window.__forge.theForge(), kit = window.__nswpTest, gl = f.renderer.getContext(), pixel = new Uint8Array(4);
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve)), finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      const evening = f.group.userData.evening;
      evening.held = set;
      kit.face(yaw, pitch);
      const since = performance.now();
      for (let i = 0; i < before; i++) {
        await frame(); finish();
        if (i > 1 && !evening.effects.settled) { i = 0; if (performance.now() - since > 60000) throw Error("The lamps' light was not put together again within a minute"); }
      }
      const gaps = [];
      let from = performance.now(), drawn = kit.framesDrawn();
      for (let i = 0; i < n; i++) {
        await frame(); finish();
        const now = performance.now(), count = kit.framesDrawn();
        if (count > drawn) { gaps.push((now - from) / (count - drawn)); from = now; drawn = count; }
      }
      return gaps;
    }, { set, yaw, pitch, n, before });
    assert.ok(gaps.length >= n / 2, "Too few frames were drawn to time");
    return median(gaps);
  };
  // The dim room's bounced light, its materials and every shader once, before the clock.
  console.log("Baking the room's light and shadows, about half a minute ...");
  await newShadows(page, dim);
  await page.waitForTimeout(check ? 500 : 3000);
  for (const [, set] of list) await time(set, views[0], check ? 1 : 4);
  const all = [];
  // A check draws a few frames a second, so it goes through the list once and from one view.
  for (const view of check ? views.slice(1) : views) {
    const runs = list.map(() => []), bare = [];
    for (const order of check ? [list] : [list, [...list].reverse()]) for (const row of order) {
      const a = await time(dim, view), t = await time(row[1], view), b = await time(dim, view);
      bare.push(a, b);
      runs[list.indexOf(row)].push(t - (a + b) / 2);
    }
    say(`${view[0][0].toUpperCase() + view[0].slice(1)}: ${mean(bare).toFixed(1)} ms a frame without any of it`);
    list.forEach(([name], i) => {
      const apart = Math.abs(runs[i][0] - runs[i].at(-1));
      say(`  ${name.trim() === name ? name : "  " + name.trim()}: ${mean(runs[i]) >= 0 ? "adds" : "saves"} ${Math.abs(mean(runs[i])).toFixed(1)} ms${apart > 1.5 ? ` (its two runs differ by ${apart.toFixed(1)})` : ""}`);
      all.push({ view: view[0], name, runs: runs[i] });
    });
  }
  writeFileSync(join(out, "times.json"), JSON.stringify(all));
  assert.deepEqual(errors, []);
} finally { await timed.browser.close(); }

// The pictures come from a second browser that keeps the screen's own pace: one that draws as fast as it can may never stand still for them.
const pictured = await open();
try {
  const { page, errors } = pictured;
  const all = list.at(-2)[1], desk = [4.5, 6.9, 285, -18], bunk = [4.4, 7.2, 355, -12];
  for (const [name, set, [x, z, yaw, pitch]] of [["desk", all, desk], ["bunk", all, bunk], ["desk-cheaper", list.at(-1)[1], desk], ["desk-as-built", { ...dim, lamps: "built" }, desk]]) {
    await page.evaluate(([x, z, yaw, pitch]) => { const kit = window.__nswpTest; kit.teleport(x, z); kit.face(yaw, pitch); }, [x, z, yaw, pitch]);
    await newShadows(page, set);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: join(out, name + ".png") });
  }
  assert.deepEqual(errors, []);
} finally { await pictured.browser.close(); }
