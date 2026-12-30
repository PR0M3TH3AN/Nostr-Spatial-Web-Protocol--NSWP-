// The terrain material editor in a real browser: opened from Surfaces, an edge of the chart dragged with the mouse, one
// step of Undo, an area brushed onto the land, a phone, the headset menu, and what the layers cost a picture.
//
//   sh trials/forge-terrain-materials.sh                                        builds, runs this, then opens a window
//   node --import tsx trials/forge-terrain-materials.mjs [dist] [out]           the checks alone
//   node --import tsx trials/forge-terrain-materials.mjs [dist] [out] try       only the window
//
// The world is a copy of the Highlands map with nothing kept. Every host but the page itself is refused.
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { highlands } from "../sites/forge/src/highlands.ts";
import { recipeText, normalize } from "../sites/forge/src/voxel/recipe.ts";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/terrain-materials"), trying = process.argv[4] === "try";
mkdirSync(out, { recursive: true });
const hills = recipeText(normalize(highlands()));
const set = [{ material: "meadow" }, { material: "talus", slope: [26, 90] }, { material: "granite", slope: [38, 90] }, { material: "snow", slope: [0, 50], height: [12000, 384000] }];
const lines = [], say = (line) => { lines.push(line); console.log(line); writeFileSync(join(out, "summary.txt"), lines.join("\n") + "\n"); };
let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; say((ok ? "ok    " : "FAIL  ") + name + (got === undefined ? "" : "  " + JSON.stringify(got))); };

async function open(browser, options, xr = false) {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...options }), errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, dist);
  await ctx.route((u) => u.pathname === "/hills.json", (r) => r.fulfill({ contentType: "application/json", body: hills }));
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
  await page.goto(origin + "/?recipe=/hills.json");
  await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && f.openTerrain; }, undefined, { timeout: 60000 });
  // A greeting, where there is one, stands in front of everything.
  await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 1500 }).catch(() => {});
  return { ctx, page, errors };
}
const forge = (page, f, arg) => page.evaluate("(" + f + ")(window.__forge.theForge()," + JSON.stringify(arg ?? null) + ")");
const ready = (page) => page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.refining; }, undefined, { timeout: 30000 });
const layers = (page, area = 0) => forge(page, (f, area) => { const p = f.blockout.state.paint; return (area ? p?.regions?.[area - 1]?.layers : p?.layers) ?? null; }, area);
const panel = (page) => page.locator('aside[aria-label="Forge terrain materials"]');

const browser = await chromium.launch({ channel: "chrome", headless: !trying, args: [...SEALED(), ...GRAPHICS, "--mute-audio", ...(trying ? ["--start-maximized"] : [])] });
try {
  if (trying) {
    const { page } = await open(browser, { viewport: null });
    await forge(page, (f) => f.openTerrain());
    console.log("The editor is open on a copy of the Highlands map. Nothing you do there is kept.");
    console.log("Drag the white edges in the chart. Then press + Brush an area and paint on the land.");
    console.log("Later you find it under Surfaces, at Terrain material. Close the window when you're done.");
    await page.waitForEvent("close", { timeout: 0 });
  } else {
    say("Terrain material editor, build " + (() => { try { return execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { return "not known"; } })());
    // ---- At a desk
    const { ctx, page, errors } = await open(browser, { viewport: { width: 1504, height: 1003 } });
    say(await page.evaluate(() => { const gl = window.__forge.theForge().renderer.getContext(), e = gl.getExtension("WEBGL_debug_renderer_info"); return (e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || "graphics chip not known"; }));
    await ready(page);
    const before = await forge(page, (f) => f.root);
    await page.getByRole("button", { name: "Surfaces", exact: true }).first().click();
    await page.getByRole("button", { name: /^Terrain material/ }).click();
    check("Terrain material in Surfaces opens the editor", await panel(page).isVisible());
    check("opening it changes nothing", (await forge(page, (f) => f.root)) === before);
    await forge(page, (f, set) => f.terrain.use(set), set);
    await ready(page);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, "1-before.png") });
    const edge = panel(page).getByRole("slider", { name: "Lowest" }), box = await edge.boundingBox(), saved = await forge(page, (f) => f.root);
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + i * 4);
    await page.waitForTimeout(100);
    check("nothing is saved while the edge moves", (await forge(page, (f) => f.root)) === saved);
    await page.mouse.up();
    await ready(page);
    const low = (await layers(page))?.[3]?.height?.[0];
    check("letting go moves the snow line down", low < 12000, low);
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, "2-after.png") });
    await page.getByRole("button", { name: "Undo", exact: true }).first().click();
    await ready(page);
    check("one Undo brings the snow line back", (await layers(page))?.[3]?.height?.[0] === 12000);

    // How long a picture takes, each time read back so that the graphics chip has finished it.
    const cost = (kind) => forge(page, async (f, { kind, set }) => {
      const gl = f.renderer.getContext(), pixel = new Uint8Array(4), scene = f.kit.scene, camera = f.view.active ? f.editorCamera : f.camera, p = structuredClone(f.blockout.state.paint);
      delete p.layers;
      if (kind) p.layers = kind === 4 ? set : [...set, ...set].slice(0, 8);
      f.blockout.showLand(p);
      const draw = () => { const t = performance.now(); f.renderer.render(scene, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); return performance.now() - t; };
      for (let i = 0; i < 12; i++) draw();
      const times = Array.from({ length: 60 }, draw).sort((a, b) => a - b);
      return times[30];
    }, { kind, set });
    try {
      const turns = [];
      for (let i = 0; i < 3; i++) turns.push([await cost(0), await cost(4), await cost(8)]);
      const at = (n) => turns.map((t) => t[n]).sort((a, b) => a - b)[1].toFixed(2) + " ms";
      say("      one picture with the older rules " + at(0) + ", four materials " + at(1) + ", eight " + at(2));
      await forge(page, (f) => f.blockout.showLand(f.blockout.state.paint));
    } catch (e) { say("      not timed: " + String(e.message).slice(0, 200)); }

    // An area, brushed with the mouse beside the panel.
    await panel(page).getByRole("button", { name: "+ Brush an area" }).click();
    await page.waitForFunction(() => window.__forge.theForge().terrain.brushing === "paint");
    await forge(page, (f) => f.terrain.use([{ material: "desert" }, { material: "sandstone", slope: [26, 90] }]));
    await ready(page);
    await page.mouse.move(520, 620);
    await page.mouse.down();
    for (let i = 1; i <= 20; i++) { await page.mouse.move(520 + i * 14, 620 + 30 * Math.sin(i / 3)); await page.waitForTimeout(16); }
    await page.mouse.up();
    await ready(page);
    check("the brush paints the area onto the land", await forge(page, (f) => !!f.blockout.state.marks?.some((m) => m.kind === "region" && m.set === 1)));
    check("the panel stays open while brushing", await panel(page).isVisible());
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(out, "3-area.png") });
    await panel(page).getByRole("button", { name: "Done" }).click();
    check("Done puts the panel and the brush away", !(await panel(page).isVisible()) && (await forge(page, (f) => f.blockout.tool)) === null);
    check("no errors at a desk", !errors.length, errors.length ? errors : undefined);
    await ctx.close();

    // ---- On a phone
    const phone = await open(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    await forge(phone.page, (f) => f.openTerrain());
    await phone.page.waitForTimeout(800);
    const sheet = await panel(phone.page).boundingBox();
    check("on a phone it leaves the land above it in sight", sheet && sheet.y > 300 && sheet.width === 390, sheet);
    check("nothing in it is wider than the phone", await panel(phone.page).evaluate((h) => h.shadowRoot.querySelector("main").scrollWidth <= 390));
    await phone.page.screenshot({ path: join(out, "4-phone.png") });
    check("no errors on a phone", !phone.errors.length, phone.errors.length ? phone.errors : undefined);
    await phone.ctx.close();

    // ---- In a made-up headset: the same rows on the wrist.
    const vr = await open(browser, { viewport: { width: 1200, height: 800 } }, true);
    await vr.page.evaluate(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    await vr.page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
    await forge(vr.page, (f) => f.openTerrain());
    await vr.page.waitForTimeout(500);
    const rows = await vr.page.evaluate(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "forge").items.map((i) => i.id).filter((i) => i.startsWith("fg-ground-")));
    check("the wrist shows the same materials", rows.includes("fg-ground-chart") && rows.includes("fg-ground-layer-0"), rows.length);
    await vr.page.evaluate(() => window.__nswpTest.controls.run("fg-ground-slope-from", "50"));
    await vr.page.waitForTimeout(1500);
    check("a slider on the wrist saves", (await layers(vr.page))?.some((l) => l.slope?.[0] === 50));
    check("no errors in the headset", !vr.errors.length, vr.errors.length ? vr.errors : undefined);
    await vr.ctx.close();
    say(bad ? bad + " didn't pass" : "All passed");
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
