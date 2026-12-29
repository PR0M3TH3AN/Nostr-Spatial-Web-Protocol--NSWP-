// Getting around the map and the Studio without a mouse: the three buttons in the corner and two fingers on a touchpad, at a laptop's size.
// The buttons may cover nothing and be covered by nothing, a held one follows the pointer off the button, and a wheel zooms as ever.
// node --import tsx trials/forge-touchpad.mjs [small] [large]     (after building Forge; without a word both sizes)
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
const parts = process.argv.slice(2).filter((a) => !a.startsWith("--"));
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-touchpad: over 4 minutes"); process.exit(2); }, 200000).unref();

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
async function open(name, { dist = DIST, size = { width: 1600, height: 1000 } } = {}) {
  const ctx = await browser.newContext({ viewport: size, serviceWorkers: "block" });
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
const until = async (f) => { for (const end = Date.now() + 3000; ; await new Promise((r) => setTimeout(r, 50))) { const g = await f(); if (g || Date.now() > end) return g; } };
const pose = (d) => d.ev(() => { const { position: p, quaternion: q, scale: s } = window.__forge.it().group; return { at: p.toArray(), turn: q.toArray(), size: s.x }; });
const turned = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.turn.reduce((n, x, i) => n + x * b.turn[i], 0)))), off = (a, b) => Math.hypot(...a.at.map((x, i) => x - b.at[i]));
try {
  for (const [size, width, height] of [["small", 1366, 768], ["large", 1600, 1000]]) {
    if (parts.length && !parts.includes(size)) continue;
    const d = await open("/near.json", { size: { width, height } }), { page } = d, b = (k) => page.locator(`[data-steer=${k}]`);
    /** Nothing lies over the three, and they lie over nothing one could press. */
    const free = (where) => d.ev(() => {
      const deep = (x, y) => { let at = document.elementFromPoint(x, y); while (at?.shadowRoot) { const inner = at.shadowRoot.elementFromPoint(x, y); if (!inner || inner === at) break; at = inner; } return at; };
      const all = []; const walk = (root) => { for (const el of root.querySelectorAll("*")) { all.push(el); if (el.shadowRoot) walk(el.shadowRoot); } }; walk(document);
      const three = all.filter((el) => el.dataset?.steer), box = three[0]?.parentElement.getBoundingClientRect();
      if (three.length !== 3 || !box.width) return { three: three.length, box };
      const reached = three.every((el) => { const r = el.getBoundingClientRect(); return [[.5, .5], [.1, .1], [.9, .9]].every(([x, y]) => { const at = deep(r.left + r.width * x, r.top + r.height * y); return el === at || el.contains(at); }); });
      const under = all.filter((el) => el.matches("button,input,select,output,.compass,section,.inspector,.options") && !three.includes(el)).filter((el) => {
        const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
        return r.left < box.right && r.right > box.left && r.top < box.bottom && r.bottom > box.top;
      }).map((el) => el.className + " " + (el.getAttribute("aria-label") ?? el.textContent).slice(0, 40));
      return { reached, under, inside: box.right <= innerWidth && box.left > 0, box: [box.left, box.top, box.right, box.bottom].map(Math.round) };
    }).then((g) => { check(size + ", " + where + ": the three stand free", g.reached && !g.under.length && g.inside, g); return g; });
    await d.from([-5, 4.04, 7], .4, .9, 30);
    await free("map"); await d.pic(size + "-map");
    for (const kind of ["move", "zoom", "turn"]) {
      const r = await b(kind).boundingBox(), was = await pose(d);
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await page.mouse.down();
      // Well away from the button, over the map.
      await page.mouse.move(r.x - 60, r.y + 130, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(80);
      const now = await pose(d);
      check(size + ", held " + kind, kind === "move" ? off(now, was) > .01 && turned(now, was) < 1e-3 : kind === "zoom" ? now.size !== was.size || off(now, was) > .01 : turned(now, was) > .1, { turned: turned(now, was), off: off(now, was), size: now.size / was.size });
      check(size + ", " + kind + " isn't chosen by a drag", (await b(kind).getAttribute("aria-pressed")) === "false");
    }
    await d.from([-5, 4.04, 7], .4, .9, 30);
    await b("turn").click(); await page.mouse.move(width / 2, height / 2);
    check(size + ": a click keeps it", await until(async () => (await b("turn").getAttribute("aria-pressed")) === "true"));
    check(size + ": the line below says how", await until(async () => await page.getByText("Drag to turn the view · Esc when done").count() === 1)); await d.pic(size + "-turn-chosen");
    let was = await pose(d); await page.mouse.down(); await page.mouse.move(width / 2 + 90, height / 2 + 20, { steps: 5 }); await page.mouse.up();
    check(size + ": a drag in the view turns it", turned(await pose(d), was) > .3);
    await page.keyboard.press("Escape");
    check(size + ": Escape ends it", await until(async () => (await b("turn").getAttribute("aria-pressed")) === "false"));
    // A made-up scroll always calls itself a wheel's full notch. Only one that goes both ways at once is plainly fingers,
    // and on a busy machine each may count as a gesture of its own.
    was = await pose(d); for (let i = 0; i < 12; i++) { await page.mouse.wheel(6, 1); await page.waitForTimeout(16); }
    let now = await pose(d); check(size + ": two fingers turn it", turned(now, was) > .2 && Math.abs(now.size - was.size) < 1e-6, turned(now, was));
    await page.waitForTimeout(300); was = now; await page.keyboard.down("Space"); for (let i = 0; i < 12; i++) { await page.mouse.wheel(6, 1); await page.waitForTimeout(16); } await page.keyboard.up("Space");
    now = await pose(d); check(size + ": with Space they move it", turned(now, was) < 1e-3 && off(now, was) > .01, off(now, was));
    await page.waitForTimeout(300); was = now; await page.mouse.wheel(0, -100); await page.waitForTimeout(80);
    now = await pose(d); check(size + ": a wheel zooms", turned(now, was) < 1e-3 && (now.size !== was.size || off(now, was) > 1e-4));
    // Build: a wall is chosen, with its panel and its handles; and the tool in hand.
    await page.locator("[data-tool=Fit]").first().click(); await d.settled();
    await d.ev(() => { const f = window.__forge.it(); f.blockout.tool = "select"; f.blockout.pick = { light: false, index: 3 }; f.blockout.highlight(); f.kit.controls.add(); }); await d.settled();
    await free("a room chosen"); await d.pic(size + "-build-chosen");
    await page.locator("[data-tool=Wall]").first().click(); await d.settled();
    await free("Wall in hand"); await d.pic(size + "-build-wall");
    await page.locator("[data-tool=Raise]").first().click(); await d.settled();
    await free("Raise in hand"); await d.pic(size + "-raise");
    // Every tool of the menu, each with its panel.
    for (const name of ["Room", "Floor", "Path", "Dig", "Smooth", "Erode", "Water", "Paint", "Plant", "Nature", "Heightmap", "Surfaces", "Materials", "Sky", "Settings"]) {
      const at = page.locator(`[data-tool="${name}"]`).first();
      if (!await at.isVisible()) { console.log("     not in the menu at this size: " + name); continue; }
      await at.click(); await d.settled();
      // The library and the material editor cover the whole view: then there is nothing to move, and no buttons either.
      if (await d.ev(() => document.elementFromPoint(innerWidth * .6, innerHeight * .5)?.tagName !== "CANVAS")) check(size + ", " + name + " covers the view: no buttons", !await b("turn").isVisible()); else await free(name);
       if (["Water", "Nature", "Heightmap", "Plant", "Materials", "Settings"].includes(name)) await d.pic(size + "-" + name.toLowerCase());
    }
    await page.locator("[data-tool=Select]").first().click(); await d.settled();
    // An agent that builds along has its bar at the top.
    await d.ev(() => { window.__forge.it().guest = { update() {}, leaving() {}, look() {}, pause() {}, building: true, atWork: "Claude is building · 14 of 40 pieces" }; }); await page.waitForTimeout(400);
    await free("an agent at work"); await d.pic(size + "-agent");
    await d.ev(() => { window.__forge.it().guest = undefined; }); await page.waitForTimeout(300);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Studio", exact: true }).first().click(); await page.locator('aside[aria-label="Studio"] .shelf').waitFor(); await page.waitForTimeout(700);
    await free("Studio"); await d.pic(size + "-studio");
    const bench = () => d.ev(() => { const { yaw, pitch, zoom, offset } = window.__forge.it().bench; return { yaw, pitch, zoom, x: offset.x }; });
    was = await bench(); const r = await b("turn").boundingBox(); await page.mouse.move(r.x + 18, r.y + 18); await page.mouse.down(); await page.mouse.move(r.x - 82, r.y + 58, { steps: 5 }); await page.mouse.up();
    now = await bench(); check(size + ", Studio: held Turn turns the model", now.yaw !== was.yaw && now.pitch !== was.pitch && now.zoom === was.zoom, [was, now]);
    await page.mouse.move(width / 2, height / 2); was = now; for (let i = 0; i < 10; i++) { await page.mouse.wheel(6, 2); await page.waitForTimeout(16); }
    now = await bench(); check(size + ", Studio: two fingers turn it", now.yaw !== was.yaw && now.zoom === was.zoom, [was, now]);
    await page.waitForTimeout(300); was = now; await page.mouse.wheel(0, -100); await page.waitForTimeout(80); now = await bench(); check(size + ", Studio: a wheel zooms", now.zoom > was.zoom && now.yaw === was.yaw);
    await d.pic(size + "-studio-turned"); await d.ctx.close();
  }
  check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
} finally { await browser.close(); }
console.log(bad ? bad + " red" : "all green");
process.exit(bad ? 1 : 0);
