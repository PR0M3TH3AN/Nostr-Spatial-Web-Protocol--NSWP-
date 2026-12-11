// Where the room's others are, as a world's own scene is told (docs/backlog/scene-sees-room-heads.md;
// `Presence.roomHeads`, the template's `ctx.presence.heads()` to come): two visitors in this checkout's Gallery room.
// Ada stands at one place and Ben at another; each is told the other's head there, under an id of the page's own
// (m1), with no key and no name in it, and never their own. Each is told where the other faces (yaw) and whether they
// are in a headset: at a desk, no; Ben then enters a made-up headset (iwer) by a real click on the bar's VR key, and
// Ada is told he is in one and where his head turns (nswp-agents' docs/plans/agents-lessons.md, 1).
// What is real: the Gallery as built, its rules, the kit in it, a real Chrome and its WebRTC between the two. Stand-ins:
// every relay, a stand-in answered here. No name resolves but the Gallery's.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/room-heads.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, JOIN_ROOM, fulfill, SEALED, NO_ICE } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("room-heads: over six minutes, stopped: something waited with no end");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// The stand-in relay for two visitors: what one says, the other hears.
const relay = [];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const errors = [];
// What was asked of anywhere but the Gallery, all refused: only the hidden sign-in frame (BitLogin's,
// bitlogin.network), with the rooms told to ask nowhere for TURN (NO_ICE).
const askedElsewhere = [];
const visit = async (name, { phone = false, headset = false, room = false } = {}) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
  await ctx.addInitScript(NO_ICE);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    if (!room) return ws.close();
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch {} }
      else if (m[0] === "REQ") { const filters = m.slice(2); for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e])); ws.send(JSON.stringify(["EOSE", m[1]])); subs.add({ ws, id: m[1], filters }); }
      else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return (askedElsewhere.push(url.origin), route.abort());
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${String(e).slice(0, 200)}`));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  // Drawing steadily before anything is pressed.
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, drawn0), 60000);
  return { ctx, page, ev, until, name };
};

{
  const ada = await visit("Ada", { room: true });
  const ben = await visit("Ben", { room: true, headset: true });
  await ada.ev(JOIN_ROOM);
  await ben.ev(JOIN_ROOM);
  const met = await ben.until(async () => ((await ben.ev(() => window.__nswpTest.roomInfo())).length > 0 ? true : null), 60000);
  check("the two meet in the room", !!met, met);
  await ada.ev(() => (window.__nswpTest.teleport(3.0, 4.0), window.__nswpTest.face(-90)));
  await ben.ev(() => (window.__nswpTest.teleport(-2.0, 1.0), window.__nswpTest.face(90)));
  const near = (h, x, z) => !!h && Math.hypot(h.at[0] - x, h.at[2] - z) < 0.5;
  const benSees = await ben.until(async () => { const hs = await ben.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 && near(hs[0], 3.0, 4.0) ? hs : null; }, 20000);
  const adaSees = await ada.until(async () => { const hs = await ada.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 && near(hs[0], -2.0, 1.0) ? hs : null; }, 20000);
  results["what each is told"] = { ben: benSees ?? (await ben.ev(() => window.__nswpTest.roomHeads())), ada: adaSees ?? (await ada.ev(() => window.__nswpTest.roomHeads())) };
  check("Ben is told one head, Ada's, where she stands, at a head's height", !!benSees && benSees[0].id === "m1" && benSees[0].at[1] > 1 && benSees[0].at[1] < 2.2, benSees);
  check("Ada is told one head, Ben's, where he stands, and never her own", !!adaSees && adaSees[0].id === "m1", adaSees);
  const keys = await Promise.all([ada, ben].map((v) => v.ev(() => window.__nswpTest.state.pubkey ?? window.__nswpTest.state.me ?? null)));
  const told = JSON.stringify([benSees, adaSees]);
  const people = await ben.ev(() => window.__nswpTest.roomInfo().map((p) => ({ pubkey: p.pubkey, name: p.name })));
  check("nothing of a key or a name in what they are told: only an id, a place, a facing and whether a headset", !!benSees && !!adaSees && Object.keys(benSees[0]).sort().join() === "at,headset,id,yaw" && people.every((p) => !told.includes(p.pubkey.slice(0, 12)) && (!p.name || !told.includes(p.name))), { told, people, keys });
  // Where each faces, at a desk: face(-90) turns Ada a quarter to her right, so she looks along +x (yaw -π/2); Ben,
  // face(90), along -x (yaw π/2). Neither is in a headset.
  const turnedBy = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const faces = (hs, yaw) => hs?.length === 1 && turnedBy(hs[0].yaw, yaw) < 0.03;
  const benSeesTurn = await ben.until(async () => { const hs = await ben.ev(() => window.__nswpTest.roomHeads()); return faces(hs, -Math.PI / 2) ? hs : null; }, 20000);
  const adaSeesTurn = await ada.until(async () => { const hs = await ada.ev(() => window.__nswpTest.roomHeads()); return faces(hs, Math.PI / 2) ? hs : null; }, 20000);
  check("Ben is told Ada faces along +x (yaw -π/2), at a desk, not in a headset", !!benSeesTurn && benSeesTurn[0].headset === false, benSeesTurn ?? (await ben.ev(() => window.__nswpTest.roomHeads())));
  check("Ada is told Ben faces along -x (yaw π/2), at a desk, not in a headset", !!adaSeesTurn && adaSeesTurn[0].headset === false, adaSeesTurn ?? (await ada.ev(() => window.__nswpTest.roomHeads())));
  // Ben puts on his headset: a real click on the bar's VR key.
  const enter = ben.page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await ben.until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await ben.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const presenting = await ben.until(() => ben.ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
  check("Ben's made-up headset starts a session", !!presenting, await ben.ev(() => window.__nswpTest.state.xr));
  const inSet = await ada.until(async () => { const hs = await ada.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 && hs[0].headset === true ? hs : null; }, 20000);
  check("Ada is told Ben is in a headset, under the same id", !!inSet && inSet[0].id === "m1", inSet ?? (await ada.ev(() => window.__nswpTest.roomHeads())));
  // His head turns a quarter to the left in the headset: Ada is told he faces a quarter turn further (yaw + π/2),
  // whatever way the world turned him on arriving.
  const look = (deg) => ben.ev((d) => window.__xr.quaternion.set(0, Math.sin((d * Math.PI) / 360), 0, Math.cos((d * Math.PI) / 360)), deg);
  const benYaw = async () => { const hs = await ada.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 ? hs[0].yaw : null; };
  await look(0);
  await ada.page.waitForTimeout(1500);
  const yaw0 = await benYaw();
  await look(90);
  const yaw90 = await ada.until(async () => { const y = await benYaw(); return y !== null && yaw0 !== null && Math.abs(turnedBy(y, yaw0) - Math.PI / 2) < 0.03 ? { y } : null; }, 20000);
  results["Ben's yaw as Ada is told it"] = { lookingAhead: yaw0, turnedLeft: yaw90?.y ?? (await benYaw()) };
  check("Ben turns his head a quarter left: Ada is told he faces a quarter turn further", !!yaw90 && turnedBy(yaw90.y, yaw0 + Math.PI / 2) < 0.03, { yaw0, now: await benYaw() });
  // Ada moves: Ben is told so, under the same id.
  await ada.ev(() => window.__nswpTest.teleport(0.5, -3.0));
  const moved = await ben.until(async () => { const hs = await ben.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 && near(hs[0], 0.5, -3.0) ? hs : null; }, 20000);
  check("Ada moves: Ben is told her new place, under the same id", !!moved && moved[0].id === "m1", moved ?? (await ben.ev(() => window.__nswpTest.roomHeads())));
  // Ada leaves: Ben is told of nobody.
  await ada.ctx.close();
  const gone = await ben.until(async () => ((await ben.ev(() => window.__nswpTest.roomHeads())).length === 0 ? true : null), 60000);
  check("Ada gone: Ben is told of nobody", !!gone, await ben.ev(() => window.__nswpTest.roomHeads()));
  await ben.ctx.close();
}

check("no page errors", errors.length === 0, errors);
check("nothing asked of anywhere but the Gallery and its signer (refused here): no TURN lookup", askedElsewhere.every((o) => o === "https://bitlogin.network"), [...new Set(askedElsewhere)]);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`room-heads: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`room-heads: ${Object.values(results).filter((r) => r === "ok").length} checks, every one as expected`);
