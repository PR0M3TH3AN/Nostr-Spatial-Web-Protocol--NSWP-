// How long the page stands still as a carried item reaches the hand, in a made-up Quest 3 (iwer), and what it was
// doing: checking shader programs, handing textures to the graphics card, or something else. On a real Quest 3S every
// one of 11 visits to Cyberspace on 2026-12-18 had a frame of about 250 ms as the visitor's item arrived
// (docs/backlog/performance-whole-stack.md). Set up as trials/held-tag.mjs: this checkout's Grove under its built rules,
// the dart blaster signed by a key made for the run, every relay answered here. Sealed.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/held-item-freeze.mjs [--cpu=4] [--dist=<a built Grove>]
//
// A report, with three checks: the item is held, it is drawn, and no page errors. Compare two builds with it, in the
// order A B B A. Counts carry across machines; milliseconds only compare on one.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("held-item-freeze: gave up after 3 minutes");
  process.exit(2);
}, 3 * 60_000).unref();
const flag = (name) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const CPU = Number(flag("cpu") ?? 4);
const DIST = resolve(flag("dist") ?? join(NSWP, "sites", "grove", "dist"));
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Grove first: node scripts/build-sites.mjs grove");
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg" };
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("held-item-freeze stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

/** In the page, before anything: each frame's length, and the time spent in the calls that make it wait. */
const watch = () => {
  const w = (window.__freeze = { on: false, frames: [], calls: [] });
  const kinds = { getProgramParameter: "shaders", getProgramInfoLog: "shaders", getActiveUniform: "shaders", getUniformLocation: "shaders", linkProgram: "shaders", compileShader: "shaders", texImage2D: "textures", texSubImage2D: "textures", texStorage2D: "textures", texImage3D: "textures", texSubImage3D: "textures", generateMipmap: "textures", compressedTexSubImage2D: "textures", bufferData: "buffers" };
  for (const [name, kind] of Object.entries(kinds)) {
    const was = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...a) {
      if (!w.on) return was.apply(this, a);
      const t = performance.now();
      const got = was.apply(this, a);
      w.calls.push([t, performance.now() - t, kind, name]);
      return got;
    };
  }
  let last = 0;
  const tick = (now) => {
    const at = performance.now();
    if (w.on && last) w.frames.push([last, at - last]);
    last = at;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};
/** What a window of time holds: its longest frames, each with what was spent in it. */
const read = () => {
  const w = window.__freeze;
  w.on = false;
  const ms = (n) => +n.toFixed(1);
  const inside = (from, long) => {
    const sums = { shaders: 0, textures: 0, buffers: 0 };
    let programs = 0;
    for (const [t, took, kind, name] of w.calls) if (t >= from && t < from + long) {
      sums[kind] += took;
      if (name === "linkProgram") programs++;
    }
    return { shaders: ms(sums.shaders), textures: ms(sums.textures), buffers: ms(sums.buffers), programs };
  };
  const longest = [...w.frames].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([t, long]) => ({ ms: ms(long), ...inside(t, long) }));
  const sorted = w.frames.map((f) => f[1]).sort((a, b) => a - b);
  const out = { frames: w.frames.length, medianMs: ms(sorted[sorted.length >> 1] ?? 0), over50: sorted.filter((x) => x > 50).length, longest, linked: w.calls.filter((c) => c[3] === "linkProgram").length };
  w.frames = [];
  w.calls = [];
  return out;
};

const failed = [];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--ignore-gpu-blocklist", "--use-angle=gl", "--enable-gpu"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
  await ctx.addInitScript(watch);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", normalize(url.pathname.slice("/items/".length)));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  if (!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000))) throw new Error("no session started in the made-up headset");
  const gpu = await ev(() => { const gl = document.createElement("canvas").getContext("webgl2"); const x = gl?.getExtension("WEBGL_debug_renderer_info"); return { name: x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "not said", parallel: !!gl?.getExtension("KHR_parallel_shader_compile") }; });
  // The hands, controllers and doors settled, so what follows is the item's alone.
  await page.waitForTimeout(6000);
  const cdp = await ctx.newCDPSession(page);
  if (CPU > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await ev(() => void (window.__freeze.on = true));
  await page.waitForTimeout(3000);
  const quiet = await ev(read);
  await ev(() => void (window.__freeze.on = true));
  // The first asking may answer that its script must be allowed; the second is the visitor's yes.
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await page.waitForTimeout(4000);
  const taken = await ev(read);
  if (CPU > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  if (!held.ok) failed.push(`the item was not held: ${held.said}`);
  if ((await ev(() => window.__nswpTest.play?.()?.script)) !== "running") failed.push("the item's script is not running");
  if (errors.length) failed.push(`page errors: ${errors.join(" | ")}`);
  console.log(JSON.stringify({ gpu, cpu: CPU, held: held.said, quiet, taken }, null, 1));
} finally {
  await browser.close();
}
if (failed.length) {
  console.error(`held-item-freeze: ${failed.join("; ")}`);
  process.exit(1);
}
