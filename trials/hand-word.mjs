// Others see which hand holds (the room word `hand`, protocol/06-rooms.md; docs/backlog/hands-everywhere-and-hand-swap.md,
// follow-up 4). In this checkout's build of the Grove, with this script as the stand-in relay, real WebRTC between the
// pages: Fay, at a desk with a made-up bag of the starter items, holds the dart blaster; Ben watches her.
//
// - Ben sees it in her Docent's right hand, as before: nothing said is the right.
// - Fay presses "Swap hands": Ben sees it move to her Docent's left palm by its grip mirrored, her left hand in the
//   trigger hold and her right cupped under its second grip.
// - Cal comes in after: he sees it in her left hand from the start.
// - Fay swaps back: both see it in her right again.
// Pictures go to SHOTS.
//
//   npm run build && npm run trial -- trials/hand-word.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, JOIN_ROOM, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

setTimeout(() => {
  console.error("hand-word: out of time (6 minutes)");
  process.exit(2);
}, 360_000).unref();

const GROVE = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "docent", "kit", "docent.glb"))) throw new Error("Build the sites first: npm run build");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary", ".css": "text/css", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const shots = join(SHOTS, "hand-word");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`hand-word: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

// The six starter items as signed, for anyone who asks (sites/items/*.event.json), their models from sites/items/models.
const ITEMS_DIR = join(NSWP, "sites", "items");
const itemEvents = readdirSync(ITEMS_DIR).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(ITEMS_DIR, f), "utf8")));
const coordOf = (e) => `${e.kind}:${e.pubkey}:${e.tags.find((t) => t[0] === "d")[1]}`;
const BLASTER = coordOf(itemEvents.find((e) => e.tags.some((t) => t[0] === "d" && t[1] === "dart-blaster")));
const relay = [...itemEvents];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

// Sealed: no name resolves, and every request is answered here or refused. The pages offer their own addresses to
// each other (not mDNS names, which nothing here could resolve), as trials/room-heads.mjs does.
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visitor = async (name, o = {}) => {
  const c = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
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
    if (url.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.glb$/.test(url.pathname)) {
      const model = join(ITEMS_DIR, "models", url.pathname.slice("/items/".length));
      return existsSync(model) ? fulfill(route, { status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: readFileSync(model) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== GROVE) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const p = await c.newPage();
  const errs = [];
  p.on("pageerror", (e) => errs.push(`${name}: ${String(e).slice(0, 200)}`));
  p.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram|Content Security Policy|Refused to (load|execute|frame)/i.test(m.text())) errs.push(`${name}: ${m.text().slice(0, 300)}`); });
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

try {
  const ben = await visitor("Ben");
  const fay = await visitor("Fay", { has: true });
  const keyF = await until(fay.page, () => fay.ev(() => window.__nswpTest.selfKey()));
  const seenBy = (v) => v.ev((k) => window.__nswpTest.roomInfo().find((p) => p.pubkey === k) ?? null, keyF);
  check("Ben and Fay meet", !!(await until(ben.page, () => seenBy(ben), 60000)), null);
  // Fay faces -Z; Ben stands before her, looking a little down at her hands.
  await fay.ev(() => window.__nswpTest.face(0));
  const [fx, fz] = await fay.ev(() => window.__nswpTest.where());
  await ben.ev(([x, z]) => (window.__nswpTest.teleport(x, z - 1.5), window.__nswpTest.face(180, -22)), [fx, fz]);
  /** As `v` sees Fay holding the blaster in `side`, her hand closed round it as its grip says, settled. */
  const heldIn = async (v, side) => {
    const got = await until(v.page, async () => {
      const p = await seenBy(v);
      const h = p?.stance?.held;
      return p?.holding === BLASTER && p.heldSide === side && h?.side === side && p.closing?.[side]?.pose === "trigger" && h.palmOff < 0.01 ? p : null;
    }, 60000);
    if (got) await v.page.waitForTimeout(800);
    return got ? seenBy(v) : seenBy(v);
  };
  const shown = (p) => p && { heldSide: p.heldSide, held: p.stance?.held ?? null, closing: p.closing };

  let said = await fay.ev((item) => window.__nswpTest.hold(item), BLASTER);
  if (!said.ok) said = await fay.ev((item) => window.__nswpTest.hold(item), BLASTER);
  const right = await heldIn(ben, "right");
  results["as Ben sees her, holding it"] = shown(right);
  check("Fay holds the blaster: Ben sees it in her Docent's right palm (within 1 cm), nothing said being the right", right?.heldSide === "right" && right.stance?.held?.side === "right" && right.stance.held.palmOff < 0.01, shown(right));
  await ben.page.screenshot({ path: join(shots, "1-right.png") });

  // Swap hands, by the Bag's press.
  const swapped = await fay.ev(() => window.__nswpTest.controls.run("item-swap-hands"));
  check("Fay's \"Swap hands\" is there, held at a desk, and pressed", swapped === true, swapped);
  check("her own page says the left", (await fay.ev(() => window.__nswpTest.heldSide?.())) === "left", await fay.ev(() => window.__nswpTest.heldSide?.()));
  const left = await heldIn(ben, "left");
  results["as Ben sees her, swapped"] = shown(left);
  check("Ben sees it move to her Docent's left palm (within 1 cm), her left hand in the trigger hold", left?.heldSide === "left" && left.stance?.held?.side === "left" && left.stance.held.palmOff < 0.01 && left.closing?.left?.pose === "trigger", shown(left));
  check("her right hand cupped under its second grip (within 3 cm), upright and facing her way (within 12°)", !!left && left.stance.held.support !== null && left.stance.held.support < 0.03 && left.closing?.right?.pose === "flat" && left.stance.held.tilt < 12 && left.stance.held.facing < 12, shown(left));
  await ben.page.screenshot({ path: join(shots, "2-left.png") });

  // Someone who comes in after: told it with what she holds.
  const cal = await visitor("Cal");
  await until(cal.page, () => seenBy(cal), 60000);
  await cal.ev(([x, z]) => (window.__nswpTest.teleport(x - 0.6, z - 1.4), window.__nswpTest.face(200, -22)), [fx, fz]);
  const calSees = await heldIn(cal, "left");
  results["as Cal sees her, coming in after"] = shown(calSees);
  check("Cal, coming in after, sees it in her left hand from the start", calSees?.heldSide === "left" && calSees.stance?.held?.side === "left" && calSees.stance.held.palmOff < 0.01, shown(calSees));
  await cal.page.screenshot({ path: join(shots, "3-cal-sees-left.png") });

  // And back.
  await fay.ev(() => window.__nswpTest.controls.run("item-swap-hands"));
  const back = await heldIn(ben, "right");
  const calBack = await heldIn(cal, "right");
  check("Fay swaps back: Ben and Cal see it in her right hand again", back?.heldSide === "right" && back.stance?.held?.side === "right" && back.stance.held.palmOff < 0.01 && calBack?.stance?.held?.side === "right", { ben: shown(back), cal: shown(calBack) });

  const all = [ben, fay, cal].flatMap((v) => v.errs);
  check("no page errors, no shader errors, nothing refused by the content rules", all.length === 0, all);
  for (const v of [ben, fay, cal]) await v.ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hand-word: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hand-word: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
