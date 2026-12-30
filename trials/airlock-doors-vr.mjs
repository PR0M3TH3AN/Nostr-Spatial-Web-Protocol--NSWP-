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
//
// Sealed: no host resolves, every request answered from the world's build, every relay answered with nothing. Made up:
// the headset (iwer), and the browser's refusal in B and C. Presses are the mouse's own.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/airlock-doors-vr.mjs
//   WORLD_DIST=<a world's dist> WORLD_ORIGIN=https://<its address> npm run trial -- trials/airlock-doors-vr.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("airlock-doors-vr: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = process.env.WORLD_ORIGIN ?? "https://grove.test";
const DIST = process.env.WORLD_DIST ?? join(NSWP, "sites", "grove", "dist");
/** From the world ready (or the press) to its doors open and the room sunk: the shut room's dwell is 0.7 s. */
const OPEN_MS = 8000;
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
const arrivalHash = (immersive) => `#nswp=${Buffer.from(JSON.stringify({ v: "nswp/arrival/0.3", ...(immersive ? { immersive: true } : {}) })).toString("base64url")}`;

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
  if (terrain) await ctx.addInitScript(() => {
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
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    if (terrain && url.pathname === "/forge-worker.js") {
      terrain.requests.push(url);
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
  await page.goto(`${WORLD}/${arrivalHash(immersive)}`, { timeout: 90_000 });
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
    return { opened: !!done, after: Date.now() - t0, seen };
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
  return { ctx, page, errors, ev, until, ready, crossing, xr, opens, asks, press };
}

try {
  // A. In a headset, asked at once and given.
  {
    const v = await visit({ immersive: true });
    check("A: the world is ready", !!v.ready, null);
    const inVr = await v.until(async () => (await v.xr()) === "presenting", 15_000);
    check("A: left a headset, asked at once: in VR", !!inVr && (await v.asks()).length === 1, { xr: await v.xr(), asks: await v.asks() });
    const o = await v.opens();
    check(`A: and the Airlock's doors open, the room sunk, within ${OPEN_MS / 1000} s (the owner's fault: held for an offer never shown)`, o.opened, o);
    check("A: no page errors", v.errors.length === 0, v.errors);
    if (process.env.FORGE_EDITOR === "1") await (await import("./forge-arrival.mjs")).checkForge(v, check);
    await v.ctx.close();
  }
  // B. In a headset, the at-once ask refused: offered, held while offered, then a real press.
  {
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
  }
  // C. In a headset, refused, and they choose the screen.
  {
    const v = await visit({ immersive: true, refuseFirst: true });
    await v.until(() => v.page.getByRole("button", { name: "Look around on this screen" }).first().isVisible(), 15_000);
    const pressed = await v.press("Look around on this screen");
    const o = await v.opens();
    check(`C: "Look around on this screen" pressed: the doors open within ${OPEN_MS / 1000} s, on the screen`, pressed && o.opened && (await v.xr()) !== "presenting", { pressed, ...o, xr: await v.xr() });
    check("C: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // D. At a desk.
  {
    const v = await visit({ immersive: false });
    const o = await v.opens();
    check(`D: came at a desk: the doors open within ${OPEN_MS / 1000} s, and nothing is asked`, !!v.ready && o.opened && (await v.asks()).length === 0, { ...o, asks: await v.asks() });
    check("D: no page errors", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // E. The shared room may finish before the editor. A failed worker must not leave
  // a floating welcome sign as the only indication of where the visitor arrived.
  if (process.env.FORGE_EDITOR === "1") for (const persistent of [false, true]) {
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
      const retry = await v.until(() => v.ev(() => {
        const t = window.__nswpTest;
        return t.state["forge-error"] && t.state["forge-failure-stage"] === "terrain worker" &&
          // No wrist is up yet: the menu waits there, and a line says so (console.ts).
          (t.console.describe().open ? t.console.describe().section === "travel" : !!t.controls.rowsNow?.waits) &&
          t.controls.view().sections.some(s => s.items.some(i => i.id === "forge-retry"));
      }), 5000);
      check("persistent terrain failure offers Retry Forge in Travel", !!retry, await v.ev(()=>window.__nswpTest.console.describe()));
      terrain.blocked = false;
      await Promise.all([v.page.waitForEvent("domcontentloaded", { timeout: 15000 }),
        v.ev(() => window.__nswpTest.controls.run("forge-retry"))]);
    }
    check("immersive table and wrist after " + (persistent ? "manual" : "automatic") + " retry",
      !!await v.until(ready, 15000), await v.ev(() => {
        const t = window.__nswpTest, m = t.console.describe();
        return { ready: t.state["forge-ready"], overview: t.state.forge?.overview, xr: t.state.xr, section: m.section, open: m.open,
          rows: t.controls.view().sections.find(s => s.id === "forge")?.items.length, error: t.state["forge-error"] };
      }));
    check("no page errors during recovery, persistent=" + persistent, !v.errors.length, v.errors);
    await v.ctx.close();
  }
} catch (e) {
  check("ran to the end", false, String(e?.message ?? e).slice(0, 400));
} finally {
  await browser.close();
}
// The world's own asks of other hosts (its sign-in, its rooms' meeting service) are refused here, so nothing leaves.
if (elsewhere.size) console.log(`refused here, as sealed: ${[...elsewhere].join(", ")}`);
if (fail.length) {
  console.error(`airlock-doors-vr: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`airlock-doors-vr: ${Object.keys(results).length} checks, all as expected`);
