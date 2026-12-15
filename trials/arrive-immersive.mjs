// Arriving in a headset at once (docs/backlog/arrive-immersive-at-once.md). A browser that carries a headset session
// from the site before (BitBrowser) says so with `sessiongranted` and holds the visitor only a moment for the new page
// to ask. This measures, in a made-up Quest 3, how long after the page's start the world asks (`requestSession`), with
// the grant dispatched as soon as the page's scripts have run (DOMContentLoaded): a world that calls `arriveImmersive()`
// first thing asks at once; one that leaves it to `addViewControls` asks only once its scene is built. Then: the
// session asked for once only, held in the kit's quiet room, and the same session taken over by the world's view.
//
// Sealed: no host resolves, every request answered here from the world's build, no relay answered. Real: the world as
// built, the kit. Made up: the headset (iwer), the browser's grant, and a slower machine (CPU throttled, THROTTLE,
// 4 times by default) to stand nearer a headset's.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/arrive-immersive.mjs
//   WORLD_DIST=<a world's dist> WORLD_ORIGIN=https://<its address> [EXPECT=slow] npm run trial -- trials/arrive-immersive.mjs
//
// EXPECT=fast (the default) fails an ask at or past 1 s; EXPECT=slow only measures (a world from before the kit had it).
// Then the kit's quiet room alone, as a visitor sees it while a world is still being built: a page with nothing but
// `arriveImmersive` (bundled here from this checkout's kit), granted, and never taken over. A world being built keeps
// its page too busy for a picture to be taken in that moment.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("arrive-immersive: gave up after 4 minutes");
  process.exit(2);
}, 4 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = process.env.WORLD_ORIGIN ?? "https://grove.test";
const DIST = process.env.WORLD_DIST ?? join(NSWP, "sites", "grove", "dist");
const EXPECT = process.env.EXPECT ?? "fast";
const THROTTLE = Number(process.env.THROTTLE ?? 4);

/** Under a second from the page's start to the ask (the orchestrator's mark, 2026-12-15). */
const AT_ONCE_MS = 1000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error(`no build at ${DIST}`);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const shots = join(SHOTS, "arrive-immersive");
mkdirSync(shots, { recursive: true });
const label = (process.env.LABEL ?? new URL(WORLD).hostname.split(".")[0]).replace(/[^\w-]/g, "");

// The headset, each ask timed and kept, and the browser's grant as soon as the page's scripts have run.
const INIT = `${IWER};
window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
window.__xr.installRuntime({ forceInstall: true });
window.__asks = [];
window.__violations = [];
document.addEventListener("securitypolicyviolation", (e) => window.__violations.push(e.violatedDirective + " " + (e.blockedURI || "inline")));
const ask = navigator.xr.requestSession.bind(navigator.xr);
navigator.xr.requestSession = (...a) => {
  const at = performance.now();
  const p = ask(...a);
  window.__asks.push({ at, mode: a[0] });
  p.then((s) => { window.__asks.find((x) => x.at === at).session = s; window.__given ??= performance.now(); }, (e) => { window.__asks.find((x) => x.at === at).refused = String(e && e.name); });
  return p;
};
document.addEventListener("DOMContentLoaded", () => {
  window.__grantedAt = performance.now();
  navigator.xr.dispatchEvent(new Event("sessiongranted"));
});`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const elsewhere = new Set();
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(INIT);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError|Error):|\[nswp\]/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  if (THROTTLE > 1) {
    const cdp = await ctx.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: THROTTLE });
  }
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(25);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 90_000, waitUntil: "commit" });
  // The ask, as soon as it comes: a picture of what the headset shows while the world is still being built.
  const asked = await until(() => ev(() => (window.__asks?.length ? window.__asks[0].at : null)), 90_000);
  if (asked !== null) {
    await until(() => ev(() => window.__given ?? null), 5000);
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(shots, `${label}-held.png`) });
  }
  // The world's view takes it over: the kit says "presenting".
  const presentingAt = await until(() => ev(() => (window.__nswpTest?.state?.xr === "presenting" ? performance.now() : null)), 120_000);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: join(shots, `${label}-in.png`) });
  const asks = await ev(() => window.__asks.map((a) => ({ at: Math.round(a.at), mode: a.mode, refused: a.refused ?? null, given: !!a.session })));
  const granted = await ev(() => window.__grantedAt ?? null);
  const readyAt = await ev(() => (window.__nswpTest?.state?.ready ? performance.now() : null));
  const same = await ev(() => {
    const s = window.__asks[0]?.session;
    return !!s && !s.ended && window.__asks.filter((a) => a.session).length === 1;
  });
  const times = { granted: granted && Math.round(granted), asked: asked && Math.round(asked), presenting: presentingAt && Math.round(presentingAt), throttle: THROTTLE };
  console.log(`arrive-immersive (${label}, ${WORLD}): ${JSON.stringify(times)} asks ${JSON.stringify(asks)}`);
  check("the browser's grant was given as the page's scripts had run", granted !== null, granted);
  // The kit's early listener (early.js, a file of the site's own: its policy runs no script written in the page), where
  // the world's page loads it: it ran under the site's own policy, before the kit, and counted the grant.
  if (existsSync(join(DIST, "early.js"))) {
    // Before any module (a world that moved has its carry script first of all: core carry.ts).
    const early = await ev(() => {
      const scripts = [...document.querySelectorAll("script")];
      const at = scripts.findIndex((s) => s.getAttribute("src") === "./early.js");
      return { counted: window.nswpGranted ?? null, at, beforeModules: at >= 0 && scripts.slice(0, at).every((s) => s.type !== "module") };
    });
    check("the early listener came before any module and ran under the site's own policy, counting the grant", early.beforeModules && early.counted === 1, early);
  }
  const violations = await ev(() => window.__violations);
  check("nothing refused by the site's policy", violations.length === 0, violations);
  check("the world asked for the carried session", asked !== null, asks);
  if (EXPECT === "fast") check(`asked under ${AT_ONCE_MS} ms from the page's start (${times.asked} ms)`, asked !== null && asked < AT_ONCE_MS, times);
  else results[`asked at ${times.asked} ms from the page's start (measured only: a world from before arriveImmersive)`] = "measured";
  check("asked once only, and given", asks.length === 1 && asks[0].given, asks);
  check("the world's view took that session over: presenting, in the one session asked for", presentingAt !== null && same, { presentingAt, same, readyAt });
  // The controllers, in the session taken over: three connects a controller only when the session says a source was
  // added, and a session held before the world's view took it had said so already (Worlds, COMBATRIG, 2026-12-15: a
  // carried arrival couldn't press anything). Where the world has the kit's hooks: both hands known, and a trigger
  // pressed reaches the world.
  if (presentingAt !== null && (await ev(() => typeof window.__nswpTest?.input === "function"))) {
    const hands = await until(() => ev(() => { const s = window.__nswpTest.input().slots; return s.filter((x) => x.hand).length === 2 ? s.map((x) => x.hand) : null; }), 3000);
    await ev(() => void (window.__nswpTest.state.lastSelect = null));
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(350);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    const selected = await until(() => ev(() => window.__nswpTest.state.lastSelect ?? null), 2000);
    check("in the session taken over, both controllers are seen by the kit's input (this alone held before the fix too)", !!hands, await ev(() => window.__nswpTest.input().slots.map((x) => x.hand)));
    check("in the session taken over, a trigger pressed reaches the world (select: three connected the controller)", selected !== null, selected);
  }
  check("nothing thrown", errors.length === 0, errors);
  await ctx.close();

  // The quiet room alone.
  const bundled = execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "packages", "sdk", "src", "arrive.ts"), "--bundle", "--format=esm", "--target=es2022", "--log-level=error"], { encoding: "utf8", maxBuffer: 8 << 20 });
  const quiet = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await quiet.addInitScript(INIT);
  await quiet.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "https://quiet.test") return route.abort();
    if (url.pathname === "/arrive.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: bundled });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><title>${label}</title><body style="margin:0;background:#fff"><script type="module">import { arriveImmersive, arrivalTimes } from "/arrive.js"; arriveImmersive({ title: "The Grove", accent: "#ffb65c" }); window.__times = arrivalTimes;</script>` });
  });
  const qp = await quiet.newPage();
  const qerrors = [];
  qp.on("pageerror", (e) => qerrors.push(String(e).slice(0, 200)));
  await qp.goto("https://quiet.test/", { timeout: 30_000 });
  const given = await (async () => {
    for (let i = 0; i < 100; i++) {
      const g = await qp.evaluate(() => window.__times?.().given ?? null);
      if (g !== null) return g;
      await qp.waitForTimeout(50);
    }
    return null;
  })();
  await qp.waitForTimeout(1200);
  const room = join(shots, "quiet-room.png");
  await qp.screenshot({ path: room });
  const qt = await qp.evaluate(() => window.__times());
  check("the quiet room: a page with only arriveImmersive, granted, asks at once and holds the session", given !== null && qt.asked !== null && qt.taken === null, qt);
  check("the quiet room: nothing thrown", qerrors.length === 0, qerrors);
  console.log(`quiet room: ${room}`);
  await quiet.close();
} finally {
  await browser.close();
}
const passed = Object.values(results).filter((r) => r === "ok").length;
const judged = Object.values(results).filter((r) => r !== "measured").length;
console.log(`arrive-immersive (${label}): ${passed} of ${judged} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].sort().join(", ")}` : ""}`);
console.log(`pictures: ${join(shots, `${label}-held.png`)}, ${join(shots, `${label}-in.png`)}`);
process.exit(fail.length ? 1 : 0);
