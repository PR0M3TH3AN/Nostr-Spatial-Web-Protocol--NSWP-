// GPU time of one Forge build at fixed spots, in a made-up headset with Quest-sized eyes. Measures only.
// GPU time is a timer query round the headset frame's own work, so shadows and reflections count. The same page also
// tries a quarter of the pixels and no shadow pass and, with --split, leaves out one kind of object at a time.
//   node trials/perf-try/forge-gpu-ab.mjs <dist> <out.json> [--query=?example=highlands] [--split]
//     [--views=lodge,falls] [--shots=dir]
//     [--map=highlands|stress|dive]  (Bellwater plain, Bellwater's test map with sun shadow, snow and emitters, Woodland Dive)
//     [--parts]  one part changed at a time: sun shadow, snow, haze, emitters, plain pines, no plants, no water
//     [--heavy]  Bellwater's slow views and one light view: the ground drawn after what hides it, plain ground, the
//                Forge's own limiter at its full, no water, no plants, no emitters. Each step's picture is taken at the
//                same moment and compared with the usual one, so only the step itself can differ.
// Each step is said on the page's console as `FORGE-PERF start|end <run> <step> <width>x<height>`, as on a Quest.
// Builds against each other: trials/perf-try/forge-gpu-ab.sh.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as KIT, siteRules, fulfill } from "../lib.mjs";
const pw = await import(`${KIT}/node_modules/playwright-core/index.mjs`);
const [DIST, OUT, ...flags] = process.argv.slice(2);
const flag = (n, d) => flags.find((f) => f.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const MAP = flag("map", "highlands"), QUERY = flag("query", { highlands: "?example=highlands", stress: "?example=stress", dive: "?example=woodland-dive" }[MAP]);
const HEAVY = flags.includes("--heavy");
const PARTS = HEAVY ? ["ground-last", "plain-ground", "limiter", "no-water", "no-plants", "no-particles"] : flags.includes("--parts") ? ["no-shadow", "no-snow", "no-haze", "no-particles", "plain-pines", "no-plants", "no-water"] : [];
const SPLIT = flags.includes("--split"), SHOTS = flag("shots", "");
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const ALL = { arrival: [0, 0, 0, 0], pier: [-3, -6, 18, 0], lodge: [-1, -4, -40, 5], falls: [-4, -4, 19, 12], ridge: [-93, -76, 0, 5], village: [80, 7, 90, 0], forest: [120, -143, 135, 0], stand: [-122, -40, 0, 0], fire: [0, 0, -24, 0], cascade: [-4, -4, 19, 0],
  spawn0: [null, null, 0, 0], spawn90: [null, null, 90, 0], spawn180: [null, null, 180, 0], spawn270: [null, null, 270, 0] };
const views = flag("views", HEAVY ? "fire,cascade,village" : { highlands: "arrival,lodge,falls,ridge,village,forest", stress: "arrival,falls,village,stand,fire", dive: "spawn0,spawn90,spawn180,spawn270" }[MAP]).split(",");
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
          const p = g.pending.shift(); g.rows.push([p.mode, gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6, p.round, p.drew]); gl.deleteQuery(p.q);
        }
        // About half the callbacks draw nothing. Their readings are dropped below (found by Forge, 22 December).
        const q = gl.createQuery(), mode = g.mode, round = g.round, before = g.drawn ?? 0;
        gl.beginQuery(x.TIME_ELAPSED_EXT, q);
        try { cb(t, f); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); g.pending.push({ q, mode, round, drew: (g.drawn ?? 0) - before }); }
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
    // The ground is every mesh whose material carries the Forge's own ground shader.
    const ground = () => { const m = []; scene.traverse((o) => { if (o.isMesh && o.material?.terrainPressure) m.push(o); }); return m; };
    let swapped = [], plainGround = null;
    const dress = () => {
      for (const o of ground()) {
        o.renderOrder = g.mode === "ground-last" ? 1 : g.mode === "plain-ground" ? -1 : 0; // -1: a new material would otherwise be drawn last
        if (g.mode === "plain-ground") { plainGround ??= new o.material.constructor({ color: 0x8a8a80 }); swapped.push([o, o.material]); o.material = plainGround; }
      }
    };
    const undress = () => { for (const [o, m] of swapped) o.material = m; swapped = []; };
    const after = scene.onAfterRender;
    scene.onAfterRender = function (...a) { after.apply(this, a); undress(); };
    // The Forge's limiter as far as the page can reach it: water, spray and the ground's close detail. Not the thinning
    // of thick fire and smoke, nor the coarser far ground.
    { const held = new Set(); scene.traverse((o) => { for (const u of [o.material?.terrainPressure, o.material?.uniforms?.pressure]) if (u) held.add(u); });
      for (const u of held) { let v = u.value; Object.defineProperty(u, "value", { get: () => (g.mode === "limiter" ? 1 : v), set: (x) => { v = x; }, configurable: true, enumerable: true }); }
      g.has.limits = held.size; g.has.ground = () => ground().length; }
    // One eye's picture on the page's own canvas, with no time passing between two of them.
    g.picture = (mode) => {
      const r = g.renderer, gl = g.gl, was = g.mode, target = r.getRenderTarget(), eye = g.left.clone();
      eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
      eye.matrixWorld.copy(g.left.matrixWorld); eye.matrixWorldInverse.copy(g.left.matrixWorldInverse); eye.projectionMatrix.copy(g.left.projectionMatrix); eye.projectionMatrixInverse.copy(g.left.projectionMatrixInverse);
      const view = r.getViewport(g.left.viewport.clone()), ratio = r.getPixelRatio();
      g.shotCamera = eye; g.mode = mode; r.xr.enabled = false;
      try {
        r.setRenderTarget(null); r.setViewport(0, 0, Math.min(g.eyes[0][0], gl.drawingBufferWidth) / ratio, Math.min(g.eyes[0][1], gl.drawingBufferHeight) / ratio);
        r.clear(); r.render(scene, eye);
        const [x, y, w, h] = gl.getParameter(gl.VIEWPORT), px = new Uint8Array(w * h * 4);
        gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
        return { w, h, px };
      } finally { g.shotCamera = null; g.mode = was; r.setViewport(view); r.xr.enabled = true; r.setRenderTarget(target); }
    };
    g.compare = (modes, keep) => {
      const base = g.picture("full"), out = {};
      const png = ({ w, h, px }) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"), d = x.createImageData(w, h); for (let j = 0; j < h; j++) d.data.set(px.subarray((h - 1 - j) * w * 4, (h - j) * w * 4), j * w * 4); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; x.putImageData(d, 0, 0); return c.toDataURL("image/png"); };
      let lit = 0; for (let i = 0; i < base.px.length; i += 4) if (base.px[i] + base.px[i + 1] + base.px[i + 2] > 12) lit++;
      out.full = { w: base.w, h: base.h, lit: +(lit / (base.w * base.h)).toFixed(3), png: keep ? png(base) : null };
      for (const m of ["full again", ...modes]) {
        const p = g.picture(m === "full again" ? "full" : m); let differ = 0, most = 0;
        for (let i = 0; i < p.px.length; i += 4) { const d = Math.max(Math.abs(p.px[i] - base.px[i]), Math.abs(p.px[i + 1] - base.px[i + 1]), Math.abs(p.px[i + 2] - base.px[i + 2])); if (d) differ++; if (d > most) most = d; }
        out[m] = { differ: +(differ / (p.w * p.h)).toFixed(5), most, png: keep && m !== "full again" ? png(p) : null };
      }
      return out;
    };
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
      dress(); g.drawn = (g.drawn ?? 0) + 1;
      if (!r.xr.isPresenting || cam !== r.xr.getCamera()) return;
      g.eyes = cam.cameras.map((c) => [c.viewport.z, c.viewport.w]); g.left = cam.cameras[0];
      if (!r0) {
        r0 = r; g.renderer = r; g.gl = r.getContext(); const draw = r.renderBufferDirect, sm = r.shadowMap.render;
        r.shadowMap.render = function (...x) { if (g.mode !== "noShadowPass") return sm.apply(this, x); };
        r.renderBufferDirect = function (...p) {
          const o = p[4], eye = p[0] === g.shotCamera || cam.cameras.includes(p[0]);
          if (g.order && p[0] === cam.cameras[0] && !p[3].transparent) { const k = o.material?.terrainPressure ? "GROUND" : kind(o); if (g.order.at(-1) !== k) g.order.push(k); }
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
    for (let i = 0; i < rounds; i++) for (const m of i % 2 ? [...modes].reverse() : modes) { await ev(([m, i]) => { window.__gpu.round = i; window.__gpu.step(m); }, [m, i]); await frames(per); }
    await ev(() => window.__gpu.step("after")); await frames(8);
    return ev(() => {
      const g = window.__gpu; g.on = false; const by = {};
      for (const [m, ms, , drew] of g.rows) if (drew) (by[m] ??= []).push(ms);
      const med = (x) => { x.sort((a, b) => a - b); return +x[x.length >> 1].toFixed(3); };
      return { raw: g.rows, none: !!g.none, disjoint: g.disjoint, eyes: g.eyes, ms: Object.fromEntries(Object.entries(by).filter(([m]) => m !== "after").map(([m, x]) => [m, { n: x.length, med: med(x), p10: +x[Math.floor(x.length / 10)].toFixed(3), p90: +x[Math.floor(x.length * 0.9)].toFixed(3) }])) };
    });
  };
  for (const name of views) {
    const [x, z, yaw, pitch] = ALL[name];
    await ev(([x, z, y, p]) => { if (x !== null) window.__nswpTest.teleport(x, z); window.__nswpTest.face(y, p); }, [x, z, yaw, pitch]);
    await frames(10);
    const settled = await until(() => ev(([x, z]) => { const a = window.__forge.adaptive(); return !a || (!a.busy && !a.failed && (x === null || !a.focus || (Math.abs(a.focus.x - x) < 7 && Math.abs(a.focus.z - z) < 7))); }, [x, z]), 20000);
    await frames(40);
    const v = await run(["full", "quarter", "noShadowPass", ...PARTS], 6, 14);
    Object.assign(v, await ev(() => { const g = window.__gpu; return { sunShadow: g.has.sunShadow(), haze: g.has.haze(), pineMaterials: g.pineMaterials ?? null, limits: g.has.limits, ground: g.has.ground(), detail: window.__forge.adaptive()?.levels ?? null }; }));
    v.again = (await run(["full"], 1, 60)).ms.full;
    v.settled = !!settled;
    v.counts = await ev(async () => { const g = window.__gpu, d = window.__nswpTest.framesDrawn; g.count = {}; const at = d(); while (d() < at + 1) await new Promise((r) => setTimeout(r, 4)); const a = d(); g.count = {}; while (d() < a + 10) await new Promise((r) => setTimeout(r, 4)); const n = d() - a, c = g.count; g.count = null; return Object.entries(c).map(([k, [calls, tri]]) => [k, +(calls / n).toFixed(1), Math.round(tri / n)]).sort((p, q) => q[2] - p[2]); });
    v.calls = +v.counts.reduce((s, c) => s + c[1], 0).toFixed(0); v.triangles = v.counts.reduce((s, c) => s + c[2], 0);
    if (SPLIT) {
      const kinds = v.counts.filter(([k]) => !k.startsWith("other:")).slice(0, 14).map(([k]) => "no:" + k);
      v.split = (await run(["full", ...kinds], 6, 10)).ms;
    }
    if (HEAVY) {
      const all = v.ms.full.med;
      console.log(name, "saves:", PARTS.map((m) => `${m} ${(all - v.ms[m].med).toFixed(2)} ms (${Math.round((100 * (all - v.ms[m].med)) / all)}%)`).join(", "));
      // The solid things in the order they are drawn, one frame: does the ground come before what hides it?
      v.order = await ev(async () => { const g = window.__gpu, d = window.__nswpTest.framesDrawn, at = d(); g.order = []; while (d() < at + 2) await new Promise((r) => setTimeout(r, 4)); const o = g.order; g.order = null; const again = o.indexOf(o[0], 1); return o.slice(0, again > 0 ? Math.max(again, 24) : 24); });
      const shots = await ev(([m, keep]) => window.__gpu.compare(m, keep), [["ground-last", "limiter"], !!SHOTS]);
      for (const [m, p] of Object.entries(shots)) { if (p.png) writeFileSync(join(SHOTS, `${name}-${m}.png`), Buffer.from(p.png.split(",")[1], "base64")); delete p.png; }
      v.pictures = shots;
      console.log(name, "draw order:", v.order.join(" > "), "\n ", name, "pictures:", JSON.stringify(shots));
      await frames(10);
    } else if (SHOTS) await page.screenshot({ path: join(SHOTS, `${name}.png`), scale: "css" });
    out.views[name] = v;
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(v.ms).map(([m, x]) => [m, x.med]))), "p10-p90", v.ms.full?.p10, v.ms.full?.p90, "again", v.again?.med, "shadow", v.sunShadow, "haze", v.haze, "pines", v.pineMaterials, "calls", v.calls, "tri", v.triangles, "settled", v.settled, "eyes", JSON.stringify(v.eyes), v.disjoint ? "disjoint " + v.disjoint : "");
  }
  out.recipe = await ev(async () => { const b = new TextEncoder().encode(JSON.stringify(window.__forge.recipe())); return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].slice(0, 6).map((x) => x.toString(16).padStart(2, "0")).join(""); });
  out.errors = errors; out.ok = true;
  console.log("recipe", out.recipe, "errors", errors.length, out.setup.gpu);
} catch (e) { out.failed = String(e); console.error("FAILED", String(e).slice(0, 400)); process.exitCode = 1; }
finally { writeFileSync(OUT, JSON.stringify(out, null, 1)); await browser.close(); }
