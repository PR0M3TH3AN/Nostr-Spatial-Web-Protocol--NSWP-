// Giving one piece a pattern of its own by hand (world format 47): Brick on one of two orange paths, its settings, Undo, the way back,
// one face of a room, two walls, and the same on the wrist in a made-up headset.
// node --import tsx trials/forge-own-look-writer.mjs [desk] [headset]     (after building Forge with --own-looks; without a word both)
// DIST=<folder> another build, SHOTS=<folder> pictures. About a minute. Sealed.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { newRecipe, normalize as checked, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { trace } from "../sites/forge/src/voxel/sketch.ts";
import { footprint, studio } from "../sites/forge/src/voxel/studio.ts";
import { openPart, pressTool } from "./forge-tools.mjs";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), site = "https://forge.bitblocks.network";
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const parts = process.argv.slice(2).filter((a) => !a.startsWith("--")), wants = (p) => !parts.length || parts.includes(p);
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-own-look-writer: over 4 minutes"); process.exit(2); }, 240000).unref();

const path = (points) => trace("path", points, 4000, 3000, 200, "orange", 3000), wall = (x, z) => footprint("wall", [x, 4, z], [x + 6, 4, z], 500, 3000, 200, "orange");
const blocks = [path([[-18000, 6000], [-9000, 7500], [0, 6000]]), path([[0, 6000], [9000, 4500], [12500, 9000]]), path([[-20000, 13000], [-10000, 15000], [0, 13000], [9000, 15000]]), wall(-9, 0), wall(-3, -4), footprint("room", [16, 4, -4], [24, 4, 3], 500, 3000, 200, "gray")];
const worlds = { "/plain.json": recipeText(checked({ ...newRecipe(7), terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural", blocks } })) };

let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
const errors = [], shaders = [];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function open(name, { headset = false, size = [1600, 1000] } = {}) {
  const dist = DIST;
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, serviceWorkers: "block" });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== site) return route.abort();
    if (worlds[url.pathname]) return route.fulfill({ status: 200, contentType: "application/json", body: worlds[url.pathname] });
    const on = normalize(join(dist, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    let body = readFileSync(on);
    if (url.pathname === "/app.js") { const js = body.toString("utf8"); body = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (body === js) throw Error("the engine wasn't found in app.js"); }
    return route.fulfill({ status: 200, contentType: types[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(url.pathname), body });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a);
  page.setDefaultTimeout(12000);
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(80)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const settled = async () => { await page.waitForTimeout(250); return until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 20000); };
  await page.goto(site + "/?recipe=" + name);
  check("ready: " + name, await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled();
  const dock = page.getByLabel("Forge workspace"), panel = page.getByLabel("Forge inspector", { exact: true });
  const above = async (x, z, wide) => {
    // Opening the view from above takes a moment, and frames the whole map when it is done.
    await ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await until(() => ev(() => { const f = window.__forge.it(); return f.view.active && !f.switching; }), 8000); await settled();
    await ev(([x, z, wide]) => { const f = window.__forge.it(); f.view.fit(f.camera, false); f.view.zoom(x, f.blockout.soil(x * 1000, z * 1000) / 1000, z, f.view.model.scale.x * (f.recipe().boundsMm[3] / 500) / wide, [0, 4, 0]); }, [x, z, wide]);
    await page.waitForTimeout(500); await settled();
  };
  const spot = (x, z) => ev(([x, z]) => { const f = window.__forge.it(), V = f.camera.position.constructor, y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000; f.group.updateMatrixWorld(true); const v = f.group.localToWorld(new V(x, y, z)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, [x, z]);
  return { ctx, page, ev, until, settled, above, spot, dock, panel,
    pic: async (n) => { const path = join(SHOTS, "own-look-writer-" + n + ".png"); await page.screenshot({ path }); console.log("     " + path); },
    tool: async (n) => { await pressTool(dock, n); await settled(); },
    run: async (id, value) => { await ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]); await settled(); },
    blocks: () => ev(() => window.__forge.it().blockout.state.blocks),
    text: () => ev(() => JSON.stringify(window.__forge.it().recipe())),
    row: (id) => ev((id) => { const r = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id), say = (v) => typeof v === "function" ? v() : v; return r ? { label: say(r.label), hidden: !!say(r.hidden), on: say(r.on) } : null; }, id),
    async stand(x, z, yaw, pitch) { await ev(() => { const f = window.__forge.it(); if (f.view.active) f.toggleView(false); }); await until(() => ev(() => !window.__forge.it().view.active), 5000); await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch]); await page.waitForTimeout(700); await settled(); },
  };
}
const others = (now, was, mine) => now.length === was.length && now.every((p, i) => mine.includes(i) || JSON.stringify(p) === JSON.stringify(was[i]));
try {
  if (wants("desk")) for (const size of [[1600, 1000], [1366, 768]]) {
    const small = size[0] < 1600, d = await open("/plain.json", { size }), { page, panel } = d, name = (n) => n + (small ? "-1366" : "");
    const was = await d.blocks(), first = await d.text(), row = (id) => panel.locator(`[data-id="${id}"]`).first(), type = async (id, v) => { await row(id).fill(v); await row(id).press("Enter"); await d.settled(); };
    await d.above(-6, 8, 40); await d.tool("Select"); await page.mouse.click(...await d.spot(-13.5, 7.1)); await d.settled();
    if (!await panel.isVisible()) await d.ev(() => window.__forge.it().openInspector?.());
    await openPart(panel, "Material"); await d.settled(); await d.pic(name("1-before"));
    await row("fg-coat-brick").click(); await d.settled(); let now = await d.blocks();
    check("Brick goes on the whole chosen path, in brick's color", [0, 1].every((i) => now[i].look?.pattern === "brick" && now[i].tint === 0x9a4f3a), now[0].look);
    check("the other path, the walls and the room are as they were", others(now, was, [0, 1])); await openPart(panel, "Material"); await d.pic(name("2-brick"));
    if (small) { await d.ctx.close(); continue; }
    await type("fg-coat-scale", "80"); await type("fg-coat-turn", "45"); await type("fg-coat-x", "0.3");
    now = await d.blocks(); check("size, turn and place are typed", now[0].look.scale === 80 && now[1].look.turn === 45 && now[0].look.x === 300, now[1].look);
    await d.run("fg-coat-joint", "#303030"); await d.run("fg-coat-tint", "#b0a090"); await d.pic("3-settings"); await d.stand(-13, 11, 0, -30); await d.pic("4-on-foot");
    const made = await d.text(); for (let i = 0; i < 6; i++) await d.run("forge-undo");
    check("six times Undo, and every byte is as before", await d.text() === first); for (let i = 0; i < 6; i++) await d.run("forge-redo"); check("Redo brings it again", await d.text() === made);
    await d.above(-6, 8, 40); await page.mouse.click(...await d.spot(-13.5, 7.1)); await d.settled(); if (!await panel.isVisible()) await d.ev(() => window.__forge.it().openInspector?.()); await openPart(panel, "Material");
    for (const [v, p] of [["planks", "planks"], ["cells", "cells"]]) { await row("fg-coat-pattern").selectOption(v); await d.settled(); await openPart(panel, "Material"); check("the list gives it " + v, (await d.blocks())[1].look?.pattern === p); await d.pic("5-" + v); }
    await d.run("fg-coat-tint", "#9a4f3a"); await row("fg-coat-pattern").selectOption("none"); await d.settled(); now = await d.blocks();
    check("None takes it off, and the path is what it was", JSON.stringify(now) === JSON.stringify(was), now[0].look);
    // One face of a room, and two walls.
    const choose = (i) => d.ev((i) => { const f = window.__forge.it(); f.setMode("off", "select"); f.blockout.pick = { index: i, light: false }; f.blockout.highlight(); f.openInspector?.(); }, i);
    await choose(5); await d.settled(); await d.run("fg-skin-face-2"); await d.run("fg-skin-side-out"); await d.run("fg-skin-look-brick"); now = await d.blocks();
    check("Brick for a single wall is real bricks now", now[5].skins?.length === 1 && now[5].skins[0].pattern === "brick", now[5].skins); await d.run("fg-skin-more"); await d.pic("6-one-face-panel"); await d.stand(20, 9, 0, 0); await d.pic("7-one-face");
    await choose(3); await d.run("fg-coat-pattern-brick"); await choose(4); await d.run("fg-coat-pattern-brick");
    await d.stand(-3, 7, 0, 0); await d.pic("8-two-walls"); worlds["/kept.json"] = await d.text(); const kept = await d.blocks(); await d.ctx.close();
    const o = await open("/kept.json"); check("opened again, everything is the same", JSON.stringify(await o.blocks()) === JSON.stringify(kept)); await o.ctx.close();
  }
  if (wants("headset")) {
    const v = await open("/plain.json", { headset: true });
    await v.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    check("in the made-up headset", await v.until(() => v.ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await v.page.waitForTimeout(1500);
    const was = await v.blocks();
    await v.ev(() => { const f = window.__forge.it(); f.setMode("off", "select"); f.blockout.pick = { index: 0, light: false }; f.blockout.highlight(); }); await v.page.waitForTimeout(500);
    await v.ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); }); await v.page.waitForTimeout(1200);
    const say = () => v.ev(() => window.__nswpTest.console.describe()), press = async (l) => { const ok = await v.ev((l) => window.__nswpTest.console.pressLabelled(l), l); await v.page.waitForTimeout(600); await v.settled(); return ok; };
    for (let i = 0; i < 3 && !(await say()).open; i++) await press("Forge");
    await press("Build"); check("its page for the chosen thing's material opens", await press("Selected material ›")); await v.pic("9-wrist");
    check("Brick on the wrist", await press("Brick")); const now = await v.blocks();
    check("it goes on this path only", now[0].look?.pattern === "brick" && now[1].look?.pattern === "brick" && others(now, was, [0, 1]), now[0].look); await v.pic("10-wrist-brick");
    console.log("     wrist:", JSON.stringify(await say()).slice(0, 1200)); await v.ctx.close();
  }
} catch (e) { check("the trial ran to its end", false, String(e.stack ?? e)); }
check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
await browser.close(); console.log(bad ? bad + " red" : "all green"); process.exit(bad ? 1 : 0);
