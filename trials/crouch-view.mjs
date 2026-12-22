// The view goes down with crouch at a desk (crouch.ts; docs/plans/keys-held-while-playing.md, step 3), in this
// checkout's Grove under its built rules, in Chrome, with a world that means crouch:
//   - the intense way: Ctrl held, the eye goes down 0.45 m and comes back up on release; walking crouched goes about
//     at half the pace of walking standing; Shift doesn't make a crouched walk a run;
//   - the casual way: C held, the same drop and the same slower walk; and a walk a tap begins, slower crouched too.
// (The phone pad's Crouch button is held in trials/phone-pad.mjs.)
//
// What is real: the Grove as built, its rules, the kit in it, every key press. A stand-in: the world's code saying it
// means crouch (one evaluate, as a world's code would call it), and that the page has a mouse. Every relay is closed;
// nothing is fetched from anywhere but the Grove's own files.
//
//   npm run build && npm run trial -- trials/crouch-view.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
// This checkout's Grove, or a template world's build (TPL_DIST, its dist), which wires the same parts of the kit itself.
const DIST = process.env.TPL_DIST || join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  // A check that fails says what it measured, on a line of its own: a pace check's paces among them.
  if (!ok) (fail.push(name), console.error(`crouch-view: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
  });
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
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, a) => page.evaluate(fn, a);
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  await ev(() => { window.__means = window.__nswpTest.controls.means([{ meaning: "crouch", says: "Crouch" }]); });
  // Where the visitor's head is, unrounded (the page's own `where()` rounds to the centimetre, and a crouched frame
  // moves about two): the visitor's camera, found under the scene by the kit's console.
  await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const v = cam.position.clone();
    window.__at = () => { cam.getWorldPosition(v); return [v.x, v.z]; };
  });
  // The eye's height: the visitor's camera, found under the scene by the kit's console.
  const eye = () => ev(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); const v = cam.position.clone(); cam.getWorldPosition(v); return Math.round(v.y * 1000) / 1000; });
  const where = () => ev(() => window.__nswpTest.where());
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  /**
   * Walk with a key held for a while, with others held besides: their pace, in metres a second, measured in the page
   * frame by frame as the world steps it. The world takes at most 0.1 s of a frame (a slow frame loses the rest), so
   * each frame's step is over that frame's time, at most 0.1 s. Only frames in which they moved are counted: on a
   * busy machine the key reaches the page, and leaves it, a while after the window opens and before it closes, and
   * the frames standing still meanwhile once made a walk read slow (one run in eight, at a load of 8 to 9).
   */
  const walk = async (key, ms, also = []) => {
    await ev(() => {
      window.__pace = { d: 0, t: 0, on: true };
      let last = null;
      const step = (now) => {
        if (!window.__pace.on) return;
        const [x, z] = window.__at();
        if (last) {
          const dt = (now - last.now) / 1000;
          const d = Math.hypot(x - last.x, z - last.z);
          if (dt > 0 && d > 0) {
            window.__pace.d += d;
            window.__pace.t += Math.min(dt, 0.1);
          }
        }
        last = { now, x, z };
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    for (const k of also) await page.keyboard.down(k);
    await page.keyboard.down(key);
    await page.waitForTimeout(ms);
    await page.keyboard.up(key);
    for (const k of also.slice().reverse()) await page.keyboard.up(k);
    const got = await ev(() => { window.__pace.on = false; return window.__pace; });
    await page.waitForTimeout(150);
    return got.t > 0.5 ? Math.round((got.d / got.t) * 100) / 100 : null;
  };
  /**
   * A tap on the floor ahead, at a casual desk: the walk it begins, its pace measured as the world steps it, from the
   * frames in which they moved, less the last of them: a tap's walk ends with a short step onto the spot it reaches.
   */
  const tapWalk = async (ms, from) => {
    // From the same spot each time, with the same floor ahead.
    await ev((at) => window.__nswpTest.teleport(at[0], at[1]), from);
    await page.waitForTimeout(300);
    await ev(() => {
      window.__pace = { d: 0, t: 0, on: true };
      let last = null;
      const step = (now) => {
        if (!window.__pace.on) return;
        const [x, z] = window.__at();
        if (last) {
          const dt = (now - last.now) / 1000;
          const d = Math.hypot(x - last.x, z - last.z);
          if (dt > 0 && d > 0) {
            window.__pace.d += d;
            window.__pace.t += Math.min(dt, 0.1);
            window.__pace.last = { d, t: Math.min(dt, 0.1) };
          }
        }
        last = { now, x, z };
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    // The floor a little ahead, above the bottom of the view, where the kit's own lines and bar are drawn.
    await page.mouse.click(550, 500);
    await page.waitForTimeout(ms);
    const got = await ev(() => { window.__pace.on = false; const p = window.__pace; return p.last ? { d: p.d - p.last.d, t: p.t - p.last.t } : p; });
    await page.waitForTimeout(150);
    return got.t > 0.5 ? Math.round((got.d / got.t) * 100) / 100 : null;
  };
  const startedAt = await where();
  for (const way of ["intense", "casual"]) {
    const crouchKey = way === "intense" ? "Control" : "c";
    await ev((on) => window.__nswpTest.fps.setEnabled(on), way === "intense");
    await until(() => ev((w) => window.__nswpTest.moving() === w, way), 5000);
    if (way === "intense") await page.mouse.click(550, 420);
    await page.waitForTimeout(300);
    const standing = await eye();
    await page.keyboard.down(crouchKey);
    await until(() => ev(() => window.__nswpTest.crouch().drop === 0.45), 5000);
    const crouched = await eye();
    const held = await ev(() => window.__nswpTest.crouch());
    // Walk ahead crouched, then back standing: the crouched pace half the standing one (CROUCH_PACE), and with Shift
    // still a crouched walk, not a run (a run is about twice a walk).
    const slow = await walk("w", 2000);
    const slowRun = await walk("s", 2000, ["Shift"]);
    await page.keyboard.up(crouchKey);
    await until(() => ev(() => window.__nswpTest.crouch().drop === 0), 5000);
    const up = await eye();
    const quick = await walk("w", 2000);
    await walk("s", 2000);
    check(`${way}: ${crouchKey === "c" ? "C" : "Ctrl"} held, the eye goes down 0.45 m; let go, back up`, held.down && Math.abs(standing - crouched - 0.45) < 0.01 && Math.abs(up - standing) < 0.01, { standing, crouched, up, held });
    check(`${way}: crouched, the walking pace is half a standing walk's, and Shift doesn't run`, !!quick && !!slow && !!slowRun && Math.abs(slow / quick - 0.5) < 0.08 && Math.abs(slowRun / quick - 0.5) < 0.08, { slow, slowRun, quick, ratio: quick ? Math.round((slow / quick) * 100) / 100 : null });
  }
  // ---- A walk a tap begins, at the casual desk: crouched (C held), half a walk's pace; standing, a walk.
  await page.keyboard.down("c");
  await until(() => ev(() => window.__nswpTest.crouch().drop === 0.45), 5000);
  const tapCrouched = await tapWalk(3000, startedAt);
  await page.keyboard.up("c");
  await until(() => ev(() => window.__nswpTest.crouch().drop === 0), 5000);
  const tapStanding = await tapWalk(3000, startedAt);
  check("casual: a walk a tap begins goes at half a walk's pace crouched", !!tapCrouched && !!tapStanding && Math.abs(tapCrouched / tapStanding - 0.5) < 0.08, { tapCrouched, tapStanding, ratio: tapStanding ? Math.round((tapCrouched / tapStanding) * 100) / 100 : null });
  await ev(() => window.__means.done());
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`crouch-view: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`crouch-view: ${Object.keys(results).length} checks, all as expected`);
