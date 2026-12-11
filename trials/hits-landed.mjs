// Told where a thing landed, and the check on a person's saying it reached them (docs/plans/games-with-items.md, step
// 3): does the check keep every honest hit, between two real browsers that disagree a little?
//
// Ada, at a desk, holds the dart blaster (as signed) and fires at Ben, five metres ahead, while Ben strafes from side
// to side, 0.35 m each way. Ben's page decides whether each dart reached him, as the kit's rule has it, and says so; Ada's page takes
// his word only if the dart's flight, as it worked it out, passed within the margin (`HIT_MARGIN`) of where it saw
// him. So every hit Ben says is an honest one, and any Ada drops is one the check would wrongly have refused.
//
// To make the pages disagree as they do over a real network and on a slow device: every word either page says to the
// other over the room's channel is held back 80 to 220 ms (in order), and Ben's page runs four times slower than the
// machine allows. Two rounds: Ben strafing at a walk (about 1.5 m a second) and at a run (about 4).
//
// What is real: this checkout's Grove (sites/grove/dist; `npm run build` first), the kit in it, the starter items as
// signed and their files, two real Chromes in one room. A stand-in: every relay is this script, answering from what
// it was given; nothing is sent anywhere else.
//
//   npm run trial -- trials/hits-landed.mjs
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const GROVE = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary", ".css": "text/css", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const ITEMS_DIR = join(NSWP, "sites", "items");
const itemEvents = readdirSync(ITEMS_DIR).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(ITEMS_DIR, f), "utf8")));
const coordOf = (e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`;
const blaster = coordOf(itemEvents.find((e) => e.tags.some((t) => t[0] === "d" && t[1] === "dart-blaster")));

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got };
  if (!ok) fail.push(name);
};

// Every word said over a room's channel held back 80 to 220 ms, keeping their order, as a real network would.
const LAG = `(() => {
  const send = RTCDataChannel.prototype.send;
  const due = new WeakMap();
  // Every distinct hit word said and heard, by its sender and number: where a hit went, if it went missing.
  const hitOf = (data) => (typeof data === "string" && data.startsWith("hit:") ? data.split(",").slice(0, 2).join(",") : null);
  window.__hitWords = { said: new Set(), heard: new Set() };
  const heard = (e) => { const h = hitOf(e.data); if (h) window.__hitWords.heard.add(h); };
  const add = RTCDataChannel.prototype.addEventListener;
  RTCDataChannel.prototype.addEventListener = function (type, fn, opts) {
    if (type === "message") add.call(this, "message", heard);
    return add.call(this, type, fn, opts);
  };
  const onmessage = Object.getOwnPropertyDescriptor(RTCDataChannel.prototype, "onmessage");
  Object.defineProperty(RTCDataChannel.prototype, "onmessage", { configurable: true, get() { return onmessage.get.call(this); }, set(fn) { onmessage.set.call(this, fn ? (e) => (heard(e), fn.call(this, e)) : fn); } });
  RTCDataChannel.prototype.send = function (data) {
    { const h = hitOf(data); if (h) window.__hitWords.said.add(h); }
    const ch = this;
    const at = Math.max(performance.now() + 80 + Math.random() * 140, due.get(ch) ?? 0);
    due.set(ch, at);
    setTimeout(() => { try { if (ch.readyState === "open") send.call(ch, data); } catch {} }, at - performance.now());
  };
})();`;

const relay = [...itemEvents];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const visitor = async (name, o = {}) => {
    const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 900, height: 600 } });
    await c.addInitScript(LAG);
    if (o.has) await c.addInitScript(`if (location.origin === ${JSON.stringify(GROVE)}) window.__nswpTrial = { has: ${JSON.stringify(itemEvents.map(coordOf))} };`);
    await c.routeWebSocket(/^wss?:\/\//, (ws) =>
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
    await c.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.(glb|js|ogg)$/.test(url.pathname)) {
        const file = join(ITEMS_DIR, "models", url.pathname.slice("/items/".length));
        return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
      }
      if (url.origin !== GROVE) return route.abort();
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const p = await c.newPage();
    const errs = [];
    p.on("pageerror", (e) => errs.push(`${name}: ${String(e).slice(0, 200)}`));
    await p.goto(`${GROVE}/`, { timeout: 60000 });
    for (let i = 0; i < 200; i++) {
      if (await p.evaluate(() => window.__nswpTest?.crossing?.() === "none" && window.__nswpTest?.state?.ready === true).catch(() => false)) break;
      await p.waitForTimeout(300);
    }
    await p.evaluate(JOIN_ROOM);
    return { name, page: p, errs, ctx: c, ev: (fn, arg) => p.evaluate(fn, arg) };
  };
  const until = async (page, ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(300);
    }
  };
  const ada = await visitor("Ada", { has: true });
  const ben = await visitor("Ben");
  const keyB = await until(ben.page, () => ben.ev(() => window.__nswpTest.selfKey()));
  await until(ada.page, async () => (await ada.ev(() => window.__nswpTest.roomInfo())).length === 1, 60000);
  // Ben's page as a slow device: four times slower than this machine.
  const cdp = await ben.ctx.newCDPSession(ben.page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  // Ada takes the blaster (a thing with logic of its own is asked about first; her second press lets it run).
  let said = await ada.ev((c) => window.__nswpTest.hold(c), blaster);
  if (!said.ok) said = await ada.ev((c) => window.__nswpTest.hold(c), blaster);
  check("Ada holds the dart blaster", said.ok, said);
  await until(ada.page, async () => (await ada.ev(() => window.__nswpTest.play()))?.script === "running", 20000);
  // Ben five metres ahead of her; she faces him, aiming at his middle.
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  await ada.ev(() => window.__nswpTest.face(0, -4));
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(180)), [ax, az - 5]);
  await ada.page.waitForTimeout(3000);
  const round = async (label, speed, presses) => {
    const before = { ada: (await ada.ev(() => window.__nswpTest.play())).hits, ben: (await ben.ev(() => window.__nswpTest.play())).taken };
    // Ben strafes from side to side, 0.35 m each way, at `speed`; Ada presses Fire every 0.35 s.
    const start = Date.now();
    let fired = 0;
    let next = 0;
    while (fired < presses) {
      const t = (Date.now() - start) / 1000;
      const x = ax + 0.35 * Math.sin((t * speed) / 0.35);
      await ben.ev(([px, pz]) => window.__nswpTest.teleport(px, pz), [x, az - 5]).catch(() => {});
      if (Date.now() >= next) {
        await ada.ev(() => window.__nswpTest.itemUse());
        fired++;
        next = Date.now() + 350;
      }
      await ada.page.waitForTimeout(40);
    }
    // Let the last darts land and Ben's word reach her, on his slow page: read once nothing has changed for 3 s.
    let after = null;
    let still = 0;
    for (let i = 0; i < 40 && still < 3; i++) {
      await ada.page.waitForTimeout(1000);
      const now = { ada: (await ada.ev(() => window.__nswpTest.play())).hits, ben: (await ben.ev(() => window.__nswpTest.play())).taken };
      still = after && JSON.stringify(now) === JSON.stringify(after) ? still + 1 : 0;
      after = now;
    }
    const landings = (await ada.ev(() => window.__nswpTest.play())).landings;
    const words = { benSaid: await ben.ev(() => [...window.__hitWords.said]), adaHeard: await ada.ev(() => [...window.__hitWords.heard]) };
    const r = {
      presses,
      benSaidReached: after.ben - before.ben,
      adaKept: after.ada.kept - before.ada.kept,
      adaDropped: after.ada.dropped - before.ada.dropped,
      adaLate: after.ada.late - before.ada.late,
      // Every other way Ada's page let one of Ben's hit words go: said again, not in play, muted, or Ben not among
      // the people it knew just then.
      adaLetGo: Object.fromEntries(["again", "away", "muted", "unknown"].map((k) => [k, (after.ada[k] ?? 0) - (before.ada[k] ?? 0)])),
      lastLandingsOnBen: landings.filter((l) => l.on === keyB).map((l) => l.part),
      lastLandingsOnTheWorld: landings.filter((l) => l.on === "world").length,
      // Since the start of the trial: distinct hit words Ben's page sent, how many of them reached Ada's page.
      hitWordsSoFar: { benSent: words.benSaid.length, adaHeard: words.adaHeard.length, neverHeard: words.benSaid.filter((h) => !words.adaHeard.includes(h)) },
    };
    results[`${label}: what each page counted`] = r;
    return r;
  };
  const walk = await round("Ben strafing at a walk", 1.5, 40);
  const run = await round("Ben strafing at a run", 4, 40);
  check("Ben was reached, in both rounds (the trial has hits to count)", walk.benSaidReached > 0 && run.benSaidReached > 0, { walk, run });
  check("not one honest hit dropped by the check, in either round", walk.adaDropped === 0 && run.adaDropped === 0, { walk, run });
  check("none of Ben's words let go for his being unknown to Ada's page (a figure blinking while its person is out once did that)", walk.adaLetGo.unknown === 0 && run.adaLetGo.unknown === 0, { walk: walk.adaLetGo, run: run.adaLetGo });
  check("every hit Ben said, Ada heard and kept", walk.adaKept + walk.adaDropped === walk.benSaidReached && run.adaKept + run.adaDropped === run.benSaidReached, { walk, run });
  check("Ada's page was told of landings on Ben, each a head or a body", [...walk.lastLandingsOnBen, ...run.lastLandingsOnBen].length > 0 && [...walk.lastLandingsOnBen, ...run.lastLandingsOnBen].every((p) => p === "head" || p === "body"), { walk: walk.lastLandingsOnBen, run: run.lastLandingsOnBen });
  const errs = [...ada.errs, ...ben.errs];
  check("no page errors", errs.length === 0, errs);
  for (const v of [ada, ben]) await v.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hits-landed: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hits-landed: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
