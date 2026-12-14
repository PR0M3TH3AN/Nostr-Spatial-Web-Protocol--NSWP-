// A headset's strike and block (docs/plans/intent-in-every-mode.md, step 4; swing.ts, input.ts `strikes`, `blocks`):
// in this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real press of Enter VR.
// A stick (a test hook) is taken in the right hand, and a post stands half a metre ahead. Swung hard into the post, is
// it a strike, with how hard and where? Pushed slowly into it, is it not? Held across the chest, is it a block, and
// turned to point ahead, not?
//
// What is real: the Grove as built, its rules, the kit's input in it. What is made up: the headset and how its hand
// moves (iwer's Quest 3, moved by this script), the stick and the post (test hooks). Every relay is closed. The made-up
// headset draws a few frames a second here, so the hard swing is two long steps, timed by the clock.
//
//   npm run trial -- trials/strike-block.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { mkdirSync } from "node:fs";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
  // A part of a frame that threw is said in the console, not as a page error (frame-guard.ts): counted as one here.
  // And anything thrown out of a frame, which the made-up headset says raw ("TypeError: ...").
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // In, with a real press of Enter VR.
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
  // The right hand held out ahead, still.
  await ev(() => {
    const c = window.__xr.controllers.right;
    c.position.set(0.2, 1.2, -0.35);
    c.quaternion.set(0, 0, 0, 1);
  });
  await page.waitForTimeout(800);
  const out = join(SHOTS, "strike-block");
  mkdirSync(out, { recursive: true });
  const tracked = await until(async () => (await ev(() => window.__nswpTest.xrHands())).hands.filter((h) => h.gripShown).length === 2, 30000);
  check("both made-up controllers tracked", !!tracked, null);
  const rightGrip = async () => [...(await ev(() => window.__nswpTest.xrHands())).hands].sort((a, b) => b.grip[0] - a.grip[0])[0].grip;
  const g = await rightGrip();
  // The stick at the hand, lying across; the post half a metre ahead of it, at the same height.
  await ev(([x, y, z]) => window.__nswpTest.strikeStick(x, y, z), g);
  await ev(([x, y, z]) => window.__nswpTest.strikePost(x, y, z - 0.55), g);
  await page.waitForTimeout(500);
  await ev(() => window.__xr.controllers.right.updateButtonValue("squeeze", 1));
  await page.waitForTimeout(600);
  const stick = await ev(() => window.__nswpTest.thing("trial-stick")?.world ?? null);
  check("the stick taken in the right hand", !!stick && Math.hypot(stick[0] - g[0], stick[1] - g[1], stick[2] - g[2]) < 0.05, { stick, grip: g });
  // The head looking down 30 degrees at what the hand holds, for the pictures (the hands don't move with it).
  await ev(() => window.__xr.quaternion.set(-Math.sin(0.26), 0, 0, Math.cos(0.26)));
  // Held across the chest, low in front: a block.
  const across = await until(async () => ((await ev(() => window.__nswpTest.blocking())).length === 1 ? true : null), 4000);
  check("held across the front of the body: a block", !!across, await ev(() => window.__nswpTest.blocking()));
  await page.screenshot({ path: join(out, "1-blocking.png") });
  // Turned to point ahead: no block.
  await ev(() => window.__xr.controllers.right.quaternion.set(0, Math.sin(Math.PI / 4), 0, Math.cos(Math.PI / 4)));
  const ahead = await until(async () => ((await ev(() => window.__nswpTest.blocking())).length === 0 ? true : null), 4000);
  check("turned to point ahead: no block", !!ahead, await ev(() => window.__nswpTest.blocking()));
  await ev(() => window.__xr.controllers.right.quaternion.set(0, 0, 0, 1));
  await page.waitForTimeout(500);
  // Pushed slowly into the post: a touch, not a strike.
  await ev(() => new Promise((done) => {
    let i = 0;
    const tick = () => {
      const p = window.__xr.controllers.right.position;
      p.set(p.x, p.y, p.z - 0.02);
      if (++i >= 30) return done();
      requestAnimationFrame(tick);
    };
    tick();
  }));
  await page.waitForTimeout(400);
  check("pushed slowly into the post: no strike", (await ev(() => window.__nswpTest.lastStrike())) === null, await ev(() => window.__nswpTest.lastStrike()));
  // Back, and swung hard into it: two long steps, by the clock.
  await ev(() => {
    const p = window.__xr.controllers.right.position;
    p.set(p.x, p.y, p.z + 0.6);
  });
  await page.waitForTimeout(800);
  await ev(() => new Promise((done) => {
    let i = 0;
    const tick = () => {
      const p = window.__xr.controllers.right.position;
      p.set(p.x, p.y, p.z - 0.35);
      if (++i >= 2) return done();
      requestAnimationFrame(tick);
    };
    tick();
  }));
  const struck = await until(() => ev(() => window.__nswpTest.lastStrike()), 3000);
  const post = await ev(() => window.__nswpTest.thing("trial-post")?.world ?? null);
  results["the strike"] = struck;
  check("swung hard into the post: a strike on it, at least 1 m/s, where it is", !!struck && struck.met === "trial-post" && struck.strike.speed >= 1 && Math.abs(struck.strike.at[2] - (post[2] + 0.1)) < 0.25 && struck.strike.velocity[2] < 0, { struck, post });
  await page.screenshot({ path: join(out, "2-struck.png") });
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`strike-block: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`strike-block: ${Object.keys(results).filter((k) => results[k] === "ok").length} checks, all as expected`);
