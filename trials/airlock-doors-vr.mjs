// The Airlock's doors open for a visitor who came in a headset (the owner's Quest 3S in BitBrowser 18w, 2026-12-15:
// "all doors not opening at the Airlock. They are all stuck closed"). A world holds its arrival chamber's doors while
// the way back into VR is offered (`crossing.arrive({ hold })`); since the kit asked for the session at once
// (`arriveImmersive`, 0.159.x), a visitor could be back in VR with no offer ever shown, and the doors held for it.
//
// Each case is an Airlock arrival (`#nswp=`) at a world as built, under its own rules, in a made-up Quest 3:
//   A. left a headset to come here, the session asked for at once and given (BitBrowser): in VR, and the doors open;
//   B. left a headset, the first ask refused (no grant, no press): "Launch" offered, the doors held while it is up;
//      a real press on it: in VR, and the doors open;
//   C. left a headset, refused, and "Look around on this screen" pressed: the doors open, on the screen;
//   D. came at a desk: the doors open, and nothing is asked.
// With FORGE_EDITOR=1, on Forge's own build:
//   E. the landscape's worker fails once, and for good: then "Retry Forge" is on the arm that is turned up;
//   F. the landscape never comes: "Go home" on the arm leads back, under "Still getting ready…" and under "Unable to open this place";
//   G. the same at a desk: the sign names "Home", as the button on the bar is called, and that leads back.
// The doors have 30 s, for a busy machine. How long they took is printed.
//
// Sealed: no host resolves, every request answered from the world's build, every relay answered with nothing. Made up:
// the headset (iwer), and the browser's refusal in B and C. Presses are the mouse's own.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/airlock-doors-vr.mjs
//   ... trials/airlock-doors-vr.mjs A F     (only these, and it fails if one didn't run; SHOTS=<folder> keeps pictures of F and G)
//   WORLD_DIST=<a world's dist> WORLD_ORIGIN=https://<its address> npm run trial -- trials/airlock-doors-vr.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, siteRules, fulfill, releaseRead } from "./lib.mjs";

setTimeout(() => {
  console.error("airlock-doors-vr: gave up after 10 minutes");
  process.exit(2);
}, 10 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = process.env.WORLD_ORIGIN ?? "https://grove.test";
const DIST = process.env.WORLD_DIST ?? join(NSWP, "sites", "grove", "dist");
/** From the world ready (or the press) to its doors open and the room sunk: the shut room's dwell is 0.7 s. */
const OPEN_MS = 30_000;
const only = process.argv.slice(2), runs = (name) => !only.length || only.includes(name);
/** The cases that were asked for, and those that went through to their end. One that is missing is a failure. */
const asked = only.length ? only : ["A", "B", "C", "D", ...(process.env.FORGE_EDITOR === "1" ? ["E", "F", "G"] : [])], ran = new Set();
const AIRLOCK = "https://airlock.test";
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error(`no build at ${DIST}`);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

/** The headset, each ask kept; `refuseFirst` refuses the first, as a browser does with no grant and no press. */
const init = (refuseFirst) => `${IWER};
window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false });
window.__xr.installRuntime({ forceInstall: true });
window.__asks = [];
const ask = navigator.xr.requestSession.bind(navigator.xr);
let refuse = ${refuseFirst ? "true" : "false"};
navigator.xr.requestSession = (...a) => {
  const entry = { at: Math.round(performance.now()) };
  window.__asks.push(entry);
  if (refuse) {
    refuse = false;
    entry.refused = true;
    return Promise.reject(new DOMException("No press, no grant", "SecurityError"));
  }
  const p = ask(...a);
  p.then(() => (entry.given = true), () => (entry.refused = true));
  return p;
};`;
const arrivalHash = (immersive, airlock) => `#nswp=${Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", ...(airlock ? { airlock } : {}), ...(immersive ? { immersive: true } : {}) })).toString("base64url")}`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const elsewhere = new Set();

async function visit({ immersive, refuseFirst = false, terrain }) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  await ctx.addInitScript(init(refuseFirst));
  if (terrain?.never) await ctx.addInitScript(() => {
    const draw = CanvasRenderingContext2D.prototype.fillText;
    window.__drawn = [];
    CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { window.__drawn.push(text); return draw.call(this, text, ...at); };
  });
  else if (terrain) await ctx.addInitScript(() => {
    window.nswp = { can: n => n === "navigate" || n === "airlock", navigate() {}, home() {} };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (terrain?.never && url.origin === AIRLOCK) return route.fulfill({ status: 200, contentType: "text/html", body: "<title>Airlock</title>" });
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    if (terrain && url.pathname === "/forge-worker.js") {
      terrain.requests.push(url);
      if (terrain.never) return; // neither answered nor refused
      if (terrain.blocked && (terrain.persistent || !url.searchParams.has("retry"))) return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /^(TypeError|ReferenceError|RangeError|Error):|\[nswp\]/.test(m.text()) && errors.push(m.text().slice(0, 300)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(50);
    }
  };
  await page.goto(`${WORLD}/${arrivalHash(immersive, terrain?.never && AIRLOCK + "/")}`, { timeout: 90_000 });
  const ready = await until(() => ev(() => window.__nswpTest?.state?.ready === true), 120_000);
  const crossing = () => ev(() => window.__nswpTest.crossing());
  const xr = () => ev(() => window.__nswpTest.state.xr);
  /** The doors open and the room sunk ("none"), within `ms`; the states seen on the way. */
  const opens = async (ms = OPEN_MS) => {
    const seen = [];
    const t0 = Date.now();
    const done = await until(async () => {
      const s = await crossing();
      if (!terrain?.persistent && process.env.FORGE_EDITOR === "1" && s === "opening" && !seen.includes(s)) {
        const atDoor = await ev(() => {
          let scene = window.__nswpTest.console.group;
          while (scene.parent) scene = scene.parent;
          const table = scene.getObjectByName("forge-terrain");
          window.__tableAtDoor = table?.matrixWorld.toArray();
          return { visible: table?.visible, scale: table?.scale.x, overview: window.__nswpTest.state.forge?.overview };
        });
        const vr = (await xr()) === "presenting";
        check("Forge miniature visible during opening " + (vr ? "XR" : "desk") + (refuseFirst ? " after offer" : ""),
          atDoor.visible && atDoor.overview && (vr ? atDoor.scale === .017 : atDoor.scale < .1), atDoor);
        if (process.env.FORGE_PREVIEW && vr) {
          await page.waitForTimeout(680);
          await page.screenshot({ path: "/tmp/forge-vr-opening.png" });
        }
      }
      if (seen.at(-1) !== s) seen.push(s);
      return s === "none";
    }, ms);
    const after = Date.now() - t0;
    console.log(`     the doors took ${(after / 1000).toFixed(1)} s`);
    return { opened: !!done, after, seen };
  };
  /** The left wrist turned up, as if to read a watch: the menu is there. */
  const wristUp = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  /** A row of that menu, pressed by the right hand's ray and trigger. */
  const pressRow = async (words) => {
    const spot = () => ev((w) => { const s = window.__nswpTest.console.sheet?.whereIs(w); return s ? [...s] : null; }, words);
    let was = null, still = 0;
    for (let i = 0; i < 60 && still < 3; i++) {
      const at = await spot();
      if (at) await ev((target) => {
        let top = window.__nswpTest.console.group; while (top.parent) top = top.parent;
        let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
        const rig = cam.parent; rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z);
        const a = rig.worldToLocal(from), d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
        r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      }, at);
      await page.waitForTimeout(150);
      still = at && was && Math.hypot(...at.map((v, k) => v - was[k])) < .002 ? still + 1 : 0;
      was = at;
    }
    if (still < 3) return false;
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(130);
    await releaseRead(page, "right");
    return true;
  };
  const asks = () => ev(() => window.__asks);
  /** A button of the offer, by its words, pressed by the mouse at its middle. */
  const press = async (words) => {
    const b = page.getByRole("button", { name: words }).first();
    const box = await b.boundingBox({ timeout: 10_000 }).catch(() => null);
    if (!box) return false;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    return true;
  };
  return { ctx, page, errors, ev, until, ready, crossing, xr, opens, asks, press, wristUp, pressRow };
}

try {
  // A. In a headset, asked at once and given.
  if (runs("A")) {
    const v = await visit({ immersive: true });
    check("A: the world is ready", !!v.ready, null);
    const inVr = await v.until(async () => (await v.xr()) === "presenting", 15_000);
    check("A: left a headset, asked at once: in VR", !!inVr && (await v.asks()).length === 1, { xr: await v.xr(), asks: await v.asks() });
    const o = await v.opens();
    check(`A: and the Airlock's doors open, the room sunk, within ${OPEN_MS / 1000} s (the owner's fault: held for an offer never shown)`, o.opened, o);
    check("A: no page errors", v.errors.length === 0, v.errors);
    if (process.env.FORGE_EDITOR === "1") await (await import("./forge-arrival.mjs")).checkForge(v, check);
    await v.ctx.close();
    ran.add("A");
  }
  // B. In a headset, the at-once ask refused: offered, held while offered, then a real press.
  if (runs("B")) {
    const v = await visit({ immersive: true, refuseFirst: true });
    check("B: the world is ready", !!v.ready, null);
    const offered = await v.until(() => v.page.getByRole("button", { name: "Launch" }).first().isVisible(), 15_000);
    check("B: left a headset, the ask refused: Launch is offered", !!offered, await v.asks());
    await v.page.waitForTimeout(2500);
    const held = await v.crossing();
    check("B: while it is offered, the doors are held, so they are seen to open", held !== "none", held);
    const pressed = await v.press("Launch");
    const inVr = await v.until(async () => (await v.xr()) === "presenting", 10_000);
    check("B: a real press on Launch: in VR", pressed && !!inVr, { pressed, xr: await v.xr(), asks: await v.asks() });
    const o = await v.opens();
    check(`B: and the doors open within ${OPEN_MS / 1000} s`, o.opened, o);
    if (process.env.FORGE_EDITOR === "1") await (await import("./forge-arrival.mjs")).checkForge(v, check, true);
    check("B: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
    ran.add("B");
  }
  // C. In a headset, refused, and they choose the screen.
  if (runs("C")) {
    const v = await visit({ immersive: true, refuseFirst: true });
    await v.until(() => v.page.getByRole("button", { name: "Look around on this screen" }).first().isVisible(), 15_000);
    const pressed = await v.press("Look around on this screen");
    const o = await v.opens();
    check(`C: "Look around on this screen" pressed: the doors open within ${OPEN_MS / 1000} s, on the screen`, pressed && o.opened && (await v.xr()) !== "presenting", { pressed, ...o, xr: await v.xr() });
    check("C: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
    ran.add("C");
  }
  // D. At a desk.
  if (runs("D")) {
    const v = await visit({ immersive: false });
    const o = await v.opens();
    check(`D: came at a desk: the doors open within ${OPEN_MS / 1000} s, and nothing is asked`, !!v.ready && o.opened && (await v.asks()).length === 0, { ...o, asks: await v.asks() });
    check("D: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
    ran.add("D");
  }
  // E. The shared room may finish before the editor. A failed worker must not leave
  // a floating welcome sign as the only indication of where the visitor arrived.
  if (process.env.FORGE_EDITOR === "1") for (const persistent of runs("E") ? [false, true] : []) {
    const terrain = { blocked: true, persistent, requests: [] };
    const v = await visit({ immersive: true, terrain });
    const opened = await v.opens();
    const ready = () => v.ev(() => {
      const t = window.__nswpTest;
      return t.state["forge-ready"] && t.state.forge?.overview && t.state.xr === "presenting" &&
        t.console.describe().section === "forge" && t.console.describe().open &&
        t.controls.view().sections.some(s => s.id === "forge" && s.items.length > 5);
    });
    const urls = terrain.requests;
    check("one versioned recovery worker, persistent=" + persistent, opened.opened &&
      urls.some(u => !u.searchParams.has("retry")) &&
      urls.every(u => /^[a-f0-9]{16}$/.test(u.searchParams.get("v"))) &&
      urls.filter(u => u.searchParams.has("retry")).length === 1, urls.map(u => u.search));
    if (persistent) {
      // What comes up while no wrist is up waits there, and a line says so.
      await v.until(() => v.ev(() => window.__nswpTest.state["forge-error"]), 5000);
      await v.wristUp();
      const retry = await v.until(() => v.ev(() => {
        const t = window.__nswpTest;
        return t.state["forge-error"] && t.state["forge-failure-stage"] === "terrain worker" &&
          // No wrist is up yet: the menu waits there, and a line says so (console.ts).
          (t.console.describe().open ? t.console.describe().section === "travel" : !!t.controls.rowsNow?.waits) &&
          t.controls.view().sections.some(s => s.items.some(i => i.id === "forge-retry"));
      }), 5000);
      check("persistent terrain failure offers Retry Forge in Travel, on the arm", !!retry && (await v.ev(() => window.__nswpTest.console.describe().mount)) === "wrist", await v.ev(()=>window.__nswpTest.console.describe()));
      terrain.blocked = false;
      const [, pressed] = await Promise.all([v.page.waitForEvent("domcontentloaded", { timeout: 15000 }).catch(() => null), v.pressRow("Retry Forge")]);
      check("a press on it reloads the page", pressed);
    }
    check("immersive table and wrist after " + (persistent ? "manual" : "automatic") + " retry",
      !!await v.until(ready, 15000), await v.ev(() => {
        const t = window.__nswpTest, m = t.console.describe();
        return { ready: t.state["forge-ready"], overview: t.state.forge?.overview, xr: t.state.xr, section: m.section, open: m.open,
          rows: t.controls.view().sections.find(s => s.id === "forge")?.items.length, error: t.state["forge-error"] };
      }));
    check("no page errors during recovery, persistent=" + persistent, !v.errors.length, v.errors);
    await v.ctx.close();
    if (persistent) ran.add("E");
  }
  if (process.env.FORGE_EDITOR === "1" && runs("F")) for (const [name, words, ms] of [["calm", "Still getting ready\u2026", 30_000], ["lost", "Press Go home on your menu", 100_000]]) {
    const v = await visit({ immersive: true, terrain: { never: true, requests: [] } });
    // The room's words are drawn: heard as they are.
    const said = await v.until(() => v.ev((w) => window.__drawn?.includes(w), words), ms);
    check(`F ${name}: the sign says "${words}"`, !!said && (await v.crossing()) === "arriving", await v.crossing());
    await v.wristUp();
    await v.ev(() => window.__nswpTest.controls.signal("show:travel"));
    await v.page.waitForTimeout(900);
    if (process.env.SHOTS) await v.page.screenshot({ path: join(process.env.SHOTS, `arrival-${name}.png`) });
    const pressed = await v.pressRow("Go home");
    const home = await v.page.waitForURL((u) => u.origin === AIRLOCK, { timeout: 15_000 }).then(() => true, () => false);
    check(`F ${name}: "Go home" on the arm leads back`, pressed && home, { pressed, at: v.page.url().slice(0, 60) });
    await v.ctx.close();
    if (name === "lost") ran.add("F");
  }
  // G. The same at a desk, where the button on the bar has the short word.
  if (process.env.FORGE_EDITOR === "1" && runs("G")) {
    const v = await visit({ immersive: false, terrain: { never: true, requests: [] } }), words = "Press Home on your menu";
    const said = await v.until(() => v.ev((w) => window.__drawn?.includes(w), words), 100_000);
    check(`G: at a desk the sign says "${words}"`, !!said && (await v.crossing()) === "arriving", await v.crossing());
    if (process.env.SHOTS) await v.page.screenshot({ path: join(process.env.SHOTS, "arrival-desk-lost.png") });
    const shown = await v.page.getByRole("button", { name: "Home" }).first().innerText({ timeout: 10_000 }).catch(() => null);
    check('G: the button there reads "Home"', shown?.trim() === "Home", shown);
    const pressed = await v.press("Home");
    const home = await v.page.waitForURL((u) => u.origin === AIRLOCK, { timeout: 15_000 }).then(() => true, () => false);
    check('G: "Home" on the bar leads back', pressed && home, { pressed, at: v.page.url().slice(0, 60) });
    await v.ctx.close();
    ran.add("G");
  }
} catch (e) {
  check("ran to the end", false, String(e?.message ?? e).slice(0, 400));
} finally {
  await browser.close();
}
// The world's own asks of other hosts (its sign-in, its rooms' meeting service) are refused here, so nothing leaves.
if (elsewhere.size) console.log(`refused here, as sealed: ${[...elsewhere].join(", ")}`);
const missing = asked.filter((name) => !ran.has(name));
console.log(`airlock-doors-vr: cases that ran: ${[...ran].join(" ") || "none"}${missing.length ? `; missing: ${missing.join(" ")}` : ""}`);
if (missing.length) fail.push(`never ran to the end: ${missing.join(" ")}`);
if (fail.length) {
  console.error(`airlock-doors-vr: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`airlock-doors-vr: ${Object.keys(results).length} checks, all as expected`);
