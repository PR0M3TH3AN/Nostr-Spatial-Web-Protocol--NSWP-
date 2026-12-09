// What water on every door costs (docs/plans/doors-come-to-be-seen.md §4; door-hall.ts `waterMost`, `HALL_WATER_MOST`):
// in this checkout's Gallery as built, a hall stood where the visitor stands, looking down it, fed our own worlds'
// pictures (full and soft, from sites/previews/, served from the Gallery's own /previews/ as a client's copies are).
// Each way is a fresh page, settled, then drawn for six seconds, counting frames:
//   - the Gallery alone, with no hall (its own two doors have windows in every way);
//   - "today" (as kit 0.134.0 drew a hall): only the nearest 4 doors have a window, each with its full picture;
//   - 16 windows on a phone-sized view (an upright phone, touch): soft pictures on every door and full ones on the
//     nearest 4, every window's water moving; then moving on the nearest 4 and still beyond;
//   - 24 windows on the same phone-sized view (as a desk stands them): every window moving; then moving on the nearest
//     8 and still beyond.
// The graphics are made up (SwiftShader: drawn by this machine's processor, not a graphics chip), so a number here is
// not a phone's or a Quest's: what is read is each way against the others, on the same machine, in the same run. The
// owner's Quest says what a real headset does.
//
//   npm run build && npm run trial -- trials/hall-frame-times.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const index = JSON.parse(readFileSync(join(NSWP, "sites", "previews", "index.json"), "utf8"));
const places = Object.values(index).filter((p) => p.soft);
// 24 doors, our worlds' pictures in turn, from the Gallery's own copies.
const doors = Array.from({ length: 24 }, (_, i) => {
  const p = places[i % places.length];
  return { destination: { url: `https://world-${i}.test/` }, label: `Place ${i + 1}`, pictureNow: true, picture: { url: `/previews/${p.sha256}.webp`, sha256: p.sha256 }, soft: { url: `/previews/${p.soft.sha256}.webp`, sha256: p.soft.sha256 } };
});
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("hall-frame-times: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SECONDS = 10;
/** One way, in a fresh page: what it stood, and its frames a second over `SECONDS`. */
const measure = async (name, { touch, hall, today = false }) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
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
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  // A touch, so the page knows the visitor is on a touch screen (a phone stands 16 doorways).
  if (touch) await page.touchscreen.tap(195, 300).catch(() => {});
  let stood = null;
  if (hall) {
    await ev((o) => {
      const t = window.__nswpTest;
      t.face(0);
      const [x, z] = t.where();
      // Full pictures on the nearest few, as these ways measured them (kit 0.135.0's "near"; a hall is soft by default since).
      t.standHall({ at: [x, z], heading: 0, pages: [{ doors: o.doors, next: null }], sharpen: "near", ...o.hall });
    }, { doors, hall });
    // Every soft picture and the nearest full ones in: the hall says so.
    stood = await until(async () => {
      const h = await ev(() => window.__nswpTest.hall());
      return h && h.gates > 0 && h.softs === h.gates && h.pictures >= Math.min(4, h.gates) ? h : null;
    }, 60000);
    // The pictures' fades done (0.4 s), so what shows is what stays.
    await page.waitForTimeout(1200);
    if (today)
      // As kit 0.134.0 drew a hall: a window only where a full picture shows, on the nearest 4; every other doorway
      // shows its veil, as it did.
      await ev(() => {
        const t = window.__nswpTest;
        let top = t.console.group;
        while (top.parent) top = top.parent;
        const hallGroup = top.getObjectByName("door-hall");
        hallGroup.traverse((o) => {
          const u = o.material?.uniforms;
          if (u?.amount && u?.softAmount) o.visible = u.amount.value > 0.5;
        });
      });
    stood = await ev(() => window.__nswpTest.hall());
  }
  await page.waitForTimeout(1500);
  const before = await ev(() => window.__nswpTest.framesDrawn());
  await page.waitForTimeout(SECONDS * 1000);
  const after = await ev(() => window.__nswpTest.framesDrawn());
  // The hall's windows showing (the Gallery's own two doors have theirs too, in every way, the hall-less one included).
  const windowsShown = await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const hallGroup = top.getObjectByName("door-hall");
    let n = 0;
    hallGroup?.traverse((o) => void (o.visible && o.material?.uniforms?.softAmount && n++));
    return n;
  });
  await ctx.close();
  const fps = (after - before) / SECONDS;
  return { name, fps: Math.round(fps * 10) / 10, msPerFrame: Math.round((1000 / Math.max(0.01, fps)) * 10) / 10, windows: windowsShown, hall: stood && { gates: stood.gates, softs: stood.softs, pictures: stood.pictures, still: stood.still }, errors };
};

const ways = [
  ["no hall", { touch: true, hall: null }],
  ["today: 4 windows, full pictures", { touch: true, hall: { waterMost: 16 }, today: true }],
  ["16 windows, all moving", { touch: true, hall: { waterMost: 16 } }],
  ["16 windows, 4 moving, 12 still", { touch: true, hall: { waterMost: 4 } }],
  ["24 windows, all moving", { touch: false, hall: { waterMost: 24 } }],
  ["24 windows, 8 moving, 16 still", { touch: false, hall: { waterMost: 8 } }],
];
const rows = [];
for (const [name, way] of ways) rows.push(await measure(name, way));
await browser.close();
results.ways = rows;
const of = (name) => rows.find((r) => r.name === name);
check("each way stood what it said", of("no hall").windows === 0 && of("today: 4 windows, full pictures").windows === 4 && of("16 windows, all moving").windows === 16 && of("16 windows, 4 moving, 12 still").hall?.still === 12 && of("24 windows, all moving").windows === 24 && of("24 windows, 8 moving, 16 still").hall?.still === 16, rows.map((r) => ({ name: r.name, windows: r.windows, hall: r.hall })));
check("no page errors", rows.every((r) => r.errors.length === 0), rows.flatMap((r) => r.errors));
console.log(JSON.stringify(results, null, 1));
console.log("\nway                                   frames/s   ms/frame   windows");
for (const r of rows) console.log(`${r.name.padEnd(38)}${String(r.fps).padStart(8)}${String(r.msPerFrame).padStart(11)}${String(r.windows).padStart(10)}`);
if (fail.length) {
  console.error(`hall-frame-times: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("hall-frame-times: measured, each way as it said");
