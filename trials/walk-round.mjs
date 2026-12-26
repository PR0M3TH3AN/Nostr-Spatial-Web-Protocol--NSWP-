// A tapped walk and what stands in its way (packages/sdk/src/stroll.ts), in a world as built, on a phone and in a
// made-up headset:
//   A. a lamp in the way: a walk to a spot behind it goes round it and arrives, never through it;
//   B. a spot past the world's edge, pressed aslant: along the edge, then over, and nothing is left marked on the floor;
//   C. the same press again from there: it still goes where there is anywhere nearer, and never hangs;
//   D. in a headset, a step aslant at the edge lands further along it than straight ahead would have.
// A press on floor that something stands in front of (one of the Arcade's light poles) goes nowhere, and rightly so: C
// presses beside it then. A headset's step looks for a way for 2 ms at most and otherwise ends at the edge, so on a busy
// machine one may stand: D makes five, says of each whether its press was taken, and one at least has to go along.
//
//   node scripts/build-sites.mjs arcade && npm run trial -- trials/walk-round.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fulfill, ROOT as NSWP, SEALED, siteRules } from "./lib.mjs";

setTimeout(() => {
  console.error("walk-round: gave up after 4 minutes");
  process.exit(2);
}, 4 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const SITE = process.env.SITE ?? "arcade";
const DIST = join(NSWP, "sites", SITE, "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error(`no build at ${DIST}`);
const WORLD = `https://${SITE}.test`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".wasm": "application/wasm" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const fail = [];
const check = (name, ok, got) => {
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name} ${JSON.stringify(got ?? null)}`);
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function visit(headset) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(headset ? { viewport: { width: 900, height: 600 } } : { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }) });
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => {
    try {
      const msg = JSON.parse(String(m));
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    } catch { /* not a relay's message */ }
  }));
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
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 20_000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(60);
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60_000 });
  await until(() => ev(() => window.__nswpTest?.crossing?.() === "none" && (window.__nswpTest?.framesDrawn?.() ?? 0) > 5), 60_000);
  /** From one spot, a press that leads to another: where they were on the way, and where it ended. */
  const walk = async (from, to) => {
    await ev(([x, z]) => window.__nswpTest.teleport(x, z), from);
    await page.waitForTimeout(700);
    await ev(([x, z]) => window.__nswpTest.step(x, z), to);
    const way = [];
    let marked = 0;
    await until(async () => {
      const s = await ev(() => ({ at: window.__nswpTest.where(), path: window.__nswpTest.path() }));
      way.push(s.at);
      marked = Math.max(marked, s.path.length);
      return s.path.length === 0 && way.length > 2;
    }, 25_000);
    await page.waitForTimeout(300);
    return { way, marked, at: await ev(() => window.__nswpTest.where()), left: await ev(() => window.__nswpTest.path().length) };
  };
  return { ctx, page, ev, until, walk, errors };
}
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

try {
  const v = await visit(false);
  const solids = await v.ev(() => window.__nswpTest.solids().map((s) => ({ at: s.at, w: s.w, d: s.d })));
  const lamp = solids.sort((a, b) => a.w * a.d - b.w * b.d)[0]; // the slightest: a lamp, not a bench
  check("the world has something solid", !!lamp, solids.length);
  // Past it on the way round the middle of the place, there and back, so both spots are on its floor.
  const out = Math.hypot(...lamp.at);
  const u = out > 0.5 ? [-lamp.at[1] / out, lamp.at[0] / out] : [0, 1];
  // Just beside it, so the floor behind it is seen and can be pressed, and a person walking straight there would touch it.
  const aside = Math.max(lamp.w, lamp.d) / 2 + 0.12;
  const near = [lamp.at[0] - u[0] * 2 + u[1] * aside, lamp.at[1] - u[1] * 2 - u[0] * aside];
  const back = [lamp.at[0] + u[0] * 1.6 + u[1] * aside, lamp.at[1] + u[1] * 1.6 - u[0] * aside];
  for (const [name, from, to] of [["there", near, back], ["and back", back, near]]) {
    const w = await v.walk(from, to);
    check(`A: round a lamp, ${name}`, far(w.at, to) < 0.15 && w.left === 0 && Math.min(...w.way.map((p) => far(p, lamp.at))) > Math.min(lamp.w, lamp.d) / 2, { from, to, at: w.at, marked: w.marked, closest: Math.min(...w.way.map((p) => far(p, lamp.at))).toFixed(2) });
  }
  // The edge: outwards from the middle until no walk goes further.
  let edge = [0, 0];
  for (let i = 0; i < 12; i++) {
    const w = await v.walk(edge, [edge[0] - 5, edge[1]]);
    if (far(w.at, edge) < 0.3) break;
    edge = w.at;
  }
  const aslant = [edge[0] - 3, edge[1] + 3];
  const b = await v.walk(edge, aslant);
  check("B: aslant at the edge, along it and then over", far(b.at, edge) > 0.8 && far(b.at, aslant) < far(edge, aslant) - 0.5 && b.left === 0, { edge, to: aslant, at: b.at });
  const presses = (page) => page.ev(() => window.__nswpTest.state.steps ?? 0);
  let c;
  const swallowed = [];
  for (const aside of [0, 0.4, -0.4]) {
    const to = [b.at[0] - 3 + aside, b.at[1] + 3 + aside];
    const had = await presses(v);
    c = await v.walk(b.at, to);
    if ((await presses(v)) > had) break;
    swallowed.push(to);
  }
  check("C: pressed again from there, it goes on", swallowed.length < 3 && far(c.at, b.at) > 0.5 && c.left === 0, { from: b.at, at: c.at, swallowed });
  check("no page errors on the phone", v.errors.length === 0, v.errors);
  await v.ctx.close();

  const h = await visit(true);
  const enter = h.page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await h.until(() => enter.isVisible(), 30_000);
  const box = await enter.boundingBox();
  await h.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await h.until(() => h.ev(() => window.__nswpTest.state.xr === "presenting"), 20_000);
  await h.page.waitForTimeout(1500);
  const steps = [];
  for (let i = 0; i < 5; i++) {
    await h.ev(([x, z]) => window.__nswpTest.teleport(x, z), edge);
    await h.page.waitForTimeout(1500);
    const before = await h.ev(() => window.__nswpTest.where());
    const had = await presses(h);
    await h.ev(([x, z]) => window.__nswpTest.step(x, z), aslant);
    await h.page.waitForTimeout(1200);
    const after = await h.ev(() => window.__nswpTest.where());
    steps.push({ before, after, taken: (await presses(h)) > had, along: far(before, after) > 0.8 && far(after, aslant) < far(before, aslant) });
  }
  check("D: a headset's step aslant at the edge goes along it", steps.every((s) => s.taken) && steps.some((s) => s.along), { to: aslant, steps, xr: await h.ev(() => window.__nswpTest.state.xr) });
  check("no page errors in the headset", h.errors.length === 0, h.errors);
  await h.ctx.close();
} catch (e) {
  check("ran to the end", false, String(e?.stack ?? e).slice(0, 400));
} finally {
  await browser.close();
}
console.log(fail.length ? `walk-round: ${fail.length} failed` : "walk-round: all passed");
process.exit(fail.length ? 1 : 0);
