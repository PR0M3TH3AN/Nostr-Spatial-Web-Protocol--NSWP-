// The stone bridge of Dev Worlds and a leaning wall with an arch, as a person sees them who stands there.
// After node --import tsx sites/forge/build.mjs --build-mode --library --shapes --free-shapes --quest-tour:
// node --import tsx trials/forge-shape-pictures.mjs [desk|phone|headset]
// DIST selects the build. SHOTS selects the picture directory. No account or relay.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { shapeTour } from "../sites/forge/src/shape-tour.ts";

const device = ["phone", "headset"].find((d) => process.argv.includes(d)) ?? "desk", phone = device === "phone", vr = device === "headset", EYE = 1.6;
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: vr ? 1600 : 1280, height: 800 } }) });
  if (vr) await headset(ctx);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")));
  await ctx.route((u) => u.pathname === "/shapes.json", (route) => route.fulfill({ contentType: "application/json", body: recipeText(shapeTour()) }));
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(origin + "/?recipe=/shapes.json", { timeout: 60000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] || window.__nswpTest?.state?.["forge-open"]?.refused, null, { timeout: 60000 });
  assert.equal(await page.evaluate(() => window.__nswpTest.state["forge-open"]?.refused ?? null), null);
  if (phone) { const on = page.getByRole("button", { name: "Continue on mobile" }); if (await on.waitFor({ timeout: 4000 }).then(() => true, () => false)) await on.tap(); }
  const settle = () => page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.switching && !f.refining && !f.pending && !f.transitioning; }, null, { timeout: 60000 });
  await settle();
  if (vr) {
    await page.evaluate((y) => window.__xr.position.set(0, y, 0), EYE);
    if (await page.evaluate(() => window.__nswpTest.state.xr !== "presenting")) await page.getByLabel("Forge workspace", { exact: true }).locator('[data-tool="VR"]').click();
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
    await settle();
    // Without the editor's panel in front of the view.
    await page.evaluate(() => { window.__forge.theForge().explore(true); window.__nswpTest.controls.signal("hide:forge"); });
  } else {
    await page.getByRole("button", { name: "Explore", exact: true }).first()[phone ? "tap" : "click"]();
    await page.waitForFunction(() => window.__forge.theForge().exploring, null, { timeout: 30000 });
  }
  // Whoever arrives is put at the entrance first. Only then can they go elsewhere.
  await page.waitForTimeout(1500); await settle();
  const look = (yaw, pitch) => vr ? page.evaluate(([yaw, pitch]) => {
    const a = yaw * Math.PI / 360, b = pitch * Math.PI / 360;
    window.__xr.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
  }, [yaw, pitch]) : page.evaluate((v) => window.__nswpTest.face(...v), [yaw, pitch]);
  const wrong = [];
  // Where one stands, where one looks, and what is under one's feet there.
  for (const [name, x, z, yaw, pitch, floor] of [["bridge-side", 3, 9, 18, -4, 0], ["bridge-ramp", -10.5, 0, -90, -2, 0], ["bridge-top", -2.5, 0, -90, -6, 1.6], ["bridge-under", 0, 4, 0, 14, -2], ["slanted-wall-arch", -10, 15, 0, 2, 0], ["slanted-wall-side", -4.5, 12.5, 65, 2, 0], ["buttresses", 13, -6, -25, 2, 0]]) {
    await page.evaluate(([x, z, floor]) => { window.__forge.theForge().groundOffset = floor + .1; window.__nswpTest.teleport(x, z); }, [x, z, floor]);
    await look(yaw, pitch);
    await page.waitForTimeout(1200);
    const eye = await page.evaluate(() => { const f = window.__forge.theForge(), seen = f.renderer.xr.isPresenting ? f.renderer.xr.getCamera() : f.camera, v = f.camera.position.clone().setFromMatrixPosition(seen.matrixWorld); f.group.worldToLocal(v); return [v.x, v.y, v.z]; });
    await page.screenshot({ path: join(SHOTS, `shape-${device}-${name}.png`) });
    console.log(`${name}: the eye is ${(eye[1] - floor).toFixed(2)} m above the floor, at ${eye.map((n) => n.toFixed(2)).join(", ")}`);
    wrong.push(...(Math.abs(eye[1] - floor - EYE) < .25 && Math.hypot(eye[0] - x, eye[2] - z) < .6 ? [] : [name + " isn't seen from a person's eyes there"]));
  }
  assert.deepEqual([...errors, ...wrong], []);
  console.log("forge-shape-pictures " + device + " ok");
} catch (e) { console.log(errors.join("\n")); throw e; } finally { await browser.close(); }
