// A bench is solid (docs/plans/seats.md, part 2; solids.ts; sites/shared/world.ts, `canStand`): in this checkout's
// Gallery as built, whose two benches are made solid by the kit's one list (`kit.solid(addBench(...).footprint)`), a
// visitor walking into one stops at its edge, a person's width off it, every way they move:
//   - at a desk, the keys (W held, facing the bench);
//   - at a desk, a click on the floor past its far end, sighted over its seat (the kit's walk there);
//   - on an upright phone, a tap there (the same walk);
//   - in a made-up headset (iwer), a step there (straight there, stopping where they may not stand).
// And the page says what is solid and what is a seat: the two benches, each a seat for two.
// What is real: the Gallery as built, its rules, the kit in it, a real Chrome. Stand-ins: the headset, and every relay
// (closed). No name resolves but the Gallery's.
//
//   npm run build && npm run trial -- trials/solid-benches.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
// The bench on the right as you come in: at (4.4, 4.4), facing -x, 1.4 m along z and 0.48 m across x. Its near edge
// is at x 4.16; a person stands no nearer than 0.2 m to it.
const NEAR_EDGE = 4.4 - 0.24 - 0.2;
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("solid-benches: over six minutes, stopped: something waited with no end");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visit = async (name, { viewport = { width: 1100, height: 700 }, phone = false, headset = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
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
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  for (let i = 0; i < 300; i++) {
    if (await page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none").catch(() => false)) break;
    await page.waitForTimeout(300);
  }
  const ev = (fn, arg) => page.evaluate(fn, arg);
  return { name, ctx, page, ev, errors };
};
// Put them a little way off the bench, facing it (+x), and see how far they get.
const besideBench = (v) => v.ev(() => (window.__nswpTest.teleport(2.6, 4.4), window.__nswpTest.face(-90)));
// For a step: in line with the bench, which runs along z, a little way short of its end and facing along it (+z). A
// step to the floor past its far end is sighted over its seat (from the side, the bench hides the floor beyond it, and
// there is nothing to step to); the walk there meets its near end. Its near end is at z 3.7; a person stops at 3.5.
const NEAR_END = 4.4 - 0.7 - 0.2;
const behindBench = (v) => v.ev(() => (window.__nswpTest.teleport(4.4, 2.0), window.__nswpTest.face(180)));
const where = (v) => v.ev(() => window.__nswpTest.where());
const settle = async (v, ms) => {
  let last = null;
  for (let i = 0; i < ms / 250; i++) {
    await v.page.waitForTimeout(250);
    const now = await where(v);
    if (last && Math.abs(now[0] - last[0]) < 0.001 && Math.abs(now[1] - last[1]) < 0.001 && i > 4) break;
    last = now;
  }
  return where(v);
};

// At a desk: what the page says is solid, the keys, and a click on the floor beyond.
const desk = await visit("desk");
const declared = { solids: await desk.ev(() => window.__nswpTest.solids?.() ?? null), seats: await desk.ev(() => window.__nswpTest.seats?.() ?? null) };
results.declared = declared;
check("the Gallery says its two benches are solid, and each a seat for two", declared.solids?.length === 2 && declared.seats?.length === 2 && declared.seats.every((s) => s.w === 1.4 && s.height === 0.485), declared);
await besideBench(desk);
const from = await where(desk);
await desk.page.keyboard.down("w");
await desk.page.waitForTimeout(3000);
await desk.page.keyboard.up("w");
const keys = await settle(desk, 2000);
results["desk, the keys"] = { from, to: keys };
check("desk: walking into a bench with the keys stops at its edge", keys[0] > from[0] + 0.8 && keys[0] <= NEAR_EDGE + 0.02 && Math.abs(keys[1] - 4.4) < 0.3, results["desk, the keys"]);
await behindBench(desk);
await desk.ev(() => window.__nswpTest.step(4.4, 7));
const walked = await settle(desk, 6000);
results["desk, a walk to beyond it"] = walked;
check("desk: a walk to the floor beyond a bench stops at its edge", walked[1] > 2.8 && walked[1] <= NEAR_END + 0.02 && Math.abs(walked[0] - 4.4) < 0.3, walked);
const deskErrors = desk.errors;
await desk.ctx.close();

// On an upright phone: a tap's walk.
const phone = await visit("phone", { viewport: { width: 390, height: 844 }, phone: true });
await behindBench(phone);
await phone.ev(() => window.__nswpTest.step(4.4, 7));
const tapped = await settle(phone, 6000);
results["phone, a walk to beyond it"] = tapped;
check("phone: a tap's walk to the floor beyond a bench stops at its edge", tapped[1] > 2.8 && tapped[1] <= NEAR_END + 0.02 && Math.abs(tapped[0] - 4.4) < 0.3, tapped);
const phoneErrors = phone.errors;
await phone.ctx.close();

// In a made-up headset: into it with a real press, then a step to the floor beyond the bench.
const quest = await visit("headset", { headset: true });
await quest.ev(() => window.__nswpTest.hud.setOpen(true, "look"));
const enter = quest.page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
const box = await enter.boundingBox({ timeout: 15000 }).catch(() => null);
if (box) await quest.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
let presenting = false;
for (let i = 0; i < 60 && !presenting; i++) {
  presenting = await quest.ev(() => window.__nswpTest.state.xr === "presenting").catch(() => false);
  if (!presenting) await quest.page.waitForTimeout(300);
}
await quest.ev(() => window.__xr.position.set(0, 1.6, 0));
await quest.page.waitForTimeout(800);
await behindBench(quest);
await quest.page.waitForTimeout(500);
const startHeadset = await where(quest);
await quest.ev(() => window.__nswpTest.step(4.4, 7));
const stepped = await settle(quest, 4000);
results["headset, a step to beyond it"] = { presenting, from: startHeadset, to: stepped };
check("headset: a step to the floor beyond a bench stops at its edge", presenting && stepped[1] > startHeadset[1] + 0.3 && stepped[1] <= NEAR_END + 0.02, results["headset, a step to beyond it"]);
const questErrors = quest.errors;
await quest.ctx.close();

check("no page errors", [...deskErrors, ...phoneErrors, ...questErrors].length === 0, [...deskErrors, ...phoneErrors, ...questErrors]);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`solid-benches: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("solid-benches: as expected");
