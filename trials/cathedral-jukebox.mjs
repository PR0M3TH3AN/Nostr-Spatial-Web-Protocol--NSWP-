// The Cathedral's jukebox (protocol/18-performances.md, "A jukebox"; sites/cathedral/src/choir.ts): two visitors in the
// hall's room, Ada at a desk and Ben on an upright phone, each in a Chrome profile of their own, over a real WebRTC
// channel, the relay a stand-in answered here. After a real press each (a browser starts no sound before one):
//   A. Both are in the room; one of them hosts, and both hear the same work, begun at the same moment.
//   B. Ben asks for the next piece from the menu's tab: both boards say it is next, asked by Ben.
//   C. Ada asks for it too: they share its place, both names by it.
//   D. The work ends and, after the hall's rest, the host begins what they asked for (a carol, What Child Is This?): both
//      begin it at the same moment, and their asks are spent. Its first whole chord heard (each of its twelve voices
//      their own, sounding) within seconds of its beginning, every one of its parts served made by the hall, and nothing
//      of the music engine (music/kit/) asked for: never made on the device. Heard: when each part's sound begins, as
//      the page's own audio is told to start it (every source of a few seconds or more, a part whole or a window of it,
//      the moment it is to sound by the wall clock), so it reads the same for parts held whole and parts held as they
//      came; and, apart, when the page says a voice of each section has its own part held.
//   E. No page errors.
//
// Sealed: no name resolves; the hall's build is answered, and the stand-in relay; nothing else is reached.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-jukebox.mjs
//   DIST=<another build of the hall> npm run trial -- trials/cathedral-jukebox.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = process.env.DIST || join(NSWP, "sites", "cathedral", "dist");
const WORK = "christmas-what-child-is-this";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-jukebox: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

// The stand-in relay: one for both visitors, nothing reaching anywhere.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.ids || f.ids.includes(e.id)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visitor = async (name, way) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
  // Every path this visitor's page asks of the hall.
  const asked = [];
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
    asked.push(url.pathname);
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  // When each long sound is to begin, by the wall clock: a choir's part (whole, or a window of it), not a cue.
  await ctx.addInitScript(() => {
    const start = AudioBufferSourceNode.prototype.start;
    window.__heard = [];
    AudioBufferSourceNode.prototype.start = function (when, ...rest) {
      try {
        const b = this.buffer;
        if (b && b.duration >= 4) window.__heard.push(Date.now() + Math.max(0, (when ?? 0) - this.context.currentTime) * 1000);
      } catch {
        /* measured or not, it plays */
      }
      return start.call(this, when, ...rest);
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
  // Arriving joins the room by itself (protocol/06-rooms.md, "Arriving in the room"); Join pressed only where it didn't.
  let inRoom = await until(() => ev(() => window.__nswpTest.state.room?.self ?? null), 15000);
  if (!inRoom) {
    await ev(() => window.__nswpTest.controls.run("room-join"));
    inRoom = await until(() => ev(() => window.__nswpTest.state.room?.self ?? null), 60000);
  }
  // A real press on the floor ahead: the browser lets sound start, and the hall's music with it.
  if (way === "phone") await page.touchscreen.tap(195, 600);
  else await page.mouse.click(300, 470);
  const choir = () => ev(() => window.__nswpTest.state.choir ?? null);
  return { name, way, ctx, page, errors, ev, until, choir, asked, self: inRoom };
};

try {
  const ada = await visitor("Ada", "desk");
  // Ada has the room to herself a moment (she hosts, there longest), then Ben comes in.
  await ada.until(async () => (await ada.choir())?.singing, 30000);
  const ben = await visitor("Ben", "phone");
  const both = [ada, ben];
  // A. Both in the room and seeing each other; one hosts; both sing the same work from the same start.
  const met = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.ev(() => window.__nswpTest.state.room?.members?.length ?? 0)));
    return a >= 1 && b >= 1 ? [a, b] : null;
  }, 90000);
  check("A: both are in the hall's room and see each other", !!met, met);
  const sameStart = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    return a?.singing && b?.singing && a.work === b.work && a.startedWall && b.startedWall && Math.abs(a.startedWall - b.startedWall) < 400 ? [a, b] : null;
  }, 60000);
  const [ca, cb] = await Promise.all(both.map((v) => v.choir()));
  results["A: the two choirs"] = { ada: ca, ben: cb };
  check("A: one of them hosts, the other follows", !!ca && !!cb && ca.hosting !== cb.hosting && ca.inRoom && cb.inRoom, { ada: ca?.hosting, ben: cb?.hosting });
  check("A: both sing the same work, begun at the same moment (within 0.4 s)", !!sameStart, { ada: ca, ben: cb });
  // B. Ben asks, from the menu's "Ask for the next piece".
  const ran = await ben.ev((w) => window.__nswpTest.controls.run(`jukebox-ask-${w}`), WORK);
  results["B: Ben's ask ran"] = ran ?? true;
  const seenB = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    const na = a?.next?.[0];
    const nb = b?.next?.[0];
    return na?.work === WORK && nb?.work === WORK && na.askedBy.length === 1 && na.askedBy[0] !== "you" && nb.askedBy[0] === "you" && b.mine === WORK ? { ada: na, ben: nb } : null;
  }, 20000);
  results["B: next, as each board says"] = seenB;
  check("B: both boards say the carol is next, asked by Ben (on his own, by 'you')", !!seenB, await Promise.all(both.map((v) => v.choir())));
  // C. Ada asks for it too: one place, both names.
  await ada.ev((w) => window.__nswpTest.controls.run(`jukebox-ask-${w}`), WORK);
  const seenC = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    // One place for the two asks; after it only the music's own choices, nobody's ask.
    const asked = (c) => c?.next?.filter((q) => q.askedBy.length) ?? [];
    return asked(a).length === 1 && asked(b).length === 1 && asked(a)[0].askedBy.length === 2 && asked(b)[0].askedBy.length === 2 ? { ada: a.next, ben: b.next } : null;
  }, 20000);
  results["C: next, as each board says"] = seenC;
  check("C: Ada's ask shares its place: one line, both names, on both boards", !!seenC, await Promise.all(both.map((v) => v.choir())));
  // D. The work ends; after the rest, the host begins it again for them: together, and their asks spent.
  const before = (await ada.choir())?.startedWall;
  const again = await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    return a?.singing && b?.singing && a.startedWall > before + 1000 && b.startedWall > before + 1000 ? [a, b] : null;
  }, 300000);
  results["D: the asked-for work begun"] = again;
  check("D: after the end and the rest, what they asked for begins for both at the same moment (within 0.4 s)", !!again && again[0].work === WORK && Math.abs(again[0].startedWall - again[1].startedWall) < 400, again);
  // Its first whole chord heard: when each of its twelve parts begins to sound, after the work began (its start on the
  // wall clock, the same for both), the first voice, four, and all twelve (so a voice of every section).
  const heard = await Promise.all(both.map(async (v, k) => {
    const since = again?.[k]?.startedWall ?? Date.now();
    const at = await v.until(async () => {
      const h = await v.ev((s) => window.__heard.filter((t) => t >= s - 250), since);
      return h.length >= 12 ? h.sort((a, b) => a - b) : null;
    }, 15000);
    const s = (i) => (at ? Math.round((at[i] - since) / 10) / 100 : null);
    return { "first voice": s(0), "four voices": s(3), "all twelve": s(11) };
  }));
  results["D: the carol heard, seconds after its beginning (Ada, Ben)"] = heard;
  check("D: the carol's first whole chord heard, all twelve voices their own, within 10 s of its beginning, on both", heard.every((h) => h["all twelve"] !== null && h["all twelve"] < 10), heard);
  // Apart: how long after it began the page said a voice of each section had its own part held (not yet heard).
  const chord = await Promise.all(both.map(async (v) => {
    const got = await v.until(async () => ((await v.choir())?.work === WORK && (await v.choir()).singers?.ready >= 4 ? await v.choir() : null), 15000);
    return got ? { seconds: Math.round((Date.now() - got.startedWall) / 100) / 10, ready: got.ready, total: got.total, servedOf: got.servedOf } : null;
  }));
  results["D: a voice of each section's own part held, as the page says, seen after its beginning"] = chord;
  check("D: a voice of each section's own part held within 10 s of its beginning, on both", chord.every((c) => c && c.seconds < 10), chord);
  const servedAll = await Promise.all(both.map((v) => v.until(async () => {
    const c = await v.choir();
    return c?.servedOf?.[WORK] === 12 ? c.servedOf : null;
  }, 30000)));
  results["D: the parts each work came with, served made"] = servedAll;
  check("D: all twelve of the carol's parts served made by the hall, on both", servedAll.every(Boolean), await Promise.all(both.map((v) => v.choir())));
  const spent = again && (await ada.until(async () => {
    const [a, b] = await Promise.all(both.map((v) => v.choir()));
    return !a?.mine && !b?.mine && !a?.next?.some((q) => q.askedBy.length) && !b?.next?.some((q) => q.askedBy.length) ? [a, b] : null;
  }, 10000));
  check("D: and their asks are spent: nobody's ask is on either board", !!spent, await Promise.all(both.map((v) => v.choir())));
  const engine = both.map((v) => v.asked.filter((p) => p.startsWith("/music/kit/")));
  results["D: what each asked of the music engine (music/kit/)"] = engine;
  check("D: nothing of the music engine asked for: no part made on either device", engine.every((e) => e.length === 0), engine);
  // The board itself hangs by the stage on both.
  const hung = await Promise.all(both.map((v) => v.ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const b = top.getObjectByName("cathedral-jukebox-board");
    return b ? [Math.round(b.position.x * 10) / 10, Math.round(b.position.y * 10) / 10, Math.round(b.position.z * 10) / 10] : null;
  })));
  results["the board, where it hangs"] = hung;
  check("the jukebox board hangs before the stage, over the orchestra's ground, on both", hung.every((h) => !!h && h[2] < -16 && h[2] > -24.35 && h[1] > 4), hung);
  for (const v of both) check(`E: ${v.name} (${v.way}): no page errors, and no shader or WebGL line`, v.errors.length === 0, v.errors);
  for (const v of both) await v.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-jukebox: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-jukebox: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
