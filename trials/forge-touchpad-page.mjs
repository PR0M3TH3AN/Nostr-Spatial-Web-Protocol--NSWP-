// What the two trials of getting around without a mouse share: a small map with a wall, a floor and a room, sealed from the network.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { newRecipe, normalize as checked, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { trace } from "../sites/forge/src/voxel/sketch.ts";
import { footprint, studio } from "../sites/forge/src/voxel/studio.ts";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), site = "https://forge.bitblocks.network";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
mkdirSync(SHOTS, { recursive: true });

const slab = { ...footprint("floor", [10, 9, -6], [22, 9, 0], 500, 3000, 200, "gray") };
const world = checked({ ...newRecipe(7), terrain: { heightMm: 0 }, edits: [{ id: 1, op: "add", radiusMm: 6000, pointsMm: [[-22000, 4000, -20000], [-14000, 4000, -20000]], profile: { curve: "round", core: 20, height: 2000, noise: 0, scale: 4000 } }],
  studio: { ...studio(), surface: "natural", blocks: [
    { ...trace("path", [[-20000, 6000], [-10000, 8000], [0, 6000], [9000, 8000]], 4000, 3000, 200, "orange", 3000), cladding: "stone", tint: 0xa59e93 },
    { ...footprint("wall", [-4, 4, 0], [2, 4, 0], 500, 3000, 200, "gray") }, slab,
    { ...footprint("room", [8, 4, 12], [14, 4, 17], 500, 3000, 200, "gray"), frame: { angle: 4500, x: 11000, z: 14500 } },
  ] } });
/** The same things in a map 640 m wide, to come from far away. */
const wide = checked({ ...newRecipe(7, 640), terrain: { heightMm: 0 }, edits: world.edits, studio: world.studio });
const worlds = { "/wide.json": recipeText(wide), "/near.json": recipeText(world) };

export let bad = 0;
export const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
export const errors = [], shaders = [];
export const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"], ...(process.env.BARS ? { ignoreDefaultArgs: ["--hide-scrollbars"] } : {}) });
export async function open(name, { dist = DIST, size = { width: 1600, height: 1000 }, before } = {}) {
  const ctx = await browser.newContext({ viewport: size, serviceWorkers: "block" });
  await before?.(ctx);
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
    pic: async (n) => { const path = join(SHOTS, "touch-" + n + ".png"); await page.screenshot({ path }); console.log("     " + path); },
    /** Where a place of the map is in the picture. */
    spot: (p) => ev((p) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.group.updateMatrixWorld(true); const v = f.group.localToWorld(new V(...p)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, p),
    /** How far the camera is from what lies under this point of the picture, and where it stands, in the map's metres. */
    look: (x, y) => ev(([x, y]) => { const f = window.__forge.it(), V = f.camera.position.constructor, c = document.querySelector("canvas").getBoundingClientRect(), eye = f.camera.getWorldPosition(new V()), to = new V((x - c.left) / c.width * 2 - 1, 1 - (y - c.top) / c.height * 2, .5).unproject(f.camera).sub(eye).normalize(); const hit = f.sight(eye, to), own = f.group.worldToLocal(eye.clone()); return { away: hit ? hit.distanceTo(own) : null, at: hit?.toArray(), eye: own.toArray(), ground: f.blockout.soil(Math.round(own.x * 1000), Math.round(own.z * 1000)) / 1000, grain: f.view.grain, near: f.camera.near, tilt: f.view.inclination }; }, [x, y]),
    /** Brings a place before the camera from this side, `far` metres away. */
    from: async (at, turn, tilt, far) => { await ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await until(() => ev(() => { const f = window.__forge.it(); return f.view.active && !f.switching; }), 8000); await settled(); await ev(([at, turn, tilt, far]) => { const f = window.__forge.it(), V = f.camera.position.constructor; f.view.fit(f.camera, false); f.view.frame(f.camera, new V(...at), 1); const a = () => f.group.localToWorld(new V(...at)); f.view.orbit(a(), turn, tilt - f.view.inclination); const eye = f.camera.getWorldPosition(new V()); f.view.approach(eye, a(), f.group.worldToLocal(eye.clone()).distanceTo(new V(...at)) / far); f.view.orbit(a(), 0, tilt - f.view.inclination); f.keepNear(); }, [at, turn, tilt, far]); await page.waitForTimeout(400); await settled(); },
  };
}
export const until = async (f) => { for (const end = Date.now() + 3000; ; await new Promise((r) => setTimeout(r, 50))) { const g = await f(); if (g || Date.now() > end) return g; } };
export const pose = (d) => d.ev(() => { const { position: p, quaternion: q, scale: s } = window.__forge.it().group; return { at: p.toArray(), turn: q.toArray(), size: s.x }; });
export const turned = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.turn.reduce((n, x, i) => n + x * b.turn[i], 0)))), off = (a, b) => Math.hypot(...a.at.map((x, i) => x - b.at[i]));
