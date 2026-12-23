// A weaker brush far away, standing in the world in a made-up headset: the right hand raises the ground at its feet and 40 m away,
// then drags from its feet to the far side in one stroke. From above, the brush is as strong everywhere.
// node --import tsx trials/forge-walk-brush.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// About half a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-walk-brush: over 4 minutes"); process.exit(2); }, 240000).unref();

const world = recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural" } });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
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
    if (url.pathname === "/flat.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(world) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [], shaders = [];
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "walk-brush-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  const go = async (x, z, tx, tz) => { await ev(([x, z, a]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(a, 0); }, [x, z, Math.atan2(x - tx, z - tz) * 180 / Math.PI]); await page.waitForTimeout(900); };


  // The right hand points at a place, in metres on the map, and pulls the trigger. "press" keeps it pulled, "let go" ends it.
  const point = async (x, y, z, pull = true) => {
    const at = await ev(([x, y, z]) => {
      const f = window.__forge.it(); let top = f.group, cam; while (top.parent) top = top.parent;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && !o.parent.isCubeCamera) cam = o; });
      const V = cam.position.constructor, Q = cam.quaternion.constructor, r = window.__xr.controllers.right, from = new V(.2, 1.35, -.3), to = cam.parent.worldToLocal(f.group.localToWorld(new V(x, y, z)));
      const q = new Q().setFromUnitVectors(new V(0, 0, -1), to.sub(from).normalize()); r.position.set(from.x, from.y, from.z); r.quaternion.set(q.x, q.y, q.z, q.w);
    }, [x, y, z]).then(() => page.waitForTimeout(400)).then(() => ev(() => { const b = window.__forge.it().brush; return b.visible ? b.position.toArray().map((v) => +v.toFixed(1)) : null; }));
    if (pull) for (const v of pull === true ? [1, 0] : [pull === "press" ? 1 : 0]) { await ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v); await page.waitForTimeout(250); }
    return at;
  };
  const stroke = () => ev(() => window.__forge.it().recipe().edits.at(-1)), count = () => ev(() => window.__forge.it().strokes);
  const raise = async (x, z, how) => { const n = await count(); await point(x, 4, z, how); await until(async () => (await count()) > n, 4000); await settled(); return await stroke(); };
  await page.goto(WORLD + "/?recipe=/flat.json");
  check("the world is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled(); await page.waitForTimeout(800);
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.1, 0, 0, .995); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1200);
  await go(0, 28, 0, 0);
  const brush = async () => { await ev(() => { const f = window.__forge.it(); f.lowering = false; f.useShape(); f.radiusM = 4; f.profile.height = 1500; }); await page.waitForTimeout(200); };
  const looks = () => ev(() => { const b = window.__forge.it().brush; return { shown: b.visible, clear: +b.material.opacity.toFixed(3), size: +b.scale.x.toFixed(2) }; });
  await brush();
  await point(0, 4, 21, false); const lookNear = await looks(); await pic("1-near"); await point(0, 4, -12, false); const lookFar = await looks(); await pic("2-far");
  check("the brush is paler far away, and as wide", lookNear.shown && lookFar.shown && lookFar.clear < lookNear.clear * .7 && lookNear.size === 4 && lookFar.size === 4, [lookNear, lookFar]);
  const near = await raise(-8, 21), far = await raise(0, -12);
  check("at one's feet the ground rises as high as set", near.profile.height === 1500, near.profile.height);
  check("40 m away the same press raises it by less than a third", far.profile.height > 300 && far.profile.height < 500 && far.radiusMm === 4000, [far.profile.height, far.radiusMm]);
  // One stroke from one's feet to the far side.
  const before = await count(); await point(8, 4, 22, "press"); for (let z = 20; z >= -28; z -= 4) await point(8, 4, z, false); const lookHeld = await looks(); await pic("3-held");
  await point(8, 4, -28, "let go"); await until(async () => (await count()) > before, 4000); await settled(); const drag = await stroke(), end = Math.min(...drag.pointsMm.map((p) => p[2])) / 1000;
  check("a drag to the far side ends about 24 m away", (await count()) === before + 1 && end > 2 && end < 14, [end, drag.pointsMm.length]);
  check("and the brush is nearly gone where the stroke waits", lookHeld.clear < lookFar.clear * .6, lookHeld);
  const soil = (x, z) => ev(([x, z]) => window.__forge.it().blockout.soil(x * 1000, z * 1000), [x, z]);
  check("the ground beyond is untouched", Math.abs(await soil(8, -20) - await soil(20, -20)) <= 1, [await soil(8, -20), await soil(20, -20), await soil(8, 18)]);
  // From above: as before, the whole map at full strength.
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active), 5000); await settled(); await page.waitForTimeout(1500); await brush();
  const above = await ev(async () => { const f = window.__forge.it(), V = f.brush.position.constructor; f.begin(new V(-15, 4, -28), "mouse"); f.extend(new V(-15, 4, 20)); const { profile, pointsMm } = f.stroke.s; f.cancel(); return [profile.height, pointsMm.length]; });
  check("from above a stroke is as strong anywhere, and goes across", above[0] === 1500 && above[1] === 2, above);
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
