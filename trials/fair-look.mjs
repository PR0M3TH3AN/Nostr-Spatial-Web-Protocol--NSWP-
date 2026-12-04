// The Fair's graybox, looked at (sites/fair, docs/plans/worlds-studio.md): this checkout's own build under its built
// rules, at a desk, on a phone-sized touch screen and in a made-up Quest 3 (iwer), with pictures of each.
//
//   - At a desk: the dart blaster in hand (signed here by a key made for the run), a real click on a target of the
//     shooting gallery starts a round and counts a hit; a real click on a can lobs a ball and knocks it down.
//   - On a phone-sized screen: the same places, looked at; a real tap on a can.
//   - In the made-up headset, entered with a real press of Enter VR: the same places, looked at.
//
// Sealed: the page is served to the browser at a made-up private address from sites/fair/dist, the item's files from
// sites/items/models, every other request refused and every socket answered here. Nothing is sent anywhere.
// Made up: the headset, the phone (a desktop Chrome told it is one), the blaster's maker.
//
//   node scripts/build-sites.mjs fair --before-pictures && npm run trial -- trials/fair-look.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://192.168.77.7";
const ITEMS = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "fair", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs fair --before-pictures");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("fair-look stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

const results = {};
const fail = [];
const asked = new Set();
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const shots = [];

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(way) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(way === "phone" ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1100, height: 700 } }) });
  if (way === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
    if (url.origin === ITEMS && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : route.fulfill({ status: 404, body: "" });
    }
    if (url.origin !== WORLD) {
      asked.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  /** Stand at a place and look a way (degrees: 0 north, 90 west, -90 east), then take a picture once frames have drawn. */
  const look = async (name, at, yaw, pitch = 0) => {
    if (at) await ev(([x, z, yaw, pitch]) => (window.__nswpTest.teleport(x, z), window.__nswpTest.face(yaw, pitch)), [...at, yaw, pitch]);
    const d = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 8, d), 30000);
    const path = join(SHOTS, `fair-${way}-${name}.png`);
    await page.screenshot({ path });
    shots.push(path);
  };
  /** Where a named thing is on the screen, for a real press on it. */
  const onScreen = (name) =>
    ev((name) => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const thing = top.getObjectByName(name);
      if (!cam || !thing) return null;
      cam.updateMatrixWorld(true);
      const p = thing.getWorldPosition(thing.position.clone()).project(cam);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
    }, name);
  const note = (key) => ev((key) => window.__nswpTest.state[key], key);
  return { ctx, page, errors, until, ev, look, onScreen, note };
}

try {
  // ---- A desk.
  {
    const { ctx, page, errors, until, ev, look, onScreen, note } = await open("desk");
    await look("1-arrival", null, 0);
    await look("2-bandstand", [0, 6], 0);
    check("desk: items are in play here (kit.play)", (await ev(() => !!window.__nswpTest.worldPlay())) === true);
    await look("3-gallery", [-5.2, -6], 90);
    let held = await ev((c) => window.__nswpTest.hold(c), COORD);
    if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
    await until(async () => (await ev(() => window.__nswpTest.play()))?.script === "running", 20000);
    check("desk: the blaster in hand", held.ok, held);
    // The first dart from the counter starts the round, and a dart on a target is a hit.
    // Only targets that are up and still are clicked: one on its way up or down has moved by the time a dart arrives.
    const upNow = () =>
      ev(() => {
        let top = window.__nswpTest.console.group;
        while (top.parent) top = top.parent;
        const up = [];
        for (let i = 0; i < 10; i++) {
          const t = top.getObjectByName(`fair-target-${i}`);
          if (t && Math.abs(t.position.y - (i < 5 ? 1.25 : 2.0)) < 0.001) up.push(t.name);
        }
        return up;
      });
    const clicked = [];
    for (let i = 0; i < 10 && !((await note("gallery"))?.hits >= 2); i++) {
      const name = (await upNow())[i % 3];
      const at = name ? await onScreen(name) : null;
      if (at) await page.mouse.click(at.x, at.y);
      clicked.push(name ?? null);
      await page.waitForTimeout(800);
    }
    const gallery = await note("gallery");
    check("desk: a round runs at the gallery and a dart on a target is a hit", !!gallery && gallery.running === true && gallery.hits >= 1, { gallery, clicked, play: await ev(() => window.__nswpTest.play()) });
    await look("4-gallery-round", null, 90);
    // The cans: a real click on the middle can of the bottom row.
    await ev(() => window.__nswpTest.hold(""));
    await look("5-cans", [6.0, -6], -90, -6);
    const can = await onScreen("fair-can-1");
    if (can) await page.mouse.click(can.x, can.y);
    const cans = await until(async () => ((await note("cans"))?.down >= 1 ? note("cans") : null), 8000);
    check("desk: a click on a can lobs a ball, and the cans that stood on it fall too", !!cans && cans.down === 4 && cans.thrown === 1, { can, cans: await note("cans") });
    await page.waitForTimeout(700);
    await look("6-cans-down", null, -90, -6);
    await look("7-prizes", [0, -12.6], 0);
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone-sized touch screen.
  {
    const { ctx, page, errors, until, look, onScreen, note } = await open("phone");
    await look("1-arrival", null, 0);
    await look("5-bandstand", [0, 6], 0);
    await look("2-gallery", [-5.2, -6], 90);
    await look("3-cans", [6.0, -6], -90, -6);
    const can = await onScreen("fair-can-1");
    if (can) await page.touchscreen.tap(can.x, can.y);
    const cans = await until(async () => ((await note("cans"))?.down >= 1 ? note("cans") : null), 8000);
    check("phone: a tap on a can lobs a ball", !!cans && cans.thrown === 1, { can, cans: await note("cans") });
    await page.waitForTimeout(700);
    await look("4-cans-down", null, -90, -6);
    check("phone: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev, look } = await open("headset");
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
    await page.waitForTimeout(800);
    await look("1-arrival", null, 0);
    await look("2-gallery", [-5.2, -6], 90);
    await look("3-cans", [6.0, -6], -90);
    await look("4-prizes", [0, -12.6], 0);
    await look("5-bandstand", [0, 6], 0);
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ results, askedElsewhere: [...asked], shots }, null, 2));
if (fail.length) {
  console.error(`FAILED: ${fail.join("; ")}`);
  process.exit(1);
}
