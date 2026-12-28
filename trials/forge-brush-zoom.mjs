// Zoom is the brush's detail setting: a shaping brush stays as large in the hand while the world is pinched, an Erode cuts nothing
// finer than the picture shows, and the menu says how fine it works. At a desk with the wheel, in a made-up headset with both grips.
// node --import tsx trials/forge-brush-zoom.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// About a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { GRAPHICS, siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-brush-zoom: over 4 minutes"); process.exit(2); }, 240000).unref();

const { LARGE_BOUNDS } = await import(join(root, "sites/forge/src/voxel/strokes.ts"));
const world = recipes.normalize({ seed: 4, boundsMm: LARGE_BOUNDS, terrain: { heightMm: 0 }, edits: [], studio: { ...studio(), surface: "natural" } });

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
  const pic = (n) => page.screenshot({ path: join(SHOTS, "brush-zoom-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);

  const brush = () => ev(() => {
    const f = window.__forge.it(), rows = window.__nswpTest.controls.view().sections.flatMap((s) => s.items), row = rows.find((r) => r.id === "fg-tune-detail");
    const say = (v) => typeof v === "function" ? v() : v;
    return { scale: f.group.scale.x, radius: f.radiusM, height: f.profile.height, hand: +(f.radiusM * f.group.scale.x * 100).toFixed(1), line: row && !say(row.hidden) ? say(row.label) : null, pitch: f.drawnPitch };
  });
  const hold = (mode, radius, height) => ev(([mode, radius, height]) => { const f = window.__forge.it(); f.setMode(mode); f.pattern = "runoff"; f.radiusM = radius; Object.assign(f.profile, { height, scale: 2000, noise: 40, core: 30, curve: "round" }); f.note(); }, [mode, radius, height]);
  // What a press would write, without leaving it in the world.
  const would = () => ev(() => { const f = window.__forge.it(), V = f.brush.position.constructor; if (!f.begin(new V(0, 4, 0), "mouse")) return null; const { radiusMm, profile } = f.stroke.s; f.cancel(); return { radiusMm, ...profile }; });
  const rest = async () => { await page.waitForTimeout(700); await settled(); await page.waitForTimeout(400); };
  const near = (a, b, part = .06) => Math.abs(a - b) <= part * b;

  await page.goto(WORLD + "/?recipe=/flat.json");
  check("the world is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await rest();
  if (!await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(true)); await rest(); }

  // The very first brushes: chosen on foot and carried up, and chosen at the table. This map is ten times as wide as the one of 64 m.
  await ev(() => window.__forge.it().toggleView(false)); await until(() => ev(() => !window.__forge.it().view.active), 5000); await rest();
  await ev(() => window.__forge.it().useShape()); await rest();
  const start = await brush(); check("on foot one starts with a brush of a step", start.radius === 1.5 && start.height === 400, start);
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active), 5000); await page.mouse.move(900, 500); await rest();
  const first = await brush(); await pic("0-first"); check("the first time at the table it is one that can be seen there", first.radius === 15 && first.height === 4000, first);
  await ev(() => window.__forge.it().setMode("smooth")); await rest();
  const other = await brush(); check("and so is one that wasn't used yet", other.radius === 25 && other.height === first.height, other);
  await ev(() => window.__forge.it().toggleView(false)); await until(() => ev(() => !window.__forge.it().view.active), 5000); await ev(() => window.__forge.it().useShape()); await rest();
  const below = await brush(); check("back on foot, the first one again", below.radius === 1.5 && below.height === 400, below);
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active), 5000); await rest();

  await hold("erode", 32, 1500);
  await page.mouse.move(900, 500); await rest();
  const whole = await brush(), coarse = await would(); await pic("1-whole");
  check("from above the ground is drawn coarsely, and Erode claims nothing yet", whole.line === null && whole.pitch >= 1000, whole);
  check("and an Erode cuts wide channels without fine grain", coarse?.scale === 8000 && coarse.noise === 0, coarse);
  const wheel = async (dy, times) => { for (let i = 0; i < times; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(40); } await rest(); };
  await wheel(-240, 6);
  const closer = await brush(), finer = await would(); await pic("2-closer");
  check("zoomed in, the brush is as large in the hand, and smaller in the world", closer.scale > whole.scale * 2.5 && near(closer.hand, whole.hand) && closer.radius < whole.radius / 2.5, closer);
  check("its height came along", near(closer.height / closer.radius, whole.height / whole.radius, .08), closer);
  check("and it works finer", closer.pitch < whole.pitch && finer.scale < coarse.scale, [closer.pitch, finer]);
  await wheel(240, 6);
  const back = await brush();
  check("zoomed out again it is the same brush", back.radius === whole.radius && back.height === whole.height, back);

  await ev(() => window.__forge.it().toggleView(false)); await until(() => ev(() => !window.__forge.it().view.active), 5000); await rest();
  const foot = await brush(), fine = await would(); await pic("3-foot");
  check("on foot one gets a brush for one's own size, at the finest detail", foot.radius === 2.5 && foot.line === null && fine?.scale === 2000 && fine.noise === 40, [foot, fine]);
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active), 5000); await rest();
  const again = await brush();
  check("back at the table, the table's brush", near(again.hand, whole.hand), again);
  await hold("smooth", 32, 1500); check("Smooth claims nothing yet", (await brush()).line === null);
  await hold("add", 32, 1500); await ev(() => window.__forge.it().useShape()); await rest();
  const raising = await brush(); check("Raise says how coarse, and what makes it finer", raising.line === "Detail 1 m \u00b7 Zoom in for finer", raising); await pic("4-raise");

  // A headset: both grips, and the hands go apart and together again.
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1500); await rest();
  const hands = async (half, grip) => { await ev(([half, grip]) => { for (const [n, s] of [["left", -1], ["right", 1]]) { const c = window.__xr.controllers[n]; c.position.set(s * half, 1.15, -.45); c.quaternion.set(0, 0, 0, 1); c.updateButtonValue("squeeze", grip); } }, [half, grip]); await page.waitForTimeout(60); };
  const spread = async (from, to) => { await hands(from, 0); await hands(from, 1); await page.waitForTimeout(200); for (let i = 1; i <= 12; i++) await hands(from + (to - from) * i / 12, 1); await page.waitForTimeout(200); await hands(to, 0); await rest(); };
  await ev(() => { const f = window.__forge.it(); f.lowering = false; f.useShape(); }); await hold("add", 32, 6000); await rest();
  const table = await brush();
  await spread(.08, .4);
  const pinched = await brush(); await pic("4-pinched");
  check("spreading the grips makes the world larger, not the brush", pinched.scale > table.scale * 3 && near(pinched.hand, table.hand), [table, pinched]);
  await spread(.4, .08);
  const closed = await brush();
  check("and together again it is the same brush", near(closed.scale, table.scale, .02) && near(closed.radius, table.radius, .02) && near(closed.height, table.height, .02), closed);
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e).slice(0, 600)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
