// Two visitors in the Cathedral as built here, and what one hears of the other's steps in its echo (the kit's
// `OTHERS_STEPS`, presence.ts; the hall's `acoustics`, its world.json). Modelled on trials/others-steps.mjs, with the
// Cathedral's build handed to the browser by this script at a made-up private address (no server is started and no
// certificate read), both visitors guests, both in the room, this script the only relay.
//
// Ada walks; Ben, standing where a visitor arrives, counts the steps of hers that he hears (`sounds.stepsFrom`), and
// his page says what room it is heard in (`sounds.room.reverb`). What should happen:
// - both pages hear the nave's echo as the world.json declares it;
// - Ada standing still: no steps; Ada walking 6 m down the nave, 4 m from Ben: a step each stride, about eight;
// - Ada walking at the front, 40 m off: none (the kit's are heard within 15 m);
// - Ben walking to the front: his page's room becomes the front's.
// What is counted is steps played into the room; how they sound to an ear is nobody's to say from here.
// Sealed: no name resolves, every request but the hall's own is refused, every socket is answered here.
//
//   node scripts/build-sites.mjs cathedral --before-pictures && npm run trial -- trials/cathedral-steps.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as K, siteRules } from "./lib.mjs";
const pw = await import(`${K}/node_modules/playwright-core/index.mjs`);
const core = await import(`${K}/packages/core/dist/index.js`);

const SITE = "https://192.168.77.9";
const DIST = join(K, "sites", "cathedral", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral --before-pictures");
const declared = core.cleanAcoustics(JSON.parse(readFileSync(join(K, "sites", "cathedral", "world.json"), "utf8")).acoustics).reverb;

const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const visitor = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 500 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== SITE) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 160)}`));
  await page.goto(core.buildArrivalUrl(`${SITE}/`, { entry: "main-entrance" }), { timeout: 60000 });
  for (let i = 0; i < 200; i++) { if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none").catch(() => false)) break; await page.waitForTimeout(300); }
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  return { name, page, errors, ev, join: () => ev(() => window.__nswpTest.controls.run("room-join")) };
};
const r = {};
let ok = false;
try {
  const ada = await visitor("Ada");
  const ben = await visitor("Ben");
  await ada.join();
  await ada.page.waitForTimeout(1500);
  await ben.join();
  for (let i = 0; i < 60; i++) { if ((await ben.ev(() => window.__nswpTest.roomInfo().length)) > 0) break; await ben.page.waitForTimeout(500); }
  r.together = await ben.ev(() => window.__nswpTest.roomInfo().length);
  const heard = () => ben.ev(() => window.__nswpTest.sounds.stepsFrom);
  const room = (who) => who.ev(() => { const v = window.__nswpTest.sounds.room.reverb; return v ? { decay: v.decay, wet: v.wet, way: v.way } : null; });
  const walk = async (who, x, z, metres, dx = 0, dz = -1) => {
    const tick = 0.05;
    const n = Math.round(metres / tick);
    for (let i = 0; i <= n; i++) {
      await who.ev(([a, b]) => window.__nswpTest.teleport(a, b), [x + dx * i * tick, z + dz * i * tick]);
      await who.page.waitForTimeout(tick * 1000);
    }
    await ben.page.waitForTimeout(1200);
  };
  const [bx, bz] = await ben.ev(() => window.__nswpTest.where());
  r.ben = [bx, bz];
  r.roomAtArrival = { ben: await room(ben), ada: await room(ada), declared: { decay: declared.decay, wet: declared.wet, way: declared.way } };
  // Ada stands 4 m to Ben's side, in the nave.
  await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [bx + 4, bz]);
  await ben.page.waitForTimeout(2500);
  let at = await heard();
  await ben.page.waitForTimeout(2500);
  r.standingStill = (await heard()) - at;
  at = await heard();
  await walk(ada, bx + 4, bz, 6);
  r.walking6mBeside = (await heard()) - at;
  // Ada at the front, forty metres off, walks six more.
  await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [3, -12]);
  await ben.page.waitForTimeout(2000);
  at = await heard();
  await walk(ada, 3, -12, 6, 1, 0);
  r.walkingAtTheFront40mOff = (await heard()) - at;
  r.adaRoomAtTheFront = await room(ada);
  // Ben goes to the front himself.
  await ben.ev(() => window.__nswpTest.teleport(0, -10));
  await ben.page.waitForTimeout(2500);
  r.benRoomAtTheFront = await room(ben);
  r.errors = [...ada.errors, ...ben.errors];
  ok = r.together > 0 && r.roomAtArrival.ben?.decay === declared.decay && r.roomAtArrival.ada?.decay === declared.decay && r.standingStill === 0 && r.walking6mBeside >= 5 && r.walking6mBeside <= 10 && r.walkingAtTheFront40mOff === 0 && r.adaRoomAtTheFront?.decay === 4 && r.benRoomAtTheFront?.decay === 4 && r.errors.length === 0;
} finally {
  await browser.close();
}
console.log(JSON.stringify(r, null, 1));
if (!ok) { console.error("cathedral-steps: not as expected"); process.exit(1); }
console.log("cathedral-steps: as expected");
