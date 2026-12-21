// GPU time of one Forge build at fixed spots, in a made-up headset with Quest-sized eyes. Measures only.
// GPU time is a timer query round the headset frame's own work, so shadows and reflections count. The same page also
// tries a quarter of the pixels and no shadow pass and, with --split, leaves out one kind of object at a time.
//   node trials/perf-try/forge-gpu-ab.mjs <dist> <out.json> [--query=?example=highlands] [--split]
//     [--views=lodge,falls] [--shots=dir]
//     [--map=highlands|stress|dive]  (Bellwater plain, Bellwater's test map with sun shadow, snow and emitters, Woodland Dive)
//     [--parts]  one part changed at a time: sun shadow, snow, haze, emitters, plain pines, no plants, no water
// Each step is said on the page's console as `FORGE-PERF start|end <run> <step> <width>x<height>`, as on a Quest.
// Builds against each other: trials/perf-try/forge-gpu-ab.sh.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as KIT, siteRules, fulfill } from "../lib.mjs";
const pw = await import(`${KIT}/node_modules/playwright-core/index.mjs`);
const [DIST, OUT, ...flags] = process.argv.slice(2);
const flag = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const MAP = flag("map", "highlands"), QUERY = flag("query", { highlands: "?example=highlands", stress: "?example=stress", dive: "?example=woodland-dive" }[MAP]);
const PARTS = flags.includes("--parts") ? ["no-shadow", "no-snow", "no-haze", "no-particles", "plain-pines", "no-plants", "no-water"] : [];
const SPLIT = flags.includes("--split"), SHOTS = flag("shots", "");
const ALL = { arrival: [0, 0, 0, 0], pier: [-3, -6, 18, 0], lodge: [-1, -4, -40, 5], falls: [-4, -4, 19, 12], ridge: [-93, -76, 0, 5], village: [80, 7, 90, 0], forest: [120, -143, 135, 0], stand: [-122, -40, 0, 0], fire: [0, 0, -24, 0],
  spawn0: [null, null, 0, 0], spawn90: [null, null, 90, 0], spawn180: [null, null, 180, 0], spawn270: [null, null, 270, 0] };
const views = flag("views", { highlands: "arrival,lodge,falls,ridge,village,forest", stress: "arrival,falls,village,stand,fire", dive: "spawn0,spawn90,spawn180,spawn270" }[MAP]).split(",");
const WORLD = "https://forge.test";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
const IWER = readFileSync(join(KIT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const stop = setTimeout(() => { console.error("over 6 minutes: stopped"); process.exit(2); }, 360000); stop.unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu", "--ignore-gpu-blocklist"] });
const RUN = Math.floor(Math.random() * 2 ** 32).toString(16).padStart(8, "0");
const out = { dist: DIST, query: QUERY, run: RUN, views: {} };
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 3360, height: 1760 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  // One timer query round each headset frame's own work: shadows, reflections and both eyes together.
  await ctx.addInitScript(() => {
    const g = (window.__gpu = { mode: "", rows: [], pending: [], on: false, disjoint: 0, hook: null });
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
      const c = get.call(this, kind, ...a);
      if (kind === "webgl2" && c && !g.gl && this.width * this.height > 0 && c.getContextAttributes()?.xrCompatible !== undefined) (g.all ??= new Set()).add(c);
      return c;
    };
    const raf = XRSession.prototype.requestAnimationFrame;
    XRSession.prototype.requestAnimationFrame = function (cb) {
      return raf.call(this, (t, f) => {
        const gl = f.session.renderState.baseLayer?.context ?? g.gl;
        if (!g.on || !gl) return cb(t, f);
        const x = (g.ext ??= gl.getExtension("EXT_disjoint_timer_query_webgl2"));
        if (!x) { g.none = true; return cb(t, f); }
        if (gl.getParameter(x.GPU_DISJOINT_EXT)) { g.disjoint++; for (const p of g.pending) gl.deleteQuery(p.q); g.pending.length = 0; }
        while (g.pending.length && gl.getQueryParameter(g.pending[0].q, gl.QUERY_RESULT_AVAILABLE)) {
          const p = g.pending.shift(); g.rows.push([p.mode, gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6]); gl.deleteQuery(p.q);
        }
        const q = gl.createQuery(), mode = g.mode;
        gl.beginQuery(x.TIME_ELAPSED_EXT, q);
        try { cb(t, f); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); g.pending.push({ q, mode }); }
      });
    };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { try { const x = JSON.parse(String(m)); if (x[0] === "REQ") ws.send(JSON.stringify(["EOSE", x[1]])); } catch { /* not ours */ } }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    let on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!existsSync(on) && !extname(on)) on = join(DIST, "index.html");
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const r = await Promise.resolve().then(f).catch(() => null); if (r || Date.now() > end) return r; await page.waitForTimeout(100); } };
  await page.goto(WORLD + "/" + QUERY, { timeout: 60000 });
  if (!(await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.state?.["forge-ready"] === true), 90000))) throw Error("Forge not ready: " + errors.join(" | "));
  const frames = async (n) => { const d = await ev(() => window.__nswpTest.framesDrawn()); if (!(await until(() => ev(([d, n]) => window.__nswpTest.framesDrawn() > d + n, [d, n]), 40000))) throw Error("frames stopped"); };
  await frames(20);
  await page.locator("nswp-hud").getByRole("button", { name: "Menu", exact: true }).click();
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().click({ timeout: 10000 });
  if (!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 15000))) throw Error("no headset session");
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  if (MAP === "dive") {
    await ev(() => window.__nswpTest.controls.run("fg-explore"));
    const on = await until(() => ev(() => { const f = window.__nswpTest.state.forge; return f?.ready && f.exploring === true && f.overview !== true; }), 15000);
    if (!on) throw Error("Woodland Dive did not go to the ground");
    await frames(20);
  }
  await ev(() => window.__forge.freezeBudget?.(true));
  // What the page can change: the eye size, the shadows, and any kind of object, by name.
  out.setup = await ev(() => {
    let scene = window.__nswpTest.console.group; while (scene.parent) scene = scene.parent;
    const g = window.__gpu, before = scene.onBeforeRender; let r0 = null;
    // The sun's shadow and the haze, as if the map had none, while a step says so. The Forge sets both every frame.
    const lights = []; scene.traverse((o) => { if (o.isDirectionalLight) lights.push(o); });
    for (const l of lights) { let v = l.castShadow; Object.defineProperty(l, "castShadow", { get: () => (g.mode === "no-shadow" ? false : v), set: (x) => { v = x; }, configurable: true }); }
    { let v = scene.fog; Object.defineProperty(scene, "fog", { get: () => (g.mode === "no-haze" ? null : v), set: (x) => { v = x; }, configurable: true }); }
    g.has = { suns: lights.length, sunShadow: () => lights.some((l) => l.castShadow), haze: () => scene.fog?.density ?? null };
    const HIDE = { "no-snow": /^forge-weather$/, "no-particles": /^forge-(particles|spray|heat)$/, "no-water": /^forge-(water|ribbons|ocean)$/ };
    // Pines cut from a needle picture, both sides drawn: plain colour, one side, no picture.
    const pines = () => { const m = new Set(); scene.traverse((o) => { for (const x of [o.material].flat()) if (x?.alphaTest > 0 && x.map && /pine|spruce/i.test(o.name + (o.parent?.name ?? ""))) m.add(x); }); return m; };
    g.step = (mode) => {
      if ((mode === "plain-pines") !== !!g.plain) {
        if (g.plain) { for (const [m, was] of g.plain) { Object.assign(m, was); m.needsUpdate = true; } g.plain = null; }
        else { g.plain = [...pines()].map((m) => [m, { map: m.map, alphaTest: m.alphaTest, side: m.side }]); for (const [m] of g.plain) { Object.assign(m, { map: null, alphaTest: 0, side: 0 }); m.needsUpdate = true; } g.pineMaterials = g.plain.length; }
      }
      const e = g.eyes ?? [[0, 0], [0, 0]], size = `${e[0][0] + e[1][0]}x${e[0][1]}`;
      if (g.said) console.info(`FORGE-PERF end ${g.run} ${g.said}`);
      g.said = mode && mode !== "after" ? mode.replace(/\s+/g, "_") : null;
      if (g.said) console.info(`FORGE-PERF start ${g.run} ${g.said} ${size}`);
      g.mode = mode;
    };
    const kind = (o) => { let k = o.name; for (let p = o; !k && p; p = p.parent) k = p.name; if (o.userData?.detail !== undefined) k = "plants:" + (k || o.type); return (k || o.type).replace(/[-\s:]?\d[\d\s,.:-]*/g, "#").slice(0, 40); };
    scene.onBeforeRender = function (...a) {
      before.apply(this, a);
      const [r, , cam] = a;
      if (!r.xr.isPresenting || cam !== r.xr.getCamera()) return;
      g.eyes = cam.cameras.map((c) => [c.viewport.z, c.viewport.w]);
      if (!r0) {
        r0 = r; g.renderer = r; g.gl = r.getContext(); const draw = r.renderBufferDirect, sm = r.shadowMap.render;
        r.shadowMap.render = function (...x) { if (g.mode !== "noShadowPass") return sm.apply(this, x); };
        r.renderBufferDirect = function (...p) {
          const o = p[4], eye = cam.cameras.includes(p[0]);
          if (g.count) { const k = (eye ? "" : "other:") + kind(o), c = (g.count[k] ??= [0, 0]); c[0]++; const geo = p[2], n = geo.index ? geo.index.count : geo.attributes.position?.count ?? 0; c[1] += (Math.min(n, geo.drawRange.count) / 3) * (o.isInstancedMesh ? o.count : geo.instanceCount && geo.instanceCount !== Infinity ? geo.instanceCount : 1); }
          if (g.mode.startsWith("no:") && eye && kind(o) === g.mode.slice(3)) return;
          if (eye && HIDE[g.mode]?.test(o.name)) return;
          if (eye && g.mode === "no-plants" && o.userData?.detail !== undefined) return;
          return draw.apply(this, p);
        };
      }
      for (const c of cam.cameras) { if (g.mode === "quarter") { c.viewport = c.viewport.clone(); c.viewport.z >>= 1; c.viewport.w >>= 1; } }
    };
    const d = document.createElement("canvas").getContext("webgl2"), i = d?.getExtension("WEBGL_debug_renderer_info");
    return { gpu: i && d.getParameter(i.UNMASKED_RENDERER_WEBGL) };
  });
  await ev((r) => { window.__gpu.run = r; }, RUN);
  if (!/vulkan/i.test(out.setup.gpu ?? "") || /swiftshader|llvmpipe/i.test(out.setup.gpu)) throw Error("not the real GPU: " + out.setup.gpu);
  const run = async (modes, rounds, per) => {
    // Each step once first, unmeasured, so no step pays for making its own shaders.
    for (const m of modes) { await ev((m) => window.__gpu.step(m), m); await frames(6); }
    await ev(() => { const g = window.__gpu; g.rows = []; g.on = true; });
    for (let i = 0; i < rounds; i++) for (const m of i % 2 ? [...modes].reverse() : modes) { await ev((m) => window.__gpu.step(m), m); await frames(per); }
    await ev(() => window.__gpu.step("after")); await frames(8);
    return ev(() => {
      const g = window.__gpu; g.on = false; const by = {};
      for (const [m, ms] of g.rows) (by[m] ??= []).push(ms);
      const med = (x) => { x.sort((a, b) => a - b); return +x[x.length >> 1].toFixed(3); };
      return { none: !!g.none, disjoint: g.disjoint, eyes: g.eyes, ms: Object.fromEntries(Object.entries(by).filter(([m]) => m !== "after").map(([m, x]) => [m, { n: x.length, med: med(x), p10: +x[Math.floor(x.length / 10)].toFixed(3), p90: +x[Math.floor(x.length * 0.9)].toFixed(3) }])) };
    });
  };
  for (const name of views) {
    const [x, z, yaw, pitch] = ALL[name];
    await ev(([x, z, y, p]) => { if (x !== null) window.__nswpTest.teleport(x, z); window.__nswpTest.face(y, p); }, [x, z, yaw, pitch]);
    await frames(10);
    const settled = await until(() => ev(([x, z]) => { const a = window.__forge.adaptive(); return !a || (!a.busy && !a.failed && (x === null || !a.focus || (Math.abs(a.focus.x - x) < 7 && Math.abs(a.focus.z - z) < 7))); }, [x, z]), 20000);
    await frames(40);
    const v = await run(["full", "quarter", "noShadowPass", ...PARTS], 6, 14);
    Object.assign(v, await ev(() => { const g = window.__gpu; return { sunShadow: g.has.sunShadow(), haze: g.has.haze(), pineMaterials: g.pineMaterials ?? null, detail: window.__forge.adaptive()?.levels ?? null }; }));
    v.again = (await run(["full"], 1, 60)).ms.full;
    v.settled = !!settled;
    v.counts = await ev(async () => { const g = window.__gpu, d = window.__nswpTest.framesDrawn; g.count = {}; const at = d(); while (d() < at + 1) await new Promise((r) => setTimeout(r, 4)); const a = d(); g.count = {}; while (d() < a + 10) await new Promise((r) => setTimeout(r, 4)); const n = d() - a, c = g.count; g.count = null; return Object.entries(c).map(([k, [calls, tri]]) => [k, +(calls / n).toFixed(1), Math.round(tri / n)]).sort((p, q) => q[2] - p[2]); });
    v.calls = +v.counts.reduce((s, c) => s + c[1], 0).toFixed(0); v.triangles = v.counts.reduce((s, c) => s + c[2], 0);
    if (SPLIT) {
      const kinds = v.counts.filter(([k]) => !k.startsWith("other:")).slice(0, 14).map(([k]) => "no:" + k);
      v.split = (await run(["full", ...kinds], 6, 10)).ms;
    }
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), scale: "css" });
    out.views[name] = v;
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(v.ms).map(([m, x]) => [m, x.med]))), "p10-p90", v.ms.full?.p10, v.ms.full?.p90, "again", v.again?.med, "shadow", v.sunShadow, "haze", v.haze, "pines", v.pineMaterials, "calls", v.calls, "tri", v.triangles, "settled", v.settled, "eyes", JSON.stringify(v.eyes), v.disjoint ? "disjoint " + v.disjoint : "");
  }
  out.recipe = await ev(async () => { const b = new TextEncoder().encode(JSON.stringify(window.__forge.recipe())); return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].slice(0, 6).map((x) => x.toString(16).padStart(2, "0")).join(""); });
  out.errors = errors; out.ok = true;
  console.log("recipe", out.recipe, "errors", errors.length, out.setup.gpu);
} catch (e) { out.failed = String(e); console.error("FAILED", String(e).slice(0, 400)); process.exitCode = 1; }
finally { writeFileSync(OUT, JSON.stringify(out, null, 1)); await browser.close(); }
