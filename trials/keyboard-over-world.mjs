// A headset's own keyboard over a world (docs/backlog/a-scene-asks-for-words.md; packages/sdk/src/hands-off.ts), in a
// made-up Quest 3 in the Grove, its ball in the right hand by the grip. Both ways a browser does it:
//   - "taken": the session goes "visible-blurred" and the controllers are taken away, as a Quest does (iwer's own);
//   - "left": the session says "visible-blurred" and the controllers go on saying all they do.
// Meanwhile: the world goes on drawing, the session goes on, no trigger, stick or button moves the visitor, presses
// anything or opens a door, and the ball stays held. Back: still held, a trigger pressed on the keyboard and let go in the
// world presses nothing, then a stick steps as ever, and the next grip let go lets the ball go.
//
// Sealed: Chrome's own resolver finds no host, every request is answered here, and no relay is answered at all.
// Real: the Grove as built, its rules, the kit. Made up: the headset and its buttons (iwer), and in "left" the word
// the session says of itself.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/keyboard-over-world.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("keyboard-over-world: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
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

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); { const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a)); } window.__nswpTrial = { gate: true };`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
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
  // Entered by a real click on the bar's VR key (the menu's "look" tab is Display now, with no Enter VR in it).
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
  /** Press and let go one of a controller's buttons, a frame or two each way. */
  const press = async (side, id) => {
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]);
    await page.waitForTimeout(350);
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]);
    await page.waitForTimeout(350);
  };
  const button = (side, id, v) => ev(([s, b, x]) => window.__xr.controllers[s].updateButtonValue(b, x), [side, id, v]);
  const stick = (side, y) => ev(([s, v]) => window.__xr.controllers[s].updateAxis("thumbstick", "y-axis", v), [side, y]);
  const holding = () => ev(() => window.__nswpTest.input().holding.filter(Boolean).length);
  const seen = () => ev(() => { const s = window.__nswpTest.state; return { at: window.__nswpTest.where(), steps: s.steps ?? 0, lastSelect: s.lastSelect ?? null, xr: s.xr, crossing: window.__nswpTest.crossing(), menu: !!window.__nswpTest.console?.open }; });
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const drawn = () => ev(() => window.__nswpTest.framesDrawn());

  // ---- The ball in the right hand, by the grip.
  const ball = await ev(() => window.__nswpTest.thing("grove-ball").local);
  await ev(([x, y, z]) => { const c = window.__xr.controllers.right; c.position.set(x, y, z); c.quaternion.set(0, 0, 0, 1); }, ball);
  await page.waitForTimeout(600);
  await button("right", "squeeze", 1);
  check("the ball is taken by the grip", !!(await until(async () => (await holding()) === 1, 8000)), await ev(() => window.__nswpTest.input()));

  for (const way of ["taken", "left"]) {
    const blur = (on) =>
      way === "taken"
        ? ev((b) => window.__xr.updateVisibilityState(b ? "visible-blurred" : "visible"), on)
        : ev((b) => {
            if (b) Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" });
            else delete window.__session.visibilityState;
            window.__session.dispatchEvent(new Event("visibilitychange"));
          }, on);
    const before = await seen();
    await blur(true);
    await page.waitForTimeout(400);
    const from = await drawn();
    // Keys pressed on the keyboard, the grip let go to do it, and a stick and a button moved.
    await button("right", "squeeze", 0);
    for (let k = 0; k < 2; k++) await press("right", "trigger");
    await press("left", "trigger");
    await press("left", "y-button");
    await stick("left", -1);
    await page.waitForTimeout(500);
    await stick("left", 0);
    await page.waitForTimeout(300);
    const during = await seen();
    check(`${way}: nothing a hand does reaches the world: no step, no press, no menu, no door, the session on`, same(before, during), { before, during });
    check(`${way}: the world goes on drawing`, (await drawn()) - from >= 5, { from, to: await drawn() });
    check(`${way}: the ball stays held`, (await holding()) === 1, await ev(() => window.__nswpTest.input()));
    // The last key: pressed on the keyboard, let go in the world.
    await button("right", "trigger", 1);
    await page.waitForTimeout(300);
    await blur(false);
    await page.waitForTimeout(600);
    await button("right", "trigger", 0);
    await page.waitForTimeout(600);
    const after = await seen();
    check(`${way}: back in the world, the key's own press is not the world's, and the ball is still held`, same(before, after) && (await holding()) === 1, { before, after, input: await ev(() => window.__nswpTest.input()) });
    await stick("left", -1);
    await page.waitForTimeout(500);
    await stick("left", 0);
    const stepped = await until(async () => { const s = await seen(); return same(s.at, after.at) ? null : s; }, 6000);
    check(`${way}: then a stick moves them as ever`, !!stepped, await seen());
  }
  await button("right", "squeeze", 1);
  await page.waitForTimeout(400);
  await button("right", "squeeze", 0);
  check("the next grip let go lets the ball go", !!(await until(async () => (await holding()) === 0, 5000)), await holding());
  check("no page errors in the headset", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`keyboard-over-world: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`keyboard-over-world: ${Object.keys(results).length} checks, all as expected`);
