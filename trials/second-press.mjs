// B or Y in a headset while something is held (the owner, 2026-12-01: "B or Y"; docs/plans/intent-in-every-mode.md,
// section 2): in this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real press
// of Enter VR, holding the dart blaster as it would be signed again (five darts, a 1.4 s reload; signed here by a
// key made for the run). Does the holding hand's B reload, and nothing while the console is open; and do B and Y
// leave the console alone everywhere else, with nothing held, on the free hand and once the thing is put away (the menu is
// on the arm; the owner, 2026-12-09)?
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's model and new script. What is made up:
// the headset and its buttons (iwer, pressed by this script), and every relay (this script).
//
//   npm run trial -- trials/second-press.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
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

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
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
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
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

  const setConsole = (open) => ev((o) => window.__nswpTest.console.setOpen(o), open);

  // ---- Nothing held: B on the right and Y on the left are the world's own, and the Grove has nothing on them.
  await press("right", "b-button");
  const openByB = await consoleOpen();
  await press("left", "y-button");
  const openByY = await consoleOpen();
  check("nothing held: neither B nor Y opens the console", !openByB && !openByY, { openByB, openByY });

  // ---- The blaster in hand (its new script asked, then let run).
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await play())?.script === "running", 20000);
  await page.waitForTimeout(1000);
  check("the blaster in hand, its logic running", held.ok && (await play())?.script === "running", { held, play: (await play())?.script });
  // One fired, so a reload has something to do: "4 / 5".
  await ev(() => window.__nswpTest.itemUse());
  await until(async () => (await play())?.words === "4 / 5", 5000);
  const before = (await play())?.words;
  // The kit puts it in the main hand, the right: its B is the one to reload with.
  const holdingSide = "right";
  await press(holdingSide, "b-button");
  const afterB = await play();
  check("the holding hand's B reloads (\"Reloading\"), and opens no console", before === "4 / 5" && /Reloading/.test(afterB?.words ?? "") && !(await consoleOpen()), { before, after: afterB?.words, console: await consoleOpen() });
  await until(async () => (await play())?.words === "5 / 5", 5000);
  await press("left", "y-button");
  const openByFree = await consoleOpen();
  check("the free hand's Y opens no console while holding, and reloads nothing", !openByFree && (await play())?.words === "5 / 5", { openByFree, words: (await play())?.words });
  // With the console open, the holding hand's B reloads nothing, and the console stays.
  await ev(() => window.__nswpTest.itemUse());
  await until(async () => (await play())?.words === "4 / 5", 5000);
  const words = (await play())?.words;
  await setConsole(true);
  await until(consoleOpen, 5000);
  const up = await consoleOpen();
  await press(holdingSide, "b-button");
  const stayed = await consoleOpen();
  const still = (await play())?.words;
  check("the console open: the holding hand's B reloads nothing, and the console stays", up && stayed && words === "4 / 5" && still === "4 / 5", { up, stayed, before: words, after: still });
  await setConsole(false);
  await until(async () => !(await consoleOpen()), 5000);
  await press(holdingSide, "b-button");
  const again = (await play())?.words;
  check("the console put away: the holding hand's B reloads again", /Reloading/.test(again ?? "") && !(await consoleOpen()), { words: again, console: await consoleOpen() });

  // ---- Put away: the right's B is the world's own again.
  await ev(() => window.__nswpTest.hold(""));
  await page.waitForTimeout(800);
  await press("right", "b-button");
  const openAgain = await consoleOpen();
  check("put away: the right's B opens no console", !openAgain, openAgain);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`second-press: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`second-press: ${Object.keys(results).length} checks, all as expected`);
