// A throw in a headset, the hand's own (docs/plans/intent-in-every-mode.md, step 3; input.ts, throw.ts): in this
// checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real press of Enter VR. A small
// box is put in reach of the right hand; the hand closes on it (the grip), swings ahead and a little up, and opens.
// Does the box leave with the hand's own speed and way, with no help, fall its own arc, and come to rest on the floor
// ahead? (A still hand's drop is the unit tests', packages/sdk/test/throw.test.ts.) The made-up headset draws about
// nine frames a second here, so the swing is slow; the checks are against the hand's own pace and the throw's own arc.
//
// What is real: the Grove as built, its rules, the kit's input in it. What is made up: the headset and how its hand
// moves (iwer's Quest 3, moved by this script), and the box (a test hook). Every relay is closed.
//
//   npm run trial -- trials/headset-throw.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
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
  /** Where the right hand's grip is in the world (the kit's own reading). */
  const grip = async () => {
    const x = await ev(() => window.__nswpTest.xrHands());
    // The right hand: the one right of the head (the rig faces -z).
    return [...x.hands].sort((a, b) => b.grip[0] - a.grip[0])[0].grip;
  };
  const throwOnce = async (label, steps) => {
    const at = await grip();
    await ev(([x, y, z]) => window.__nswpTest.throwBox(x, y, z), at);
    await page.waitForTimeout(300);
    await ev(() => window.__xr.controllers.right.updateButtonValue("squeeze", 1));
    await page.waitForTimeout(400);
    // The swing, in the page itself, a step each frame: a call from here each step is far slower than a hand.
    const swungMs = await ev(
      (steps) =>
        new Promise((done) => {
          const t0 = performance.now();
          let i = 0;
          const tick = () => {
            const [a, b, c] = steps[i++];
            const p = window.__xr.controllers.right.position;
            p.set(p.x + a, p.y + b, p.z + c);
            // The hand opens with its last step, still moving: as a throw lets go.
            if (i >= steps.length) {
              window.__xr.controllers.right.updateButtonValue("squeeze", 0);
              return done(Math.round(performance.now() - t0));
            }
            // One step a frame: the kit samples the hand each frame, so the swing is seen as a headset sees one.
            requestAnimationFrame(tick);
          };
          tick();
        }),
      steps,
    );

    const letGoAt = await ev(() => window.__nswpTest.thing("trial-throw-box")?.world ?? null);
    const thrown = await until(() => ev(() => window.__nswpTest.lastThrow()), 3000);
    await page.waitForTimeout(2500);
    const rest = await ev(() => window.__nswpTest.thing("trial-throw-box")?.world ?? null);
    const floor = await ev(() => window.__nswpTest.xrHands().floor);
    results[`${label}: what was measured`] = { thrown, letGoAt, rest, floor, swungMs };
    return { thrown, letGoAt, rest, floor };
  };
  // A swing ahead (-z) and a little up: 0.04 m ahead and 0.01 up each step, 8 steps.
  const swing = await throwOnce("a swing ahead", Array.from({ length: 8 }, () => [0, 0.01, -0.04]));
  const v = swing.thrown?.thrown?.velocity ?? [0, 0, 0];
  // The way: ahead and a quarter as much up, as the hand went (0.04 ahead and 0.01 up each step), nothing across.
  check("the box left with the hand's way: ahead, a quarter as much up, nothing across", v[2] < 0 && Math.abs(v[1] / v[2] + 0.25) < 0.05 && Math.abs(v[0]) < 1e-3, v);
  // The hand's own pace over the swing: 0.32 m ahead and 0.08 up, over the time it took. The throw is its last tenth
  // of a second, so near that, nothing added: within a half either way (frames come unevenly in a made-up headset).
  const pace = Math.hypot(0.32, 0.08) / (results["a swing ahead: what was measured"].swungMs / 1000);
  results["the hand's pace over the swing, m/s"] = Math.round(pace * 100) / 100;
  check("and the hand's own speed, nothing added (within a half of its pace)", swing.thrown?.thrown?.speed > pace * 0.5 && swing.thrown?.thrown?.speed < pace * 1.5, { speed: swing.thrown?.thrown?.speed, pace });
  // How far ahead it should come down, falling from where it was let go with that speed and way: its own arc.
  const drop = (swing.letGoAt?.[1] ?? 0) - 0.04 - (swing.floor?.[1] ?? 0);
  const inAir = (v[1] + Math.sqrt(v[1] * v[1] + 2 * 9.8 * drop)) / 9.8;
  const expected = -v[2] * inAir;
  const went = swing.letGoAt && swing.rest ? swing.letGoAt[2] - swing.rest[2] : 0;
  results["how far ahead it came down, and its arc's say, m"] = { went: Math.round(went * 1000) / 1000, arc: Math.round(expected * 1000) / 1000 };
  check("it flew its own arc, fell, and came to rest on the floor ahead (within a third of the arc's distance)", !!swing.rest && Math.abs(went - expected) < expected / 3 && Math.abs(swing.rest[1] - (swing.floor?.[1] ?? 0) - 0.04) < 0.03, { letGoAt: swing.letGoAt, rest: swing.rest, floor: swing.floor, went, expected });
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`headset-throw: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`headset-throw: ${Object.keys(results).filter((k) => results[k] === "ok").length} checks, all as expected`);
