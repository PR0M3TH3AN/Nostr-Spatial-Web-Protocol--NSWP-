// Nothing put down, undone or put back turns somebody's view or moves them: a lamp, a model and a plant, looking 40° down.
// After building with --tree-gen --quest-tour: node --import tsx trials/forge-view-stays.mjs <dist> <out> desk|phone. No server, no login.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { seat } from "../sites/forge/src/agent-camp.ts";

const [distArg = "sites/forge/dist", outArg = ".shots/view-stays", device = "desk"] = process.argv.slice(2);
const dist = resolve(distArg), out = resolve(outArg), phone = device === "phone";
mkdirSync(out, { recursive: true });
const own = setTimeout(() => { console.error("took too long"); process.exit(3); }, 110000);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const result = { device, moved: [], runs: {} };
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: phone ? { width: 375, height: 812 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [], ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(origin + "/?example=cabin-cuts");
  await page.waitForFunction(() => window.__forge?.theForge()?.ready, null, { timeout: 60000 });
  await wait(1500);
  if (phone) await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).tap();
  const touch = phone && await ctx.newCDPSession(page);
  const settle = async () => { await wait(150); await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.transitioning && !f.busyDrawing; }, null, { timeout: 15000 }); await wait(250); };
  const [cx, cy] = phone ? [187, 420] : [640, 420];
  /** Every picture, from now on: where they look and stand. A view that jumps and comes back is caught, too. */
  await ev(() => {
    const f = window.__forge.theForge(), deg = n => n * 180 / Math.PI;
    const now = () => {
      const c = f.camera, d = c.getWorldDirection(c.position.clone()), p = c.getWorldPosition(c.position.clone());
      return { down: deg(Math.asin(d.y)), turn: deg(Math.atan2(d.x, d.z)), x: p.x, z: p.z, eye: p.y, fov: c.fov, ground: f.groundOffset };
    };
    window.__look = { now, from: null, most: {} };
    const tick = () => {
      const w = window.__look;
      if (w.from) { const n = now(); for (const k in n) w.most[k] = Math.max(w.most[k] ?? 0, Math.abs(k === "turn" ? (n[k] - w.from[k] + 540) % 360 - 180 : n[k] - w.from[k])); }
      requestAnimationFrame(tick);
    };
    tick();
  });
  /** By their own hand, a finger or the right button, until they look 40° down. */
  async function lookDown() {
    for (let i = 0; i < 6; i++) {
      const by = Math.round((await ev(() => window.__look.now().down) + 40) * 80 / 17);
      if (Math.abs(by) < 6) return;
      const step = Math.max(-200, Math.min(200, by));
      if (phone) {
        const at = y => [{ x: cx, y }];
        await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(cy) });
        for (let k = 1; k <= 8; k++) { await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(cy - step * k / 8) }); await wait(16); }
        await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } else {
        await page.mouse.move(cx, cy); await page.mouse.down({ button: "right" }); await page.mouse.move(cx, cy - step, { steps: 8 }); await page.mouse.up({ button: "right" });
      }
      await wait(250);
    }
  }
  const count = what => ev(w => { const s = window.__forge.theForge().blockout.state; return w === "models" ? s.models?.reduce((n, a) => n + a.poses.length, 0) ?? 0 : w === "plants" ? (s.plants?.length ?? 0) + (s.marks?.length ?? 0) : s[w]?.length ?? 0; }, what);
  const tools = {
    lights: () => ev(() => { const f = window.__forge.theForge(); f.panel = "lighting"; if (f.blockout.tool !== "light") window.__nswpTest.controls.run("fg-lighting-light"); }),
    // A model goes in hand from the map as yet; what the press then does is the same on foot.
    models: () => ev(model => { const f = window.__forge.theForge(); f.setMode("off"); f.placing = { model, yaw: 0, scale: 100, loose: false }; }, seat),
    plants: () => ev(() => { const f = window.__forge.theForge(); f.setMode("off"); f.panel = "terrain"; f.setMode("off", "plant"); }),
  };
  async function through(name, what) {
    await ev(() => window.__forge.theForge().setMode("off"));
    await lookDown();
    await tools[what](); await wait(300);
    const before = await count(what);
    await ev(() => { const w = window.__look; w.most = {}; w.from = w.now(); });
    const start = await ev(() => window.__look.from), seen = {};
    const check = async step => {
      await settle();
      seen[step] = await ev(() => { const w = window.__look, m = w.most; w.most = {}; w.from = w.now(); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.round(v * 1000) / 1000])); });
    };
    if (phone) await page.touchscreen.tap(cx, cy); else await page.mouse.click(cx, cy);
    await check("put down");
    assert.equal(await count(what), before + 1, name + " stands there: " + await ev(() => { const f = window.__forge.theForge(), b = f.blockout; return JSON.stringify([b.tool, b.seed, b.traceError, f.mode, f.ready, f.editing]); }));
    if (name !== "crouched") await page.screenshot({ path: join(out, "view-stays-" + device + "-" + name + ".png") });
    await ev(() => window.__forge.theForge().undo()); await check("undone");
    assert.equal(await count(what), before, name + " is gone");
    await ev(() => window.__forge.theForge().redo()); await check("put back");
    await ev(() => window.__forge.theForge().undo()); await check("undone again");
    result.runs[name] = { down: Math.round(start.down * 10) / 10, seen };
    assert.ok(Math.abs(start.down + 40) < 3, name + " began looking " + start.down);
    for (const [step, m] of Object.entries(seen)) if (m.down > .05 || m.turn > .05 || m.fov > .01 || m.x > .002 || m.z > .002 || m.eye > .005 || m.ground > .005) result.moved.push(name + ", " + step + ": " + JSON.stringify(m));
  }
  const stand = async (x, z, yaw, floor) => { await ev(([x, z, yaw, floor]) => { if (floor !== null) window.__forge.theForge().groundOffset = floor; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, 0); }, [x, z, yaw, floor]); await wait(700); };
  await stand(-2, -1.25, 90, .1);
  await through("lamp", "lights");
  await through("model", "models");
  if (!phone) {
    // Crouched, too: they stay down.
    const tall = (await ev(() => window.__look.now())).eye;
    await page.keyboard.down("KeyC"); await wait(700);
    result.crouch = Math.round((tall - (await ev(() => window.__look.now())).eye) * 1000) / 1000;
    await through("crouched", "lights");
    await page.keyboard.up("KeyC"); await wait(500);
  }
  // Open ground, clear of the trees that stand here already.
  await stand(13.5, 16, 0, null);
  await through("plant", "plants");
  assert.deepEqual(errors, []);
  assert.deepEqual(result.moved, [], "the view or the person moved");
  if (!phone) assert.ok(result.crouch > .3, "they were crouched: " + result.crouch);
  result.passed = true;
} catch (e) { result.failure = String(e.stack ?? e).slice(0, 1500); process.exitCode = 1; }
finally {
  clearTimeout(own);
  writeFileSync(join(out, "view-stays-" + device + ".json"), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(result, null, 1));
  await browser.close();
}
