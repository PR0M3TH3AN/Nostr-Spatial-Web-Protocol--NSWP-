// A world's own held thing, held as a Bag item is (docs/backlog/worlds-own-held-things.md; nswp-agents D269: the
// playground's own blasters, held by `holdInHand`, got neither the hand swap nor the "B Reload" tag, and B still opened
// the menu). In a made-up Quest 3, the Grove holds a block of its own through `presence.holdOwn` (the trial's
// `holdOwn` hook), with Fire and Reload: it is in the right hand's palm, the tag says Trigger Fire and B Reload, the
// right B is its second press and the free left hand's Y opens no menu (the world's); the left grip on it takes it into the left
// hand, the world told, the tag saying Y; blurred, it comes out of the palm and is back in it when restored; and let go,
// no face button opens the menu (the menu is on the arm since NSWP 1460). Then at a desk, the Bag tab
// offers "Swap hands" while it is held. Pictures in SHOTS/hold-own/ (never committed).
//
// Sealed: Chrome's own resolver finds no host, every request is answered here, and no relay is answered at all (no
// Bag item is held). Real: the Grove as built, its rules, the kit. Made up: the headset and its buttons (iwer).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/hold-own.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("hold-own: gave up after 5 minutes");
  process.exit(2);
}, 5 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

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

  const shots = join(SHOTS, "hold-own");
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

  const ownThing = () => ev(() => window.__nswpTest.ownThing());
  const holdOwn = (on) => ev((o) => window.__nswpTest.holdOwn(o), on);

  // ---- The world's own block in the right hand.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  await holdOwn(true);
  const first = await until(async () => { const o = await ownThing(); return o?.inPalm && o.side === "right" ? o : null; }, 10000);
  check("the world's own block is in the right hand's palm", !!first, await ownThing());
  check("the room is told the right hand holds it", (await side()) === "right", await side());
  const tagRight = await until(async () => { const t = await tag(); return t?.k === 1 && t.side === "right" ? t : null; }, 5000);
  check("the tag over the right hand says Trigger Fire and B Reload", JSON.stringify(tagRight?.lines) === JSON.stringify([["Trigger", "Fire"], ["B", "Reload"]]), tagRight ?? (await tag()));
  await place("right", [0.16, 1.38, -0.4]);
  await place("left", [-0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("1-right-hand");
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  await page.waitForTimeout(400);

  // ---- B on the holding hand is its second press; the free hand's is the world's, and opens no menu (the menu is on
  // the arm since "One HUD on every device", NSWP 1460).
  await press("right", "b-button");
  check("the right B is its second press, and opens no menu", (await ownThing())?.seconds === 1 && !(await consoleOpen()), { own: await ownThing(), console: await consoleOpen() });
  await press("left", "y-button");
  check("the free left hand's Y opens no menu: it is the world's", !(await consoleOpen()), await consoleOpen());

  // ---- The left grip pressed away from it takes nothing; on it, takes it.
  await squeeze("left");
  check("the left grip pressed half a metre off takes nothing", (await ownThing())?.side === "right", await ownThing());
  await place("left", [0.16, 1.2, -0.38]);
  await page.waitForTimeout(400);
  await squeeze("left");
  const after = await until(async () => { const o = await ownThing(); return o?.side === "left" && o.inPalm ? o : null; }, 5000);
  check("the left grip pressed on it takes it into the left hand's palm, and the world is told", !!after && JSON.stringify(after.sides) === JSON.stringify(["left"]), after ?? { own: await ownThing(), hands: await ev(() => window.__nswpTest.xrHands?.()) });
  check("the room is told the left hand holds it", (await side()) === "left", await side());
  const tagLeft = await until(async () => { const t = await tag(); return t?.k === 1 && t.side === "left" ? t : null; }, 5000);
  check("the tag over the left hand says Trigger Fire and Y Reload", JSON.stringify(tagLeft?.lines) === JSON.stringify([["Trigger", "Fire"], ["Y", "Reload"]]), tagLeft ?? (await tag()));
  await place("left", [-0.18, 1.38, -0.4]);
  await place("right", [0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("2-left-hand");
  await press("left", "y-button");
  check("the left Y is its second press now", (await ownThing())?.seconds === 2 && !(await consoleOpen()), { own: await ownThing(), console: await consoleOpen() });
  await press("right", "b-button");
  check("the free right hand's B opens no menu: it is the world's", !(await consoleOpen()), await consoleOpen());

  // ---- Blurred (a Quest's own menu over the session, which takes the controllers), restored, let go
  // (nswp-agents, 2026-12-10: the kit forgot the drawn hand's palm before taking the thing out of it, so it stayed in
  // the palm while blurred, drawn 20 m off; docs/backlog/hand-stuck-pointing.md).
  const blur = (on) => ev((b) => { window.__xr.updateVisibilityState(b ? "visible-blurred" : "visible"); for (const c of ["left", "right"]) window.__xr.controllers[c].connected = !b; }, on);
  await blur(true);
  const blurred = await until(async () => { const o = await ownThing(); return o && !o.inPalm ? o : null; }, 5000);
  check("blurred, the world's own thing comes out of the hand's palm, back where the world keeps it", !!blurred, await ownThing());
  await blur(false);
  await place("left", [-0.35, 1.0, -0.2]);
  await place("right", [0.2, 1.2, -0.35]);
  const restored = await until(async () => { const o = await ownThing(); return o?.inPalm ? o : null; }, 8000);
  check("restored, it is in the holding hand's palm again", !!restored && restored.side === "left", restored ?? (await ownThing()));

  // ---- Let go: the tag goes, and no face button opens the menu (out of the palm when let go: test/hold-own-palm.test.ts).
  await holdOwn(false);
  const gone = await until(async () => { const t = await tag(); return t && t.lines.length === 0 ? t : null; }, 5000);
  check("let go, the tag says nothing", !!gone, await tag());
  await press("left", "y-button");
  check("let go, the left Y still opens no menu", !(await consoleOpen()), await consoleOpen());
  check("no page errors in the headset", errors.length === 0, errors);

  // ---- At a desk: the Bag tab offers Swap hands while the world's own thing is held.
  const desk = await ctx.newPage();
  const deskErrors = [];
  desk.on("pageerror", (e) => deskErrors.push(String(e).slice(0, 200)));
  const dev = (fn, arg) => desk.evaluate(fn, arg);
  const duntil = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await desk.waitForTimeout(100); } };
  await desk.goto(`${WORLD}/`, { timeout: 60000 });
  await duntil(() => dev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  await dev(() => window.__nswpTest.holdOwn(true));
  await dev(() => window.__nswpTest.hud.setOpen(true, "bag"));
  const row = desk.locator("nswp-hud").getByRole("button", { name: /Swap hands/ }).first();
  check("at a desk, the Bag tab offers Swap hands while it is held", !!(await duntil(() => row.isVisible(), 10000)), null);
  const rb = await row.boundingBox().catch(() => null);
  if (rb) await desk.mouse.click(rb.x + rb.width / 2, rb.y + rb.height / 2);
  const swapped = await duntil(async () => { const o = await dev(() => window.__nswpTest.ownThing()); return o?.side === "left" && o.sides.join() === "left" ? o : null; }, 5000);
  check("the Swap hands press, clicked, puts it in the left and tells the world", !!swapped, await dev(() => window.__nswpTest.ownThing()));
  await shot("3-desk-bag", desk);
  check("no page errors at the desk", deskErrors.length === 0, deskErrors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`hold-own: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`hold-own: ${Object.keys(results).length} checks, all as expected`);
