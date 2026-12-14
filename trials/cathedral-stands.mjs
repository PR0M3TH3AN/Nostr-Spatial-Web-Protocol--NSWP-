// The Cathedral's whole frame where a visitor stands in the aisle facing the stage: its draw calls and triangles at a
// desk and on a phone, at each stand (z 12, where cathedral-look judges, to z -21, by the stage). Worlds' count of
// 2026-12-11 (docs/backlog/cathedral-over-budget-near-the-stage.md): near the stage the hall was over the kit's budget,
// which cathedral-look, counting at z 12 only, doesn't see. Printed, with the budget (100,000 triangles, 50 calls)
// beside each; judged only where BUDGET=1. Counts only, no timings: they are the same on any machine.
//
// Sealed as cathedral-look is: the page is served at a made-up private address from sites/cathedral/dist, every other
// request refused and every socket answered here with nothing.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-stands.mjs
//   STANDS=-14,-18 WAYS=desk npm run trial -- trials/cathedral-stands.mjs
//   PARTS=1 ...   also each stand's draws by size: every call's triangles in one frame, largest first, as the page sends
//                 them to WebGL (a Docent is its mesh's 11,652, 5,513 or 1,504; the hall's own merged meshes show too)
//   WAYS=headset  in a made-up Quest 3 (iwer), in VR: the Docents' meshes come from its eye buffer's size and fov
//
// At each stand, the three nearest Docents' meshes too (0 the finest, 2 the plainest), chosen by their size on the
// screen (DOCENT_MESH, docent.ts): the nearest player is never on the plainest.
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const WORLD = "https://192.168.77.9";
const DIST = process.env.DIST ?? join(NSWP, "sites", "cathedral", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const STANDS = (process.env.STANDS ?? "12,-10,-14,-18,-21").split(",").map(Number);
const out = {};
const asked = new Set();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  for (const way of (process.env.WAYS ?? "desk,phone").split(",")) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
    if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3); window.__xr.installRuntime({ forceInstall: true });`);
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) { asked.add(url.origin); return route.abort(); }
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    // Each call's triangles in one frame, when asked: WebGL's own draw calls, counted as the page makes them.
    if (process.env.PARTS) await ctx.addInitScript(() => {
      const w = window;
      w.__parts = null;
      // A mark at each frame's start: this page's first animation callback, so it runs before the world's own each frame.
      const mark = () => { if (w.__parts) w.__parts.push("frame"); requestAnimationFrame(mark); };
      requestAnimationFrame(mark);
      const tri = (mode, count) => (mode === 4 ? count / 3 : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
      for (const C of [WebGLRenderingContext, WebGL2RenderingContext]) {
        const de = C.prototype.drawElements, da = C.prototype.drawArrays;
        C.prototype.drawElements = function (mode, count, ...rest) { if (w.__parts) w.__parts.push(tri(mode, count)); return de.call(this, mode, count, ...rest); };
        C.prototype.drawArrays = function (mode, first, count) { if (w.__parts) w.__parts.push(tri(mode, count)); return da.call(this, mode, first, count); };
        for (const n of ["drawElementsInstanced", "drawArraysInstanced"]) {
          const f = C.prototype[n];
          if (!f) continue;
          C.prototype[n] = function (...a) { if (w.__parts) w.__parts.push(n === "drawElementsInstanced" ? tri(a[0], a[1]) * a[4] : tri(a[0], a[2]) * a[3]); return f.apply(this, a); };
        }
      }
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && /shader|WebGL|GLSL|\[nswp\]/i.test(m.text()) && errors.push(m.text().slice(0, 300)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await page.goto(`${WORLD}/`, { timeout: 60000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
    if (way === "headset") {
      // The browser says a session may carry on: VR with no press.
      await ev(() => navigator.xr.dispatchEvent(new Event("sessiongranted")));
      out[`${way} presenting`] = !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000));
    }
    const d0 = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
    for (const z of STANDS) {
      await ev((z) => window.__nswpTest.teleport(0, z), z);
      await ev(() => window.__nswpTest.face(0, 4));
      const d = await ev(() => window.__nswpTest.framesDrawn());
      await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 12, d), 30000);
      out[`${way} z ${z}`] = await ev(() => window.__nswpTest.drawn?.());
      out[`${way} z ${z} nearest docents`] = await ev(() => window.__nswpTest.docentMeshes?.().slice(0, 3) ?? null);
      if (process.env.PARTS) {
        await ev(() => (window.__parts = []));
        await until(() => ev(() => window.__parts.filter((x) => x === "frame").length >= 3), 15000);
        const parts = await ev(() => { const p = window.__parts; window.__parts = null; return p; });
        // The calls between the first two whole frames' marks.
        const a = parts.indexOf("frame"), b = parts.indexOf("frame", a + 1);
        out[`${way} z ${z} parts`] = parts.slice(a + 1, b).map(Math.round).sort((x, y) => y - x);
      }
      if (process.env.SHOT) await page.screenshot({ path: `${process.env.SHOT}-${way}-z${z}.png` });
    }
    out[`${way} errors`] = errors;
    await ctx.close();
  }
} finally {
  await browser.close();
}
out.askedElsewhere = [...asked];
const plainNearest = Object.entries(out).filter(([k, v]) => k.endsWith("nearest docents") && Array.isArray(v) && v[0]?.mesh === 2 && v[0].far < 4).map(([k, v]) => `${k}: ${JSON.stringify(v[0])}`);
const over = Object.entries(out).filter(([k, v]) => / z -?\d+$/.test(k) && !k.startsWith("headset") && v && (v.calls > 50 || v.triangles > 100000)).map(([k, v]) => `${k}: ${v.calls} calls, ${v.triangles} triangles`);
const errs = Object.entries(out).filter(([k, v]) => k.endsWith(" errors") && v.length);
console.log(JSON.stringify(out, null, 2));
console.log(over.length ? `over the budget: ${over.join("; ")}` : "every stand within the budget");
if (plainNearest.length) console.log(`the nearest Docent on the plainest mesh: ${plainNearest.join("; ")}`);
if (errs.length || plainNearest.length || (process.env.BUDGET && over.length)) {
  console.error(`FAILED: ${errs.length ? "page errors" : plainNearest.length ? "the nearest Docent on the plainest mesh" : "over the budget"}`);
  process.exit(1);
}
