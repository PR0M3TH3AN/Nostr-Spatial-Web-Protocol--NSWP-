// The Cathedral's choir kept to the room's time, the host's clock (sites/cathedral/src/choir.ts, the jukebox's `keep`
// forwarded to `Choir.start`, NSWP 1467 and 1483; docs/backlog/music-in-sync.md): two visitors in the hall's room, each in a Chrome profile of their
// own, over a real WebRTC channel, the relay a stand-in answered here. Ada comes first (she hosts); Ben comes in while she
// listens, his device's clock SKEW ms ahead of hers (`Date.now` on his page). After a real press each:
//   A. Both sing the same work, every part of it come, Ada hosting.
//   B. Where each choir is, set side by side by the trial's own clock (each page's note gives `atMs` with the `wallMs` of
//      the same frame, by that page's clock; Ben's less SKEW): Ben less Ada, the middle of eight looks, within 100 ms
//      once he has listened 12 s (a choir kept to his own clock would be about SKEW off, if it began before his first
//      reading of the host's).
//   C. No page errors.
//
// Sealed: no name resolves; the hall's build is answered, and the stand-in relay; nothing else is reached.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-room-time.mjs
//   DIST=<another build of the hall> SKEW=<ms> npm run trial -- trials/cathedral-room-time.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = process.env.DIST || join(NSWP, "sites", "cathedral", "dist");
const SKEW = Number(process.env.SKEW || 400);
const WITHIN_MS = 100;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-room-time: over eight minutes, stopped: something waited with no end");
  process.exit(2);
}, 8 * 60 * 1000).unref();

// The stand-in relay: one for both visitors, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.ids || f.ids.includes(e.id)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visitor = async (name, skew) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") {
        const e = m[1];
        if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e);
        ws.send(JSON.stringify(["OK", e.id, true, ""]));
        for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {}
      } else if (m[0] === "REQ") {
        const filters = m.slice(2);
        for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
        ws.send(JSON.stringify(["EOSE", m[1]]));
        subs.add({ ws, id: m[1], filters });
      } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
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
  // This device's clock, `skew` ms off the trial's.
  if (skew) await ctx.addInitScript((s) => {
    const real = Date.now.bind(Date);
    Date.now = () => real() + s;
  }, skew);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${SITE}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  let inRoom = await until(() => ev(() => window.__nswpTest.state.room?.self ?? null), 15000);
  if (!inRoom) {
    await ev(() => window.__nswpTest.controls.run("room-join"));
    inRoom = await until(() => ev(() => window.__nswpTest.state.room?.self ?? null), 60000);
  }
  // A real press on the floor ahead: the browser lets sound start, and the hall's music with it.
  await page.mouse.click(300, 470);
  const choir = () => ev(() => window.__nswpTest.state.choir ?? null);
  return { name, skew, ctx, page, errors, ev, until, choir };
};

try {
  const ada = await visitor("Ada", 0);
  const whole = (c) => c?.singing && c.total > 0 && c.ready === c.total && typeof c.atMs === "number";
  await ada.until(async () => whole(await ada.choir()), 120000);
  const ben = await visitor("Ben", SKEW);
  const both = [ada, ben];
  // A. The same work, every part come, Ada hosting.
  const together = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    return whole(a) && whole(b) && a.work === b.work ? [a, b] : null;
  }, 120000);
  check("A: both sing the same work, every part of it come", !!together, await Promise.all(both.map((v) => v.choir())));
  // Each may host for a moment as they come in, before either has seen the other: one host, given 30 s to settle.
  await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    return a?.hosting && b && !b.hosting;
  }, 30000);
  const hosts = (await Promise.all(both.map((v) => v.choir()))).map((c) => c?.hosting ?? null);
  check("A: Ada hosts, Ben follows", hosts[0] === true && hosts[1] === false, hosts);
  // B. Ben less Ada, by the trial's clock: each choir's position at one moment, from its note's frame.
  // `settled`: only looks where each choir is in step with its own page's room clock (its InStep gap within
  // WITHIN_MS). On a loaded machine a page starved of time falls behind its own clock and InStep pulls it back, move
  // after move; that is the machine, not the clock Ben is off by. A choir following Ben's own clock instead of the
  // room's would be in step with the wrong time and still show his 400 ms here.
  const inStep = (c) => typeof c?.inStep?.gapMs === "number" && Math.abs(c.inStep.gapMs) <= WITHIN_MS;
  const gap = async (settled = false) => {
    const looks = [];
    for (let i = 0; i < 8; i++) {
      const [a, b] = await Promise.all(both.map((v) => v.choir()));
      const t = Date.now();
      if (whole(a) && whole(b) && a.work === b.work && (!settled || (inStep(a) && inStep(b)))) looks.push(b.atMs + (t - (b.wallMs - SKEW)) - (a.atMs + (t - a.wallMs)));
      await ada.page.waitForTimeout(250);
    }
    looks.sort((x, y) => x - y);
    return looks.length >= 4 ? Math.round(looks[looks.length >> 1]) : null;
  };
  const early = await gap();
  await ada.page.waitForTimeout(12000);
  // After 12 s: read as soon as both sing one work again (the work may have ended meanwhile, and the hall rests between
  // works) and each is in step with its own clock, for at most 90 s more. What each was like before is kept.
  const lateFrom = Date.now();
  const starved = [];
  let late = await gap(true);
  for (const end = Date.now() + 90000; late === null && Date.now() < end; ) {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    if (starved.length < 6) starved.push({ ada: a?.inStep?.gapMs ?? null, ben: b?.inStep?.gapMs ?? null, sameWork: a?.work === b?.work });
    late = await gap(true);
  }
  const waitedS = Math.round((Date.now() - lateFrom) / 1000);
  const [ca, cb] = await Promise.all(both.map((v) => v.choir()));
  results[`B: Ben less Ada (ms; his clock ${SKEW} ms ahead), as both sing, and after 12 s more`] = { early, late, waitedS, starved, adaInStep: ca?.inStep, benInStep: cb?.inStep, benAheadMs: cb?.aheadMs, sameWork: ca?.work === cb?.work };
  // A choir that never comes within WITHIN_MS of its own clock in those 90 s is a fault of its own: a visitor whose
  // choir never catches up. It fails here, saying how far behind each was, and is never skipped.
  check(`B: each choir within ${WITHIN_MS} ms of its own room clock within 90 s`, late !== null, { waitedS, ada: ca?.inStep?.gapMs ?? null, ben: cb?.inStep?.gapMs ?? null, starved });
  check(`B: Ben's choir within ${WITHIN_MS} ms of Ada's after 12 s, his clock ${SKEW} ms ahead`, late !== null && Math.abs(late) <= WITHIN_MS && ca?.work === cb?.work, { early, late });
  for (const v of both) check(`C: ${v.name}: no page errors, and no shader or WebGL line`, v.errors.length === 0, v.errors);
  for (const v of both) await v.ctx.close();
} catch (e) {
  fail.push(`threw: ${String(e).slice(0, 300)}`);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-room-time: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("cathedral-room-time: every check passed");
