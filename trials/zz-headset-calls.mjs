// zz probe, never committed: what each object costs in draw calls in a made-up Quest 3, stereo, per frame.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const WORLD = "https://192.168.77.9";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const out = {};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  for (const site of (process.env.SITES ?? "grove,cathedral").split(",")) {
    for (const way of (process.env.WAYS ?? "desk,headset").split(",")) {
      const DIST = join(NSWP, "sites", site, "dist");
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
      if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3); window.__xr.installRuntime({ forceInstall: true });`);
      await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin !== WORLD) return route.abort();
        const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
        if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
        return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
      });
      const page = await ctx.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
      const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
      const ev = (fn, arg) => page.evaluate(fn, arg);
      await page.goto(`${WORLD}/`, { timeout: 60000 });
      await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
      if (way === "headset") {
        await ev(() => navigator.xr.dispatchEvent(new Event("sessiongranted")));
        await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
      }
      const z = site === "cathedral" ? -18 : null;
      if (z !== null) { await ev((z) => window.__nswpTest.teleport(0, z), z); await ev(() => window.__nswpTest.face(0, 4)); }
      const d = await ev(() => window.__nswpTest.framesDrawn());
      await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, d), 60000);
      const got = await ev(async () => {
        const scene = window.__zzScene, renderer = window.__zzRenderer;
        const counts = new Map();
        let on = false;
        const label = (o) => {
          const names = [];
          for (let x = o; x && x !== scene; x = x.parent) names.unshift(x.name || (x.isMesh ? "mesh" : x.type));
          return names.slice(0, 4).join(" / ");
        };
        const hook = (root) => root.traverse((o) => {
          if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite) || o.__zz) return;
          o.__zz = true;
          const prev = o.onBeforeRender;
          o.onBeforeRender = function (...a) { if (on) { const k = label(o); counts.set(k, (counts.get(k) ?? 0) + 1); } return prev.apply(this, a); };
        });
        hook(scene);
        const xr = renderer.xr.getSession();
        await new Promise((done) => {
          const tick = (f) => (f(), 0);
          if (xr) {
            xr.requestAnimationFrame(() => { hook(scene); on = true; xr.requestAnimationFrame(() => { on = false; done(); }); });
          } else {
            requestAnimationFrame(() => { hook(scene); on = true; requestAnimationFrame(() => { on = false; done(); }); });
          }
        });
        const list = [...counts].sort((a, b) => b[1] - a[1]);
        return { info: { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }, sum: list.reduce((n, [, c]) => n + c, 0), list };
      });
      out[`${site} ${way}`] = { ...got, errors };
      await ctx.close();
    }
  }
} finally {
  await browser.close();
}
writeFileSync(process.env.OUT ?? "/dev/stdout", JSON.stringify(out, null, 1));
