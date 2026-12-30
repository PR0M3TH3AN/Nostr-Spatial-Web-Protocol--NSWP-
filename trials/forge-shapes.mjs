// Arches, circles and slanted outlines as the page draws them: a world that has them opens, looks right and is walked through.
// After node --import tsx sites/forge/build.mjs: node --import tsx trials/forge-shapes.mjs [desk|phone|headset] [cost]
// cost: only what a picture of a room with six arches takes, against the same room with six square holes.
// DIST selects the build. SHOTS selects the picture directory. No account or relay.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { layout, studio } from "../sites/forge/src/voxel/studio.ts";

const device = ["phone", "headset"].find((d) => process.argv.includes(d)) ?? "desk", phone = device === "phone", vr = device === "headset", cost = process.argv.includes("cost");
const skins = [{ on: "sides", finish: "orange" }];
const room = { type: "room", x: -4000, y: 3500, z: -4000, w: 8000, d: 8000, h: 3600, thickness: 300, finish: "gray", trim: true, fittings: ["frames"], blend: 4000,
  skins: [{ on: "-Z", side: "in", finish: "gray", cladding: "stone" }, { on: "-Z", side: "out", finish: "gray", cladding: "stone" }, { on: "-X", side: "in", finish: "gray", cladding: "boards" }],
  door: "+Z", doorTop: "round",
  openings: [{ wall: "+X", offset: -1800, width: 1400, sill: 900, height: 1400, top: "circle" }, { wall: "+X", offset: 1800, width: 1200, sill: 700, height: 2000, top: "pointed" }],
  cuts: [
    { on: "-Z", kind: "arch", at: [700, 0], size: [1800, 2600], sides: 24, depth: -300, v: 1, top: "round", rise: 900, skins },
    { on: "-Z", kind: "arch", at: [3200, 0], size: [1600, 2800], sides: 24, depth: -300, v: 1, top: "pointed", rise: 1300, skins },
    { on: "-Z", v: 1, points: [[5500, 400], [7400, 400], [7400, 1600], [5500, 2600]], depth: -300, bends: [[1, 200]], skins },
    { on: "-X", kind: "circle", at: [1000, 700], size: [2000, 2000], sides: 48, depth: -150, v: 1, skins: [{ on: "front", finish: "orange" }] },
    { on: "-X", kind: "arch", at: [4500, 0], size: [2400, 2600], sides: 24, depth: 250, v: 1, top: "round", rise: 700 },
  ] };
const plain = { ...studio(), blocks: [room] };
// The same room under a roof: by day the sun falls through its arches, at night one lamp lights it.
const under = (minutes, lights) => ({ ...plain, surface: "natural", azimuth: 200, atmosphere: { minutes, clouds: 5, scale: 65, speed: 0, haze: 8, shadows: true }, lights, blocks: [{ ...room, y: 100, roof: true, roofStyle: "flat" }] });
const worlds = {
  "/shapes.json": normalize({ seed: 8, studio: layout(plain) }),
  "/shapes-day.json": normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout(under(840, [])) }),
  "/shapes-night.json": normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout(under(60, [{ x: 1000, y: 2400, z: 500, color: 0xffbf76, power: 33, range: 9000 }])) }),
};
for (const r of Object.values(worlds)) assert.equal(r.format, 52);
// Six holes in two walls, round or square, of the same outer size.
const holes = ["-Z", "+Z"].flatMap((on) => [800, 3200, 5600].map((x) => ({ on, at: [x, 0], size: [1600, 2600] })));
const six = (cuts) => layout({ ...under(840, [{ x: 1000, y: 2400, z: 500, color: 0xffbf76, power: 33, range: 9000 }]), blocks: [{ type: "room", x: -4000, y: 100, z: -4000, w: 8000, d: 8000, h: 3600, thickness: 300, finish: "gray", door: "+X", roof: true, roofStyle: "flat", skins: [{ on: "-Z", side: "in", finish: "gray", cladding: "stone" }], cuts }] });
const compared = {
  round: six(holes.map((c) => ({ ...c, kind: "arch", sides: 24, depth: -300, v: 1, top: "round", rise: 800 }))),
  square: six(holes.map(({ on, at: [x, y], size: [w, h] }) => ({ on, depth: -300, points: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]] }))),
};

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: vr ? 1600 : 1280, height: 800 } }) });
  if (vr) await headset(ctx);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  for (const [path, r] of Object.entries(worlds)) await ctx.route((u) => u.pathname === path, (route) => route.fulfill({ contentType: "application/json", body: recipeText(r) }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
  const settle = async () => {
    await page.waitForTimeout(140);
    await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.switching && !f.refining && !f.pending && !f.transitioning; }, null, { timeout: 60000 });
  };
  const open = async (path) => {
    await page.goto(origin + "/?recipe=" + path, { timeout: 60000 });
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] || window.__nswpTest?.state?.["forge-open"]?.refused, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__nswpTest.state["forge-open"]?.refused ?? null), null);
    await settle();
    // A phone is asked first whether it wants to go on.
    if (phone) { const on = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }); if (await on.waitFor({ timeout: 4000 }).then(() => true, () => false)) await on.tap(); await settle(); }
    await page.getByRole("button", { name: "Explore", exact: true }).first()[phone ? "tap" : "click"](); await settle();
    if (vr) {
      await page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); if (window.__nswpTest.state.xr !== "presenting") window.__nswpTest.controls.run("vr"); });
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting"); await settle();
    }
  };
  let floor = 3.6;
  const stand = async (x, z, yaw, pitch = 0) => {
    await page.evaluate(([x, z, yaw, pitch, floor]) => { window.__forge.theForge().groundOffset = floor; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch, floor]);
    await settle(); await page.waitForTimeout(400);
  };
  const at = () => page.evaluate(() => { const f = window.__forge.theForge(), v = f.camera.position.clone().setFromMatrixPosition(f.camera.matrixWorld); f.group.worldToLocal(v); return [v.x, v.z]; });
  /** Straight ahead by key or stick. On a phone a tap on the ground at `to` walks there. */
  const walk = async (ms, to) => {
    if (phone) {
      const spot = await page.evaluate(([x, z, y]) => {
        const f = window.__forge.theForge(), r = f.renderer.domElement.getBoundingClientRect(), v = f.group.localToWorld(f.camera.position.clone().set(x, y, z)).project(f.camera);
        return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2];
      }, [...to, floor]);
      await page.touchscreen.tap(...spot); await page.waitForTimeout(4000); return at();
    }
    const push = (y) => page.evaluate((y) => window.__xr.controllers.left.updateAxes("thumbstick", 0, y), y);
    if (vr) await push(-1); else await page.keyboard.down("w");
    await page.waitForTimeout(ms);
    if (vr) await push(0); else await page.keyboard.up("w");
    await page.waitForTimeout(200); return at();
  };
  const shot = (what) => page.screenshot({ path: join(SHOTS, "shapes-" + (device === "desk" ? "" : device + "-") + what + ".png") });
  if (cost) {
    await open("/shapes-day.json"); floor = .2; await stand(0, 3, 0);
    const got = await page.evaluate(async (states) => {
      const f = window.__forge.theForge(), b = f.blockout; let scene = f.group; while (scene.parent) scene = scene.parent;
      const before = scene.onBeforeRender, after = scene.onAfterRender, info = f.renderer.info, rows = { round: [], square: [] }, made = { round: [], square: [] }, seen = {}; let now = "", open, gl, timer; const waiting = [];
      scene.onBeforeRender = function (r, ...a) {
        before.call(this, r, ...a); gl ??= r.getContext(); timer ??= gl.getExtension("EXT_disjoint_timer_query_webgl2");
        while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, to } = waiting.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) to.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
        if (now && timer && !open && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { open = { q: gl.createQuery(), to: rows[now], at: performance.now() }; gl.beginQuery(timer.TIME_ELAPSED_EXT, open.q); }
      };
      const cpu = { round: [], square: [] };
      scene.onAfterRender = function (...a) { if (open) { gl.endQuery(timer.TIME_ELAPSED_EXT); cpu[now || "round"].push(performance.now() - open.at); waiting.push(open); open = undefined; } after.apply(this, a); };
      const ask = f.renderer.xr.getSession?.() ?? window, frames = (n) => new Promise((ok) => { const next = () => (n-- ? ask.requestAnimationFrame(next) : ok()); next(); });
      const calls = async () => { const { calls, triangles } = info.render; await frames(1); return { calls: info.render.calls, triangles: info.render.triangles, was: [calls, triangles] }; };
      const turns = [];
      for (const name of ["round", "square", "square", "round", "round", "square", "square", "round"]) {
        const t = performance.now(); b.apply(states[name]); made[name].push(performance.now() - t);
        await frames(90); seen[name] = await calls(); const from = rows[name].length;
        now = name; await frames(90); now = ""; await frames(12);
        const mine = rows[name].slice(from).sort((x, y) => x - y); turns.push([name, mine.length, +mine[mine.length >> 1]?.toFixed(3)]);
      }
      scene.onBeforeRender = before; scene.onAfterRender = after;
      const mid = (v) => { v.sort((x, y) => x - y); return v.length ? +v[v.length >> 1].toFixed(3) : null; };
      return { gpu: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER), turns, ...Object.fromEntries(Object.keys(rows).map((k) => [k, { frames: rows[k].length, gpuMs: mid(rows[k]), cpuMs: mid(cpu[k]), applyMs: mid(made[k]), ...seen[k] }])) };
    }, compared);
    console.log(device + " cost: " + JSON.stringify(got, null, 1));
    await shot("cost");
    assert.ok(got.round.frames > 60 && got.square.frames > 60, "Both rooms weren't timed");
    assert.deepEqual(errors, []);
    console.log("forge-shapes cost ok");
  } else {
    await open("/shapes.json");
    await stand(0, 3, 0); await shot("1-north-inside");
    await stand(3, 0, 90); await shot("2-west-inside");
    await stand(-2.5, 0, -90); await shot("3-east-inside");
    await stand(-1.2, -2.4, 25, 25); await shot("4-close-at-the-curve");
    await stand(1, -8, 180); await shot("5-north-outside");
    await stand(0, 8, 0); await shot("6-door-outside");
    await stand(-2.4, -2, 0);
    const through = await walk(1800, [-2.4, -5.2]);
    console.log("through the arch to z " + through[1].toFixed(2));
    assert.ok(through[1] < -4.6, "It didn't get through the arch");
    await stand(-1.15, -2, 0);
    const stopped = await walk(1800, [-1.15, -6]);
    // A tap on a wall is no walk at all: on a phone this only says that the arch beside it isn't taken for ground.
    console.log("between two arches the wall holds at z " + stopped[1].toFixed(2));
    assert.ok(stopped[1] > -3.75, "The wall between the arches let somebody through");
    for (const time of ["day", "night"]) {
      await open("/shapes-" + time + ".json");
      floor = .2;
      await page.waitForTimeout(6000); // The light of the room is worked out bit by bit.
      await stand(0, 3, 0); await shot(time + "-1-north");
      await stand(3, 0, 90); await shot(time + "-2-west");
      await stand(-1.2, -2.4, 25, 25); await shot(time + "-3-curve");
      await stand(-1, -8, 180); await shot(time + "-4-outside");
    }
    assert.deepEqual(errors, []);
    console.log("forge-shapes " + device + " ok");
  }
} finally {
  await browser.close();
}
