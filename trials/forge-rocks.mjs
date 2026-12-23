// The stones along rivers and falls, met on foot in a made-up headset: walked into, stepped onto, stood on, passed over.
// node --import tsx trials/forge-rocks.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// Bellwater, the test world with the most stones. Under a minute. Sealed: every host but Forge is refused.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-rocks: over 4 minutes"); process.exit(2); }, 240000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
// The page's own engine, handed to this trial only: the site as built keeps it to itself.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine wasn't found in app.js"); return out; };
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 400)); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  await page.goto(WORLD + "/?example=stress640");
  check("Bellwater is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000));
  await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
  check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await page.waitForTimeout(1500);
  // Every stone with its own height over the ground beside it, and a place to start from.
  const stones = await ev(() => {
    const f = window.__forge.it(), r = f.recipe(), c = f.blockout.water.crags;
    return c.pieces.map((p, i) => {
      const x = (p.box.min.x + p.box.max.x) / 2, z = (p.box.min.z + p.box.max.z) / 2, half = Math.max(p.box.max.x - p.box.min.x, p.box.max.z - p.box.min.z) / 2;
      const ground = f.groundBelow(r, x, z, r.boundsMm[4] / 1000), top = c.support(x * 1000, z * 1000, Infinity) / 1000;
      return { i, x, z, half, ground, top, up: top - ground };
    }).filter((s) => s.ground !== null && Number.isFinite(s.top));
  });
  console.log("     stones:", stones.length, " higher than half a metre:", stones.filter((s) => s.up > .5).length);
  // As the speed test's own jumps land: on whatever stands there, if one may stand there at all.
  // It refuses while the map around still loads after a walk, as the speed test itself waits: so ask once that is done.
  const land = async (x, z) => {
    await ev(() => window.__xr.quaternion.set(0, 0, 0, 1));
    const busy = await ev(() => window.__forge.it().refining), quiet = await until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.refining; }), 8000);
    const down = await ev(([x, z]) => window.__forge.it().benchmarkLanding(x, z, 0, () => true), [x, z]);
    await page.waitForTimeout(900);
    const at = await here(), there = down && Math.hypot(at.x - x, at.z - z) < .1;
    if (busy || !there) console.log("     landing:", JSON.stringify({ wasLoading: busy, quiet, down, asked: [x, z], at }));
    return there;
  };
  const here = () => ev(() => { const [x, z] = window.__nswpTest.where(), f = window.__forge.it(); return { x, z, feet: f.groundOffset }; });
  // The head turned to the stone, then the left stick held forward.
  const walk = async (to, ms) => {
    const at = await here(), yaw = Math.atan2(at.x - to.x, at.z - to.z), rig = await ev(() => { let c = null, top = window.__nswpTest.console.group; while (top.parent) top = top.parent; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; }); const e = c.parent.matrixWorld.elements; return Math.atan2(e[8], e[10]); });
    await ev((y) => { window.__xr.quaternion.set(0, Math.sin(y / 2), 0, Math.cos(y / 2)); window.__xr.controllers.left.quaternion.set(0, Math.sin(y / 2), 0, Math.cos(y / 2)); }, yaw - rig);
    await page.waitForTimeout(250);
    await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, -1));
    const path = [];
    for (const end = Date.now() + ms; Date.now() < end; await page.waitForTimeout(40)) path.push(await here());
    await ev(() => window.__xr.controllers.left.updateAxes("thumbstick", 0, 0)); await page.waitForTimeout(400);
    path.push(await here());
    return path;
  };
  const top = (x, z, i) => ev(([x, z, i]) => { const c = window.__forge.it().blockout.water.crags, p = c.pieces[i], keep = c.pieces; c.pieces = [p]; const y = c.support(x * 1000, z * 1000, Infinity) / 1000; c.pieces = keep; return Number.isFinite(y) ? y : null; }, [x, z, i]);
  // A dry, level start two metres from the stone's edge, with nothing but the stone between.
  const start = (s) => ev((s) => {
    const f = window.__forge.it(), r = f.recipe(), c = f.blockout.water.crags, all = c.pieces, others = all.filter((p, i) => i !== s.i);
    // How high any other stone really stands within a body's width of a point. Its box also holds the foot in the ground.
    const beside = (x, z) => { c.pieces = others; try { return Math.max(...[[0, 0], [.4, 0], [-.4, 0], [0, .4], [0, -.4]].map(([a, b]) => c.support((x + a) * 1000, (z + b) * 1000, Infinity) / 1000)); } finally { c.pieces = all; } };
    for (let k = 0; k < 24; k++) {
      const a = k * Math.PI / 12, d = s.half + 1.6, x = s.x + d * Math.cos(a), z = s.z + d * Math.sin(a), y = f.groundBelow(r, x, z, r.boundsMm[4] / 1000);
      if (y === null || Math.abs(y - s.ground) > .5) continue;
      let open = true;
      for (let t = 0; t <= 1; t += .1) { const px = x + (s.x - x) * t, pz = z + (s.z - z) * t, g = f.groundBelow(r, px, pz, r.boundsMm[4] / 1000); if (g === null || Math.abs(g - y) > .6 || !f.blockout.clear(px, g, pz, 1.6) || !f.blockout.planting.clear(px, g, pz, 1.6) || beside(px, pz) > g + .3) { open = false; break; } }
      if (open) return { x, z };
    }
    return null;
  }, s);
  const some = async (list, n) => { const out = []; for (const s of list) { if (out.length === n) break; const from = await start(s); if (from) out.push({ ...s, from }); } return out; };
  // Bellwater has two with a dry, level way up to them; the other tall ones stand in the falls or behind others.
  const tall = await some(stones.filter((s) => s.up > .9).sort((a, b) => b.up - a.up), 2);
  check("two tall stones with open ground in front", tall.length === 2, tall.map((s) => +s.up.toFixed(2)));
  for (const s of tall) {
    if (!await land(s.from.x, s.from.z)) { check("stands in front of it", false); continue; }
    const path = await walk(s, 2600), end = path.at(-1), moved = Math.hypot(end.x - s.from.x, end.z - s.from.z);
    let deepest = 0;
    for (const p of path) { const y = await top(p.x, p.z, s.i); if (y !== null) deepest = Math.max(deepest, y - p.feet); }
    if (s === tall[0]) await page.screenshot({ path: join(SHOTS, "forge-rocks-stopped.png") });
    check("walked into a stone " + s.up.toFixed(2) + " m high: never inside it", moved > .3 && deepest < .56, { moved: +moved.toFixed(2), insideByM: +deepest.toFixed(2) });
  }
  const [low] = await some(stones.filter((s) => s.up > .32 && s.up < .47).sort((a, b) => b.half - a.half), 1);
  check("a low stone to step onto", !!low, low && +low.up.toFixed(2));
  if (low && await land(low.from.x, low.from.z)) {
    const path = await walk(low, 2600); let best = null;
    for (const p of path) { const y = await top(p.x, p.z, low.i); if (y !== null && (!best || p.feet > best.feet)) best = { feet: p.feet, y }; }
    check("a low stone is stepped onto: feet rise with it", !!best && best.feet > low.ground + .15 && best.y - best.feet < .3, best);
  }
  // Landed on the tallest stone with level room on top.
  const flat = await ev(() => { const f = window.__forge.it(), r = f.recipe(), c = f.blockout.water.crags, up = r.boundsMm[4] / 1000; if (!f.footing) return null;
    for (const p of [...c.pieces].filter((p) => p.solid).sort((a, b) => (b.box.max.x - b.box.min.x) - (a.box.max.x - a.box.min.x))) for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
      const x = p.box.min.x + (p.box.max.x - p.box.min.x) * i / 12, z = p.box.min.z + (p.box.max.z - p.box.min.z) * j / 12, y = c.floor(x, z, Infinity), g = f.groundBelow(r, x, z, up);
      if (g === null || y < g + .5) continue;
      if ([[.3, 0], [-.3, 0], [0, .3], [0, -.3]].every(([a, b]) => Math.abs((f.footing(r, x + a, z + b, y + .5) ?? 99) - y) < .4) && f.blockout.bodyClear(x, y, z, 1.6)) return { x, z, y, g };
    } return null; });
  check("a stone with room to stand on", !!flat, flat);
  if (flat) { check("landing on it is allowed", !!await land(flat.x, flat.z)); const at = await here(); await page.screenshot({ path: join(SHOTS, "forge-rocks-on-top.png") }); check("and one stands on its top, half a metre or more over the ground", Math.abs(at.feet - flat.y) < .06 && at.feet > flat.g + .45, at); }
  // The very same rock again and again, each time from somewhere else, also straight after a walk: it is never refused.
  if (flat && tall[0]) {
    let refused = 0;
    for (let i = 0; i < 6; i++) { const s = tall[i % tall.length]; await land(s.from.x, s.from.z); await walk(s, 300 + 250 * i); if (!await land(flat.x, flat.z)) refused++; }
    check("landing on it six times, each straight after a walk: never refused", !refused, refused);
  }
  // What the question costs, at the stones and away from them.
  if (tall[0]) { await land(tall[0].from.x, tall[0].from.z);
    const cost = await ev((s) => { const f = window.__forge.it(), c = f.blockout.water.crags, time = (g) => { for (let i = 0; i < 400; i++) g(i); const t = performance.now(); for (let i = 0; i < 400; i++) g(i); return +((performance.now() - t) / 400).toFixed(4); };
      const x = (i) => s.x + (s.half + .1) * Math.cos(i), z = (i) => s.z + (s.half + .1) * Math.sin(i), h = f.groundOffset;
      return { wholeQuestionMs: time((i) => f.canStand(x(i), z(i))), stonesOfItMs: c.clear ? time((i) => { c.clear(x(i), h, z(i), 1.6, { x: s.from.x, z: s.from.z }); c.floor(x(i), z(i), h + .5); }) : 0 }; }, tall[0]);
    console.log("     one step's question beside a tall stone:", JSON.stringify(cost)); }
  check("no page errors", !errors.length, errors);
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
