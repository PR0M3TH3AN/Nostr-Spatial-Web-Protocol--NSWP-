// Glowing walls (glow-walls.ts; docs/backlog/cyberspace-glowing-walls-and-detail.md): what a hall's `walls: true` costs,
// and that it is light only and stands still for a visitor with Motion off. In this checkout's Gallery as built, a hall
// of 24 doors stood where the visitor stands, looking down it, fed our own worlds' pictures from the Gallery's own
// /previews/, on a phone-sized view (an upright phone, touch). Each way is a fresh page, settled, then drawn for ten
// seconds, counting frames:
//   - the hall with no walls;
//   - the same hall with its walls;
//   - the same hall with its walls, Motion off.
// The graphics are made up (SwiftShader: drawn by this machine's processor, not a graphics chip), so a number here is
// not a phone's or a Quest's: what is read is each way against the others, on the same machine, in the same run. The
// owner's Quest says what a real headset does. Sealed: no name resolves but the Gallery's, every socket closed.
//
//   npm run build && npm run trial -- trials/glow-walls.mjs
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
  console.error("glow-walls: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SECONDS = 10;
/** One way, in a fresh page: what it stood, and its frames a second over `SECONDS`. */
const measure = async (name, { touch, hall, still = false }) => {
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
    if (still) await ev(() => window.__nswpTest.controls.setTheme({ motion: false }));
    stood = await ev(() => window.__nswpTest.hall());
  }
  await page.waitForTimeout(1500);
  const before = await ev(() => window.__nswpTest.framesDrawn());
  const wallsBefore = await ev(() => window.__nswpTest.hall?.()?.walls ?? null);
  await page.waitForTimeout(SECONDS * 1000);
  const after = await ev(() => window.__nswpTest.framesDrawn());
  const wallsAfter = await ev(() => window.__nswpTest.hall?.()?.walls ?? null);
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
  return { name, fps: Math.round(fps * 10) / 10, msPerFrame: Math.round((1000 / Math.max(0.01, fps)) * 10) / 10, windows: windowsShown, hall: stood && { gates: stood.gates, softs: stood.softs, end: stood.end }, walls: { before: wallsBefore, after: wallsAfter }, errors };
};

const ways = [
  ["a hall, no walls", { touch: true, hall: { waterMost: 16 } }],
  ["a hall with its walls", { touch: true, hall: { waterMost: 16, walls: true } }],
  ["a hall with its walls, Motion off", { touch: true, hall: { waterMost: 16, walls: true }, still: true }],
];
const rows = [];
for (const [name, way] of ways) rows.push(await measure(name, way));
await browser.close();
results.ways = rows;
const [none, lit, still] = rows;
check("the hall without walls has none", none.walls.after === null, none.walls);
check("with walls: two, behind its doors, to a little past its end arch, and none a ray could find", lit.walls.after?.walls === 2 && lit.walls.after.pointable === 0 && Math.abs(lit.walls.after.lengths[0] - (lit.hall.end.at + 2.5)) < 0.3, { walls: lit.walls.after, end: lit.hall?.end });
check("with walls, their traces move", lit.walls.after?.moving === true && lit.walls.after.time > lit.walls.before.time + 1, lit.walls);
check("with Motion off, their traces stand still and the walls stay", still.walls.after?.walls === 2 && still.walls.after.moving === false && still.walls.after.time === still.walls.before.time, still.walls);
// What they cost is reported, not judged: frames a second against the same hall without them, on the same machine in
// the same run (a busy machine moves both).
check("no page errors", rows.every((r) => r.errors.length === 0), rows.flatMap((r) => r.errors));
console.log(JSON.stringify(results, null, 1));
console.log("\nway                                   frames/s   ms/frame");
for (const r of rows) console.log(`${r.name.padEnd(38)}${String(r.fps).padStart(8)}${String(r.msPerFrame).padStart(11)}`);
if (fail.length) {
  console.error(`glow-walls: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("glow-walls: measured, each way as it said");
