// Arches, circles and slanted outlines as the page draws them: a world that has them opens, looks right and is walked through.
// After node --import tsx sites/forge/build.mjs: node --import tsx trials/forge-shapes.mjs
// DIST selects the build. SHOTS selects the picture directory. No account or relay.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { layout, studio } from "../sites/forge/src/voxel/studio.ts";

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

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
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
    await page.getByRole("button", { name: "Explore", exact: true }).first().click(); await settle();
  };
  let floor = 3.6;
  const stand = async (x, z, yaw, pitch = 0) => {
    await page.evaluate(([x, z, yaw, pitch, floor]) => { window.__forge.theForge().groundOffset = floor; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch, floor]);
    await settle(); await page.waitForTimeout(400);
  };
  const at = () => page.evaluate(() => { const f = window.__forge.theForge(), v = f.camera.getWorldPosition(f.camera.position.clone()); f.group.worldToLocal(v); return [v.x, v.z]; });
  const walk = async (ms) => { await page.keyboard.down("w"); await page.waitForTimeout(ms); await page.keyboard.up("w"); await page.waitForTimeout(200); return at(); };
  const shot = (what) => page.screenshot({ path: join(SHOTS, "shapes-" + what + ".png") });
  await open("/shapes.json");
  await stand(0, 3, 0); await shot("1-north-inside");
  await stand(3, 0, 90); await shot("2-west-inside");
  await stand(-2.5, 0, -90); await shot("3-east-inside");
  await stand(-1.2, -2.4, 25, 25); await shot("4-close-at-the-curve");
  await stand(1, -8, 180); await shot("5-north-outside");
  await stand(0, 8, 0); await shot("6-door-outside");
  await stand(-2.4, -2, 0);
  const through = await walk(1800);
  console.log("through the arch to z " + through[1].toFixed(2));
  assert.ok(through[1] < -4.6, "It didn't get through the arch");
  await stand(-1.15, -2, 0);
  const stopped = await walk(1800);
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
  console.log("forge-shapes ok");
} finally {
  await browser.close();
}
