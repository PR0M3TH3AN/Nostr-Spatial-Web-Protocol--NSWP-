// A pattern of its own on one piece (world format 47): brick on one path beside another orange path and an orange wall, on a bent wall, on a
// room and one of its faces; and what 40 different ones in one view cost the graphics card, against 40 pieces with the shared material.
// node --import tsx trials/forge-own-look.mjs [see] [cost]     (after building Forge; without a word both)
// DIST=<folder> another build, OLDER=<folder> an older build that has to refuse such a world, SHOTS=<folder> pictures. About a minute. Sealed.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { original } from "../sites/forge/src/catalog.ts";
import { newRecipe, normalize as checked, recipeText, stateRoot } from "../sites/forge/src/voxel/recipe.ts";
import { trace } from "../sites/forge/src/voxel/sketch.ts";
import { patterns } from "../sites/forge/src/voxel/skins.ts";
import { footprint, studio } from "../sites/forge/src/voxel/studio.ts";
import { GRAPHICS, ROOT, SEALED, SHOTS, siteRules } from "./lib.mjs";

const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), OLDER = process.env.OLDER, site = "https://forge.bitblocks.network";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const parts = process.argv.slice(2).filter((a) => !a.startsWith("--")), wants = (p) => !parts.length || parts.includes(p);
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-own-look: over 4 minutes"); process.exit(2); }, 240000).unref();

const path = (points, look, tint) => ({ ...trace("path", points, 4000, 3000, 200, "orange", 3000), ...(look ? { look } : {}), ...(tint === undefined ? {} : { tint }) });
const wall = (x, z, more) => ({ ...footprint("wall", [x, 4, z], [x + 6, 4, z], 500, 3000, 200, "orange"), ...more });
const room = { ...footprint("room", [14, 4, 2], [22, 4, 9], 500, 3000, 200, "gray") }, red = 0x8a4b32, brick = { pattern: "brick", joint: 0xcfc6b8 };
const curve = Array.from({ length: 9 }, (_, i) => [Math.round(-22000 + i * 1750), Math.round(-6000 - 5000 * Math.sin((i / 8) * Math.PI))]);
const base = checked({ ...newRecipe(7), terrain: { heightMm: 0 }, edits: [] });
const seen = [
  path([[-20000, 6000], [-10000, 8000], [0, 6000], [9000, 8000]], brick, red), path([[-20000, 11000], [-10000, 13000], [0, 11000], [9000, 13000]]), wall(-9, 1), wall(0, 1, { look: { ...brick, scale: 60 }, tint: 0x9a8f80 }),
  { ...trace("wall", curve, 4000, 3000, 300, "orange", 0), look: brick, tint: red }, { ...room, look: { pattern: "planks", joint: 0x3a2618 }, tint: 0xb78a61, skins: [{ on: "+Z", side: "out", finish: "gray", pattern: "cells", tint: 0x9aa29a, joint: 0x3d4a40 }] },
];
const grid = (more) => Array.from({ length: 40 }, (_, i) => wall(-30 + (i % 8) * 7, -14 + Math.floor(i / 8) * 7, more(i)));
const worlds = {
  "/seen.json": recipeText(checked({ ...base, studio: { ...studio(), surface: "natural", blocks: seen } })),
  "/shared.json": recipeText(checked({ ...base, studio: { ...studio(), surface: "natural", blocks: grid(() => ({})), paint: { ...original, finishes: { orange: { pattern: "brick", mix: 70, tint: red } } } } })),
  "/own.json": recipeText(checked({ ...base, studio: { ...studio(), surface: "natural", blocks: grid((i) => ({ look: { pattern: patterns[i % 12], joint: 0x202020 + i * 1500, turn: i * 9, scale: 60 + i * 3 }, tint: 0x806040 + i * 2000 })), paint: { ...original, finishes: { orange: { pattern: "brick", mix: 70, tint: red } } } } })),
};

let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); if (!ok) bad++; };
const errors = [], shaders = [];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
async function open(name, { dist = DIST, refused = false } = {}) {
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
  // The older page opens it as somebody's own save, which is how it would meet one.
  const root = refused ? await stateRoot(JSON.parse(worlds[name])) : "";
  if (refused) await ctx.addInitScript(([k, v]) => { if (window === top && location.origin === "https://forge.bitblocks.network") localStorage.setItem(k, v); }, ["forge:" + root, worlds[name]]);
  await page.goto(site + (refused ? "/?root=" + root : "/?recipe=" + name));
  /** Every word somebody can see, in the menus' own trees too. */
  const words = () => ev(() => { const out = [], go = (n) => { for (const c of n.childNodes) if (c.nodeType === 3) { if (c.textContent.trim() && !/^(STYLE|SCRIPT)$/.test(c.parentElement?.tagName ?? "") && c.parentElement?.checkVisibility({ opacityProperty: true, visibilityProperty: true }) !== false) out.push(c.textContent.trim()); } else if (c.nodeType === 1) { if (c.shadowRoot) go(c.shadowRoot); go(c); } }; go(document.body); return out; });
  if (refused) return { ctx, page, until, words };
  check("ready: " + name + (dist === DIST ? "" : " in the older Forge"), await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled();
  return { ctx, page, ev, settled,
    pic: async (n) => { const path = join(SHOTS, "own-look-" + n + ".png"); await page.screenshot({ path }); console.log("     " + path); },
    async above(x, z, wide) { await ev(() => { const f = window.__forge.it(); if (!f.view.active) f.toggleView(true); }); await until(() => ev(() => { const f = window.__forge.it(); return f.view.active && !f.switching; }), 8000); await settled(); await ev(([x, z, wide]) => { const f = window.__forge.it(); f.view.fit(f.camera, false); f.view.zoom(x, 4, z, f.view.model.scale.x * 64 / wide, [0, 4, 0]); }, [x, z, wide]); await page.waitForTimeout(500); await settled(); },
    async stand(x, z, yaw, pitch) { await ev(() => { const f = window.__forge.it(); if (f.view.active) f.toggleView(false); }); await until(() => ev(() => !window.__forge.it().view.active), 5000); await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch]); await page.waitForTimeout(700); await settled(); },
  };
}
try {
  if (!parts.length || parts.includes("see")) {
    const d = await open("/seen.json"), kept = recipeText(await d.ev(() => window.__forge.it().recipe()));
    check("the world is kept as it was sent", kept === worlds["/seen.json"], kept === worlds["/seen.json"] ? undefined : kept.length);
    await d.above(-4, 6, 40); await d.pic("1-from-above");
    await d.stand(-3, 16, 0, -14); await d.pic("2-on-foot"); await d.stand(-4, 9.5, 20, -30); await d.pic("3-brick-close"); await d.stand(-15, -1, 0, -4); await d.pic("4-bent-wall"); await d.stand(18, 14, 0, 0); await d.pic("5-room"); await d.stand(18, 5.5, 60, 0); await d.pic("6-inside");
    await d.ctx.close();
    if (OLDER) {
      const o = await open("/seen.json", { dist: OLDER, refused: true }), said = await o.until(async () => (await o.words()).find((w) => /newer Forge/.test(w)), 40000);
      check("an older Forge refuses it in its usual words", !!said, said); await o.ctx.close();
    }
  }
  if (!parts.length || parts.includes("cost")) {
    const d = await open("/own.json"); await d.stand(-3, 27, 0, -8); await d.pic("7-forty-looks");
    const got = await d.ev(async ([shared, own]) => {
      const f = window.__forge.it(), b = f.blockout, states = { shared: JSON.parse(shared).studio, own: JSON.parse(own).studio };
      let scene = f.group; while (scene.parent) scene = scene.parent;
      const before = scene.onBeforeRender, after = scene.onAfterRender, rows = { shared: [], own: [] }, made = { shared: [], own: [] }; let now = "", open = null, gl, timer; const waiting = [];
      scene.onBeforeRender = function (r, ...a) { before.call(this, r, ...a); gl ??= r.getContext(); timer ??= gl.getExtension("EXT_disjoint_timer_query_webgl2");
        while (waiting.length && gl.getQueryParameter(waiting[0].q, gl.QUERY_RESULT_AVAILABLE)) { const { q, to } = waiting.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) to.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); }
        if (now && timer && !open && !gl.getQuery(timer.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) { open = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, open); } };
      scene.onAfterRender = function (...a) { if (open) { gl.endQuery(timer.TIME_ELAPSED_EXT); waiting.push({ q: open, to: rows[now] }); open = null; } after.apply(this, a); };
      const frames = (n) => new Promise((ok) => { const next = () => (n-- ? requestAnimationFrame(next) : ok()); next(); });
      for (const name of ["shared", "own", "own", "shared", "shared", "own", "own", "shared"]) { now = ""; const t = performance.now(); b.apply(states[name]); made[name].push(performance.now() - t); await frames(25); now = name; await frames(60); now = ""; await frames(8); }
      scene.onBeforeRender = before; scene.onAfterRender = after;
      const mid = (v) => { v.sort((a, b) => a - b); return v.length ? +v[v.length >> 1].toFixed(3) : null; };
      return Object.fromEntries(Object.keys(rows).map((k) => [k, { frames: rows[k].length, gpuMs: mid(rows[k]), applyMs: mid(made[k]) }]));
    }, [worlds["/shared.json"], worlds["/own.json"]]);
    console.log("     cost of a picture, 1600 x 1000:", JSON.stringify(got));
    check("both were timed", got.own.frames > 50 && got.shared.frames > 50); await d.ctx.close();
  }
} catch (e) { check("the trial ran to its end", false, String(e.stack ?? e)); }
check("no errors on the page", !errors.length, errors); check("no shader errors", !shaders.length, shaders);
await browser.close(); console.log(bad ? bad + " red" : "all green"); process.exit(bad ? 1 : 0);
