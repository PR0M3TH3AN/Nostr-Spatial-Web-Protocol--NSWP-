// A window the client lays over a world and leaves up beside it (BitPortal's "Your computers"), with a visitor who
// moves the intense way at a desk. The client asks for the mouse to be left free, `mouse: "free"` in its word about the
// screen (protocol/02-doors.md, "The mouse left free").
//
// What must be so while it says it: the world doesn't hold the pointer, whichever of "the menu has gone" and the word
// comes first, and a press on the window reaches the window; a drag on the view beside it turns the visitor and W
// walks; no menu comes up. As it ends, the pointer stays free until the next press on the view. And without the word
// the same steps go wrong as they did (BitPortal, 2026-12-22): that round is the proof that the others try something.
// Every round begins with the pointer held by the world, and fails if it isn't: a window pressed with the pointer free
// already would say nothing.
//
// A trial's mouse is given to whatever lies under the point where a frame is a process of its own, as a frame of another
// site is: past the pointer lock, which a person's mouse obeys. So both pages are kept in one process here, where the
// lock has every press, and each press is counted where it lands: on the window, and in the world.
//
// Real: this checkout's Gallery and engine script, the browser's own pointer lock, a real mouse and real keys. Stand-ins:
// the client, and for the engine a page with a canvas that takes the pointer at a press as Godot's does. Every address
// is answered on this machine; BitPortal's own name is used since a world believes the word only from a client it names.
//
//   npm run build && npm run trial -- trials/window-over-a-world.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const CLIENT = "https://portal.bitblocks.network";
const WORLD = "https://gallery.test";
const ENGINE = "https://hall.test";
const DIST = join(NSWP, "sites", "gallery", "dist");
const SCRIPT = join(NSWP, "engines", "nswp-engine.js");
if (!existsSync(join(DIST, "index.html")) || !existsSync(SCRIPT)) throw new Error("Build the sites and the engine script first: npm run build");
mkdirSync(SHOTS, { recursive: true });
const HTML = "text/html; charset=utf-8";
const TYPES = { ".html": HTML, ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".wasm": "application/wasm" };

const clientPage = `<!doctype html><meta charset="utf-8"><title>a client with a window</title>
<style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%;display:block}
#win{position:fixed;left:600px;top:120px;width:420px;height:420px;background:#f4f1ea;color:#111;border-radius:14px;font:16px system-ui;display:grid;place-items:center}
#win[hidden]{display:none}#win button{font:inherit;padding:14px 24px}</style>
<iframe id="view" allow="xr-spatial-tracking *; microphone *; autoplay *; gamepad *; clipboard-write *"></iframe>
<div id="win" hidden><button id="away" type="button">Put away</button></div>
<script>
const at = location.hash.slice(1);
const view = document.getElementById("view");
const win = document.getElementById("win");
window.heard = [];
window.away = 0;
let free = false;
const say = (word) => view.contentWindow.postMessage(word, at);
window.screenWord = (now) => { free = now; say({ nswp: "screen", holds: true, filled: false, ...(free ? { mouse: "free" } : {}) }); };
window.menuWord = (open) => say({ nswp: "menu", open });
window.showWindow = (up) => { win.hidden = !up; };
document.getElementById("away").addEventListener("click", () => { window.away++; });
addEventListener("message", (e) => {
  if (e.source !== view.contentWindow || !e.data || typeof e.data !== "object") return;
  window.heard.push(e.data);
  if (e.data.nswp === "here") { window.screenWord(free); say({ nswp: "menu", has: true, v: 1, settings: {} }); }
});
view.src = at + "/";
</script>`;
// The engine's part, as small as it can be: moving the intense way, a press on the canvas takes the pointer.
const enginePage = `<!doctype html><html><head><meta charset="utf-8"><title>A bare page</title><meta name="nswp:title" content="The Bare Hall"><script src="nswp-engine.js"></script></head>
<body style="margin:0;background:#123"><canvas id="c" tabindex="0" style="display:block;width:100vw;height:100vh"></canvas><script>
window.told = [];
window.hall = { ready: false, moving: "", casual: 0 };
const c = document.getElementById("c");
const go = () => {
  if (!window.NSWP || typeof NSWP.menu !== "function") return void setTimeout(go, 50);
  NSWP.start(JSON.stringify({ airlock: "${CLIENT}/go/" }));
  hall.moving = JSON.parse(NSWP.menu(JSON.stringify({ title: "The Bare Hall" }))).moving;
  hall.ready = true;
  setInterval(() => { for (const e of JSON.parse(NSWP.events())) { told.push(e); if (e.type === "moving") hall.moving = e.moving; } }, 30);
};
go();
c.addEventListener("mousedown", () => { if (hall.moving === "intense") c.requestPointerLock(); else hall.casual++; });
</script></body></html>`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--disable-site-isolation-trials", "--disable-features=IsolateOrigins,site-per-process,WebRtcHideLocalIpsWithMdns", "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });

async function visit(at) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  // Someone who chose the intense way here before.
  await ctx.addInitScript(() => { try { localStorage.setItem("nswp:fps", "1"); localStorage.setItem("nswp:mouse-noted", "1"); } catch { /* a page that keeps nothing */ } });
  // Every press the world hears, wherever in it.
  await ctx.addInitScript(() => { window.__pressed = 0; addEventListener("pointerdown", () => { window.__pressed++; }, true); });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === CLIENT) return url.pathname === "/" ? fulfill(route, { status: 200, contentType: HTML, body: clientPage }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin === ENGINE) return url.pathname === "/nswp-engine.js" ? fulfill(route, { status: 200, contentType: TYPES[".js"], body: readFileSync(SCRIPT) }) : url.pathname === "/" ? fulfill(route, { status: 200, contentType: HTML, body: enginePage }) : fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 5000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(80); } };
  await page.goto(`${CLIENT}/#${at}`, { timeout: 60000 });
  const world = () => page.frames().find((f) => f.url().startsWith(at));
  const holds = () => world().evaluate(() => document.pointerLockElement !== null);
  const tell = (what, on) => page.evaluate(([w, v]) => window[w](v), [what, on]);
  /** The client's menu came up and goes, and its window opens as it does: the two words in this order. */
  const windowOpens = async (word) => {
    await tell("menuWord", true);
    await until(async () => !(await holds()));
    await tell("showWindow", true);
    if (word === "first") await tell("screenWord", true);
    await tell("menuWord", false);
    if (word === "after") { await page.waitForTimeout(30); await tell("screenWord", true); }
    await page.waitForTimeout(1000);
  };
  /** A press on the window's button: how often the window had it, and how often the world did. */
  const pressAway = async () => {
    const count = async () => [await page.evaluate(() => window.away), await world().evaluate(() => window.__pressed)];
    const was = await count();
    await page.mouse.click(810, 330);
    await page.waitForTimeout(300);
    const is = await count();
    return { window: is[0] - was[0], world: is[1] - was[1] };
  };
  const reached = (got) => got.window === 1 && got.world === 0;
  const lost = (got) => got.window === 0 && got.world === 1;
  const summoned = () => page.evaluate(() => window.heard.filter((w) => w.nswp === "menu" && (w.key !== undefined || w.show !== undefined)).length);
  return { ctx, page, errors, until, world, holds, tell, windowOpens, pressAway, reached, lost, summoned, pressView: () => page.mouse.click(180, 330) };
}

try {
  // ---- A world on our page.
  {
    const v = await visit(WORLD);
    check("gallery/it is up, moving the intense way", !!(await v.until(() => v.world()?.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest.fps.enabled === true), 60000)));
    const now = () => v.world().evaluate(() => {
      const t = window.__nswpTest;
      let top = t.console.group;
      while (top.parent) top = top.parent;
      let camera = null;
      top.traverse((o) => { if (!camera && o.isPerspectiveCamera && o.parent && o.parent !== top) camera = o; });
      const r = (n) => Math.round(n * 1000) / 1000;
      return { at: [r(camera.parent.position.x), r(camera.parent.position.z)], facing: r(camera.parent.rotation.y), holds: document.pointerLockElement !== null, intense: t.fps.enabled === true };
    });
    // Every asking for the pointer is counted from here on.
    await v.world().evaluate(() => { const real = Element.prototype.requestPointerLock; window.__asked = 0; Element.prototype.requestPointerLock = function (...a) { window.__asked++; return real.apply(this, a); }; });
    const asked = () => v.world().evaluate(() => window.__asked);
    await v.pressView();
    check("gallery/a press on the view takes the pointer", !!(await v.until(v.holds)), await now());
    // Without the word: the fault, as it was found.
    await v.windowOpens("never");
    const heldUnder = await v.holds();
    const pressed = await v.pressAway();
    check("gallery/without the word the world takes the pointer under the window, and a press on the window is lost", heldUnder && v.lost(pressed), { heldUnder, pressed });
    await v.tell("showWindow", false);
    for (const word of ["first", "after"]) {
      const name = `gallery/the word said ${word === "first" ? "before" : "30 ms after"} the menu goes`;
      if (!(await v.holds())) await v.pressView();
      check(`${name}: (the world holds the pointer as the round begins)`, !!(await v.until(v.holds)), await now());
      const calls = await v.summoned();
      const askedBefore = await asked();
      await v.windowOpens(word);
      // Said before, it isn't asked for at all; said after, it had been, and what was given is let go.
      const askedFor = (await asked()) - askedBefore;
      check(`${name}: ${word === "first" ? "the menu's going asks for no pointer" : "the menu's going had asked for the pointer, so this round tries it"}`, word === "first" ? askedFor === 0 : askedFor >= 1, askedFor);
      check(`${name}: the world doesn't hold the pointer`, (await v.holds()) === false, await now());
      const pressed = await v.pressAway();
      check(`${name}: a press on the window reaches it`, v.reached(pressed), pressed);
      const before = await now();
      await v.page.mouse.move(200, 300);
      await v.page.mouse.down();
      for (let i = 1; i <= 6; i++) await v.page.mouse.move(200 + i * 25, 300);
      await v.page.mouse.up();
      await v.page.waitForTimeout(200);
      const dragged = await now();
      check(`${name}: a drag on the view beside it turns them`, dragged.facing !== before.facing && !dragged.holds, { before, dragged });
      await v.page.keyboard.down("w");
      await v.page.waitForTimeout(700);
      await v.page.keyboard.up("w");
      await v.page.waitForTimeout(200);
      const walked = await now();
      check(`${name}: W walks, and takes no pointer`, String(walked.at) !== String(dragged.at) && !walked.holds, { dragged, walked });
      if (word === "first") await v.page.screenshot({ path: join(SHOTS, "window-over-a-world-1-beside.png") });
      check(`${name}: nothing asked the client for its menu`, (await v.summoned()) === calls, { calls, now: await v.summoned() });
      await v.tell("showWindow", false);
      await v.tell("screenWord", false);
      await v.page.waitForTimeout(600);
      const ended = await now();
      check(`${name}: as it ends their own way is back, and the pointer is still free`, ended.intense && !ended.holds, ended);
      await v.pressView();
      check(`${name}: the next press on the view takes it`, !!(await v.until(v.holds)), await now());
    }
    // The window comes up with no menu before it, over a world that holds the pointer.
    check("gallery/(the world holds the pointer again, its client's menu down)", await v.holds(), await now());
    const calls = await v.summoned();
    await v.tell("screenWord", true);
    check("gallery/said while the world holds the pointer: let go, with no menu for it", !!(await v.until(async () => !(await v.holds()))) && (await v.summoned()) === calls, { now: await now(), calls: await v.summoned() });
    check("gallery/nothing went wrong on the page", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  // ---- An engine's page.
  {
    const v = await visit(ENGINE);
    const hall = () => v.world().evaluate(() => ({ ...window.hall, told: window.told.filter((e) => e.type === "moving").map((e) => e.moving) }));
    check("engine/it is up, moving the intense way", !!(await v.until(() => v.world()?.evaluate(() => window.hall?.ready && window.hall.moving === "intense"), 20000)), await hall().catch(() => null));
    await v.pressView();
    check("engine/a press on the view takes the pointer", !!(await v.until(v.holds)), await hall());
    const calls = await v.summoned();
    await v.tell("showWindow", true);
    await v.page.waitForTimeout(400);
    const under = await v.pressAway();
    check("engine/without the word a press on the window is lost to the world, which holds the pointer", v.lost(under) && (await v.holds()), { under, hall: await hall() });
    await v.tell("screenWord", true);
    check("engine/the word: the pointer is let go, and the engine is told casual", !!(await v.until(async () => !(await v.holds()) && (await hall()).moving === "casual")), await hall());
    await v.page.waitForTimeout(300);
    check("engine/no menu is asked for", (await v.summoned()) === calls, await v.summoned());
    const over = await v.pressAway();
    check("engine/a press on the window reaches it", v.reached(over), over);
    await v.pressView();
    await v.page.waitForTimeout(400);
    check("engine/a press on the view is the engine's, and takes no pointer", (await hall()).casual >= 1 && !(await v.holds()), await hall());
    await v.tell("showWindow", false);
    await v.tell("screenWord", false);
    check("engine/as it ends the engine is told intense again, and the pointer is still free", !!(await v.until(async () => (await hall()).moving === "intense")) && !(await v.holds()), await hall());
    await v.pressView();
    check("engine/the next press on the view takes it", !!(await v.until(v.holds)), await hall());
    check("engine/nothing went wrong on the page", v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} catch (e) {
  check("the trial ran to its end", false, String(e).slice(0, 300));
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`\nFAILED: ${fail.length}\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nall ${Object.values(results).filter((r) => r === "ok").length} checks passed`);
