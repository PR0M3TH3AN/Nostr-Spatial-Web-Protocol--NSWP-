// The Cathedral's choir sings from the parts the hall serves made (protocol/18-performances.md, "Parts a world serves
// made"; sites/cathedral/src/choir.ts): this checkout's Cathedral as built, under its built rules, with each work's
// parts made once by `nswp music make` (music/<work>/parts/ and parts.json). One work is heard first, Of the Father's
// Love Begotten by default (the longest carol: its parts the largest, about 2.4 MB each): the works before it in the
// hall's order are not served, so the jukebox, alone, begins it at once. At a desk and on an upright phone, each in a
// fresh profile and over a link of its own speed, after a real press (a browser starts no sound before one): every one
// of the twelve singers' own parts, and every player's (the carols' organ, the Messiah's band), comes from the hall, the
// players' asked for only once one singer of each section has been (the kit's makeParts), the first whole chord (a part
// of every section) soon after the press, and the music engine is never loaded (nothing under music/kit/ is asked for).
// The order the parts were fetched in is written down: one of each section first.
//
// Each visitor's link: every file the page asks of the hall comes after the link's latency, behind the bytes already
// on their way, at the link's speed, handed over whole: a part pinned in pieces can't play early here, so its times
// are each file whole (trials/cathedral-choir-slow-link.mjs streams, for the first chord as it really comes).
// LINKS=<way>:<Mbit/s>:<ms>,… (left out: desk:50:20 and phone:9:150, a phone on 4G; LINKS=phone:1.6:150 is
// Lighthouse's slow phone, to measure). FIRST=<work> names the work heard first.
//
// Sealed: no name resolves; nothing but the hall's build is answered; relays are closed.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-choir-served.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
const WORK = process.env.FIRST ?? "christmas-of-the-fathers-love-begotten";
// The work's players, by their parts' files (the carols' organ; the Messiah's band; none for the Doxology).
const PLAYERS = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "music", WORK, "parts.json"), "utf8")).parts.filter((p) => p.kind === "instrument").map((p) => p.file.replace(/^parts\//, ""));
// The works before it in the hall's order, not served here: the jukebox's first choice is then this one.
const ORDER = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8")).music;
if (!ORDER.includes(WORK)) throw new Error(`The hall performs no ${WORK}: its world.json names ${ORDER.join(", ")}`);
const BEFORE = ORDER.slice(0, ORDER.indexOf(WORK));
const LINKS = (process.env.LINKS ?? "desk:50:20,phone:9:150").split(",").map((l) => {
  const [way, mbit, ms] = l.split(":");
  return { way, mbit: Number(mbit), ms: Number(ms) };
});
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
  console.error("cathedral-choir-served: over nine minutes, stopped");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const { way, mbit, ms } of LINKS) {
    const at = `${way} at ${mbit} Mbit/s`;
    // The link: one pipe, each response after the latency and behind the bytes already sent.
    let free = 0;
    const pace = (bytes) => {
      const now = Date.now();
      free = Math.max(now + ms, free) + (bytes * 8) / (mbit * 1000);
      return free - now;
    };
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    const asked = [];
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== SITE) return route.abort();
      if (url.pathname.startsWith("/music/")) asked.push({ path: url.pathname, at: Date.now() });
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      const left = BEFORE.some((w) => url.pathname.startsWith(`/music/${w}/`));
      if (left || !on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      const body = readFileSync(on);
      return new Promise((r) => setTimeout(r, pace(body.length))).then(() => fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body }));
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
    const ev = (fn, a) => page.evaluate(fn, a);
    const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    const arrived = Date.now();
    await page.goto(`${SITE}/`, { timeout: 180000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 180000);
    const readyS = Math.round((Date.now() - arrived) / 100) / 10;
    // A real press on the floor ahead: the browser lets sound start, and the hall's own music with it.
    const pressed = Date.now();
    if (way === "phone") await page.touchscreen.tap(195, 600);
    else await page.mouse.click(300, 470);
    // The first whole chord: a part of every section its own (sopranos, altos, tenors, basses: the first four of the
    // twelve come one of each section, nearest first); then all twelve.
    const chord = await until(() => ev(() => (window.__nswpTest.state.choir?.singers?.ready >= 4 ? window.__nswpTest.state.choir : null)), 120000);
    const chordS = Math.round((Date.now() - pressed) / 100) / 10;
    const all = await until(() => ev(() => { const c = window.__nswpTest.state.choir; return c && c.total && c.ready === c.total ? c : null; }), 240000);
    const allS = Math.round((Date.now() - pressed) / 100) / 10;
    // How many came served is noted once each part's fetch is counted, a moment after its voice is in use: wait for it.
    const choir = (await until(() => ev((w) => { const c = window.__nswpTest.state.choir; return c?.servedOf?.[w] === c?.singers?.total ? c : null; }, WORK), 10000)) ?? (await ev(() => window.__nswpTest.state.choir));
    const partBytes = Object.values(JSON.parse(readFileSync(join(DIST, "music", WORK, "parts.json"), "utf8")).parts ?? {}).map((p) => p.bytes).filter(Number.isFinite);
    results[`${at}, ${ms} ms: ${WORK}`] = { pageReadyAfterS: readyS, firstChordAfterPressS: chord ? chordS : null, everyPartAfterPressS: all ? allS : null, partMB: partBytes.length ? Math.round(Math.max(...partBytes) / 1e4) / 100 : null, work: choir?.work, ready: choir?.ready, singers: choir?.singers, players: choir?.players, servedOf: choir?.servedOf };
    check(`${at}: the work heard first is ${WORK}`, choir?.work === WORK, choir);
    check(`${at}: every singer's own part, twelve of twelve, and ${PLAYERS.length ? `every player's, ${PLAYERS.length} of ${PLAYERS.length}` : "no player (the choir alone)"}`, !!all && all.singers.total === 12 && all.singers.ready === 12 && all.players.total === PLAYERS.length && all.players.ready === PLAYERS.length, choir);
    check(`${at}: all twelve came from the hall, made`, choir?.servedOf?.[WORK] === 12, choir);
    check(`${at}: the first whole chord (a part of every section) after the press: under 20 s`, !!chord && chordS < 20, { chordS, choir });
    // The music engine never loaded: nothing under music/kit/ asked for.
    const engine = asked.filter((a) => a.path.startsWith("/music/kit/"));
    const parts = asked.filter((a) => a.path.startsWith(`/music/${WORK}/parts/`)).map((a) => a.path.slice(`/music/${WORK}/parts/`.length));
    results[`${at}: parts fetched, in order`] = parts;
    check(`${at}: the music engine is never loaded: nothing under music/kit/ asked for`, engine.length === 0, engine.map((a) => a.path));
    check(`${at}: ${12 + PLAYERS.length} parts fetched from the hall, the singers'${PLAYERS.length ? ", and the players' after the first four (one of each section)" : ""}`, new Set(parts).size === 12 + PLAYERS.length && PLAYERS.every((f) => parts.indexOf(f) >= 4), parts);
    check(`${at}: no page errors, and no shader or WebGL line`, errors.length === 0, errors);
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
