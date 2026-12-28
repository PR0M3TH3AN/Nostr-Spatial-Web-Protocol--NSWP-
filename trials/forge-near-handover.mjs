// The sharp lamp shadow of the guard room handed from one lamp to the other with the view held still, frame by frame.
//
//   LOCAL_HOST=127.0.0.1 sh scripts/heavy.sh node trials/forge-near-handover.mjs [dist] [out]
//
// Every frame is held against the ones before and after the whole change. A pixel well below both is a flash.
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/new-shadows");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1128, height: 752 }, deviceScaleFactor: 1 });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  const page = await ctx.newPage(), errors = [], result = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGL|shader error|GL_INVALID|CONTEXT_LOST_WEBGL/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(origin + "/?tour=guard&light=old");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-tour"] === "guard", null, { timeout: 60000 });
  await page.waitForFunction(() => window.__forge.theForge().blockout.coatings.shade.rooms.ready, null, { timeout: 30000 });
  await page.evaluate(() => { window.__forge.theForge().blockout.coatings.shade.rooms.sharp = true; });
  await page.waitForFunction(() => { const r = window.__forge.theForge().blockout.coatings.shade.rooms; return r.mask.lighted && r.near.ready; }, null, { timeout: 300000 });
  for (const [name, x, z, yaw, pitch] of [["bunk", 4.4, 7.2, 355, -12], ["desk", 4.5, 6.9, 285, -18]]) {
    const said = await page.evaluate(async ({ x, z, yaw, pitch }) => {
      const f = window.__forge.theForge(), kit = window.__nswpTest, b = f.blockout, rooms = b.coatings.shade.rooms, near = rooms.near, r = f.renderer, gl = r.getContext(), draw = r.render;
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      let root = b.boxes, last = null, want = false;
      while (root.parent) root = root.parent;
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      r.render = function (scene, camera) {
        draw.call(r, scene, camera);
        if (scene !== root || r.getRenderTarget() || !want) return;
        last = new Uint8Array(4 * w * h);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, last);
      };
      // The room has one lamp that is sharp. The other end is the lamp that takes over on the way out.
      const here = rooms.mask.baked.pages[0].lamps, lamps = [here.find((l) => !rooms.mask.tube(l)), [...b.roomOwners].find((l) => l >= 0 && !here.includes(l))], choose = Object.getPrototypeOf(near).choose;
      try {
        kit.teleport(x, z); kit.face(yaw, pitch);
        near.choose = () => lamps[0];
        for (let i = 0; i < 90; i++) await frame();
        want = true; await frame(); await frame();
        if (near.owner !== lamps[0] || lamps[1] === undefined) throw Error(`No two lamps to change between: ${near.owner}, ${lamps}, ${[...b.roomOwners]}`);
        const before = last, seen = [];
        near.choose = () => lamps[1];
        for (let i = 0; i < 200 && (near.owner !== lamps[1] || !near.ready || seen.length < 20); i++) { await frame(); seen.push([last, near.owner, near.strength]); }
        if (near.owner !== lamps[1]) throw Error("The lamp never changed.");
        await frame(); await frame();
        const after = last;
        let worst = 0, dip = 0, state = null;
        for (const [one, owner, strength] of seen) {
          let bad = 0, sum = 0;
          for (let i = 0; i < one.length; i += 4) {
            const d = Math.max(Math.min(before[i], after[i]) - one[i], Math.min(before[i + 1], after[i + 1]) - one[i + 1], Math.min(before[i + 2], after[i + 2]) - one[i + 2]);
            if (d > 25) bad++;
            if (d > 0) sum += d;
          }
          if (400 * bad / one.length > worst) { worst = 400 * bad / one.length; state = [owner, strength]; }
          dip = Math.max(dip, 4 * sum / one.length);
        }
        return { frames: seen.length, worst, dip, state };
      } finally { near.choose = choose; r.render = draw; }
    }, { x, z, yaw, pitch });
    result.push([name, said]);
    console.log(`  ${name}: in the worst of ${said.frames} frames ${said.worst.toFixed(2)}% of the picture is clearly darker than both before and after, and the whole is at most ${said.dip.toFixed(2)} of 255 darker`);
  }
  assert.deepEqual(errors, []);
  writeFileSync(join(out, "handover.json"), JSON.stringify(result));
} finally { await browser.close(); }
