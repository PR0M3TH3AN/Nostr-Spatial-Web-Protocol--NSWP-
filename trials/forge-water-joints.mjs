// A river, a lake and the river out of it, met by hand in a made-up headset: an older world opens as it was left, one row
// mends it with one Undo, and ground dug at the lake's edge afterwards keeps the water joined.
// node --import tsx trials/forge-water-joints.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// Under a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-water-joints: over 4 minutes"); process.exit(2); }, 240000).unref();

// You stand on the bank, with the lake eleven metres to the right and the river running out of it behind.
// Flat ground at 4 m with a lake, as the Forge painted it before: the river out of it runs at the height of the lake's bed.
const river = (from, to, height) => ({ kind: "river", natural: true, after: 0, radius: 1800, depth: 500, points: Array.from({ length: 17 }, (_, i) => [11000, Math.round(from + (to - from) * i / 16), height(i / 16)]) });
const older = recipes.normalize({ seed: 4, terrain: { heightMm: 0 },
  edits: [{ id: 1, op: "dig", radiusMm: 3000, pointsMm: [[10500, 3935, 8000], [11500, 3935, 8000]], profile: { curve: "round", core: 20, height: 700, noise: 0, scale: 8000 } }],
  studio: { ...studio(), surface: "natural", marks: [{ kind: "pond", natural: true, after: 0, points: [[11000, 0, 3935]], radius: 6000, depth: 1200 }, river(-24000, -3000, (t) => Math.round(3935 + 400 * (1 - t))), river(2000, 24000, () => 2735)] } });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
// The page's own engine, and the row that isn't open to everybody yet, for this trial only.
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
const opened = (js) => swap(swap(js, /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"), /get canMendWater\(\)\{return ([\w$]+)\.open/, "get canMendWater(){return ($1.open=true)");
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  // Every drawing context the page makes, and each one lost or back: a frame of the made-up headset throws on a lost one.
  await ctx.addInitScript(() => {
    const kept = window.__contexts = { made: 0, log: [] }, say = (n, what, more = "") => kept.log.push([Math.round(performance.now()), n, what, more]);
    const get = HTMLCanvasElement.prototype.getContext, known = new WeakMap();
    const watch = (canvas, gl) => {
      if (!gl || known.has(gl)) return gl;
      const n = ++kept.made; known.set(gl, n); say(n, "made", canvas.width + "x" + canvas.height + (canvas.isConnected ? " on the page" : " off the page"));
      canvas.addEventListener("webglcontextlost", (e) => say(n, "LOST", (canvas === document.querySelector("canvas") ? "the world's own; " : "") + (e.statusMessage ?? "")));
      canvas.addEventListener("webglcontextrestored", () => say(n, "back"));
      const ext = gl.getExtension.bind(gl);
      gl.getExtension = (name) => { const got = ext(name); if (got && /lose_context/i.test(name) && !got.told) { got.told = true; const lose = got.loseContext.bind(got); got.loseContext = () => { say(n, "let go", Error().stack.split("\n").slice(2, 4).join(" ").slice(0, 200)); lose(); }; } return got; };
      return gl;
    };
    HTMLCanvasElement.prototype.getContext = function (kind, ...a) { const gl = get.call(this, kind, ...a); return /webgl/.test(kind) ? watch(this, gl) : gl; };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/older.json") return route.fulfill({ status: 200, contentType: "application/json", body: recipes.recipeText(older) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [], browserSaid = [];
  page.on("console", (m) => { if (/webgl|context|gpu/i.test(m.text())) browserSaid.push(m.text().slice(0, 220)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "water-joints-" + n + ".png") });
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  // The water's height down the river out of the lake, and the largest step in it.
  const water = () => ev(() => {
    const f = window.__forge.it(), at = []; for (let z = 3000; z <= 20000; z += 250) at.push(f.blockout.plan.level(11125, z));
    let step = 0; for (let i = 1; i < at.length; i++) step = Math.max(step, Math.abs(at[i] - at[i - 1]));
    const r = f.recipe(); return { lake: at[0], out: at.at(-1), step, format: r.format ?? 0, marked: r.edits.map((s) => !!s.joins), hash: f.displayed.root, feet: [...window.__nswpTest.where(), f.groundOffset].map((v) => +v.toFixed(2)) };
  });
  const items = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).map((i) => [i.id, i.label]));
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  const down = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.05, -.2); r.quaternion.set(0, 0, 0, 1); });

  await page.goto(WORLD + "/?recipe=/older.json");
  check("the older world is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000));
  // On the desktop the graphics process drops the page's context some 25 ms after it is made and gives it back a second
  // later (see hands-over-menu.mjs). Nobody is in VR yet, so that is said below and not judged; the trial goes on when it is back.
  const live = () => ev(() => { const l = window.__contexts.log, last = (w) => l.map((e) => e[2]).lastIndexOf(w); return last("LOST") <= last("back"); });
  check("the drawing context is there before VR", await until(live, 10000)); await page.waitForTimeout(300); await until(live, 10000);
  const began = await ev(() => performance.now());
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.05, -.8, -.08, .59); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1500); await settled();
  const left = await water();
  check("it opens as it was left: the river out of the lake still lies more than a metre lower", left.lake - left.out > 1000 && left.step > 1000 && left.format < 16, left); await down(); await pic("1-as-left");

  await wrist(); await page.waitForTimeout(1200);
  check("pressed on the wrist: Water", await ev(() => window.__nswpTest.console.pressLabelled("Water"))); await page.waitForTimeout(1200);
  const said = await ev(() => window.__nswpTest.console.describe());
  console.log("     on the wrist:", JSON.stringify(said.buttons).slice(0, 700)); await pic("2-row");
  check("pressed on the wrist: Mend rivers and lakes", await ev(() => window.__nswpTest.console.pressLabelled("Mend rivers and lakes")));
  const t0 = Date.now(); await until(async () => (await water()).format === 16, 15000); const took = Date.now() - t0; await settled(); await page.waitForTimeout(600);
  const now = await water();
  check("the river runs on at the lake's height, with no step", now.step < 120 && now.lake === left.lake && now.format === 16, { ...now, tookMs: took });
  check("and it moves nobody", now.feet.join() === left.feet.join(), [left.feet, now.feet]);
  check("every stroke beside the water carries the mark", now.marked.every(Boolean), now.marked);
  check("and the row is gone", !(await items()).some(([id]) => id === "fg-water-mend")); await down(); await page.waitForTimeout(400); await pic("3-mended");

  await ev(() => window.__forge.it().undo()); await settled(); const back = await water();
  check("one Undo puts back exactly the world that was opened", back.hash === left.hash && back.format < 16, back);
  await ev(() => window.__forge.it().redo()); await settled(); const again = await water();
  check("and Redo mends it again, to the same world", again.hash === now.hash, again);

  // Dig at the lake's edge, where the river leaves it, with the brush and its own strokes.
  const dug = await ev(async () => {
    const f = window.__forge.it(), V = f.group.position.constructor; f.setMode?.("dig"); f.mode = "dig"; f.radiusM = 3;
    for (let i = 0; i < 3; i++) {
      const y = f.groundBelow(f.recipe(), 11, 6.5, 24); f.begin(new V(10.5, y, 6.5), "right"); f.extend(new V(11.5, y, 6.5)); f.end();
      for (let k = 0; k < 100 && (f.pending || !f.ready); k++) await new Promise((r) => setTimeout(r, 50));
    }
    return f.recipe().edits.length;
  });
  await settled(); await page.waitForTimeout(600); const after = await water();
  check("three strokes dug there carry the mark", dug === 4 && after.marked.every(Boolean), after.marked);
  check("the water stays joined where it was dug", after.lake === left.lake && after.step < 120, after); await pic("4-dug");
  for (let i = 0; i < 4; i++) { await ev(() => window.__forge.it().undo()); await settled(); }
  const start = await water();
  check("undone stroke by stroke and then the mend: the world that was opened", start.hash === left.hash, start);
  check("no page errors", !errors.length, errors);
  const contexts = await ev(() => window.__contexts.log); console.log("     drawing contexts (ms, which, what):", JSON.stringify(contexts)); if (browserSaid.length) console.log("     the browser said:", JSON.stringify(browserSaid.slice(0, 12)));
  const lost = contexts.filter(([, , what, more]) => what === "LOST" && more.startsWith("the world's own"));
  if (lost.some(([at]) => at < began)) console.log("     lost before VR began, by the machine: not judged");
  check("the world's own drawing context was never lost once VR had begun", !lost.some(([at]) => at >= began), Math.round(began));
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good");
process.exit(bad ? 1 : 0);
