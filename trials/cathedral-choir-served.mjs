// The Cathedral's choir sings from the parts the hall serves made (protocol/18-performances.md, "Parts a world serves
// made"; sites/cathedral/src/choir.ts): this checkout's Cathedral as built, under its built rules, with the Doxology's
// parts made once by `nswp music make` (music/hymns-doxology-old-hundredth/parts/ and parts.json). At a desk and on an
// upright phone, each in a fresh profile, after a real press (a browser starts no sound before one): every one of the
// twelve singers' own parts comes from the hall, the first whole chord (a part of every section) soon after the press,
// and the music engine is never loaded (nothing under music/kit/ is asked for). The order the parts were fetched in, and
// each singer's distance from the visitor then, are written down: the nearest of each section first.
//
// Sealed: no name resolves; nothing but the hall's build is answered; relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-choir-served.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const WORK = "hymns-doxology-old-hundredth";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
if (!existsSync(join(DIST, "music", WORK, "parts.json"))) throw new Error(`The hall serves no parts made: run nswp music make ${WORK} --world sites/cathedral, then build it`);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-choir-served: over six minutes, stopped");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const way of ["desk", "phone"]) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    const asked = [];
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== SITE) return route.abort();
      if (url.pathname.startsWith("/music/")) asked.push({ path: url.pathname, at: Date.now() });
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
      return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    await page.goto(`${SITE}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    // A real press on the floor ahead: the browser lets sound start, and the hall's own music with it.
    const pressed = Date.now();
    if (way === "phone") await page.touchscreen.tap(195, 600);
    else await page.mouse.click(300, 470);
    // The first whole chord: a part of every section its own (sopranos, altos, tenors, basses: the first four of the
    // twelve come one of each section, nearest first); then all twelve.
    const chord = await until(() => ev(() => (window.__nswpTest.state.choir?.ready >= 4 ? window.__nswpTest.state.choir : null)), 120000);
    const chordS = Math.round((Date.now() - pressed) / 100) / 10;
    const all = await until(() => ev(() => { const c = window.__nswpTest.state.choir; return c && c.total && c.ready === c.total ? c : null; }), 180000);
    const allS = Math.round((Date.now() - pressed) / 100) / 10;
    const choir = await ev(() => window.__nswpTest.state.choir);
    results[`${way}: the choir`] = { ...choir, firstFourOwnAfterS: chord ? chordS : null, allOwnAfterS: all ? allS : null };
    check(`${way}: every singer's own part, twelve of twelve`, !!all && all.total === 12 && all.ready === 12, choir);
    check(`${way}: all twelve came from the hall, made`, choir?.served === 12, choir);
    check(`${way}: the first four (a part of every section) soon after the press: under 20 s`, !!chord && chordS < 20, { chordS, choir });
    // The music engine never loaded: nothing under music/kit/ asked for.
    const engine = asked.filter((a) => a.path.startsWith("/music/kit/"));
    const parts = asked.filter((a) => a.path.startsWith(`/music/${WORK}/parts/`)).map((a) => a.path.slice(`/music/${WORK}/parts/`.length));
    results[`${way}: parts fetched, in order`] = parts;
    check(`${way}: the music engine is never loaded: nothing under music/kit/ asked for`, engine.length === 0, engine.map((a) => a.path));
    check(`${way}: twelve parts fetched from the hall`, new Set(parts).size === 12, parts);
    check(`${way}: no page errors, and no shader or WebGL line`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-choir-served: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-choir-served: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
