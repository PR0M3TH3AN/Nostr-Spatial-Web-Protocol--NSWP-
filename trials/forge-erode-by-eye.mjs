// Erode as fine as today beside Erode as coarse as the picture, on Bellwater's ground with its materials and a low sun: from the
// overview, and at eye height in the middle of it. For a person to judge: figures say how far two grounds differ, not how one looks.
// HEIGHT=4000 for a deeper one: fine strokes stop at 2 m today, so there it is drawn twice, as a person would.
// DIST=<a built Forge> SHOTS=<folder> node --import tsx trials/forge-erode-by-eye.mjs [runoff strata gullies scree]. No server, no login.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize } from "node:path";
import { GRAPHICS, ROOT, SEALED, siteRules } from "./lib.mjs";
const pw = createRequire(join(ROOT, "package.json"))("playwright-core");
setTimeout(() => { console.error("forge-erode-by-eye: over 4 minutes"); process.exit(2); }, 240000).unref();
const DIST = process.env.DIST ?? join(ROOT, "sites/forge/dist"), SHOTS = process.env.SHOTS ?? join(ROOT, ".shots"), WORLD = "https://forge.bitblocks.network";
mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary" };
const recipes = await import("../sites/forge/src/voxel/recipe.ts"), { fieldReader } = await import("../sites/forge/src/voxel/field.ts");
const { stressWorld640 } = await import("../sites/forge/src/stress640.ts"), { channelScale, shownErosion } = await import("../sites/forge/src/brush-in-hand.ts");
const kinds = process.argv.length > 2 ? process.argv.slice(2) : ["runoff", "strata", "gullies"];

const land = stressWorld640(), studio = land.studio, bare = fieldReader(land).top;
delete studio.climate; Object.assign(studio.atmosphere, { minutes: 1000, clouds: 25, haze: 20 });
// An open slope: nothing planted, built or poured on it, and a few meters of fall for the water to have run down.
const busy = [...studio.plants, ...studio.blocks, ...(studio.effects ?? [])].map((p) => [p.x, p.z]).concat((studio.marks ?? []).flatMap((m) => (m.points ?? []).map((p) => [p[0], p[2] ?? p[1]])));
let spot;
for (let x = -230000; x <= 230000; x += 10000) for (let z = -230000; z <= 230000; z += 10000) {
  const near = Math.min(...busy.map(([a, b]) => Math.hypot(a - x, b - z)));
  const h = [[0, 0], [-20, 0], [20, 0], [0, -16], [0, 16], [-14, -10], [14, 10], [14, -10], [-14, 10]].map(([i, j]) => bare(x + i * 1000, z + j * 1000)), fall = Math.max(...h) - Math.min(...h);
  if (near < 24000 || Math.min(...h) < 1500) continue;
  const off = Math.abs(fall - 5000);
  if (!spot || off < spot.off) spot = { x, z, off, fall, near: Math.round(near) };
}
console.log("on an open slope at", JSON.stringify(spot));
const RADIUS = 17250, HEIGHT = Number(process.env.HEIGHT ?? 2000), DEEP = HEIGHT === 2000 ? "" : `-${HEIGHT / 1000}m`, PITCH = 1000, worlds = new Map(), stand = new Map();
for (const kind of kinds) {
  const made = {};
  for (const how of ["fine", "coarse"]) {
    // What each makes from the overview with the brush's usual feature size of 2 m.
    const profile = { curve: "round", core: 30, height: how === "fine" ? Math.min(2000, HEIGHT) : HEIGHT, ...(how === "fine" ? shownErosion(2000, 0, PITCH, RADIUS) : { scale: channelScale(2000, PITCH, RADIUS), noise: 0, pitchMm: PITCH }) };
    const points = [-12000, -4000, 4000, 12000].map((x) => [spot.x + x, bare(spot.x + x, spot.z), spot.z]);
    const r = recipes.normalize({ ...land, edits: [...land.edits, ...Array.from({ length: how === "fine" ? Math.ceil(HEIGHT / 2000) : 1 }, (_, i) => ({ id: 900 + i, op: "erode", pattern: kind, strength: 2, shapeOnly: true, radiusMm: RADIUS, pointsMm: points, profile }))] });
    worlds.set(`/erode-${kind}-${how}.json`, recipes.recipeText(r)); made[how] = fieldReader(r).top;
    console.log(kind, how, "format", r.format ?? "-", JSON.stringify(profile));
  }
  // The same place in both, on a crest near the middle, so that no bank stands before the eyes.
  let best;
  for (let x = -6000; x <= 6000; x += 500) for (let z = -5000; z <= 5000; z += 500) {
    const at = [spot.x + x, spot.z + z], up = Math.min(...["fine", "coarse"].map((how) => made[how](...at) - (made[how](at[0] - 3000, at[1]) + made[how](at[0] + 3000, at[1]) + made[how](at[0], at[1] - 3000) + made[how](at[0], at[1] + 3000)) / 4));
    if (!best || up > best.up) best = { x: at[0], z: at[1], up };
  }
  stand.set(kind, best);
}

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
let bad = 0;
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" }), errors = [];
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (worlds.has(url.pathname)) return route.fulfill({ status: 200, contentType: "application/json", body: worlds.get(url.pathname) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname),
      body: url.pathname === "/app.js" ? swap(readFileSync(on, "utf8"), /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&") : readFileSync(on) });
  });
  for (const kind of kinds) for (const how of ["fine", "coarse"]) {
    const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), name = `erode-eye-${kind}-${how}${DEEP}`;
    page.on("pageerror", (e) => errors.push(name + " " + String(e).slice(0, 200)));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(name + " " + m.text().slice(0, 200)); });
    const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await ev(f).catch(() => null); if (g || Date.now() > end) return g; } };
    const settled = () => until(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }, 20000);
    await page.goto(WORLD + `/?recipe=/erode-${kind}-${how}.json`);
    if (!await until(() => window.__nswpTest?.state?.["forge-ready"] === true, 60000)) { bad++; console.log("FAIL", name, "never opened"); await page.close(); continue; }
    await settled();
    if (!await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(true)); await page.waitForTimeout(900); await settled(); }
    const at = [spot.x / 1000, bare(spot.x, spot.z) / 1000, spot.z / 1000];
    // Where such a stroke is drawn: near enough to fill the picture, the points a meter apart.
    await ev(([x, y, z]) => window.__forge.it().view.zoom(x, y, z, .0071), at); await page.waitForTimeout(1200); await settled(); await page.screenshot({ path: join(SHOTS, name + "-above.png") });
    const { x, z } = stand.get(kind), y = JSON.parse(worlds.get(`/erode-${kind}-${how}.json`)) && fieldReader(recipes.normalize(JSON.parse(worlds.get(`/erode-${kind}-${how}.json`)))).top(x, z);
    await ev(([x, y, z]) => { const f = window.__forge.it(), V = f.brush.position.constructor; f.setMode("off"); f.toggleView(false, new V(x, y, z)); }, [x / 1000, y / 1000, z / 1000]);
    await until(() => !window.__forge.it().view.active && window.__forge.it().ready, 8000);
    for (const [look, yaw] of [["a", 20], ["b", 200]]) {
      await ev(([x, z, yaw]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, -14); }, [x / 1000, z / 1000, yaw]);
      await page.waitForTimeout(look === "a" ? 2500 : 900); await settled(); await page.screenshot({ path: join(SHOTS, `${name}-foot-${look}.png`) });
    }
    console.log("ok  ", name, JSON.stringify(await ev(() => window.__forge.it().recipe().edits.at(-1).profile)));
    await page.close();
  }
  if (errors.length) { bad++; console.log("FAIL errors", errors.slice(0, 4)); }
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 500)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "pictures taken"); process.exit(bad ? 1 : 0);
