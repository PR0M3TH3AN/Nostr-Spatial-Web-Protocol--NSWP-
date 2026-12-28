// The Path tool on a large map: 500 m straight and 300 m winding at 3 m width, on flat land, over a hill and across a hollow, drawn
// with the mouse from above and on foot. Each is one path: one Undo, one material, one delete. Another orange path and an orange wall stay as they are.
// node --import tsx trials/forge-long-paths.mjs [draw] [paint] [lines] [headset]     (after building Forge; without a word all of them)
// DIST=<folder> another build, LIVE=<folder> an older build that has to open the same drawing, SHOTS=<folder> pictures. About two minutes. Sealed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { chromium } from "playwright-core";
import { piecesOf, whole as paths } from "../sites/forge/src/voxel/long-path.ts";
import { newRecipe, normalize as checked, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { knots, rail, sides, worldPoint } from "../sites/forge/src/voxel/sketch.ts";
import { footprint, studio } from "../sites/forge/src/voxel/studio.ts";
import { openPart, pressTool } from "./forge-tools.mjs";
import { original } from "../sites/forge/src/catalog.ts";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), LIVE = process.env.LIVE, site = "https://forge.bitblocks.network";
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const parts = process.argv.slice(2).filter((a) => !a.startsWith("--")), wants = (p) => !parts.length || parts.includes(p);
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-long-paths: over 4 minutes"); process.exit(2); }, 240000).unref();

// A hill of 15 m at the back and a hollow of 10 m in front, both 120 m wide.
const lift = (id, op, z, height) => ({ id, op, radiusMm: 32000, pointsMm: [[-40000, 4000, z], [40000, 4000, z]], profile: { curve: "round", core: 20, height, noise: 0, scale: 8000, pitchMm: 1000 } });
const land = checked({ ...newRecipe(7, 640), terrain: { heightMm: 0 }, edits: [lift(1, "add", -90000, 15000), lift(2, "dig", 90000, 10000)], studio: { ...studio(), surface: "natural" } });
const worlds = { "/land.json": recipeText(land) };
const winding = (z, long = 300) => Array.from({ length: long / 2 + 1 }, (_, i) => [i * 2 - long / 2, z + 5 * Math.sin((i / 20) * 2 * Math.PI)]);
const straight = Array.from({ length: 101 }, (_, i) => [i * 5 - 250, 20]);

let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
const errors = [], shaders = [];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function open(name, { dist = DIST, headset = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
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
  check("ready: " + name + (dist === DIST ? "" : " in the older Forge"), await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled();
  const dock = page.getByLabel("Forge workspace"), panel = page.getByLabel("Forge inspector", { exact: true });
  const above = async (x, z, wide) => {
    // Opening the view from above takes a moment, and frames the whole map when it is done.
    await ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await until(() => ev(() => { const f = window.__forge.it(); return f.view.active && !f.switching; }), 8000); await settled();
    await ev(([x, z, wide]) => { const f = window.__forge.it(); f.view.fit(f.camera, false); f.view.zoom(x, f.blockout.soil(x * 1000, z * 1000) / 1000, z, f.view.model.scale.x * 640 / wide, [0, 4, 0]); }, [x, z, wide]);
    await page.waitForTimeout(500); await settled();
  };
  const spot = (x, z) => ev(([x, z]) => { const f = window.__forge.it(), V = f.camera.position.constructor, y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000; f.group.updateMatrixWorld(true); const v = f.group.localToWorld(new V(x, y, z)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, [x, z]);
  return { ctx, page, ev, until, settled, above, spot, dock, panel,
    pic: async (n) => { const path = join(SHOTS, "long-path-" + n + ".png"); await page.screenshot({ path }); console.log("     " + path); },
    tool: async (n) => { await pressTool(dock, n); await settled(); },
    run: async (id, value) => { await ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]); await settled(); },
    blocks: () => ev(() => window.__forge.it().blockout.state.blocks),
    text: () => ev(() => JSON.stringify(window.__forge.it().recipe())),
    row: (id) => ev((id) => { const r = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id), say = (v) => typeof v === "function" ? v() : v; return r ? { label: say(r.label), hidden: !!say(r.hidden), on: say(r.on) } : null; }, id),
    /** Draws a line with the button held. Answers with the pictures' pace meanwhile and what the size line said. */
    async draw(line, during) {
      const at = []; for (const p of line) at.push(await spot(...p));
      await page.mouse.move(...at[0]); await page.waitForTimeout(150); await page.mouse.down();
      await ev(() => { const gaps = window.__gaps = []; let was = performance.now(); window.__watch = true; const f = (t) => { if (!window.__watch) return; const now = performance.now(); gaps.push(now - was); was = now; requestAnimationFrame(f); }; requestAnimationFrame(f); });
      for (const p of at.slice(1)) await page.mouse.move(...p);
      await page.waitForTimeout(150);
      const gaps = await ev(() => { window.__watch = false; return window.__gaps.slice(1).sort((a, b) => a - b); }), said = await ev(() => window.__forge.it().blockout.dimensions);
      await during?.();
      const go = await ev(() => performance.now()); await page.mouse.up(); await settled();
      return { said, pictures: gaps.length, middle: +gaps[gaps.length >> 1]?.toFixed(1), longest: +gaps.at(-1)?.toFixed(1) };
    },
    async stand(x, z, yaw, pitch) { await ev(() => { const f = window.__forge.it(); if (f.view.active) f.toggleView(false); }); await until(() => ev(() => !window.__forge.it().view.active), 5000); await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch]); await page.waitForTimeout(700); await settled(); },
  };
}
const edge = (b, end) => { const s = sides(rail(b), b.sketch.width, false), g = b.sketch.grades; return { rim: (end ? s.at(-1) : s[0]).map((p) => worldPoint(b, p)), top: b.y + b.h + (g ? (end ? g.at(-1) : g[0]) : 0) }; };
/** Its pieces in order, and the widest gap or step at a joint, in mm. */
const joints = (blocks, i) => {
  const line = piecesOf(blocks, i); let gap = 0, step = 0;
  for (let k = 1; k < line.length; k++) { const a = edge(blocks[line[k - 1]], true), b = edge(blocks[line[k]], false); a.rim.forEach((p, j) => (gap = Math.max(gap, Math.hypot(p[0] - b.rim[j][0], p[1] - b.rim[j][1])))); step = Math.max(step, Math.abs(a.top - b.top)); }
  return { pieces: line.length, gap: +gap.toFixed(3), step };
};
let kept;
try {
  if (wants("draw") || wants("paint")) {
    const d = await open("/land.json"), { page } = d;
    await d.above(0, 0, 640); await d.tool("Path"); await d.pic("0-panel");
    await d.run("fg-path-width", "3"); await d.run("fg-coat-orange");
    check("the panel's width is 3 m", await d.ev(() => window.__forge.it().blockout.pathWidth) === 3000);
    await d.panel.getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
    const before = await d.text(), lines = { "straight 500 m, flat": straight, "winding 300 m, over the hill": winding(-90), "winding 300 m, across the hollow": winding(90) };
    let n = 0;
    for (const [name, line] of Object.entries(lines)) {
      const was = await d.blocks(), got = await d.draw(line, () => d.pic("1-drawing-" + n)), now = await d.blocks();
      const j = joints(now, was.length), last = now[piecesOf(now, was.length).at(-1)];
      const end = worldPoint(last, knots(last).at(-1)).map((v) => v / 1000);
      check("from above: " + name, now.length > was.length && j.pieces === now.length - was.length && Math.hypot(end[0] - line.at(-1)[0], end[1] - line.at(-1)[1]) < 1, { ...got, ...j, end });
      check("  no gap and no step at its joints", j.gap <= 1 && j.step === 0, j);
      check("  no picture over 50 ms while drawing", got.longest <= 50, got.longest);
      n++;
    }
    await d.pic("2-all-from-above");
    const all = await d.text();
    await d.run("forge-undo"); await d.run("forge-undo"); await d.run("forge-undo");
    check("three times Undo takes back three paths", await d.text() === before);
    for (let i = 0; i < 3; i++) await d.run("forge-redo");
    check("and Redo brings them again", await d.text() === all);
    const joint = async (i, k) => { const b = await d.blocks(), line = piecesOf(b, i), p = edge(b[line[k]], true).rim; return [(p[0][0] + p[1][0]) / 2000, (p[0][1] + p[1][1]) / 2000]; };
    const starts = []; { const b = await d.blocks(), seen = new Set(); b.forEach((_, i) => { if (!seen.has(i)) { piecesOf(b, i).forEach((k) => seen.add(k)); starts.push(i); } }); }
    if (wants("draw")) {
      for (const [k, name] of ["flat", "hill", "hollow"].entries()) {
        const [x, z] = await joint(starts[k], Math.floor(piecesOf(await d.blocks(), starts[k]).length / 2) - 1);
        await d.above(x, z, 40); await d.pic("3-joint-above-" + name);
        await d.stand(x - 5, z + (k ? 0 : 0), -90, -14); await d.pic("4-joint-on-foot-" + name);
      }
      // On foot, at full size: a winding path over the ground in front of one.
      await d.stand(-30, 50, -90, -9); if (await d.ev(() => window.__forge.it().blockout.tool) !== "path") await d.tool("Path"); await d.panel.getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
      const was = (await d.blocks()).length, foot = Array.from({ length: 50 }, (_, i) => [-25 + i, 50 + 1.6 * Math.sin(i / 5)]), got = await d.draw(foot, () => d.pic("5-drawing-on-foot")), b = await d.blocks();
      check("on foot, at full size", b.length > was, { ...got, ...joints(b, was) }); await d.pic("6-drawn-on-foot");
      await d.run("forge-undo");
      check("no picture over 50 ms while drawing on foot", got.longest <= 50, got.longest);
    }
    if (wants("paint")) {
      await d.ev((wall) => { const f = window.__forge.it(), s = structuredClone(f.blockout.state); s.blocks.push(wall); return f.change(s); }, footprint("wall", [-6, 4, 28], [6, 4, 28], 500, 3000, 200, "orange")); await d.settled();
      const b = await d.blocks(), wall = b.length - 1, chosen = piecesOf(b, starts[0]);
      check("the wall stands and is orange", b[wall].type === "wall" && b[wall].finish === "orange" && paths(b).length === 4, paths(b).length);
      await d.above(-20, 22, 60); await d.tool("Select"); await page.mouse.click(...await d.spot(-20, 20)); await d.settled();
      check("a press chooses the whole path", (await d.ev(() => window.__forge.it().blockout.chosenPieces)).length === chosen.length);
      if (!await d.panel.isVisible()) await d.ev(() => window.__forge.it().openInspector?.());
      await openPart(d.panel, "Material"); await d.settled(); await d.pic("7-panel-material");
      const link = await d.row("fg-coat-link-edit"); check("the shared material is a press of its own that says how many it changes", /^Change all 4 orange pieces/.test(link?.label ?? ""), link);
      await d.panel.locator('[data-id="fg-coat-stone"]').first().click(); await d.settled();
      const now = await d.blocks();
      check("Stone goes on every piece of this path", chosen.every((i) => now[i].cladding === "stone"));
      check("the other two paths and the wall are as they were", now.every((p, i) => chosen.includes(i) || JSON.stringify(p) === JSON.stringify(b[i])));
      await d.pic("8-stone-on-one"); await d.stand(-32, 24, -75, -12); await d.pic("9-stone-on-foot");
      kept = await d.text(); worlds["/kept.json"] = recipeText(checked(JSON.parse(kept)));
      await d.above(-20, 22, 60); await page.mouse.click(...await d.spot(-20, 20)); await d.settled(); await page.keyboard.press("Delete"); await d.settled();
      check("Delete takes the whole path, and nothing else", (await d.blocks()).length === now.length - chosen.length);
      await d.run("forge-undo"); check("one Undo brings it back", await d.text() === kept);
    }
    await d.ctx.close();
    if (kept) for (const dist of [DIST, ...(LIVE ? [LIVE] : [])]) {
      const o = await open("/kept.json", { dist });
      check("opened again, every piece is the same" + (dist === DIST ? "" : " in the older Forge"), isDeepStrictEqual(await o.blocks(), JSON.parse(worlds["/kept.json"]).studio.blocks));
      await o.above(-20, 22, 60); await o.pic(dist === DIST ? "10-opened-again" : "11-in-the-older-forge"); await o.ctx.close();
    }
  }
  if (wants("lines")) {
    // Brick on the shared orange: no planning lines on the path, in the editor or on a walk. The plain gray wall and ground keep theirs.
    const wall = { ...footprint("wall", [-4, 4, 14], [8, 4, 14], 500, 3000, 200, "gray") };
    const bricks = checked({ ...land, edits: [{ ...land.edits[0], pointsMm: [[60000, 4000, -30000], [100000, 4000, -30000]], profile: { ...land.edits[0].profile, height: 9000 } }], studio: { ...land.studio, surface: "gray", blocks: [wall], paint: { ...original, finishes: { orange: { pattern: "brick", scale: 150, mix: 70, color: 0x8a4b32, tint: 0x2f2a26, bump: 30 } } } } });
    worlds["/bricks.json"] = recipeText(bricks);
    const d = await open("/bricks.json"), { page } = d;
    await d.above(20, 8, 90); await d.tool("Path"); await d.run("fg-path-width", "3"); await d.run("fg-coat-orange"); await d.panel.getByRole("button", { name: "Close", exact: true }).click().catch(() => {});
    // Two drawings, the second from the end of the first and up the slope: Adam's own case.
    const first = Array.from({ length: 41 }, (_, i) => [i - 20, 8]), second = Array.from({ length: 41 }, (_, i) => [20.6 + i * .8, 8.3 - (i / 9) ** 2]);
    await d.draw(first); const one = (await d.blocks()).length; await d.draw(second); const b = await d.blocks();
    const j = joints(b, 1), old = !!process.env.OLD; console.log("     pieces", one, b.length, JSON.stringify(j));
    if (!old) check("a second drawing from the end of the first goes on as the same path", j.pieces === b.length - 1 && j.gap <= 1 && j.step === 0, j);
    const under = await d.ev(() => { const f = window.__forge.it(); return [f.blockout.soil(21000, 8000) / 1000, f.blockout.soil(14000, 8000) / 1000]; });
    /** How many of a thousand points of this part of the picture change when "Measurements" is switched off. */
    const lines = async (name, box) => {
      const shots = []; for (const on of [1, 0]) { await d.ev((on) => { window.__forge.it().blockout.guides.value = on; }, on); await page.waitForTimeout(300); shots.push((await page.screenshot({ clip: box })).toString("base64")); }
      await d.ev(() => { window.__forge.it().blockout.guides.value = 1; });
      const n = await page.evaluate(async (two) => { const [p, q] = await Promise.all(two.map(async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; })); let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(...[0, 1, 2].map((k) => Math.abs(p[i + k] - q[i + k]))) > 8) n++; return n / (p.length / 4) * 1000; }, shots);
      console.log("     lines on " + name + ":", n.toFixed(1), "of 1000"); return n;
    };
    const at = async (x, y, z) => { const [u, v] = await d.ev(([x, y, z]) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.group.updateMatrixWorld(true); const v = f.group.localToWorld(new V(x, y, z)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, [x, y, z]); return { x: Math.round(u) - 50, y: Math.round(v) - 25, width: 100, height: 50 }; };
    await d.tool("Select"); await d.ev(() => { const b = window.__forge.it().blockout; b.pick = null; b.highlight(); });
    await d.above(8, 9, 30); await d.pic("15-brick-from-above"); check("no lines on the brick from above", old || await lines("the path, from above", await at(4, 4.04, 8)) < 2);
    await d.stand(4, 3, 180, -14); await d.pic("16-brick-on-foot-editor");
    check("no lines on the brick in the editor on foot", old || await lines("the path, on foot", await at(4, 4.04, 7.6)) < 2);
    check("the plain wall keeps them", await lines("the plain wall", await at(4, 5.6, 14)) > 10);
    await d.stand(17, 9, -80, -20); await d.pic("17-seam-in-the-editor"); await d.stand(24.5, 4, 180, -40); await d.pic("18-seam-from-the-side");
    await d.run("fg-explore"); await page.waitForTimeout(800); await d.ev(() => { window.__nswpTest.teleport(17, 9); window.__nswpTest.face(-80, -20); }); await page.waitForTimeout(900); await d.pic("19-walking");
    await d.ev(() => { window.__nswpTest.teleport(4, 3); window.__nswpTest.face(180, -14); }); await page.waitForTimeout(900); await d.pic("20-walking-beside-the-wall"); console.log("     ground", under.join(" "));
    await d.ctx.close();
  }
  if (wants("headset")) {
    if (!worlds["/kept.json"]) {
      const { layPath, likePath } = await import("../sites/forge/src/voxel/long-path.ts");
      const long = (z) => layPath(Array.from({ length: 16 }, (_, i) => [(i - 7) * 20000, z * 1000]), { like: likePath(3000, 4000, "orange"), half: 320000, tall: true, room: 256 }).blocks;
      worlds["/kept.json"] = recipeText(checked({ ...land, studio: { ...land.studio, blocks: [...long(0), ...long(20), footprint("wall", [-6, 4, 28], [6, 4, 28], 500, 3000, 200, "orange")] } }));
    }
    const v = await open("/kept.json", { headset: true });
    await v.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
    check("in the made-up headset", await v.until(() => v.ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await v.page.waitForTimeout(1500);
    const all = await v.blocks(), orange = all.findIndex((b) => b.type === "floor" && b.finish === "orange" && !b.cladding);
    await v.ev((i) => { const f = window.__forge.it(); f.setMode("off", "select"); f.blockout.pick = { index: i, light: false }; f.blockout.highlight(); }, orange); await v.page.waitForTimeout(500);
    await v.ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); }); await v.page.waitForTimeout(1200);
    const say = () => v.ev(() => window.__nswpTest.console.describe()), press = async (l) => { const ok = await v.ev((l) => window.__nswpTest.console.pressLabelled(l), l); await v.page.waitForTimeout(600); await v.settled(); return ok; };
    for (let i = 0; i < 3 && !(await say()).open; i++) await press("Forge");
    await press("Build"); await v.pic("12-wrist"); { const said = JSON.stringify((await say()).lines); check("the wrist measures the whole path", /path · [235]\d\d/.test(said), said); } console.log("     wrist:", JSON.stringify(await say()).slice(0, 900));
    check("its page for the chosen thing's material opens", await press("Selected material ›")); await v.pic("13-wrist-material");
    const shown = JSON.stringify(await say()); check("the wrist says how many the shared one changes", /Change all \d+ orange pieces/.test(shown), shown.slice(0, 900));
    check("Stone on the wrist", await press("Stone")); const now = await v.blocks(), mine = piecesOf(all, orange);
    check("it goes on this path only", mine.every((i) => now[i].cladding === "stone") && now.every((p, i) => mine.includes(i) || JSON.stringify(p) === JSON.stringify(all[i])), mine.length); await v.pic("14-wrist-stone");
    await v.ctx.close();
  }
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 1200)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
