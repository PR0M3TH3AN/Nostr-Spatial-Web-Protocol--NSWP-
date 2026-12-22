// What a home's lamplight costs the GPU (packages/sdk/src/alloy.ts), in a made-up headset with Quest-sized eyes. One
// page, one mesh: its shader is swapped between frames, so nothing else differs. Measures only.
//   node trials/perf-try/lamp-light-gpu.mjs <built world with lamps> <out.json> [--shots=dir]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT, siteRules, fulfill } from "../lib.mjs";
const pw = await import(`${ROOT}/node_modules/playwright-core/index.mjs`);
const [DIST, OUT, ...flags] = process.argv.slice(2), SHOTS = flags.find((f) => f.startsWith("--shots="))?.slice(8);
const WORLD = "https://room.test";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
// Where the headset is, from where the visitor arrives (0, 0, 4), and which way it is turned (degrees, left is +).
const VIEWS = { arrival: [0, 1.6, 0, 0], "back wall by a lamp": [3.8, 1.6, -11.2, 0], "side wall by a lamp": [-5.9, 1.6, -9, 90] };
setTimeout(() => { console.error("over 3 minutes: stopped"); process.exit(2); }, 180000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=vulkan", "--enable-features=Vulkan", "--enable-gpu", "--ignore-gpu-blocklist"] });
const out = { dist: DIST, views: {} };
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 3360, height: 1760 } });
  await ctx.addInitScript(readFileSync(join(ROOT, "trials/perf-hooks/xr-init.js"), "utf8"));
  await ctx.addInitScript(`${readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8")}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(() => {
    const g = (window.__gpu = { rows: [], pending: [], frames: 0, mode: "", on: false, disjoint: 0 });
    const raf = XRSession.prototype.requestAnimationFrame;
    XRSession.prototype.requestAnimationFrame = function (cb) {
      return raf.call(this, (t, f) => {
        const layer = f.session.renderState.baseLayer, gl = layer?.context ?? window.__seen.renderers.at(-1)?.getContext();
        g.frames++; g.size = layer && [layer.framebufferWidth, layer.framebufferHeight];
        const x = gl && (g.ext ??= gl.getExtension("EXT_disjoint_timer_query_webgl2"));
        if (!g.on || !x) return cb(t, f);
        if (gl.getParameter(x.GPU_DISJOINT_EXT)) { g.disjoint++; for (const p of g.pending) gl.deleteQuery(p.q); g.pending.length = 0; }
        while (g.pending.length && gl.getQueryParameter(g.pending[0].q, gl.QUERY_RESULT_AVAILABLE)) { const p = g.pending.shift(); g.rows.push([p.mode, p.round, gl.getQueryParameter(p.q, gl.QUERY_RESULT) / 1e6]); gl.deleteQuery(p.q); }
        const q = gl.createQuery(), { mode, round } = g;
        gl.beginQuery(x.TIME_ELAPSED_EXT, q);
        try { cb(t, f); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); g.pending.push({ q, mode, round }); }
      });
    };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, () => {});
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = (out.errors = []);
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => /shader|GLSL|WebGL/i.test(m.text()) && m.type() === "error" && errors.push(m.text().slice(0, 300)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { const end = Date.now() + ms; for (;;) { const r = await Promise.resolve().then(f).catch(() => null); if (r || Date.now() > end) return r; await page.waitForTimeout(100); } };
  const frames = async (n) => { const d = await ev(() => window.__gpu.frames); if (!(await until(() => ev((d) => window.__gpu.frames >= d, d + n), 20000))) throw Error("headset frames stopped"); };
  await page.goto(WORLD + "/", { timeout: 40000 });
  const button = async () => { const b = page.locator("nswp-hud").getByRole("button", { name: /^Enter VR/ }).first(); if (await b.isVisible().catch(() => false)) return b; await page.locator("nswp-hud").getByRole("button", { name: "Menu", exact: true }).click({ timeout: 1000 }).catch(() => {}); await ev(() => window.__nswpTest?.hud?.setOpen?.(true, "look")).catch(() => {}); return (await b.isVisible().catch(() => false)) ? b : null; };
  const b = await until(button, 30000);
  if (!b) throw Error("no Enter VR button");
  await b.click({ timeout: 8000 });
  await frames(60);
  out.setup = await ev(() => {
    const g = window.__gpu, meshes = [];
    for (const s of window.__seen.scenes) s.traverse((o) => { if (o.isMesh && o.material?.uniforms?.uLamp) meshes.push(o); });
    const base = meshes[0]?.material; if (!base) return { meshes: 0 };
    const loop = /for \(int i = 0; i < (\d+); i\+\+\) \{[\s\S]*?\n\s*\}/, m = base.fragmentShader.match(loop);
    if (!m) return { meshes: meshes.length, noLoop: true };
    const n = +m[1], as = (body) => { const x = base.clone(); x.uniforms = base.uniforms; x.fragmentShader = base.fragmentShader.replace(loop, body); return x; };
    const times = (k) => m[0].replace(`i < ${n}`, `i < ${n * k}`).replace("uLamp[i]", `uLamp[i % ${n}] + float(i) * 0.0001`).replace("* lit", `* ${(1 / k).toFixed(6)} * lit`);
    const once = `float warm = 0.0; for (int i = 0; i < ${n}; i++) { vec3 to = uLamp[i] - vWorld; float d2 = dot(to, to); warm += (max(dot(N, to) * inversesqrt(d2 + 0.0001), 0.0) * 1.615 + 0.285) / (1.0 + d2 * 1.1); } c += uWarm * (vTone * 9.0 + 0.03) * warm;`;
    const kinds = { "with lamps": base, "without": as(""), "summed first": as(once), "8 times the lamps": as(times(8)) };
    g.set = (mode, round) => { g.mode = mode; g.round = round; for (const o of meshes) { o.visible = mode !== "no home"; if (kinds[mode]) o.material = kinds[mode]; } };
    const at = meshes.map((o) => { o.geometry.computeBoundingBox(); const p = o.geometry.attributes.position; return { triangles: (o.geometry.index?.count ?? p.count) / 3, vertices: p.count }; });
    const d = document.createElement("canvas").getContext("webgl2"), i = d.getExtension("WEBGL_debug_renderer_info");
    return { gpu: d.getParameter(i.UNMASKED_RENDERER_WEBGL), lamps: n, at: base.uniforms.uLamp.value.map((v) => v.toArray()), meshes: meshes.length, home: at, size: g.size, samples: window.__seen.renderers.at(-1).getContext().getParameter(0x80a9) };
  });
  console.log(JSON.stringify(out.setup));
  if (!out.setup.lamps || !/vulkan/i.test(out.setup.gpu) || /swiftshader|llvmpipe/i.test(out.setup.gpu)) throw Error("no lamps to swap, or not the real GPU");
  const modes = ["with lamps", "without", "summed first", "8 times the lamps", "no home"], rounds = 8;
  for (const [name, [x, y, z, yaw]] of Object.entries(VIEWS)) {
    await ev(([x, y, z, a]) => { window.__xr.position.set(x, y, z); window.__xr.quaternion.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); }, [x, y, z, (yaw * Math.PI) / 180]);
    for (const m of modes) { await ev((m) => window.__gpu.set(m, -1), m); await frames(5); }
    await ev(() => window.__gpu.set("with lamps", -1)); await frames(3);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `lamp-${name.replace(/ /g, "-")}.png`) });
    await ev(() => { window.__gpu.rows = []; window.__gpu.on = true; });
    for (let r = 0; r < rounds; r++) for (const m of r % 2 ? [...modes].reverse() : modes) { await ev(([m, r]) => window.__gpu.set(m, r), [m, r]); await frames(12); }
    await frames(5);
    // A callback that draws nothing reads 0 and is no frame (found by Forge, 22 December).
    const rows = (await ev(() => { window.__gpu.on = false; return window.__gpu.rows; })).filter((x) => x[2] > 0);
    const mid = (a) => { a = [...a].sort((p, q) => p - q); return a[a.length >> 1]; };
    const v = (out.views[name] = {});
    for (const m of modes) { const each = Array.from({ length: rounds }, (_, r) => mid(rows.filter((x) => x[0] === m && x[1] === r).map((x) => x[2]))).filter((x) => x !== undefined); v[m] = { ms: +mid(each).toFixed(3), low: +Math.min(...each).toFixed(3), high: +Math.max(...each).toFixed(3), rounds: each.length }; }
    v.lampsCost = +(v["with lamps"].ms - v.without.ms).toFixed(3); v.lampsCostFrom8 = +((v["8 times the lamps"].ms - v.without.ms) / 8).toFixed(3);
    console.log(name, JSON.stringify(v));
  }
  out.disjoint = await ev(() => window.__gpu.disjoint); console.log("disjoint", out.disjoint, "errors", JSON.stringify(errors));
} catch (e) { out.failed = String(e); console.error("FAILED", String(e).slice(0, 400), JSON.stringify(out.errors ?? [])); process.exitCode = 1; }
finally { writeFileSync(OUT, JSON.stringify(out, null, 1)); await browser.close(); }
