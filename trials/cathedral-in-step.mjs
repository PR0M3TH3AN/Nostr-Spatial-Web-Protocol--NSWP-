// The Cathedral's choir kept to its room's timeline (sites/cathedral/src/choir.ts `sing()`, `Choir.start(…, { keep })`,
// NSWP 1466; docs/backlog/music-in-sync.md): one visitor at a desk, alone in the hall's room, after a real press.
//   A. The choir sings and every part of the work has come.
//   B. Before a stall: the choir's position (`at`, from the page's note) against the room's (now less `startedWall`),
//      the middle of eight looks a quarter second apart, within 150 ms; and the choir keeps to the room (`inStep`).
//   C. The page's sound stalls for 1 s (every AudioContext suspended, then resumed), as a busy device's does.
//   D. Within 6 s after it, the choir is back within 150 ms of the room (a choir not kept stays about 1.1 s behind to the
//      work's end), having moved at least once.
//   E. No page errors.
// Each look is the note's `aheadMs`, the choir's position less the room's as the page read both in one frame (not `at`
// against the trial's clock: a frame may come long after the last one on a busy machine); the middle of eight takes out
// an odd one.
//
// Sealed: no name resolves; the hall's build is answered, and a stand-in relay; nothing else is reached.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-in-step.mjs
//   DIST=<another build of the hall> npm run trial -- trials/cathedral-in-step.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = process.env.DIST || join(NSWP, "sites", "cathedral", "dist");
const WITHIN_MS = 150;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-in-step: over five minutes, stopped: something waited with no end");
  process.exit(2);
}, 5 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=user-gesture-required"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  // A stand-in relay that keeps nothing: the room is this one visitor's.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
      else if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  // Every AudioContext the page makes, so the trial can stall its sound.
  await ctx.addInitScript(() => {
    const Real = window.AudioContext;
    window.__contexts = [];
    window.AudioContext = class extends Real {
      constructor(...a) {
        super(...a);
        window.__contexts.push(this);
      }
    };
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${SITE}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  // A real press on the floor ahead: the browser lets sound start, and the hall's music with it.
  await page.mouse.click(300, 470);
  const choir = () => ev(() => window.__nswpTest.state.choir ?? null);
  // A. Singing, with every part of its work come.
  const whole = await until(async () => {
    const c = await choir();
    return c?.singing && c.total > 0 && c.ready === c.total && c.at !== null && c.at > 1 ? c : null;
  }, 120000);
  check("A: the choir sings, every part of its work come", !!whole, await choir());
  // The choir's position less the room's, in ms: the middle of eight looks a quarter second apart.
  const gap = async () => {
    const looks = [];
    for (let i = 0; i < 8; i++) {
      const g = await ev(() => {
        const c = window.__nswpTest.state.choir;
        return c?.singing && typeof c.aheadMs === "number" ? c.aheadMs : null;
      });
      if (g !== null) looks.push(g);
      await page.waitForTimeout(250);
    }
    looks.sort((a, b) => a - b);
    return looks.length ? Math.round(looks[looks.length >> 1]) : null;
  };
  // B. Before the stall.
  const before = await gap();
  const kept = (await choir())?.inStep ?? null;
  results["B: before the stall, ms ahead of the room (middle of eight looks), and the choir's own reading"] = { gap: before, inStep: kept };
  check(`B: before the stall, the choir within ${WITHIN_MS} ms of the room`, before !== null && Math.abs(before) <= WITHIN_MS, before);
  check("B: the choir keeps to the room's timeline (inStep in its note)", !!kept, kept);
  // C. The sound stalls for a second.
  const work = (await choir())?.work;
  const stalled = await ev(async () => {
    const live = window.__contexts.filter((c) => c.state === "running");
    await Promise.all(live.map((c) => c.suspend()));
    await new Promise((r) => setTimeout(r, 1000));
    await Promise.all(live.map((c) => c.resume()));
    return live.length;
  });
  check("C: the page's sound stalled for 1 s", stalled > 0, stalled);
  // D. Back within the bar, by moving, within 6 s; read on each second.
  const t0 = Date.now();
  let after = null;
  let back = null;
  while (Date.now() - t0 < 10000) {
    after = await gap();
    if (after !== null && Math.abs(after) <= WITHIN_MS) { back = Math.round((Date.now() - t0) / 100) / 10; break; }
  }
  const moved = (await choir())?.inStep ?? null;
  results["D: after the stall, ms ahead of the room, seconds to get back, and the choir's own reading"] = { gap: after, back, inStep: moved, sameWork: (await choir())?.work === work };
  check(`D: back within ${WITHIN_MS} ms of the room within 6 s of the stall (about 2 s per reading)`, back !== null && back <= 6 && (await choir())?.work === work, { gap: after, back });
  check("D: by moving to it (inStep.moves at least 1)", (moved?.moves ?? 0) >= 1, moved);
  check("E: no page errors, and no shader or WebGL line in the console", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  fail.push(`threw: ${String(e).slice(0, 300)}`);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`cathedral-in-step: ${fail.length} failed:\n  ${fail.join("\n  ")}`);
  process.exit(1);
}
console.log("cathedral-in-step: every check passed");
