// One water by itself, in a made-up headset: the right hand points at a lake and presses, the page on the wrist says which water it
// is, its look and its waves change and no other water's do, one press gives it back to the world, and Undo takes that back.
// node --import tsx trials/forge-one-water.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// About a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, GRAPHICS, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-one-water: over 4 minutes"); process.exit(2); }, 240000).unref();

// Land stands two metres above the sea. A wide bay is dug in the west, a pool in the south, and a river comes from the east.
const SEA = 2000, dig = (id, x, z, radiusMm, times) => Array.from({ length: times }, (_, i) => ({ id: id + i, op: "dig", radiusMm, pointsMm: [[x, 4000 - i * 900, z]], profile: { curve: "round", core: 60, height: 900, noise: 0, scale: 8000 } }));
const { original } = await import(join(root, "sites/forge/src/catalog.ts")), { rollingSea } = await import(join(root, "sites/forge/src/environment.ts"));
const bay = [-28000, -14000, 0, 14000, 28000].flatMap((z, i) => dig(1 + i * 5, -26000, z, 16000, 5)), pool = dig(26, 2000, 20000, 5000, 4);
const river = { kind: "river", natural: true, joins: true, after: 29, radius: 1800, depth: 500, points: Array.from({ length: 21 }, (_, i) => [22000 - i * 2000, -4000, Math.max(SEA - 300, 3700 - i * 130)]) };
const world = recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, edits: [...bay, ...pool], studio: { ...studio(), surface: "natural", ocean: true, sea: SEA, marks: [river, { kind: "pond", natural: true, after: 29, radius: 5000, depth: 1200, points: [[18000, 14000, 3800]] }], paint: { ...original, waterFX: rollingSea({}) } } });

// Forge's own Split Falls, its river green and slow by itself. The strands and the drops that fly off them go with it.
const falls = JSON.parse(readFileSync(join(DIST, "split-falls.json"), "utf8"));
falls.studio.waters = [{ x: -120, z: -8630, shallow: 0x1fa04a, deep: 0x0b5a2c, fx: { current: { height: 0, size: 5, speed: 40, foam: 10, noise: 0 } } }];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
// The page's own engine, for this trial only.
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
const opened = (js) => swap(js, /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&");
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/mouth.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(world) });
    if (url.pathname === "/falls.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(recipes.normalize(falls)) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "one-water-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  const go = async (x, z, tx, tz) => { await ev(([x, z, a]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(a, 0); }, [x, z, Math.atan2(x - tx, z - tz) * 180 / Math.PI]); await page.waitForTimeout(900); };

  const view = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).map((i) => ({ id: i.id, label: i.label, on: i.on })));
  const has = async (id) => (await view()).find((i) => i.id === id), run = async (id, value) => { await ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]); await page.waitForTimeout(300); await settled(); };
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  const down = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.05, -.2); r.quaternion.set(0, 0, 0, 1); });
  const press = async (label) => { const ok = await ev((l) => window.__nswpTest.console.pressLabelled(l), label); await page.waitForTimeout(500); await settled(); return ok; };
  /** A slider moved up by a part of its track, as a drag on the wrist does. */
  const more = async (id, part = .1) => { const next = await ev(([id, part]) => { const s = window.__nswpTest.controls.view().sections.flatMap((s) => s.items).find((i) => i.id === id)?.slider; return s ? String(Math.min(s.max(), Math.round(s.value() + s.max() * part))) : null; }, [id, part]); if (next === null) return false; await run(id, next); return true; };
  const entries = async () => { const { recipe, ...now } = await ev(() => { const f = window.__forge.it(); return { waters: f.blockout.state.waters ?? [], recipe: JSON.stringify(f.recipe()), world: JSON.stringify(f.blockout.state.paint) }; });
    return { ...now, format: JSON.parse(recipes.recipeText(JSON.parse(recipe))).format ?? 0 }; }; // What a save writes down.
  // The right hand points at a place on the water, in metres on the map, and pulls the trigger.
  const point = async (x, y, z, pull = true) => {
    const at = await ev(([x, y, z]) => {
      const f = window.__forge.it(); let top = f.group, cam; while (top.parent) top = top.parent;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && !o.parent.isCubeCamera) cam = o; });
      const V = cam.position.constructor, Q = cam.quaternion.constructor, r = window.__xr.controllers.right, from = new V(.2, 1.35, -.3), to = cam.parent.worldToLocal(f.group.localToWorld(new V(x, y, z)));
      const q = new Q().setFromUnitVectors(new V(0, 0, -1), to.sub(from).normalize()); r.position.set(from.x, from.y, from.z); r.quaternion.set(q.x, q.y, q.z, q.w);
    }, [x, y, z]).then(() => page.waitForTimeout(400)).then(() => ev(() => { const b = window.__forge.it().brush; return b.visible ? b.position.toArray().map((v) => +v.toFixed(1)) : null; }));
    if (pull) for (const v of [1, 0]) { await ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v); await page.waitForTimeout(250); }
    return at;
  };
  const named = async () => (await has("fg-wave-one"))?.label;

  await page.goto(WORLD + "/?recipe=/mouth.json");
  check("the world is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled(); await page.waitForTimeout(1000);
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.19, 0, 0, .98); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1500);
  await go(9, 14, 18, 14); await wrist(); await page.waitForTimeout(900);
  check("pressed on the wrist: Water", await press("Water")); await pic("1-page");
  check("pressed on the wrist: Choose one water by pointing", await press("Choose one water by pointing"));
  check("the row says what to do now, and is no switch", (await has("fg-wave-pick"))?.label === "Point at a water" && (await has("fg-wave-pick")).on == null, await has("fg-wave-pick")); await down(); await page.waitForTimeout(300);
  const lake = await point(18, 3.8, 14);
  check("pointed at the lake, on its surface", lake && Math.abs(lake[1] - 3.8) < .2, lake); await pic("2-pointing");
  check("it says: This lake", await named() === "This lake", await named());
  check("and pointing is over", (await has("fg-wave-pick"))?.label === "Choose another water", await has("fg-wave-pick")); await wrist(); await page.waitForTimeout(700); await pic("3-lake");
  console.log("     on the wrist:", JSON.stringify((await ev(() => window.__nswpTest.console.describe())).buttons).slice(0, 900));
  const start = await entries(); check("nothing is written down by looking", !start.waters.length, start.waters);
  await run("fg-wave-look"); const first = (await entries()).waters; const height = async () => (await entries()).waters[0]?.fx?.still?.height ?? null, heights = [await height()]; for (let i = 0; i < 4; i++) { await more("fg-wave-height"); heights.push(await height()); } const own = await entries();
  check("each step of the slider makes its waves higher", heights.every((h, i) => !i || h > (heights[i - 1] ?? 0)), heights);
  check("its look and its waves are its own, and the world's stay", own.waters.length === 1 && !!own.waters[0].look && first.length === 1 && own.world === start.world && own.format === 18, [own.format, own.world === start.world, own.waters]);
  await wrist(); await page.waitForTimeout(700); await pic("4-own");
  await ev(() => window.__nswpTest.controls.setTheme({ scale: 1.25 })); await page.waitForTimeout(700); await pic("5-own-large");
  await run("fg-wave-all"); await pic("6-world-large"); check("The whole world shows the world's own again", (await has("fg-wave-all"))?.on && !(await has("fg-wave-back")), await has("fg-wave-all"));
  await ev(() => window.__nswpTest.controls.setTheme({ scale: 1 })); await run("fg-wave-one");
  // Its own colour, through the editor.
  await run("fg-wave-shallow"); check("its colour opens the editor", !!(await has("fg-mat-color")), await has("fg-mat-users")); await more("fg-mat-red"); await more("fg-mat-red"); const dyed = await entries();
  check("its colour is its own too", dyed.waters[0].shallow !== undefined && dyed.waters[0].deep === undefined && dyed.world === start.world, dyed.waters[0]); await page.waitForTimeout(500); await pic("7-color");
  const rows = (await ev(() => window.__nswpTest.console.describe())).buttons; check("the way back stands first in the color editor", rows.findIndex((l) => /Back to Waves/.test(l)) >= 0 && ["Glass", "Texture maps", "Color"].every((l) => rows.indexOf(l) > rows.findIndex((r) => /Back to Waves/.test(r))), rows.slice(0, 40));
  check("the way back leads to the water's page", await run("fg-mat-back") ?? !!(await has("fg-wave-back")), await has("fg-wave-back"));
  await run("fg-wave-back"); const back = await entries(); check("one press gives it back to the world", !back.waters.length && back.format < 18, back.waters);
  await ev(() => window.__forge.it().undo()); await settled(); const undone = await entries(); check("and Undo takes that back", JSON.stringify(undone.waters) === JSON.stringify(dyed.waters), undone.waters);
  // The lake is drained while it is chosen, then brought back.
  await ev(() => { const b = window.__forge.it().blockout; return window.__forge.it().change({ ...b.state, marks: b.state.marks.filter((m) => m.kind !== "pond") }); }); await settled(); const drained = await entries();
  check("once the lake is drained the page shows the whole world, and says so", !(await has("fg-wave-one")) && !(await has("fg-wave-back")) && (await has("fg-wave-pick"))?.label === "Choose one water by pointing", [await named(), await has("fg-wave-pick")]);
  await wrist(); await page.waitForTimeout(700); await pic("8-drained"); check("a change is the world's then, not the dry place's", await more("fg-wave-height") && await until(async () => (await entries()).world !== drained.world, 5000) && JSON.stringify((await entries()).waters) === JSON.stringify(dyed.waters), (await entries()).waters); await settled();
  for (let i = 0; i < 2; i++) { await ev(() => window.__forge.it().undo()); await settled(); } const filled = await entries();
  check("and Undo brings the lake back, chosen, with its settings", await named() === "This lake" && !!(await has("fg-wave-back")) && JSON.stringify(filled.waters) === JSON.stringify(dyed.waters) && filled.world === start.world, [await named(), filled.waters]);
  await down(); await page.waitForTimeout(500); await pic("8-lake");

  await go(12, 1, 12, -5); await run("fg-wave-pick"); await point(12, await ev(() => window.__forge.it().blockout.water.waterLevel(12000, -4000) / 1000), -4); check("then the river", await named() === "This river", await named());
  await go(-4, 2, -16, 0); await run("fg-wave-pick"); await point(-22, 2, 0); check("then the sea", await named() === "The sea", await named());
  await wrist(); await page.waitForTimeout(700); const order = (await ev(() => window.__nswpTest.console.describe())).buttons, place = (l) => order.findIndex((b) => b.startsWith(l));
  check("on the sea's page: which kind of water, then its look, then the sliders", place("Rolling sea") > 0 && place("Rolling sea") < place("Look") && place("Lake water") < place("Look") && place("Look") < place("Wave height") && place("Wavelength") < place("Set to still"), order.slice(0, 24));
  await pic("8-sea"); await down();
  const sea = await ev(() => window.__forge.it().blockout.chosenWater); check("kept at the map's edge", Math.max(Math.abs(sea.x), Math.abs(sea.z)) > 31000, sea);
  await go(8, 15, 2, 20); await run("fg-wave-pick"); await point(2, 2, 20); check("then the lake at the sea's level", await named() === "This lake" && !!(await has("fg-wave-goes")), await named());
  await run("fg-wave-goes"); check("it can roll with the sea", (await entries()).waters.some((w) => w.kind === "sea"), (await entries()).waters);
  const chosen = () => ev(() => window.__forge.it().blockout.chosenWater), before = await chosen(); await go(9, 14, 9, 8); await run("fg-wave-pick"); await point(9, 4, 9.5); check("dry ground chooses nothing, and pointing goes on", JSON.stringify(await chosen()) === JSON.stringify(before) && (await has("fg-wave-pick"))?.label === "Point at a water", await chosen());
  await page.goto(WORLD + "/?recipe=/falls.json");
  check("the falls are ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled(); await page.waitForTimeout(1500);
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(0, 0, 0, 1); window.__nswpTest.controls.run("vr"); });
  await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000); await page.waitForTimeout(1500); await down(); await go(.5, 2, 0, -8); await page.waitForTimeout(2500); await pic("9-green-falls");
  const strands = await ev(() => { const own = (name, attribute) => { let g; window.__forge.it().group.traverse((o) => { if (o.name === name) g = o; }); const a = g.geometry.getAttribute(attribute), n = name === "forge-spray" ? g.geometry.instanceCount : a.count; return [...new Set(Array.from({ length: n }, (_, i) => Array.from({ length: a.itemSize }, (_, k) => +a.array[i * a.itemSize + k].toFixed(3)).join()))]; };
    return { strands: own("forge-ribbons", "dye"), drops: own("forge-spray", "pace") }; });
  check("all strands of the green river are green and as slow as it, and so are its drops", strands.strands.length === 1 && strands.strands[0].endsWith(",0.4") && strands.drops.join() === "0.4", strands);
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
