// Twelve hats no relay has, in the visitor's bag, with every relay refusing its connection (nos.lol refusing, on the
// owner's evening of 2026-12-03, when Cyberspace hitched the whole machine): how many WebSockets the page opens in two
// minutes, with the menu open on "Your look" (its hats drawn on every tick) and with it shut. Before ITEM_ASK_AGAIN's
// hold, every draw of "Your look" asked the relays again for each hat not found; now a "not found" is answered from
// what was kept, and nothing is asked from inside a draw.
//
// What is real: this checkout's Gallery as built, its rules, the kit, "Your look" drawn from the Bag. Stand-ins: the
// bag (`__nswpTrial.has`), the visitor (`me`), and every relay (refusing; each socket counted).
//
// And BitPortal's soak's shape (`soak`): standing still, the menu shut, for five minutes, with the sockets opened, the
// page's event listeners and its heap after a forced collection counted each minute: flat after the first.
//
//   npm run build && npm run trial -- trials/hats-not-found.mjs [seconds] [soak]
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const core = await import(`${NSWP}/packages/core/dist/index.js`);

const SECONDS = Number(process.argv[2] ?? 120);
const SOAK = process.argv.includes("soak");
const WORLD = `https://${HOST}:4397`;
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const maker = core.getPublicKey(new Uint8Array(32).fill(9));
const HATS = Array.from({ length: 12 }, (_, i) => `37303:${maker}:missing-hat-${i}`);
const ME = core.getPublicKey(new Uint8Array(32).fill(8));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const out = {};
try {
  for (const menu of SOAK ? ["standing still, menu shut, five minutes"] : ["shut", "open on Your look"]) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    const sockets = { opened: 0, byRelay: {} };
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
      sockets.opened++;
      const host = new URL(ws.url()).host;
      sockets.byRelay[host] = (sockets.byRelay[host] ?? 0) + 1;
      void ws.close({ code: 1006, reason: "refused" });
    });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    await ctx.addInitScript(([has, me]) => {
      window.__nswpTrial = { has, me, lookEditor: { fromBag: true } };
    }, [HATS, ME]);
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    for (let i = 0; i < 300; i++) {
      if (await page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
      await page.waitForTimeout(300);
    }
    if (menu !== "shut") {
      await page.evaluate(() => window.__nswpTest.controls.signal("menuOpen"));
      await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "your-look"));
      await page.evaluate(() => window.__nswpTest.controls.run("your-look-part-hat"));
    }
    const start = sockets.opened;
    const marks = [];
    if (SOAK) {
      // Each minute: sockets opened in it, the page's listeners, and its heap after a forced collection (as BitPortal's soak).
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Performance.enable");
      const reading = async () => {
        await cdp.send("HeapProfiler.collectGarbage");
        const m = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]));
        return { listeners: m.JSEventListeners, heapMB: Math.round((m.JSHeapUsedSize / 1048576) * 10) / 10 };
      };
      let last = sockets.opened;
      marks.push({ minute: 0, sockets: 0, ...(await reading()) });
      for (let minute = 1; minute <= 5; minute++) {
        await page.waitForTimeout(60000);
        marks.push({ minute, sockets: sockets.opened - last, ...(await reading()) });
        last = sockets.opened;
      }
      out[menu] = { socketsInTheWindow: sockets.opened - start, eachMinute: marks, atLoad: start, byRelay: sockets.byRelay, errors };
      await ctx.close();
      continue;
    }
    for (let s = 0; s < SECONDS; s += 30) {
      await page.waitForTimeout(30000);
      marks.push(sockets.opened - start);
    }
    out[menu] = { socketsInTheWindow: sockets.opened - start, everyThirtySeconds: marks, atLoad: start, byRelay: sockets.byRelay, errors };
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ seconds: SECONDS, hats: HATS.length, ...out }, null, 1));
