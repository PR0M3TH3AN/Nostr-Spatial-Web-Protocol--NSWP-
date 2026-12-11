// How the visitor is playing, as a world's own code reads it (`controls.moving()`, `controls.onMoving`;
// docs/plans/intent-in-every-mode.md, step 1), in this checkout's Grove under its built rules: at a desk the casual
// way, then the intense way and back; on a touch screen as it arrives; and in a made-up Quest 3 (iwer), entered with a
// real press of Enter VR. A world's listener hears each change once.
//
// What is real: the Grove as built, its rules, the kit in it, a real press. What is made up: the headset (iwer's
// Quest 3). Every relay is closed; nothing is fetched from anywhere but the Grove's own files.
//
//   npm run trial -- trials/moving.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const open = async (o = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: o.viewport ?? { width: 1100, height: 700 }, ...(o.touch ? { hasTouch: true, isMobile: true } : {}) });
  if (o.headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // A world's own code listening, as any would.
  await page.evaluate(() => {
    window.__heard = [];
    window.__nswpTest.controls.onMoving((m) => window.__heard.push(m));
  });
  const moving = () => page.evaluate(() => window.__nswpTest.moving());
  const heard = () => page.evaluate(() => window.__heard);
  return { ctx, page, errors, until, moving, heard };
};

try {
  // ---- At a desk: casual, then the intense way (as the visitor's own switch does), and back.
  {
    const v = await open();
    check("at a desk, as it arrives: casual", (await v.moving()) === "casual", await v.moving());
    await v.page.evaluate(() => window.__nswpTest.fps.setEnabled(true));
    const on = await v.until(async () => ((await v.moving()) === "intense" ? true : null), 5000);
    check("the intense way taken: intense", !!on, await v.moving());
    await v.page.evaluate(() => window.__nswpTest.fps.setEnabled(false));
    await v.until(async () => ((await v.moving()) === "casual" ? true : null), 5000);
    check("and back: casual, each change heard once", JSON.stringify(await v.heard()) === JSON.stringify(["intense", "casual"]), await v.heard());
    check("no page errors at a desk", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // ---- A touch screen: touch as it arrives (the device says so), and still after a tap, with no change to hear.
  {
    const v = await open({ touch: true, viewport: { width: 390, height: 844 } });
    const arrived = await v.moving();
    await v.page.touchscreen.tap(195, 300);
    await v.page.waitForTimeout(500);
    check("on a phone: touch as it arrives, and after a tap, nothing changed to hear", arrived === "touch" && (await v.moving()) === "touch" && (await v.heard()).length === 0, { arrived, moving: await v.moving(), heard: await v.heard() });
    check("no page errors on a phone", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // ---- In a headset, entered with a real press of Enter VR.
  {
    const v = await open({ headset: true });
    await v.page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = v.page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await v.until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await v.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const inHeadset = await v.until(() => v.page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("a session starts in the made-up headset", !!inHeadset, await v.page.evaluate(() => window.__nswpTest.state.xr));
    const said = await v.until(async () => ((await v.moving()) === "headset" ? true : null), 5000);
    check("in a headset: headset, and heard", !!said && (await v.heard()).includes("headset"), { moving: await v.moving(), heard: await v.heard() });
    check("no page errors in the headset", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`moving: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`moving: ${Object.keys(results).length} checks, all as expected`);
