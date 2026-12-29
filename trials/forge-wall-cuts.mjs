// A doorway drawn on a wall and pulled through it, on the normal build. Then the page again, a second browser, and a walk through.
// After node --import tsx sites/forge/build.mjs: node --import tsx trials/forge-wall-cuts.mjs
// DIST selects the build. SHOTS selects the picture directory. No account or relay.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { reveal, roomPage } from "./forge-tools.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
async function person(name, world) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  if (world) await ctx.route((u) => u.pathname === "/drawn-doorway.json", (r) => r.fulfill({ contentType: "application/json", body: world }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(name + ": " + e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(name + ": " + m.text().slice(0, 400)); });
  const settle = async () => {
    await page.waitForTimeout(140);
    await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.switching && !f.refining && !f.pending && !f.transitioning; }, null, { timeout: 30000 });
  };
  return {
    page, settle,
    async open(path) { await page.goto(origin + path, { timeout: 60000 }); 
      await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] || window.__nswpTest?.state?.["forge-open"]?.refused, null, { timeout: 30000 })
        .catch(async (e) => { throw Error(name + " never opened " + path + ": " + await page.evaluate(() => JSON.stringify({ open: window.__nswpTest?.state?.["forge-open"], text: document.body.innerText.slice(0, 300) })) + " " + errors.join(" | ") + " " + e.message.slice(0, 80)); });
      assert.equal(await page.evaluate(() => window.__nswpTest.state["forge-open"]?.refused ?? null), null);
      await settle();
    },
    async stand(x, z, yaw) { await page.evaluate(([x, z, yaw]) => { window.__forge.theForge().groundOffset = .1; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, 0); }, [x, z, yaw]); await page.waitForTimeout(400); },
    world: () => page.evaluate(() => { const f = window.__forge.theForge(), r = f.recipe(); return { root: f.root, format: r.format, cuts: r.studio.blocks[0].cuts, text: JSON.stringify(r) }; }),
    shot: async (what) => { await page.waitForTimeout(200); await page.screenshot({ path: join(SHOTS, "wall-cuts-" + what + ".png") }); },
  };
}
/** Presses the key to walk and says how far along x it went. */
async function walk({ page }, ms) {
  const at = () => page.evaluate(() => { const f = window.__forge.theForge(), v = f.camera.getWorldPosition(f.camera.position.clone()); f.group.worldToLocal(v); return v.x; });
  const from = await at();
  await page.keyboard.down("w"); await page.waitForTimeout(ms); await page.keyboard.up("w"); await page.waitForTimeout(200);
  return [from, await at()];
}
try {
  const maker = await person("maker"), { page, settle } = maker;
  await maker.open("/?example=cabin-cuts");
  const before = (await maker.world()).cuts.length;
  await maker.stand(-2, -1.25, 90);
  const dock = page.getByLabel("Forge workspace", { exact: true }), panel = page.getByLabel("Forge inspector", { exact: true });
  const at = (x, y, z) => page.evaluate((p) => {
    const f = window.__forge.theForge(), r = f.renderer.domElement.getBoundingClientRect(), v = f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
    return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2];
  }, [x, y, z]);
  const drag = async (from, to) => { const a = await at(...from), b = await at(...to); await page.mouse.move(...a); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6); await page.mouse.up(); await settle(); };
  await reveal(dock, "Select");
  await dock.locator('[data-tool="Select"]').click();
  await page.mouse.click(...await at(-4.8, 1.2, -1.25)); await settle();
  if (!await panel.locator(".build-tabs, .folds").first().isVisible()) { await reveal(dock, "Surfaces"); await dock.locator('[data-tool="Surfaces"]').click(); await settle(); }
  await roomPage(panel, "Draw & pull");
  await maker.shot("1-the-page");
  await panel.locator('[data-id="fg-skin-draw-Rectangle"]').click(); await settle();
  // The line about the account lies over the foot of the wall for its first 20 seconds.
  await dock.locator(".told").waitFor({ state: "hidden", timeout: 30000 });
  await drag([-4.8, .15, -1.7], [-4.8, 2.1, -.8]);
  await maker.shot("2-drawn");
  await drag([-4.8, 1.5, -1.25], [-4.8, .5, -1.25]);
  await maker.shot("3-pulled-through");
  const made = await maker.world();
  assert.equal(made.format, 32);
  assert.equal(made.cuts.length, before + 1);
  console.log("drawn and pulled: " + JSON.stringify(made.cuts.at(-1)));

  await page.reload(); // The address is still the example's: the drawing itself comes back by "resume".
  await maker.open("/?resume=1");
  const again = await maker.world();
  assert.equal(again.root, made.root);
  assert.deepEqual(again.cuts, made.cuts);
  console.log("opened again: the same world");

  const guest = await person("second browser", made.text);
  await guest.open("/?recipe=/drawn-doorway.json");
  assert.equal((await guest.world()).root, made.root);
  await guest.page.getByRole("button", { name: "Explore", exact: true }).first().click(); await guest.settle();
  await guest.stand(-3, -1.25, 90);
  await guest.shot("4-second-browser");
  const [from, to] = await walk(guest, 1600);
  console.log("walked through from " + from.toFixed(2) + " to " + to.toFixed(2));
  assert.ok(to < -5.3, "It didn't get through the wall");
  await guest.shot("5-outside");
  await guest.stand(-3, -2.6, 90);
  const [, stopped] = await walk(guest, 1600);
  console.log("beside it the wall holds at " + stopped.toFixed(2));
  assert.ok(stopped > -4.9, "The wall beside the doorway let somebody through");
  assert.deepEqual(errors, []);
  console.log("forge-wall-cuts ok");
} finally {
  await browser.close();
}
