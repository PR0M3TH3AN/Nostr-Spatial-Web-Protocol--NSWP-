// Which button does what, over the holding hand, in a made-up Quest 3 (packages/sdk/src/held-tag.ts; the owner,
// 2026-12-09: "The dart guns reload also seems missing from the buttons"). The dart blaster taken up in the right
// hand: a tag over the hand says "Trigger Fire" and "B Reload" for a few seconds, then goes; the thumb resting on B
// brings it back; B still reloads; and the menu's bar, opened, leads with Fire and Reload. Pictures of each in
// SHOTS/held-tag/ (never committed).
//
// Set up as trials/second-press.mjs: this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered
// with a real press of Enter VR, holding the dart blaster as it would be signed again (signed here by a key made for
// the run). Sealed: Chrome's own resolver finds no host, every request is answered here.
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's model and new script. What is made up:
// the headset and its buttons (iwer, pressed by this script), and every relay (this script).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/held-tag.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("held-tag: gave up after 6 minutes");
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

  const shots = join(SHOTS, "held-tag");
  mkdirSync(shots, { recursive: true });
  const shot = (name) => page.screenshot({ path: join(shots, `${name}.png`) });
  const tag = () => ev(() => window.__nswpTest.heldTag());
  const touchB = (on) => ev((t) => window.__xr.controllers.right.updateButtonTouch("b-button", t), on);

  // ---- The blaster taken up (its script asked, then let run): the tag says the right hand's trigger and B.
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await play())?.script === "running", 20000);
  check("the blaster in hand, its logic running", held.ok && (await play())?.script === "running", { held, play: (await play())?.script });
  const shown = await until(async () => { const t = await tag(); return t?.k === 1 ? t : null; }, 5000);
  check("taken up: the tag over the right hand says Trigger Fire and B Reload", JSON.stringify(shown?.lines) === JSON.stringify([["Trigger", "Fire"], ["B", "Reload"]]) && shown?.side === "right", shown ?? (await tag()));
  await shot("1-taken-up");

  // ---- A few seconds on, it has gone. The tag's 5 s are frame time, and a frame's step is at most 0.1 s: a
  // made-up headset on a busy machine drawing a few frames a second stretches them (one run at load 13 had it still
  // shown at 9 s), so it is waited for up to 30 s, and how long it took is said.
  const goneFrom = Date.now();
  const gone = await until(async () => { const t = await tag(); return t?.k === 0 ? t : null; }, 30000);
  results["the tag's going: after how long from its first check (a report, not a check)"] = { ms: Date.now() - goneFrom };
  check("a few seconds later it has gone", !!gone, await tag());
  await shot("2-gone");

  // ---- The thumb resting on B (touched, not pressed): back while it rests, and gone a moment after.
  await touchB(true);
  const back = await until(async () => { const t = await tag(); return t?.k === 1 ? t : null; }, 3000);
  check("the thumb resting on B brings it back", !!back && back.lines[1]?.[0] === "B", back ?? (await tag()));
  await shot("3-thumb-on-b");
  const words = (await play())?.words;
  check("resting the thumb reloads nothing", words === "5 / 5", words);
  await touchB(false);
  const away = await until(async () => { const t = await tag(); return t?.k === 0 ? t : null; }, 4000);
  check("the thumb off B, it goes a moment later", !!away, await tag());

  // ---- B still reloads.
  await ev(() => window.__nswpTest.itemUse());
  await until(async () => (await play())?.words === "4 / 5", 5000);
  await press("right", "b-button");
  check("B on the holding hand still reloads", /Reloading/.test((await play())?.words ?? ""), (await play())?.words);

  // ---- The menu opened by the free hand: its bar leads with Fire and Reload.
  await until(async () => (await play())?.words === "5 / 5", 5000);
  await press("left", "y-button");
  check("the free hand's Y opens the menu", await consoleOpen(), await consoleOpen());
  await page.waitForTimeout(800);
  await shot("4-menu-bar");
  const bar = await ev(() => { const v = window.__nswpTest.controls.view(); return v.hotbar.filter((h) => h.lead).map((h) => h.id); });
  check("Fire and Reload are the held keys that lead the headset's bar", JSON.stringify(bar) === JSON.stringify(["item-use", "item-second"]), bar);
  await press("left", "y-button");
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`held-tag: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`held-tag: ${Object.values(results).filter((v) => v === "ok" || v?.failed).length} checks, all as expected`);
