// A held thing stays held through every press of the menu (docs/backlog/hand-stuck-pointing.md; the owner in his
// Quest 3S, 2026-12-09: a button pressed while holding the dart blaster, and the hand "went into pointing mode and
// wouldn't exit out of pointing mode to go back to holding the dart gun"). In a made-up Quest 3, the dart blaster in
// the right hand; the menu open; every tab, a row and every key on the bar pressed with a controller's trigger, as a
// visitor does, through the world's own select: first with the free left hand, then with the right hand that holds
// it. After every press the right hand is closed round the blaster, by the blaster's grip, its controller not drawn.
// Then what a Quest does when its own prompt comes up over the session (the microphone's, the first time it is
// asked): blurred, the controllers taken; given back, and given back the other way round (the left first). After
// each, the blaster is in the right hand again, the hand closed round it. And the hand forced open while the blaster
// is still in its palm, which is what the owner saw: it closes round it again. Pictures in SHOTS/press-pose/ (never
// committed).
//
// Set up as trials/hand-swap.mjs: this checkout's Grove under its built rules, entered with a real press of Enter VR,
// holding the dart blaster as it would be signed again (signed here by a key made for the run). Sealed (`SEALED`):
// Chrome's own resolver finds no host, every request is answered here, and every relay is this script.
//
// What is real: the Grove as built, its rules, the kit, the blaster's model and script, the kit's held hands. What is
// made up: the headset and its buttons (iwer, pressed by this script), the relays, and the Quest's own prompt (a blur).
// The made-up headset's presses don't stand for a user's gesture here, and none is needed: no press of this trial
// opens a window or leaves VR (keys that would are left out, and said).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/press-pose.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

// Its own time limit: a trial that hangs never holds the machine's lock for long.
setTimeout(() => {
  console.error("press-pose: gave up after 6 minutes");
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
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("press-pose stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;
/** Keys on the bar this trial doesn't press: each leaves VR, opens a window or goes somewhere else. */
const LEAVES = /^(Enter )?VR\b|Exit|Sign|Home|Leave|Full screen|Share|Cyberspace|Portal/i;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** The press made last, for a report of where the page went. */
const last = { press: "none yet" };
/** Each address the page's main frame went to: one, the world's, unless a press took it somewhere. */
const went = [];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"] });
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
    // The kit's TURN service is answered here as it answers a page not of bitblocks.network: no TURN.
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("framenavigated", (f) => f === page.mainFrame() && went.push(f.url()));
  page.on("request", (r) => r.isNavigationRequest() && r.frame() === page.mainFrame() && went.push(`asked: ${r.url()} after ${last.press}`));
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // A part of a frame that threw is said in the console, not as a page error (frame-guard.ts): counted as one here.
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));

  const shots = join(SHOTS, "press-pose");
  mkdirSync(shots, { recursive: true });
  const shot = (name) => page.screenshot({ path: join(shots, `${name}.png`) });
  const own = () => ev(() => window.__nswpTest.ownHeld());
  const play = () => ev(() => window.__nswpTest.play());
  const place = (s, at) => ev(([c, p]) => { const x = window.__xr.controllers[c]; x.position.set(p[0], p[1], p[2]); x.quaternion.set(0, 0, 0, 1); }, [s, at]);
  /** Point a controller at a place in the room, from just below and beside the eyes (trials/menu-in-headset.mjs). */
  const aimAt = (side, target) => ev(([side, target]) => {
    const c = window.__nswpTest.console;
    let top = c.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone());
    const from = eyes.clone().set(eyes.x + (side === "right" ? 0.15 : -0.15), eyes.y - 0.25, eyes.z);
    const to = eyes.clone().set(...target);
    const a = rig.worldToLocal(from.clone());
    const b = rig.worldToLocal(to.clone());
    const d = b.clone().sub(a).normalize();
    const v = { x: d.y, y: -d.x, z: 0 };
    const w = 1 - d.z;
    const n = Math.hypot(v.x, v.y, v.z, w) || 1;
    const ctl = window.__xr.controllers[side];
    ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
    ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
  }, [side, target]);
  const trigger = async (side) => {
    await ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(150);
    await ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 0), side);
    await page.waitForTimeout(350);
  };
  const where = (label) => ev((l) => window.__nswpTest.console.sheet?.whereIs(l) ?? null, label);
  const said = () => ev(() => window.__nswpTest.console.describe());
  const pointed = () => ev(() => [0, 1].map((s) => window.__nswpTest?.pointedAt?.(s) ?? null));
  /** Where a tab is, pressing the strip's arrows with `side` (right, then left) until it is in sight. */
  const tabAt = async (side, label) => {
    for (const way of ["right", "left"])
      for (let i = 0; i < 8; i++) {
        const at = await where(label);
        if (at) return at;
        const arrow = await where(`tabs-${way}`);
        if (!arrow) break;
        await aimAt(side, arrow);
        await page.waitForTimeout(250);
        last.press = `${side}: the strip's ${way} arrow, for ${label}`;
        await trigger(side);
      }
    return null;
  };
  /** The right hand as the blaster needs it: holding it, closed round it by its grip, its controller not drawn. */
  const holding = (o) => !!o && o.side === "right" && !!o.hand && o.controllerShown === false;
  const heldAfter = (o) => (o ? { side: o.side, hand: o.hand, controllerShown: o.controllerShown, palm: o.palm } : null);

  // ---- The blaster in the right hand.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await play())?.script === "running", 20000);
  const first = await until(async () => { const o = await own(); return holding(o) ? o : null; }, 20000);
  check("the blaster in the right hand, closed round it, its controller not drawn", !!first, heldAfter(await own()));
  const pose0 = first?.hand?.pose ?? null;

  // ---- The menu open, and every part of it pressed with each hand in turn.
  await ev(() => window.__nswpTest.console.setOpen(true));
  await until(async () => (await said()).open, 8000);
  await page.waitForTimeout(700);
  const tabs = await ev(() => window.__nswpTest.controls.view().sections.map((s) => s.label));
  const keys = await ev(() => window.__nswpTest.controls.view().hotbar.map((k) => k.short || k.label));
  const pressed = { left: [], right: [] };
  const stuck = { left: [], right: [] };
  const missed = { left: [], right: [] };
  /** Aim `side` at `at`, pull its trigger, and see that the right hand still holds the blaster as it did. */
  const pressOn = async (side, name, at) => {
    if (!at) return void missed[side].push(name);
    await aimAt(side, at);
    await page.waitForTimeout(250);
    const p = await pointed();
    if (!p.some((x) => x?.startsWith("console:"))) return void missed[side].push(name);
    last.press = `${side}: ${name}`;
    await trigger(side);
    // A frame or two for the hand to be posed again after the press.
    await page.waitForTimeout(200);
    const o = await own();
    pressed[side].push(name);
    if (!holding(o) || o.hand.pose !== pose0) stuck[side].push({ after: name, ...heldAfter(o) });
  };
  for (const side of ["left", "right"]) {
    // The other hand held low, out of the way of the rays.
    if (side === "left") await place("right", [0.25, 0.8, -0.2]);
    else await place("left", [-0.35, 0.8, -0.2]);
    for (const t of tabs) await pressOn(side, `tab ${t}`, await tabAt(side, t));
    // A row: the Sound tab's Effects, pressed twice so it is as it was.
    const soundAt = await tabAt(side, "Sound");
    if (soundAt) {
      await pressOn(side, "tab Sound", soundAt);
      for (let i = 0; i < 2; i++) {
        const row = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "sound")?.items.find((r) => r.label.startsWith("Effects"))?.label ?? null);
        await pressOn(side, `row ${row ?? "Effects"}`, row ? await where(row) : null);
      }
    }
    for (const k of keys) if (!LEAVES.test(k)) await pressOn(side, `key ${k}`, await where(`bar:${k}`));
    if (side === "left") await shot("1-after-left-presses");
  }
  const skipped = keys.filter((k) => LEAVES.test(k));
  for (const side of ["left", "right"]) {
    check(`every tab, a row and the bar's keys pressed with the ${side} hand (${pressed[side].length} presses)`, pressed[side].length >= tabs.length + 3 && missed[side].length === 0, { pressed: pressed[side], missed: missed[side], keys, skipped });
    check(`after every press with the ${side} hand, the right hand still closed round the blaster (${pose0}), its controller not drawn`, stuck[side].length === 0, stuck[side]);
  }
  await ev(() => window.__nswpTest.console.setOpen(false));
  await page.waitForTimeout(500);

  // ---- The hand opened by anything at all while the blaster is still in its palm (what the owner saw: the hand left
  // pointing): the kit closes it round the blaster again, by the same grip, within a few frames.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  await page.waitForTimeout(300);
  const opened = await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let n = 0;
    top.traverse((o) => { const m = o.userData?.nswpHeldModel; if (m?.closed) { m.hold(null); n++; } });
    return n;
  });
  const reclosed = await until(async () => { const o = await own(); return holding(o) && o.hand.pose === pose0 ? o : null; }, 3000);
  check("the right hand, forced open while it holds the blaster, closes round it again", opened === 1 && !!reclosed, { opened, own: heldAfter(await own()) });

  // ---- A Quest's own prompt over the session (the microphone's, the first time): blurred, the controllers taken.
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  const blur = (on) => ev((b) => { window.__xr.updateVisibilityState(b ? "visible-blurred" : "visible"); for (const c of ["left", "right"]) window.__xr.controllers[c].connected = !b; }, on);
  await blur(true);
  await page.waitForTimeout(800);
  await blur(false);
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  const back = await until(async () => { const o = await own(); return holding(o) && o.hand.pose === pose0 ? o : null; }, 8000);
  check("blurred and given back, the blaster is in the right hand again, closed round it", !!back, heldAfter(await own()));

  // ---- Given back the other way round: the left controller first, then the right, so their order in the session
  // isn't what it was.
  await ev(() => { window.__xr.updateVisibilityState("visible-blurred"); for (const c of ["left", "right"]) window.__xr.controllers[c].connected = false; });
  await page.waitForTimeout(800);
  await ev(() => { window.__xr.updateVisibilityState("visible"); window.__xr.controllers.left.connected = true; });
  await page.waitForTimeout(400);
  await ev(() => { window.__xr.controllers.right.connected = true; });
  await place("right", [0.2, 1.2, -0.35]);
  await place("left", [-0.35, 1.0, -0.2]);
  const order = await ev(() => [...(window.__nswpTest.xrSession?.()?.inputSources ?? [])].map((s) => s.handedness));
  const swapped = await until(async () => { const o = await own(); return holding(o) && o.hand.pose === pose0 ? o : null; }, 8000);
  check("given back the left first, the blaster is in the right hand again, closed round it", !!swapped, { order, own: heldAfter(await own()) });
  await place("right", [0.16, 1.38, -0.4]);
  await place("left", [-0.2, 1.38, -0.4]);
  await page.waitForTimeout(800);
  await shot("2-after-blur");
  check("no page errors", errors.length === 0, errors);
  check("the page stayed where it was: one load", went.filter((u) => !u.startsWith("asked: ")).length === 1, went);
} catch (e) {
  check("the trial ran to its end", false, String(e).split("\n")[0].slice(0, 300));
  console.error(JSON.stringify({ went }));
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`press-pose: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`press-pose: ${Object.keys(results).length} checks, all as expected`);
