// A river that runs into a rolling sea, seen from the bank in a made-up headset: the waves reach its mouth and die down before
// the river's own water. A closed-in pool at the sea's height lies still; cut open to the sea, the waves come in.
// With --own: the same land, where the river, the pool and the sea each have settings of their own.
// node --import tsx trials/forge-sea-mouth.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// Under a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-sea-mouth: over 4 minutes"); process.exit(2); }, 240000).unref();

// Land stands two metres above the sea. A wide bay is dug in the west, a pool in the south, and a river comes from the east.
const SEA = 2000, dig = (id, x, z, radiusMm, times) => Array.from({ length: times }, (_, i) => ({ id: id + i, op: "dig", radiusMm, pointsMm: [[x, 4000 - i * 900, z]], profile: { curve: "round", core: 60, height: 900, noise: 0, scale: 8000 } }));
const { original } = await import(join(root, "sites/forge/src/catalog.ts")), { rollingSea } = await import(join(root, "sites/forge/src/environment.ts"));
const bay = [-28000, -14000, 0, 14000, 28000].flatMap((z, i) => dig(1 + i * 5, -26000, z, 16000, 5)), pool = dig(26, 2000, 20000, 5000, 4);
const river = { kind: "river", natural: true, joins: true, after: 29, radius: 1800, depth: 500, points: Array.from({ length: 21 }, (_, i) => [22000 - i * 2000, -4000, Math.max(SEA - 300, 3700 - i * 130)]) };
const OWN = process.argv.includes("--own"), { waves } = await import(join(root, "sites/forge/src/environment.ts"));
const waters = OWN ? [{ x: 2000, z: 20000, look: "Marsh", fx: { still: { ...waves.Lake, height: 120 }, clarity: 20 } }, { x: 12000, z: -4000, look: "Glacier" }, ...(process.argv.includes("--sea") ? [{ x: -32000, z: 0, kind: "sea", look: "Plasma" }] : [])] : undefined;
const world = recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, edits: [...bay, ...pool], studio: { ...studio(), surface: "natural", ocean: true, sea: SEA, marks: [river], paint: { ...original, waterFX: rollingSea({}) }, ...(waters ? { waters } : {}) } });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
// The page's own engine, for this trial only.
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
const opened = (js) => swap(js, /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&");
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/mouth.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(world) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "sea-mouth-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  const sea = (x, z) => ev(([x, z]) => { const r = window.__forge.it().blockout.water.coast.reach.at(x, z, 64); return [+r.waves.toFixed(2), +r.share.toFixed(2)]; }, [x, z]);
  const go = async (x, z, tx, tz) => { await ev(([x, z, a]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(a, 0); }, [x, z, Math.atan2(x - tx, z - tz) * 180 / Math.PI]); await page.waitForTimeout(900); };

  await page.goto(WORLD + "/?recipe=/mouth.json");
  check("the world is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled(); await page.waitForTimeout(1500);
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.19, 0, 0, .98); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1500);
  const both = await ev(() => { const w = window.__forge.it().blockout.water; return { sea: w.rollingMesh?.visible, river: w.mesh.visible && w.mesh.geometry.index.count > 0 }; });
  check("the sea rolls, and the river keeps its own water beside it", both.sea && both.river, both);
  const line = []; for (let x = -26; x <= 14; x += 2) line.push((await sea(x, -4))[1]);
  check("out in the bay it is all sea, up the river none, and it only ever grows less", line[0] === 1 && line.at(-1) === 0 && line.every((v, i) => !i || v <= line[i - 1] + .02) && line.some((v) => v > .05 && v < .95), line);
  await go(-7, 2, -11, -6); await pic("1-mouth");
  if (OWN) {
    const all = () => ev(() => { const w = window.__forge.it().blockout.water, m = w.mesh.material, hex = (u) => (u.waterColor ?? u.calmColor).value.getHexString(); return { parts: w.mesh.geometry.userData.parts, sea: hex(w.rollingMesh.material.uniforms), found: w.own.found }; });
    const now = await all(); check("each water is found, and drawn in parts", now.parts?.includes(1) && now.parts.length > 4 && now.found[1], now);
    await go(20, 1, 12, -5); await pic("own-river"); await go(8, 13, 1, 20); await pic("own-pool"); await go(-4, 12, -20, 0); await pic("own-sea");
    const wave = await ev(() => { const w = window.__forge.it().blockout.water, out = []; for (let i = 0; i < 40; i++) out.push(w.surfaceLevel(2000 + i * 60, 20000) - 2000); return Math.max(...out) - Math.min(...out); });
    check("what floats on the pool rides its own waves", wave > 40 && wave < 260, wave);
  }
  check("the closed-in pool lies still", (await sea(2, 20)).join() === (OWN ? "0,0" : "0,1"), await sea(2, 20));

  // From the bay to the pool, one stroke after another with the brush.
  const cut = (x) => ev(async (x) => {
    const f = window.__forge.it(), V = f.group.position.constructor; f.setMode?.("dig"); f.mode = "dig"; f.radiusM = 5;
    for (let k = 0; k < 12; k++) { const y = f.groundBelow(f.recipe(), x, 20, 24); if (y < 1) break; f.begin(new V(x, y, 20), "right"); f.extend(new V(x, y, 20.4)); f.end(); for (let n = 0; n < 100 && (f.pending || !f.ready); n++) await new Promise((r) => setTimeout(r, 30)); }
    return f.groundBelow(f.recipe(), x, 20, 24);
  }, x);
  const grounds = []; for (const x of [-2, -6, -10, -14]) grounds.push(+(await cut(x)).toFixed(2));
  check("the cut lies under the sea all the way", grounds.every((y) => y < 1.6), grounds); await settled();
  // It turns by itself, over a second and a half, never at once.
  const seen = []; await until(async () => { const [w] = await sea(2, 20); seen.push(w); return w === 1; }, 15000);
  check("the waves come into the pool, and fade in", seen.at(-1) === 1 && seen.some((v) => v > 0 && v < 1), seen.slice(-14)); await go(4, 13, 0, 20); await pic("2-opened");

  if (OWN) check("opened to the sea, the pool is a part of it, and the sea keeps its look", await ev(() => { const { own, rollingMesh } = window.__forge.it().blockout.water; return own.at(2000, 20000) === own.sea && own.at(12000, -4000) === 2 && rollingMesh.material.uniforms.waterColor.value.getHexString(); }) === (process.argv.includes("--sea") ? "9956e8" : "238f96"));
  check("no shader failed", !shaders.length, shaders);
  check("no page errors", !errors.length, errors);
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
