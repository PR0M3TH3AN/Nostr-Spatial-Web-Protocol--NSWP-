// The camera at the desk: the wheel from the whole map to 15 cm from a path, a rock, a wall and the underside of a bridge, begun 2 m and 60 m
// away, and back; never through a surface; F for what is chosen. And the move and turn handles against the true axes, from four sides.
// node --import tsx trials/forge-close-camera.mjs [camera] [handles]     (after building Forge; without a word both)
// DIST=<folder> another build, SHOTS=<folder> pictures. About a minute and a half. Sealed.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { newRecipe, normalize as checked, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { trace } from "../sites/forge/src/voxel/sketch.ts";
import { footprint, studio } from "../sites/forge/src/voxel/studio.ts";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), site = "https://forge.bitblocks.network";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const parts = process.argv.slice(2).filter((a) => !a.startsWith("--")), wants = (p) => !parts.length || parts.includes(p);
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-close-camera: over 4 minutes"); process.exit(2); }, 240000).unref();

const slab = { ...footprint("floor", [10, 9, -6], [22, 9, 0], 500, 3000, 200, "gray") };
const world = checked({ ...newRecipe(7), terrain: { heightMm: 0 }, edits: [{ id: 1, op: "add", radiusMm: 6000, pointsMm: [[-22000, 4000, -20000], [-14000, 4000, -20000]], profile: { curve: "round", core: 20, height: 2000, noise: 0, scale: 4000 } }],
  studio: { ...studio(), surface: "natural", blocks: [
    { ...trace("path", [[-20000, 6000], [-10000, 8000], [0, 6000], [9000, 8000]], 4000, 3000, 200, "orange", 3000), cladding: "stone", tint: 0xa59e93 },
    { ...footprint("wall", [-4, 4, 0], [2, 4, 0], 500, 3000, 200, "gray") }, slab,
    { ...footprint("room", [8, 4, 12], [14, 4, 17], 500, 3000, 200, "gray"), frame: { angle: 4500, x: 11000, z: 14500 } },
  ] } });
const worlds = { "/near.json": recipeText(world) };

let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
const errors = [], shaders = [];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function open(name, { dist = DIST } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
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
  const canvas = async () => ev(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  return { ctx, page, ev, settled, canvas,
    pic: async (n) => { const path = join(SHOTS, "close-" + n + ".png"); await page.screenshot({ path }); console.log("     " + path); },
    /** Where a place of the map is in the picture. */
    spot: (p) => ev((p) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.group.updateMatrixWorld(true); const v = f.group.localToWorld(new V(...p)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, p),
    /** How far the camera is from what lies under this point of the picture, and where it stands, in the map's metres. */
    look: (x, y) => ev(([x, y]) => { const f = window.__forge.it(), V = f.camera.position.constructor, c = document.querySelector("canvas").getBoundingClientRect(), eye = f.camera.getWorldPosition(new V()), to = new V((x - c.left) / c.width * 2 - 1, 1 - (y - c.top) / c.height * 2, .5).unproject(f.camera).sub(eye).normalize(); const hit = f.sight(eye, to), own = f.group.worldToLocal(eye.clone()); return { away: hit ? hit.distanceTo(own) : null, at: hit?.toArray(), eye: own.toArray(), ground: f.blockout.soil(Math.round(own.x * 1000), Math.round(own.z * 1000)) / 1000, grain: f.view.grain, near: f.camera.near, tilt: f.view.inclination }; }, [x, y]),
    /** Brings a place before the camera from this side, `far` metres away. */
    from: async (at, turn, tilt, far) => { await ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await until(() => ev(() => { const f = window.__forge.it(); return f.view.active && !f.switching; }), 8000); await settled(); await ev(([at, turn, tilt, far]) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.view.fit(f.camera, false); f.view.frame(f.camera, new V(...at), 1); const a = () => f.group.localToWorld(new V(...at)); f.view.orbit(a(), turn, tilt - f.view.inclination); const eye = f.camera.getWorldPosition(new V()); f.view.approach(eye, a(), f.group.worldToLocal(eye.clone()).distanceTo(new V(...at)) / far); f.view.orbit(a(), 0, tilt - f.view.inclination); f.keepNear(); }, [at, turn, tilt, far]); await page.waitForTimeout(400); await settled(); },
  };
}
try {
  if (!parts.length || parts.includes("camera")) {
    const d = await open("/near.json"), { page } = d;
    for (const [name, at, turn, tilt] of [["path", [-5, 4.04, 7], .4, .9], ["hill", [-18, 0, -20], 1, .8], ["wall", [-1, 5.5, .2], 0, 1.35], ["bridge-from-below", [16, 9, -3], .3, 1.95]]) {
      const counts = [], close = [];
      if (name === "hill") at[1] = await d.ev(() => window.__forge.it().blockout.soil(-18000, -20000) / 1000);
      for (const far of name.startsWith("bridge") ? [2, 4] : [2, 60]) {
        await d.from(at, turn, tilt, far);
        const [x, y] = await d.spot(at); await page.mouse.move(x, y);
        const first = await d.look(x, y); let steps = 0, now = first, was = first; const shares = [];
        for (; steps < 90; steps++) { await page.mouse.wheel(0, -100); await page.waitForTimeout(25); was = now; now = await d.look(x, y); if (!now.away || now.away > was.away * .995) break; if (now.away > .16) shares.push(was.away / now.away); }
        await d.settled(); counts.push([first.away?.toFixed(2), steps]); close.push(now.away);
        if (far === 2 || far === 4) await d.pic(name);
        check(name + ", from " + far + " m: 15 cm away, each step by the same share", now.away > .13 && now.away < .17 && Math.max(...shares) / Math.min(...shares) < 1.05, { first: first.away, last: now.away, steps, least: Math.min(...shares).toFixed(3), most: Math.max(...shares).toFixed(3), near: now.near });
        check(name + ": the camera is above the ground", now.eye[1] > now.ground - .001 || at[1] < now.ground, { eye: now.eye[1], ground: now.ground });
        const back = Math.log(first.away / now.away) / .15; for (let i = 0; i < Math.floor(back); i++) { await page.mouse.wheel(0, 100); await page.waitForTimeout(15); }
        await d.settled(); const end = await d.look(x, y);
        check(name + ": the way back ends where it began", end.away && Math.abs(Math.log(end.away / first.away)) < .2, { first: first.away, end: end.away });
      }
      console.log("     " + name + ": steps", JSON.stringify(counts));
    }
    // Close to a wall, turning the view and dragging it never lets the camera in.
    await d.from([-1, 5.5, .2], 0, 1.35, .6); const [cx, cy] = await d.spot([-1, 5.5, .2]); let least = Infinity;
    for (const [dx, dy] of [[300, 0], [-600, 0], [0, 300], [0, -500], [400, -300]]) { await page.mouse.move(cx, cy); await page.mouse.down({ button: "right" }); for (let i = 1; i <= 10; i++) { await page.mouse.move(cx + dx * i / 10, cy + dy * i / 10); const n = await d.look(cx, cy); least = Math.min(least, n.eye[1] - n.ground); const [x, , z] = n.eye; if (x > -4 && x < 2 && z > -.1 && z < .1 && n.eye[1] < 7) least = -9; } await page.mouse.up({ button: "right" }); }
    check("turned about close by, the camera stays out of the ground and the wall", least > 0, least); await d.pic("turned-low");
    // What is chosen, with F; and again for the whole map.
    await d.ev(() => { const f = window.__forge.it(); f.blockout.tool = "select"; f.blockout.pick = { light: false, index: 3 }; f.blockout.highlight(); f.kit.controls.add(); }); await d.settled();
    await page.keyboard.press("f"); await d.settled(); const [bx, by, bw, bh] = await d.canvas(), seen = await d.look(bx + bw / 2, by + bh / 2); await d.pic("chosen"); check("F shows what is chosen from near", seen.away > 2 && seen.away < 20, seen.away);
    await page.keyboard.press("f"); await d.settled(); const all = await d.look(bx + bw / 2, by + bh / 2); check("F again shows the whole map", all.away === null || all.away > 30, all.away); await d.ctx.close();
  }
  if (!parts.length || parts.includes("handles")) {
    const d = await open("/near.json"), { page } = d;
    await d.ev(() => { const f = window.__forge.it(); f.blockout.tool = "select"; f.blockout.pick = { light: false, index: 3 }; f.blockout.highlight(); f.kit.controls.add(); }); await d.settled();
    const all = []; for (const [name, turn, tilt] of [["from-above", 0, 0], ["low", .3, 1.45], ["from-behind", 3.3, .9], ["turned-piece", .8, .8]]) for (const grip of ["move", "rotate"]) {
      await d.from([11, 5.5, 14.5], turn, tilt, 14); await d.ev((g) => { const f = window.__forge.it(); f.setTransformTool?.(g); }, grip); await page.waitForTimeout(300); await d.settled();
      const got = await d.ev(() => { const h = window.__forge.it().handles; return { shown: h.visible, clear: { ...h.clear }, grip: h.grip }; }); all.push(got.shown); console.log("     " + name, grip, JSON.stringify(got)); await d.pic("handles-" + name + "-" + grip);
    }
    check("the handles are there from every side", all.every(Boolean)); await d.ctx.close();
  }
} catch (e) { check("the trial ran to its end", false, String(e.stack ?? e)); }
check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
await browser.close(); console.log(bad ? bad + " red" : "all green"); process.exit(bad ? 1 : 0);
