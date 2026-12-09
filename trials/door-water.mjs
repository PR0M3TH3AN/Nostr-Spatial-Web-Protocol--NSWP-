// How a door's water reads over its soft picture, and what it costs (docs/plans/doors-come-to-be-seen.md; the owner,
// 2026-12-05: "always soft seems to load in better", and "can we make the water shader more pronounced to hide the
// lower quality?"). In this checkout's Gallery as built, a hall of our worlds' doors (their soft pictures, from the
// Gallery's own /previews/), every door soft (`sharpen: "never"`):
//   - pictures of a door close by: at a desk, on an upright phone, and at a headset's height in the made-up headset
//     (iwer), each with motion on and with it off (reduced motion: still water, as strong), to SHOTS/door-water/;
//   - the frame cost on a phone-sized view looking down the hall, 16 windows of water, drawn for 10 s.
// Run once on the build before a change and once after (`LABEL=before` / `LABEL=after`): the pictures and the numbers
// are put side by side. The graphics are made up (SwiftShader, this machine's processor): a frame time here is only
// read against the other run's.
//
//   npm run build && LABEL=after npm run trial -- trials/door-water.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const LABEL = process.env.LABEL || "now";
const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const index = JSON.parse(readFileSync(join(NSWP, "sites", "previews", "index.json"), "utf8"));
const places = Object.values(index).filter((p) => p.soft);
const doors = Array.from({ length: 24 }, (_, i) => {
  const p = places[i % places.length];
  return { destination: { url: `https://world-${i}.test/` }, label: `Place ${i + 1}`, pictureNow: true, picture: { url: `/previews/${p.sha256}.webp`, sha256: p.sha256 }, soft: { url: `/previews/${p.soft.sha256}.webp`, sha256: p.soft.sha256 } };
});
const shots = join(SHOTS, "door-water");
mkdirSync(shots, { recursive: true });
const results = { label: LABEL };
const fail = [];
const errors = [];
setTimeout(() => {
  console.error("door-water: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (name, { phone = false, headset = false, motion = true } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}), reducedMotion: motion ? "no-preference" : "reduce" });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  if (phone) await page.touchscreen.tap(195, 300).catch(() => {});
  // Motion as the visitor set it (Display's own row), the same as the browser's preference here.
  await ev((m) => window.__nswpTest.controls.setTheme({ motion: m }), motion);
  if (headset) {
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    await ev(() => window.__nswpTest.hud.setOpen(false));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
  }
  // A hall where the visitor stands, running -z, every door soft.
  const origin = await ev((d) => {
    const t = window.__nswpTest;
    t.face(0);
    const [x, z] = t.where();
    t.standHall({ at: [x, z], heading: 0, pages: [{ doors: d, next: null }], sharpen: "never" });
    return [x, z];
  }, doors);
  const stood = await until(async () => {
    const h = await ev(() => window.__nswpTest.hall());
    return h && h.gates > 0 && h.softs === h.gates ? h : null;
  }, 60000);
  return { ctx, page, ev, until, origin, stood };
};

// ---- Pictures of a door close by: 2.4 m from the first door on the right, facing it (+x). `COST_ONLY=1` takes none.
const COST_ONLY = process.env.COST_ONLY === "1";
for (const [device, o] of COST_ONLY ? [] : [["desk", {}], ["phone", { phone: true }], ["headset", { headset: true }]])
  for (const motion of [true, false]) {
    const name = `${device}-${motion ? "motion" : "still"}`;
    const v = await open(name, { ...o, motion });
    await v.ev((at) => (window.__nswpTest.teleport(at[0] - 0.2, at[1] - 3), window.__nswpTest.face(-90)), v.origin);
    await v.page.waitForTimeout(2500);
    const file = join(shots, `${LABEL}-${name}.png`);
    writeFileSync(file, await v.page.screenshot());
    // And a close crop of the door nearest the middle of the view, so the water's scale is plain.
    const size = v.page.viewportSize();
    const doorAt = await v.ev((w) => {
      const hall = window.__nswpTest.hall();
      const on = hall.standing.filter((s) => s.screen).sort((a, b) => Math.abs(a.screen[0] - w / 2) - Math.abs(b.screen[0] - w / 2))[0];
      return on ? on.screen : null;
    }, size.width);
    let crop = null;
    if (doorAt) {
      const w = Math.min(360, size.width);
      const h = Math.min(440, size.height);
      const x = Math.max(0, Math.min(size.width - w, doorAt[0] - w / 2));
      const y = Math.max(0, Math.min(size.height - h, doorAt[1] - h / 2));
      crop = join(shots, `${LABEL}-${name}-door.png`);
      writeFileSync(crop, await v.page.screenshot({ clip: { x, y, width: w, height: h } }));
    }
    results[name] = { file, crop, softs: v.stood?.softs ?? null, pictures: v.stood?.pictures ?? null };
    if (!v.stood || v.stood.pictures !== 0) fail.push(`${name}: every door soft, no full picture`);
    await v.ctx.close();
  }

// ---- The frame cost: a phone-sized view down the hall, 16 windows, `ROUNDS` times (default 1), each a fresh page.
const rounds = [];
for (let r = 0; r < Number(process.env.ROUNDS || 1); r++) {
  const v = await open("cost", { phone: true });
  await v.page.waitForTimeout(1500);
  const before = await v.ev(() => window.__nswpTest.framesDrawn());
  await v.page.waitForTimeout(10000);
  const after = await v.ev(() => window.__nswpTest.framesDrawn());
  rounds.push({ windows: v.stood?.gates ?? null, softs: v.stood?.softs ?? null, fps: (after - before) / 10 });
  await v.ctx.close();
}
{
  const fps = rounds.reduce((s, r) => s + r.fps, 0) / rounds.length;
  results.cost = { windows: rounds[0]?.windows ?? null, softs: rounds[0]?.softs ?? null, rounds: rounds.map((r) => Math.round(r.fps * 10) / 10), fps: Math.round(fps * 10) / 10, msPerFrame: Math.round((1000 / Math.max(0.01, fps)) * 10) / 10 };
}
await browser.close();
if (errors.length) fail.push(`page errors: ${errors.join(" | ")}`);
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`door-water: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`door-water (${LABEL}): pictures in ${shots}; ${results.cost.windows} windows at ${results.cost.fps} frames a second (${results.cost.msPerFrame} ms)`);
