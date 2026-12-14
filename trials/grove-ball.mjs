// The Grove's ball (the owner, 2026-12-01: "Yes, add the ball"; sites/grove/src/main.ts), thrown in a headset: in this
// checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real press of Enter VR. The
// visitor stands so their right hand is at the ball on its stand; the hand closes on it (the grip), swings ahead and a
// little up, and opens. Is it taken, does it leave with the hand's own speed and way, rest on the floor ahead, and
// is it back on its stand 10 s after it came to rest? A picture from the thrower's view as it flies, and at rest.
//
// What is real: the Grove as built, its rules, its ball and stand, the kit's input in it. What is made up: the headset
// and how its hand moves (iwer's Quest 3, moved by this script). Every relay is closed. The made-up headset draws
// a few frames a second here, so the swing is slow: the checks are against the hand's own pace, by the clock.
//
//   npm run trial -- trials/grove-ball.mjs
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
  const out = join(SHOTS, "grove-ball");
  mkdirSync(out, { recursive: true });
  const ballAt = () => ev(() => window.__nswpTest.thing("grove-ball")?.world ?? null);
  const home = await ballAt();
  check("the ball is on its stand by the hearth", !!home && Math.abs(home[0] - 1.1) < 0.01 && Math.abs(home[2] - 0.1) < 0.01 && Math.abs(home[1] - 0.865) < 0.01, home);
  // The right hand, its grip; the visitor stepped so that grip is at the ball, and the hand raised or lowered to it.
  const rightGrip = async () => [...(await ev(() => window.__nswpTest.xrHands())).hands].sort((a, b) => b.grip[0] - a.grip[0])[0].grip;
  // Wait for the made-up controllers to be tracked: on a busy machine they come a while after the session starts.
  const tracked = await until(async () => (await ev(() => window.__nswpTest.xrHands())).hands.filter((h) => h.gripShown).length === 2, 30000);
  check("both made-up controllers tracked", !!tracked, await ev(() => window.__nswpTest.xrHands().hands.map((h) => h.gripShown)));
  let g = await rightGrip();
  const [hx, hz] = await ev(() => window.__nswpTest.where());
  await ev(([x, z]) => window.__nswpTest.teleport(x, z), [hx + home[0] - g[0], hz + home[2] - g[2]]);
  await ev((dy) => {
    const p = window.__xr.controllers.right.position;
    p.set(p.x, p.y + dy, p.z);
  }, home[1] - g[1]);
  await page.waitForTimeout(800);
  g = await rightGrip();
  results["the right grip, beside the ball"] = { grip: g.map((n) => Math.round(n * 1000) / 1000), ball: home };
  // The head looking down at it, 40 degrees, as someone reaching for a ball does (the hands don't move with it).
  await ev(() => window.__xr.quaternion.set(-Math.sin(0.35), 0, 0, Math.cos(0.35)));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, "0-on-its-stand.png") });
  await ev(() => window.__xr.controllers.right.updateButtonValue("squeeze", 1));
  await page.waitForTimeout(500);
  const inHand = await ballAt();
  check("taken with the grip: it moves with the hand", !!inHand && Math.hypot(inHand[0] - g[0], inHand[1] - g[1], inHand[2] - g[2]) < 0.15, { inHand, grip: g });
  // The swing, in the page, a step each frame, the hand opening with its last step.
  const steps = Array.from({ length: 8 }, () => [0, 0.01, -0.04]);
  const swungMs = await ev(
    (steps) =>
      new Promise((done) => {
        const t0 = performance.now();
        let i = 0;
        const tick = () => {
          const [a, b, c] = steps[i++];
          const p = window.__xr.controllers.right.position;
          p.set(p.x + a, p.y + b, p.z + c);
          if (i >= steps.length) {
            window.__xr.controllers.right.updateButtonValue("squeeze", 0);
            return done(Math.round(performance.now() - t0));
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
    steps,
  );
  const letGoAt = await ballAt();
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(out, "1-in-the-air.png") });
  const thrown = await until(() => ev(() => window.__nswpTest.lastThrow()), 3000);
  await page.waitForTimeout(2000);
  const rest = await ballAt();
  await page.screenshot({ path: join(out, "2-at-rest.png") });
  const v = thrown?.thrown?.velocity ?? [0, 0, 0];
  const pace = Math.hypot(0.32, 0.08) / (swungMs / 1000);
  results["the throw"] = { thrown: thrown?.thrown, pace: Math.round(pace * 100) / 100, letGoAt, rest, swungMs };
  check("it left with the hand's way (ahead, a quarter as much up) and its own speed, nothing added", v[2] < 0 && Math.abs(v[1] / v[2] + 0.25) < 0.05 && thrown.thrown.speed > pace * 0.5 && thrown.thrown.speed < pace * 1.5, { v, speed: thrown?.thrown?.speed, pace });
  // How far ahead its own arc brings it down, falling from where it was let go with that speed and way.
  const inAir = (v[1] + Math.sqrt(v[1] * v[1] + 2 * 9.8 * (letGoAt[1] - 0.065))) / 9.8;
  const arc = -v[2] * inAir;
  const went = letGoAt[2] - (rest?.[2] ?? letGoAt[2]);
  results["how far ahead it came down, and its arc's say, m"] = { went: Math.round(went * 1000) / 1000, arc: Math.round(arc * 1000) / 1000 };
  check("it flew its own arc and came to rest on the floor ahead (within a third of the arc)", !!rest && Math.abs(rest[1] - 0.065) < 0.02 && Math.abs(went - arc) < arc / 3, { letGoAt, rest, went, arc });
  // Back on its stand 10 s after it came to rest: not before (looked at about 6 s on), and then at once.
  await page.waitForTimeout(3500);
  const stillThere = await ballAt();
  check("still where it rested, some 6 s on", Math.hypot(stillThere[0] - rest[0], stillThere[2] - rest[2]) < 0.01, stillThere);
  const backAt = await until(async () => {
    const b = await ballAt();
    return b && Math.hypot(b[0] - home[0], b[1] - home[1], b[2] - home[2]) < 0.005 ? b : null;
  }, 9000);
  check("back on its stand 10 s after it came to rest", !!backAt, await ballAt());
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`grove-ball: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`grove-ball: ${Object.keys(results).filter((k) => results[k] === "ok").length} checks, all as expected`);
