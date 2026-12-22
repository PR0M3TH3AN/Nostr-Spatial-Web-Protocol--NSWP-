// Two people who arrive on one spot and connect only later (docs/backlog/spawn-points.md, "Someone who connects
// late"): Ada joins the Gallery's room, Ben a few seconds after her, and the notes they send each other to connect are
// kept back for ten seconds, past the six in which Ben counts as arriving whatever he does. When they connect:
//  1. Ben, who has done nothing since he arrived, is stepped aside once; Ada, who was there first, never.
//  2. Ben, who has pressed a key meanwhile, stays where he is, as he always will after anything he does.
//  3. With nothing kept back, Ben is stepped aside as before.
// What is real: the Gallery as built, its rules, a real Chrome and its WebRTC between the two. Stand-ins: every relay,
// answered here. No name resolves but the Gallery's.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/late-arrival.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, JOIN_ROOM, fulfill, SEALED, NO_ICE } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("late-arrival: over six minutes, stopped: something waited with no end");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
// The stand-in relay for two visitors: what one says, the other hears.
const relay = [];
const subs = new Set();
// The notes two people send each other to connect, kept back while `holding`, so their connection comes up late. What
// they say to the whole room, that they are here, goes at once.
let holding = false;
let held = [];
const hear = (e) => { for (const s of subs) if (s.filters.some((f) => matches(f, e))) try { s.ws.send(JSON.stringify(["EVENT", s.id, e])); } catch { /* gone */ } };
const letGo = () => { holding = false; for (const e of held.splice(0)) hear(e); };
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const errors = [];
// What was asked of anywhere but the Gallery, all refused: only the hidden sign-in frame (BitLogin's,
// bitlogin.network), with the rooms told to ask nowhere for TURN (NO_ICE).
const askedElsewhere = [];
const visit = async (name) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } });
  await ctx.addInitScript(NO_ICE);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((raw) => {
      let m;
      try { m = JSON.parse(String(raw)); } catch { return; }
      if (m[0] === "EVENT") { const e = m[1]; if (!(e.kind >= 20000 && e.kind < 30000)) relay.push(e); ws.send(JSON.stringify(["OK", e.id, true, ""])); if (holding && e.tags.some((t) => t[0] === "p")) held.push(e); else hear(e); }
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

const HOLD_MS = 10_000;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
/** Ada in the room, then Ben; where each is then, and where each is told the other stands once they connect. */
const meet = async ({ late, act }) => {
  relay.length = 0;
  held = [];
  holding = late;
  const ada = await visit("Ada");
  const ben = await visit("Ben");
  const at = (v) => v.ev(() => window.__nswpTest.where());
  const from = { ada: await at(ada), ben: await at(ben) };
  await ada.ev(JOIN_ROOM);
  await wait(2500);
  await ben.ev(JOIN_ROOM);
  const joined = Date.now();
  if (late) {
    await wait(HOLD_MS / 2);
    if (act) await act(ben);
    await wait(HOLD_MS / 2);
  }
  const strangers = (await ben.ev(() => window.__nswpTest.roomHeads())).length === 0;
  letGo();
  const told = await ben.until(async () => { const hs = await ben.ev(() => window.__nswpTest.roomHeads()); return hs.length === 1 ? hs : null; }, 60000);
  const connected = Date.now() - joined;
  await wait(3000);
  const now = { ada: await at(ada), ben: await at(ben) };
  await ada.ctx.close();
  await ben.ctx.close();
  const far = (a, b) => Math.round(Math.hypot(a[0] - b[0], a[1] - b[1]) * 100) / 100;
  return { met: !!told, strangers, connectedAfterMs: connected, startedApart: far(from.ada, from.ben), adaMoved: far(from.ada, now.ada), benMoved: far(from.ben, now.ben), apart: far(now.ada, now.ben) };
};

const still = await meet({ late: true });
results["connected late, Ben still"] = still;
check("they arrive on one spot and connect more than six seconds after he joined", still.met && still.strangers && still.startedApart < 0.05 && still.connectedAfterMs > 6000, still);
check("Ben, still since he arrived, is stepped aside: at least a metre between them", still.benMoved >= 1 && still.apart >= 1, still);
check("Ada, there first, isn't moved", still.adaMoved < 0.05, still);

const busy = await meet({ late: true, act: (v) => v.page.keyboard.press("Shift") });
results["connected late, Ben has pressed a key"] = busy;
check("Ben, who has pressed a key since he arrived, is left where he is", busy.met && busy.strangers && busy.benMoved < 0.05 && busy.adaMoved < 0.05, busy);

const soon = await meet({ late: false });
results["connected at once"] = soon;
// The Gallery joins its room on arrival, so he may have been stepped aside before he is first asked where he is.
check("connected at once, Ben is stepped aside as before, and Ada isn't", soon.met && soon.apart >= 1 && soon.adaMoved < 0.05, soon);

check("no page errors", errors.length === 0, errors);
check("nothing asked of anywhere but the Gallery and its signer (refused here)", askedElsewhere.every((o) => o === "https://bitlogin.network"), [...new Set(askedElsewhere)]);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`late-arrival: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`late-arrival: ${Object.values(results).filter((r) => r === "ok").length} checks, every one as expected`);
