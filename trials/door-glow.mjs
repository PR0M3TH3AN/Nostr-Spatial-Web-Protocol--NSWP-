// A door's light from its own picture (docs/plans/door-glow-from-its-picture.md; the owner, 2026-12-05: "can the glow
// of light from the doors be colored by the average sample of the 360 image?"). In this checkout's Gallery as built, a
// hall of our nine worlds' doors (their soft pictures, from the Gallery's own /previews/), looked down from its mouth:
//   - pictures side by side, at a desk and on an upright phone: the hall's colour on every door (`glow: "accent"`, as
//     every hall was until now), and each door's light from its own picture (the default), to SHOTS/door-glow/;
//   - each door's light is its picture's colour, lifted: not the hall's, never dark (lightness at least 0.55), the
//     Cathedral's nearly black picture included; the frames keep the hall's colour;
//   - with Motion off, the colour is there at once, as the picture comes;
//   - no page errors.
// What is real: the Gallery as built, its rules, the kit and its hall in it. Stand-ins: the hall's doors, and every
// relay (closed). No name resolves but the Gallery's.
//
//   npm run build && npm run trial -- trials/door-glow.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const index = JSON.parse(readFileSync(join(NSWP, "sites", "previews", "index.json"), "utf8"));
const names = Object.keys(index).filter((k) => index[k].soft);
const doors = names.map((name, i) => {
  const p = index[name];
  return { destination: { url: `https://${name}.test/` }, label: name[0].toUpperCase() + name.slice(1), pictureNow: true, picture: { url: `/previews/${p.sha256}.webp`, sha256: p.sha256 }, soft: { url: `/previews/${p.soft.sha256}.webp`, sha256: p.soft.sha256 } };
});
const shots = join(SHOTS, "door-glow");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const errors = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("door-glow: over eight minutes, stopped: something waited with no end");
  process.exit(2);
}, 8 * 60 * 1000).unref();
const HALL = "#4cc9f0";
const lightness = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const stand = async (name, { phone = false, glow, motion = true }) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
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
  const frames = () => ev(() => window.__nswpTest.framesDrawn()).catch(() => 0);
  const untilFrames = async (ask, most) => {
    const from = await frames();
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || (await frames()) - from > most) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  for (let i = 0; i < 300; i++) {
    if (await ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  if (phone) await page.touchscreen.tap(195, 300).catch(() => {});
  await ev((m) => window.__nswpTest.controls.setTheme({ motion: m }), motion);
  await ev((o) => {
    const t = window.__nswpTest;
    t.face(0);
    const [x, z] = t.where();
    t.standHall({ at: [x, z], heading: 0, pages: [{ doors: o.doors, next: null }], ...(o.glow ? { glow: o.glow } : {}) });
  }, { doors, glow });
  // Every soft picture in: then, with Motion off, the colours are already there; with it on, a moment for them to come.
  const stood = await untilFrames(async () => {
    const h = await ev(() => window.__nswpTest.hall());
    return h && h.gates > 0 && h.softs === h.gates ? h : null;
  }, 600);
  const atOnce = await ev(() => window.__nswpTest.hall().standing.map((s) => ({ label: s.label, glow: s.glow })));
  await page.waitForTimeout(1500);
  const after = await ev(() => window.__nswpTest.hall().standing.map((s) => ({ label: s.label, glow: s.glow })));
  const file = join(shots, `${name}.png`);
  writeFileSync(file, await page.screenshot());
  await ctx.close();
  return { stood: !!stood, atOnce, after, file };
};

const deskBefore = await stand("desk-hall-colour", { glow: "accent" });
const deskAfter = await stand("desk-own-picture", {});
const phoneBefore = await stand("phone-hall-colour", { phone: true, glow: "accent" });
const phoneAfter = await stand("phone-own-picture", { phone: true });
const still = await stand("desk-own-picture-motion-off", { motion: false });
results.glows = deskAfter.after;
results.files = [deskBefore.file, deskAfter.file, phoneBefore.file, phoneAfter.file, still.file];
check("with the hall's colour, every door's light is the hall's", deskBefore.stood && deskBefore.after.every((d) => d.glow === HALL), deskBefore.after);
const own = deskAfter.after;
check("each door's light is its own picture's colour: not the hall's, never dark, and not all one colour", deskAfter.stood && own.length > 0 && own.every((d) => d.glow !== HALL && lightness(d.glow) >= 0.54) && new Set(own.map((d) => d.glow)).size >= Math.min(4, own.length), own.map((d) => ({ ...d, lightness: Math.round(lightness(d.glow) * 100) / 100 })));
const cathedral = own.find((d) => d.label === "Cathedral");
results.cathedral = cathedral ? { glow: cathedral.glow, lightness: Math.round(lightness(cathedral.glow) * 100) / 100 } : "not standing";
check("the Cathedral's nearly black picture still lights its door", !cathedral || lightness(cathedral.glow) >= 0.54, results.cathedral);
check("on a phone too", phoneAfter.stood && phoneAfter.after.every((d) => d.glow !== HALL), phoneAfter.after);
check("with Motion off, each colour is there at once, as its picture comes", still.stood && still.atOnce.every((d) => d.glow !== HALL), still.atOnce);
check("no page errors", errors.length === 0, errors);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`door-glow: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`door-glow: ${Object.values(results).filter((r) => r === "ok").length} checks, every one as expected; pictures in ${shots}`);
