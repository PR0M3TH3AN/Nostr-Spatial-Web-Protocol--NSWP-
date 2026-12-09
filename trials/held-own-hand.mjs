// A held thing in the visitor's own hand, in their own made-up headset, with the hand files the kit serves or with
// others (`HANDS=<a folder with hand-left.glb and hand-right.glb>`): for a check of new hand files before they go into
// the kit (bitportal-art's, posed on the controller by the owner, 2026-12-04). Ada, in a made-up Quest 3 (iwer) in this
// checkout's Grove as built, enters VR with a real press, her right controller held before her, pointing ahead and a
// little down; she holds the dart blaster, then the brass lantern. What is read (presence.ts, `ownHeld`): where the
// thing's grip is in the controller's grip space (mm), how far its front is off her ray and its roll about the ray from
// the controller's up (the blaster), how far it leans from upright (the lantern), and that it is on the hand's palm node
// by its grip. Pictures from her headset's view of each, named by `HANDS_LABEL`.
//
// What should hold whatever the hand files: each on the palm node by its grip (within 5 mm), the blaster along her ray
// (within 1°), the lantern upright (within 2°). What the files change is where in grip space, and the roll: read, not
// checked, for the before and after.
//
// What is real: the Grove as built, its rules, the kit in it, the hand files, a real Chrome. Stand-ins: the headset, the
// relay (answered here). No name resolves but those served here.
//
//   npm run build && npm run trial -- trials/held-own-hand.mjs
//   HANDS=<folder> HANDS_LABEL=after npm run trial -- trials/held-own-hand.mjs
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const GROVE = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "hands", "kit", "hand-right.glb"))) throw new Error("Build the sites first: npm run build");
const HANDS = process.env.HANDS || null;
if (HANDS && !["hand-left.glb", "hand-right.glb"].every((f) => existsSync(join(HANDS, f)))) throw new Error(`No hand files in ${HANDS}`);
const LABEL = (process.env.HANDS_LABEL || (HANDS ? "other" : "kit")).replace(/[^a-z0-9-]/gi, "");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const shots = join(SHOTS, "held-own-hand");
mkdirSync(shots, { recursive: true });

const ITEMS_DIR = join(NSWP, "sites", "items");
const itemEvents = readdirSync(ITEMS_DIR).filter((f) => f.endsWith(".event.json")).map((f) => JSON.parse(readFileSync(join(ITEMS_DIR, f), "utf8")));
const itemCoord = (name) => {
  const e = itemEvents.find((x) => x.tags.some((t) => t[0] === "d" && t[1] === name));
  return `${e.kind}:${e.pubkey}:${name}`;
};
const relay = [...itemEvents];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));
const results = { hands: HANDS ?? "the kit's, as built", label: LABEL };
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(`if (location.origin === ${JSON.stringify(GROVE)}) window.__nswpTrial = { has: ${JSON.stringify(itemEvents.map((e) => itemCoord(e.tags.find((t) => t[0] === "d")[1])))} };`);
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
    // The items' model files, from the kit's own file host as their notes name it.
    if (url.origin === "https://grove.bitblocks.network" && /^\/items\/[0-9a-f]{64}\.glb$/.test(url.pathname)) {
      const model = join(ITEMS_DIR, "models", url.pathname.slice("/items/".length));
      return existsSync(model) ? fulfill(route, { status: 200, contentType: "model/gltf-binary", headers: { "access-control-allow-origin": "*" }, body: readFileSync(model) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== GROVE) return route.abort();
    // The hand files asked for, in place of the kit's, at the kit's own address for them.
    const hand = HANDS && /^\/hands\/kit\/(hand-(left|right)\.glb)$/.exec(url.pathname);
    const on = hand ? join(HANDS, hand[1]) : normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!hand && (!on.startsWith(DIST) || !existsSync(on))) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 30000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(300);
    }
  };
  await page.goto(`${GROVE}/`, { timeout: 120000 });
  await until(() => ev(() => window.__nswpTest?.crossing?.() === "none" && window.__nswpTest?.state?.ready === true), 90000);
  // Into the made-up headset with a real press of Enter VR.
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 15000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)));
  // Her head at 1.60 m; her right controller before her, a little right and down, pointing ahead and 15° down; her left
  // out of the way, low at her side.
  await ev(() => {
    const d = window.__xr;
    d.position.set(0, 1.6, 0);
    d.controllers.right.position.set(0.09, 1.38, -0.34);
    d.controllers.right.quaternion.set(-0.1305, 0, 0, 0.9914);
    d.controllers.left.position.set(-0.3, 0.9, 0.05);
    d.controllers.left.quaternion.set(0, 0, 0, 1);
  });
  await page.waitForTimeout(1500);
  const ownOf = async (coord) => (await until(async () => {
    const o = await ev(() => window.__nswpTest.ownHeld?.() ?? null);
    return o?.item === coord && o.hand ? o : null;
  }, 60000)) ?? (await ev(() => window.__nswpTest.ownHeld?.() ?? null));
  const hold = async (name) => {
    let said = await ev((item) => window.__nswpTest.hold(item), itemCoord(name));
    if (!said?.ok) said = await ev((item) => window.__nswpTest.hold(item), itemCoord(name));
    await page.waitForTimeout(600);
    const got = await ownOf(itemCoord(name));
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(shots, `${LABEL}-${name}.png`) });
    return got;
  };
  const blaster = await hold("dart-blaster");
  results["the dart blaster in her right hand"] = blaster;
  check("the blaster on the palm node by its grip (within 5 mm), along her ray (within 1°)", !!blaster && blaster.palm === "palm" && blaster.gripOff < 0.005 && blaster.offRay < 1, blaster);
  const lantern = await hold("brass-lantern");
  results["the brass lantern in her right hand"] = lantern;
  check("the lantern on the palm node by its grip (within 5 mm), upright (within 2°)", !!lantern && lantern.palm === "palm" && lantern.gripOff < 0.005 && lantern.tilt < 2, lantern);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(`pictures: ${join(shots, `${LABEL}-dart-blaster.png`)} and ${join(shots, `${LABEL}-brass-lantern.png`)}`);
if (fail.length) {
  console.error(`held-own-hand: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("held-own-hand: as expected");
