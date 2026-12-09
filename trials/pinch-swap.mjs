// A tracked hand's pinch takes what the other hand holds (docs/backlog/hands-everywhere-and-hand-swap.md, follow-up 5;
// the orchestrator, 2026-12-09: "A pinch on the held thing by the free hand takes it, the same 6 cm"). In a made-up
// Quest 3 with bare hands: the dart blaster in the right hand; the left hand's pinch half a metre off takes nothing, and
// is a press as any pinch is; the left hand's pinch on it takes it into the left hand, and that pinch is no press of
// what the left hand's ray points at; the tag over the left hand follows it; and the right hand's pinch takes it back.
// Pictures in SHOTS/pinch-swap/ (never committed).
//
// Set up as trials/hand-swap.mjs: this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with
// a real press of Enter VR, holding the dart blaster as it would be signed again (signed here by a key made for the
// run). Sealed: Chrome's own resolver finds no host, every request is answered here.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/pinch-swap.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("pinch-swap: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("second-press stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // A part of a frame that threw is said in the console, not as a page error (frame-guard.ts): counted as one here.
  // And anything thrown out of a frame, which the made-up headset says raw ("TypeError: ...").
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // Entered by a real click on the bar's VR key (the menu's "look" tab is Display now, with no Enter VR in it).
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
  /** Press and let go one of a controller's buttons, a frame or two each way. */
  const press = async (side, id) => {
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]);
    await page.waitForTimeout(350);
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]);
    await page.waitForTimeout(350);
  };
  const consoleOpen = () => ev(() => !!window.__nswpTest.console?.open);
  const play = () => ev(() => window.__nswpTest.play());

  const shots = join(SHOTS, "pinch-swap");
  mkdirSync(shots, { recursive: true });
  const shot = (name, on = page) => on.screenshot({ path: join(shots, `${name}.png`) });
  const tag = () => ev(() => window.__nswpTest.heldTag());
  const own = () => ev(() => window.__nswpTest.ownHeld());
  const side = () => ev(() => window.__nswpTest.heldSide());
  /** Put a controller somewhere, as iwer places it (by its target ray), pointing ahead. */
  const place = (s, at) => ev(([c, p]) => { const x = window.__xr.controllers[c]; x.position.set(p[0], p[1], p[2]); x.quaternion.set(0, 0, 0, 1); }, [s, at]);
  const squeeze = async (s) => {
    await ev((c) => window.__xr.controllers[c].updateButtonValue("squeeze", 1), s);
    await page.waitForTimeout(400);
    await ev((c) => window.__xr.controllers[c].updateButtonValue("squeeze", 0), s);
    await page.waitForTimeout(400);
  };

  /** Put a tracked hand somewhere, pointing ahead. */
  const placeHand = (s, at) => ev(([c, p]) => { const x = window.__xr.hands[c]; x.position.set(p[0], p[1], p[2]); x.quaternion.set(0, 0, 0, 1); }, [s, at]);
  /** A pinch by a tracked hand, held a moment and let go, as iwer makes it (its select, then its selectend). */
  const pinch = async (s) => {
    await ev((c) => window.__xr.hands[c].updatePinchValue(1), s);
    await page.waitForTimeout(450);
    await ev((c) => window.__xr.hands[c].updatePinchValue(0), s);
    await page.waitForTimeout(450);
  };
  const lastSelect = () => ev(() => window.__nswpTest.state.lastSelect ?? null);
  const forgetSelect = () => ev(() => void (window.__nswpTest.state.lastSelect = null));

  // ---- The blaster in the right hand, then the controllers put down and bare hands up.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await play())?.script === "running", 20000);
  await ev(() => void (window.__xr.primaryInputMode = "hand"));
  const RIGHT = [0.2, 1.2, -0.35];
  await placeHand("right", RIGHT);
  await placeHand("left", [-0.45, 1.0, -0.2]);
  const first = await until(async () => { const o = await own(); return o?.side === "right" ? o : null; }, 20000);
  check("bare hands: the blaster in the right hand", !!first, first ?? (await own()));
  await shot("1-right-hand");

  // ---- The left hand's pinch half a metre off takes nothing, and is a press as any pinch is.
  await forgetSelect();
  await pinch("left");
  const farPress = await lastSelect();
  check("the left pinch half a metre off takes nothing", (await side()) === "right" && (await own())?.side === "right", { side: await side(), own: await own() });
  check("and it is a press, as any pinch is", farPress !== null, farPress);

  // ---- The left hand on the blaster, its pinch: in the left hand now, and that pinch no press.
  await placeHand("left", [RIGHT[0] - 0.05, RIGHT[1], RIGHT[2] + 0.02]);
  await page.waitForTimeout(500);
  await forgetSelect();
  await pinch("left");
  const after = await until(async () => { const o = await own(); return o?.side === "left" ? o : null; }, 5000);
  check("the left pinch on it takes it into the left hand", (await side()) === "left" && !!after, { side: await side(), own: await own() });
  check("by the left's grip, in the left palm", !!after && after.gripOff < 0.005, after);
  check("and that pinch is no press of what the left hand points at", (await lastSelect()) === null, await lastSelect());
  const play1 = await play();
  check("still held: the same blaster, its logic running", play1?.script === "running" && after?.item === COORD, { script: play1?.script, item: after?.item });
  const tagLeft = await until(async () => { const t = await tag(); return t?.k === 1 && t.side === "left" ? t : null; }, 5000);
  check("the tag over the left hand says Y Reload", JSON.stringify(tagLeft?.lines?.[1]) === JSON.stringify(["Y", "Reload"]), tagLeft ?? (await tag()));
  await placeHand("left", [-0.18, 1.38, -0.4]);
  await placeHand("right", [0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("2-left-hand");

  // ---- The next pinch of the left hand is a press again: only the pinch that took it was not.
  await forgetSelect();
  await pinch("left");
  check("the left hand's next pinch, holding it, is a press again (it fires)", (await lastSelect()) !== null && /4 \/ 5|Reloading/.test((await play())?.words ?? ""), { select: await lastSelect(), words: (await play())?.words });

  // ---- And back: the right hand on it, its pinch.
  const L = [-0.18, 1.38, -0.4];
  await placeHand("right", [L[0] + 0.05, L[1], L[2] + 0.02]);
  await page.waitForTimeout(500);
  await pinch("right");
  const back = await until(async () => { const o = await own(); return o?.side === "right" ? o : null; }, 5000);
  check("the right hand's pinch takes it back the same way", !!back, back ?? (await own()));
  await placeHand("right", [0.16, 1.38, -0.4]);
  await placeHand("left", [-0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("3-back-in-right");
  check("no page errors in the headset", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`pinch-swap: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`pinch-swap: ${Object.keys(results).length} checks, all as expected`);
