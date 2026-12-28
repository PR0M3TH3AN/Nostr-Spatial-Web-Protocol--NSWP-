import { chromium } from "playwright-core";
import { join } from "node:path";
import { GRAPHICS, SOFTWARE, SEALED } from "./lib.mjs";
import { guardRoom, newShadows, picture } from "./forge-atmosphere-page.mjs";
const out = process.argv[2], b = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.SOFT ? SOFTWARE : GRAPHICS), "--mute-audio"] });
const dim = { lamps: "evening", flicker: "steady", typed: "m", comfort: "gentle", tube: "full", shafts: 25, spot: "full", mask: "leaves", window: "full", dust: "full", deskLamp: true };
const full = { grain: true, depth: true, relief: true, damage: "shapes", mirror: "off", cheaper: false, distance: 100 }, off = { ...full, grain: false, depth: false, relief: false, damage: "off" };
const V = [["a1", 6.98,1.56,5.94,204,0,52], ["a2", 6.76,1.56,6.12,234,0,52], ["a3", 6.65,1.56,6.44,270,0,52], ["a4", 6.76,1.56,6.76,306,0,52], ["a5", 6.98,1.56,6.94,336,0,52], ["a6", 6.85,1.14,6.44,270,50,52],
  ["h1", 7.13,1.53,6.38,204,0,34], ["h2", 7.06,1.53,6.44,234,0,34], ["h3", 7.03,1.53,6.54,270,0,34], ["h4", 7.06,1.53,6.64,306,0,34],
  ["j1", 7.12,1.75,5.97,204,0,40], ["j2", 7.04,1.75,6.03,234,0,40], ["j3", 7.00,1.75,6.15,270,0,40], ["j4", 7.04,1.75,6.27,306,0,40]];
try {
  const ctx = await b.newContext({ serviceWorkers: "block", viewport: process.env.SOFT ? { width: 420, height: 280 } : { width: 1000, height: 666 } });
  const { page, errors } = await guardRoom(ctx, process.env.DIST ?? "sites/forge/dist");
  await page.evaluate(() => { const k = window.__nswpTest; k.teleport(6.3, 6.5); k.face(270, 0); }); if (!process.env.QUICK) await newShadows(page, dim, 80000);
  await page.evaluate(() => {
    const r = window.__forge.theForge().renderer, own = r.render;
    r.render = function (scene, c) {
      const w = window.__at;
      if (w && c.isPerspectiveCamera && c === window.__forge.theForge().camera) {
        c.matrixWorldAutoUpdate = true; c.updateWorldMatrix(true, false); c.matrixWorldAutoUpdate = false;
        c.matrixWorld.elements[12] = w[0]; c.matrixWorld.elements[13] = w[1]; c.matrixWorld.elements[14] = w[2]; c.matrixWorldInverse.copy(c.matrixWorld).invert();
        if (c.fov !== w[3]) { c.fov = w[3]; c.updateProjectionMatrix(); }
      }
      return own.call(r, scene, c);
    };
  });
  const shot = async ([name, x, y, z, yaw, pitch, fov], set, tag = "") => {
    await page.evaluate(([x, y, z, yaw, pitch, fov, s]) => { const k = window.__nswpTest; k.teleport(Math.min(x, 6.8), z); k.face(yaw, pitch); window.__at = [x, y, z, fov]; const c = window.__forge.theForge().group.userData.close; c.on = true; c.held = s; }, [x, y, z, yaw, pitch, fov, set]);
    await page.waitForFunction((s) => !!window.__forge.theForge().group.userData.close.room?.ready(s), set, { timeout: 40000, polling: 200 });
    await page.waitForTimeout(450); await picture(page, join(out, name + tag + ".png"));
  };
  const plain = async (v, tag) => { await page.evaluate(([x, y, z, yaw, pitch, fov]) => { const k = window.__nswpTest; k.teleport(Math.min(x, 6.8), z); k.face(yaw, pitch); window.__at = [x, y, z, fov]; }, v.slice(1)); await page.waitForTimeout(process.env.SOFT ? 9000 : 2500); await picture(page, join(out, v[0] + tag + ".png")); };
  await shot(V[2], full, process.env.TAG); await shot(V[8], full, process.env.TAG); await shot(V[9], full, process.env.TAG);
  console.log(await page.evaluate(() => { const f = window.__forge.theForge(), c = f.camera.position; return JSON.stringify({ cam: c.toArray(), fine: f.blockout.coatings.fine?.on, closeSheets: f.blockout.coatings.fine?.close?.on }); }));
  console.log("errors:", errors.length ? [...new Set(errors)].slice(0, 3) : "none");
} finally { await b.close(); }
