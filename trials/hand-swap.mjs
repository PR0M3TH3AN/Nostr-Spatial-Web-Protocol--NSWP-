// A held thing taken in the other hand (docs/backlog/hands-everywhere-and-hand-swap.md; the owner, 2026-12-09: "lets
// make sure that users can take an item like the dart gun and move it to the other hand by grabbing it with the other
// hand"). In a made-up Quest 3: the dart blaster in the right hand; the left hand's grip pressed far from it takes
// nothing; pressed on it, it is in the left hand by the left's grip, the right hand open with its controller drawn
// again, the tag over the left hand saying Y; the left trigger fires and Y reloads, the right's B opens no menu (it is the world's: the menu is on the arm since NSWP 1460); and
// the right hand takes it back. Then at a desk, the "Swap hands" press in the Bag tab draws it on the left of the view.
// Pictures in SHOTS/hand-swap/ (never committed).
//
// Set up as trials/second-press.mjs: this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered
// with a real press of Enter VR, holding the dart blaster as it would be signed again (signed here by a key made for
// the run). Sealed: Chrome's own resolver finds no host, every request is answered here.
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's model and new script. What is made up:
// the headset and its buttons (iwer, pressed by this script), and every relay (this script).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/hand-swap.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("hand-swap: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();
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

  const shots = join(SHOTS, "hand-swap");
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

  // ---- The blaster in the right hand.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await play())?.script === "running", 20000);
  const first = await until(async () => { const o = await own(); return o?.side === "right" && o.hand ? o : null; }, 20000);
  check("the blaster in the right hand, closed round it, its controller not drawn", !!first && first.controllerShown === false, first ?? (await own()));
  // For the picture, both hands up in view, apart.
  await place("right", [0.16, 1.38, -0.4]);
  await place("left", [-0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("1-right-hand");
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  await page.waitForTimeout(400);

  // ---- The left hand's grip pressed away from it takes nothing.
  await squeeze("left");
  check("the left grip pressed half a metre off takes nothing", (await side()) === "right" && (await own())?.side === "right", { side: await side(), own: await own() });

  // ---- The left hand on the blaster, its grip pressed: in the left hand now.
  await place("left", [0.16, 1.2, -0.38]);
  await page.waitForTimeout(400);
  await squeeze("left");
  const after = await until(async () => { const o = await own(); return o?.side === "left" ? o : null; }, 5000);
  check("the left grip pressed on it takes it into the left hand", (await side()) === "left" && !!after, { side: await side(), own: await own() });
  check("in the left palm by the left's grip (its point on the palm), the left hand closed round it", !!after && after.gripOff < 0.005 && !!after.hand && after.controllerShown === false, after);
  check("the right hand open again, its controller drawn: nothing dropped, nothing held twice", !!after && after.otherHand === null && after.otherControllerShown === true, after);
  const play1 = await play();
  check("still held: the same blaster, its logic running", play1?.script === "running" && after?.item === COORD, { script: play1?.script, item: after?.item });
  const tagLeft = await until(async () => { const t = await tag(); return t?.k === 1 && t.side === "left" ? t : null; }, 5000);
  check("the tag over the left hand says Trigger Fire and Y Reload", JSON.stringify(tagLeft?.lines) === JSON.stringify([["Trigger", "Fire"], ["Y", "Reload"]]), tagLeft ?? (await tag()));
  // The left hand, holding it now, moved over to the left, and the right up beside it, open: for the picture.
  await place("left", [-0.18, 1.38, -0.4]);
  await place("right", [0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("2-left-hand");

  // ---- The left trigger fires, the left Y reloads, the right B opens no menu: it is the world's (the menu is on the
  // arm since "One HUD on every device", NSWP 1460; as trials/hold-own.mjs checks).
  await press("left", "trigger");
  const fired = await until(async () => ((await play())?.words === "4 / 5" ? true : null), 5000);
  check("the left hand's trigger fires", !!fired, (await play())?.words);
  await press("left", "y-button");
  // Reloading, or on a busy machine already reloaded: from 4 of 5 (the shot above) back to 5 of 5.
  check("the left hand's Y reloads", /Reloading|^5 \/ 5$/.test((await play())?.words ?? "") && !(await consoleOpen()), { words: (await play())?.words, console: await consoleOpen() });
  await until(async () => (await play())?.words === "5 / 5", 5000);
  await press("right", "b-button");
  check("the free right hand's B opens no menu: it is the world's", !(await consoleOpen()), await consoleOpen());
  await press("right", "b-button");

  // ---- And back: the right hand on it, its grip pressed.
  await place("right", [-0.22, 1.38, -0.42]);
  await page.waitForTimeout(400);
  await squeeze("right");
  const back = await until(async () => { const o = await own(); return o?.side === "right" ? o : null; }, 5000);
  check("the right hand takes it back the same way", !!back && back.otherHand === null && back.otherControllerShown === true, back ?? (await own()));
  await place("right", [0.16, 1.38, -0.4]);
  await place("left", [-0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("3-back-in-right");
  check("no page errors in the headset", errors.length === 0, errors);

  // ---- At a desk: the Swap hands press in the Bag tab draws it on the left of the view.
  const desk = await ctx.newPage();
  const deskErrors = [];
  desk.on("pageerror", (e) => deskErrors.push(String(e).slice(0, 200)));
  const dev = (fn, arg) => desk.evaluate(fn, arg);
  const duntil = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await desk.waitForTimeout(100); } };
  await desk.goto(`${WORLD}/`, { timeout: 60000 });
  await duntil(() => dev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  let deskHeld = await dev((c) => window.__nswpTest.hold(c), COORD);
  if (!deskHeld.ok) deskHeld = await dev((c) => window.__nswpTest.hold(c), COORD);
  const onRight = await duntil(() => dev(() => window.__nswpTest.heldOnView()), 20000);
  check("at a desk, held on the right of the view", !!onRight && onRight.x + onRight.w / 2 > 550, onRight);
  await shot("4-desk-right", desk);
  await dev(() => window.__nswpTest.hud.setOpen(true, "bag"));
  const row = desk.locator("nswp-hud").getByRole("button", { name: /Swap hands/ }).first();
  await duntil(() => row.isVisible(), 10000);
  const rb = await row.boundingBox();
  if (rb) await desk.mouse.click(rb.x + rb.width / 2, rb.y + rb.height / 2);
  const swapped = await duntil(() => dev(() => window.__nswpTest.heldSide() === "left"), 5000);
  await dev(() => window.__nswpTest.hud.setOpen(false));
  // The room's first message, bottom left, goes after a few seconds: the picture waits for it.
  await desk.waitForTimeout(7000);
  const onLeft = await dev(() => window.__nswpTest.heldOnView());
  check("the Swap hands press, clicked, draws it on the left of the view", !!swapped && !!onLeft && onLeft.x + onLeft.w / 2 < 550, { swapped, onLeft });
  await shot("5-desk-left", desk);
  check("no page errors at the desk", deskErrors.length === 0, deskErrors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hand-swap: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hand-swap: ${Object.keys(results).length} checks, all as expected`);
