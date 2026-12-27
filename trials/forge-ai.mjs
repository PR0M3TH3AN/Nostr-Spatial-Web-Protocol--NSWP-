// node trials/forge-ai.mjs <built Forge> <pictures> desk|headset
// One disposable drawing. No invitation, account, agent process, service worker or relay.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { chromium } from "playwright-core";
import { SEALED, GRAPHICS, fulfill, siteRules } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { campDrawing, campsite } from "./forge-ai-camp.mjs";

const [folder, out, mode] = process.argv.slice(2);
assert.ok(folder && out && ["desk", "headset"].includes(mode), "Give dist, out and desk or headset.");
const dist = resolve(folder), xr = mode === "headset", file = name => join(out, "forge-ai-" + mode + "-" + name);
mkdirSync(out, { recursive: true });
const started = Date.now();
const deadline = setTimeout(() => { console.error("Campsite exceeded 58 seconds"); process.exit(2); }, 58000);
deadline.unref();
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: xr ? 1600 : 1280, height: 900 } });
  await ctx.routeWebSocket(/^wss?:\/\//, ws => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  const flat = campDrawing(), plants = flat.studio.plants;
  await ctx.route(origin + "/camp.json", route => fulfill(route, { status: 200, headers: siteRules(dist)("/camp.json"),
    contentType: "application/json", body: JSON.stringify(flat) }));
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(12000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 500)); });
  await page.goto(origin + "/?recipe=/camp.json", { timeout: 20000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"], null, { timeout: 22000 });
  const start = page.getByRole("button", { name: "Start creating", exact: true });
  if (await start.isVisible()) await start.click();
  if (xr) {
    await page.evaluate(() => {
      window.__xr.position.set(0, 1.6, 0);
      if (window.__nswpTest.state.xr !== "presenting") window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  }
  await page.evaluate(() => window.__forge.theForge().explore(true));
  await page.waitForFunction(() => {
    const f = window.__forge.theForge();
    return f.playing && !f.view.active && f.ready && !f.transitioning;
  });
  const before = await page.evaluate(async () => {
    const f = window.__forge.theForge();
    window.campBuilder = await window.__forge.builder("Pip");
    window.campBuilder.landing.keeps = false;
    window.__nswpTest.teleport(0, 4.4);
    window.__nswpTest.face(0, -15);
    if (window.__xr) window.__xr.quaternion.set(-Math.sin(Math.PI/24), 0, 0, Math.cos(Math.PI/24));
    return { root: f.root, plants: f.recipe().studio.plants.length, open: f.guest?.allowed.open ?? false };
  });
  assert.equal(before.plants, plants.length);
  assert.equal(before.open, false);
  const run = (command, input) => page.evaluate(([c, i]) => window.campBuilder.run(c, i), [command, input]);
  assert.equal((await run("search", {})).ok, false);
  const shot = async name => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: file(name + ".png") });
    return page.evaluate(() => window.__nswpTest.where());
  };
  const sample = async (work) => {
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      window.campFrames = [];
      f.sceneFrame = (began, draws, triangles, work) => {
        if (window.campFrames.length < 500) window.campFrames.push({ began, draws, triangles, work, glow: f.fx.glow?.intensity ?? 0 });
      };
    });
    if (work) await work();
    else await page.waitForTimeout(1200);
    return page.evaluate(() => {
      const f = window.__forge.theForge();
      f.sceneFrame = undefined;
      f.testClock.gpu.stop();
      return window.campFrames;
    });
  };
  // Outside the timed frames. Include arrays and both stages, so this is a conservative count.
  const slots = () => page.evaluate(() => {
    const renderer = window.__forge.theForge().renderer, gl = renderer.getContext();
    const samplers = new Set([gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_CUBE_SHADOW,
      gl.SAMPLER_3D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D,
      gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY, gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D,
      gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY]);
    const programs = [];
    for (const { name, program } of renderer.info.programs) {
      if (!program || !gl.isProgram(program) || !gl.getProgramParameter(program, gl.LINK_STATUS)) continue;
      const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS), textures = [];
      let count = 0;
      for (let i = 0; i < n; i++) {
        const u = gl.getActiveUniform(program, i);
        if (!u || !samplers.has(u.type)) continue;
        count += u.size;
        textures.push([u.name, u.size]);
      }
      if (count) programs.push({ name, count, textures });
    }
    return { max: Math.max(0, ...programs.map(p => p.count)), programs };
  });
  const from = await shot("off"), off = await sample(), beforeSlots = await slots();
  let built;
  const building = await sample(async () => {
    await page.evaluate(() => window.campBuilder.workshop.rehearse());
    built = await campsite(run, 0, 0);
  });
  assert.equal(built.kept, false);
  await page.waitForFunction(() => {
    const e = window.__forge.effects();
    return e.particles > 0 && e.firelight >= 0 && e.shadow;
  });
  const to = await shot("on"), on = await sample(), afterSlots = await slots();
  assert.deepEqual(to, from, "The same viewpoint for both pictures");
  assert.ok(on.length && off.length && new Set(on.map(f => f.glow).filter(v => v > 0)).size > 1, "Firelight flickers");
  const s = await page.evaluate(() => window.__forge.recipe().studio);
  assert.equal(s.atmosphere.minutes, 1095);
  assert.equal(s.effects.filter(e => e.kind === "Lamp").length, 1);
  assert.equal(s.lights.length, 1);
  assert.equal(s.paint.effects.light.shadow, 1);
  assert.equal(s.paint.effects.shade.fire, 125);
  assert.ok(s.marks.some(m => m.kind === "clear" && m.radius === 1050));
  assert.equal(s.plants.length, plants.length - 2);
  assert.deepEqual(s.models.map(m => m.poses.length), [10, 4]);
  assert.equal(await page.evaluate(async () => {
    const f = window.__forge.theForge();
    await f.undoBuilt();
    return f.root;
  }), before.root, "One Undo restores the grass and the hour");
  await page.evaluate(() => window.campBuilder.gone());
  assert.deepEqual(errors, []);
  function summarize(frames) {
    const ms = frames.map(f => f.work).filter(Number.isFinite).sort((a,b) => a-b);
    return { count: ms.length, p95Ms: ms[Math.ceil(ms.length * .95) - 1], maxMs: ms.at(-1), over4ms: ms.filter(t => t > 4).length };
  }
  const pageWork = { off: summarize(off), building: summarize(building), on: summarize(on) };
  const textureSlots = { off: beforeSlots, on: afterSlots };
  const report = { mode, textureSlots, elapsedMs: Date.now() - started, from, to, notes: built.notes, pageWork, off, building, on };
  writeFileSync(file("frames.json"), JSON.stringify(report));
  console.log("Campsite", mode, report.elapsedMs, "ms. Page work", pageWork, "Max samplers off/on", beforeSlots.max, afterSlots.max);
  assert.ok(beforeSlots.max && afterSlots.max && afterSlots.max <= 16, "Check linked programs against the 16-slot limit");
} finally {
  await browser.close();
  clearTimeout(deadline);
}
