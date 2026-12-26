// Other people's footsteps (presence.ts, `OTHERS_STEPS`; sound.ts, `stepFrom`): two visitors in the Grove as built
// here (`npm run build`), served by this script over https on this machine's network address, both guests, both in
// the room, a stand-in relay carrying the handshake. Ada walks; Ben counts the steps he hears of hers
// (`sounds.stepsFrom`). What should happen:
// - Ada standing still: no steps.
// - Ada walking 6 m at about a metre a second, a little way off: a step each stride (0.75 m), about eight, give or
//   take the first stride and the pace setting in.
// - Ada jumping 5 m at once (a teleport): no step for it.
// - Ben mutes Ada's voice, and she walks again: none.
// - Ben unmutes her, and she walks 20 m away from him and on: steps while she is within 15 m, none once she is past it.
// Nothing reaches the network.
//
//   npm run build && npm run trial -- trials/others-steps.mjs
import { createServer } from "node:https";
import { existsSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { HOST, ROOT as K, siteRules, JOIN_ROOM, SEALED, drawRate, MOTION_FPS } from "./lib.mjs";
const pw = await import(`${K}/node_modules/playwright-core/index.mjs`);
const core = await import(`${K}/packages/core/dist/index.js`);

const PORT = Number(process.env.PORT ?? 4379);
const tls = join(homedir(), ".config/nswp/dev-https");
const types = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".png": "image/png", ".mp3": "audio/mpeg" };
const DIST = join(K, "sites/grove/dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const server = await new Promise((ok) => {
  const s = createServer({ key: readFileSync(join(tls, "key.pem")), cert: readFileSync(join(tls, "cert.pem")) }, (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "https://x").pathname));
    let f = join(DIST, path);
    if (!f.startsWith(DIST)) return res.writeHead(404).end();
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, "index.html");
    if (!existsSync(f)) return res.writeHead(404).end();
    res.writeHead(200, { ...siteRules(DIST)(path), "content-type": types[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
  }).listen(PORT, HOST, () => ok(s));
});
const SITE = `https://${HOST}:${server.address().port}`;
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
// Sealed before anything runs: no name resolves but this machine's own address. Sound may start without a press here:
// it is what is counted.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", "--autoplay-policy=no-user-gesture-required"] });
const visitor = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 800, height: 500 } });
  // The relays: this script's stand-in, for every wss address.
  await ctx.routeWebSocket(/^wss:\/\//, (ws) => ws.onMessage((raw) => {
    const m = JSON.parse(raw);
    if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
    else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
    else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  // Nothing else leaves this machine: anything but this world's own address is refused.
  await ctx.route("**/*", (r) => {
    const url = new URL(r.request().url());
    return url.protocol === "data:" || url.protocol === "blob:" || url.origin === SITE ? r.continue() : r.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 160)}`));
  await page.goto(core.buildArrivalUrl(`${SITE}/`, { entry: "main-entrance" }));
  for (let i = 0; i < 120; i++) { if (await page.evaluate(() => window.__nswpTest?.crossing?.() === "none").catch(() => false)) break; await page.waitForTimeout(300); }
  await page.waitForTimeout(800);
  const ev = (fn, arg) => page.evaluate(fn, arg);
  return { name, page, errors, ev, join: () => ev(JOIN_ROOM) };
};
const ada = await visitor("Ada");
const ben = await visitor("Ben");
await ada.join();
await ada.page.waitForTimeout(1500);
await ben.join();
for (let i = 0; i < 30; i++) { if ((await ben.ev(() => window.__nswpTest.roomInfo().length)) > 0) break; await ben.page.waitForTimeout(500); }
const heard = () => ben.ev(() => window.__nswpTest.sounds.stepsFrom);
const adaKey = await ben.ev(() => window.__nswpTest.roomInfo()[0]?.pubkey);
const [bx, bz] = await ben.ev(() => window.__nswpTest.where());
/** Ada walks from (x, z) toward -z for `metres`, at about `pace` metres a second, in small steps of her own. */
const walk = async (x, z, metres, pace = 1, dx = 0, dz = -1) => {
  const tick = 0.05;
  const n = Math.round(metres / (pace * tick));
  for (let i = 0; i <= n; i++) {
    await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [x + dx * i * pace * tick, z + dz * i * pace * tick]);
    await ada.page.waitForTimeout(tick * 1000);
  }
  await ben.page.waitForTimeout(800);
};
const r = { adaKey: adaKey?.slice(0, 8), soundsRunning: await ben.ev(() => !!window.__nswpTest.sounds && typeof window.__nswpTest.sounds.stepsFrom === "number") };
// Ada stands 4 m to Ben's side.
await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [bx + 4, bz]);
await ben.page.waitForTimeout(2000);
let at = await heard();
await ben.page.waitForTimeout(2000);
r.standingStill = (await heard()) - at;
at = await heard();
await walk(bx + 4, bz, 6);
r.walking6m = (await heard()) - at;
at = await heard();
await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [bx + 4, bz + 5]);
await ben.page.waitForTimeout(1500);
r.aJump = (await heard()) - at;
await ben.ev(([k]) => window.__nswpTest.mute(k, true), [adaKey]);
at = await heard();
await walk(bx + 4, bz + 5, 6);
r.walkingMuted = (await heard()) - at;
await ben.ev(([k]) => window.__nswpTest.mute(k, false), [adaKey]);
// Away from Ben along +x: from 4 m to 24 m off, counting the steps on each side of 15 m by where she is.
await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [bx + 4, bz]);
await ben.page.waitForTimeout(1500);
at = await heard();
await walk(bx + 4, bz, 9, 1, 1, 0);
r.walkingTo13m = (await heard()) - at;
await ada.ev(([a, b]) => window.__nswpTest.teleport(a, b), [bx + 18, bz]);
await ben.page.waitForTimeout(1500);
at = await heard();
await walk(bx + 18, bz, 6, 1, 1, 0);
r.walkingFrom18m = (await heard()) - at;
// How fast each page drew, said with every run: steps come from poses, and too few frames make too few poses.
r.framesASecond = { ada: await drawRate(ada.page), ben: await drawRate(ben.page) };
r.errors = [...ada.errors, ...ben.errors];
console.log(JSON.stringify(r, null, 1));
await browser.close();
server.close();
const ok = r.soundsRunning && r.standingStill === 0 && r.walking6m >= 5 && r.walking6m <= 9 && r.aJump === 0 && r.walkingMuted === 0 && r.walkingTo13m >= 8 && r.walkingTo13m <= 13 && r.walkingFrom18m === 0 && r.errors.length === 0;
if (!ok && Math.min(r.framesASecond.ada, r.framesASecond.ben) < MOTION_FPS) { console.error(`others-steps: NOT JUDGED, the pages drew ${r.framesASecond.ada} and ${r.framesASecond.ben} frames a second (under ${MOTION_FPS}): run it on the GPU`); process.exit(3); }
if (!ok) { console.error("others-steps: not as expected"); process.exit(1); }
console.log("others-steps: as expected");
