// A press on VR in a headset's own browser, on its flat page (the owner's Quest 3S in BitBrowser, 2026-12-21: pressing
// VR left them on the flat screen, the view following their hand). A headset's browser that calls its pointer a fine one
// was taken for a desk, and the bar went the instant a world said a game is played, so a press on its way to VR fell on
// the world behind it, which took the mouse. Here, in this checkout's Gallery, with the menu closed:
//  1. a pointer sets off for VR, the world takes the screen while it is on its way, and its first press asks for the
//     session: with a mouse and by touch, as BitBrowser and as the Quest's own browser say who they are;
//  2. nothing asks for the mouse in a headset's browser, a press on the world included;
//  3. at a computer with a headset plugged in, a press on the world still takes the mouse, as it did;
//  4. the bar does go: by itself a moment later, and at once where the visitor's own press began the game;
//  5. where touch is the main pointer the arch left behind keeps its tile in a headset's browser, not on a phone.
// What is real: the Gallery as built, its rules, the kit in it, a real Chrome's presses. Stand-ins: the headset (iwer)
// and every relay. No name resolves but the Gallery's.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/vr-press.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, siteRules, fulfill, SEALED, NO_ICE } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.localhost";
const DIST = join(NSWP, "sites", "gallery", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
const BITBROWSER = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36 Mobile VR BitBrowser/1.5-2026-12-19u Wolvic/1.5-2026-12-19u";
const QUEST = "Mozilla/5.0 (X11; Linux x86_64; Quest 3S) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/41.2.0.12.53 Chrome/138.0.0.0 VR Safari/537.36";
const PHONE = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36";
const DESK = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36";
const results = {};
const fail = [];
const errors = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("vr-press: over six minutes, stopped: something waited with no end");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visit = async (agent, touch = false, coarse = false) => {
  const ctx = await browser.newContext({ userAgent: agent, ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 }, hasTouch: touch, isMobile: coarse });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  // The made-up headset has the page say it is a Quest 3's browser, whoever is asked: put back as this browser says it.
  await ctx.addInitScript((agent) => Object.defineProperty(navigator, "userAgent", { value: agent, configurable: true }), agent);
  await ctx.addInitScript(NO_ICE);
  await ctx.addInitScript(() => {
    window.__heard = [];
    const lock = Element.prototype.requestPointerLock;
    Element.prototype.requestPointerLock = function (...a) { window.__heard.push("mouse asked for"); return lock.apply(this, a); };
    const ask = navigator.xr.requestSession.bind(navigator.xr);
    navigator.xr.requestSession = (...a) => { window.__heard.push("session asked for"); return ask(...a); };
    addEventListener("pointerdown", (e) => window.__heard.push(`press on ${e.composedPath().some((n) => n.tagName === "NSWP-HUD") ? "the bar" : "the world"}`), true);
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms) => { for (const end = Date.now() + ms; ; ) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 120000 });
  if ((await ev(() => navigator.userAgent)) !== agent) throw new Error("vr-press: the page isn't told the browser this trial means");
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 90000);
  // Drawing steadily, and long enough since anything was pressed.
  const drawn = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, drawn), 60000);
  /** The middle of the bar's VR key, or null where the bar isn't there. */
  const vr = () => ev(() => { const k = [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".hotbar button.key")].find((b) => /\bVR\b/.test(b.innerText) && b.getBoundingClientRect().width > 0); if (!k) return null; const b = k.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  const play = (on) => ev((on) => window.__nswpTest.controls.setPlaying(on), on);
  return { ctx, page, ev, until, vr, play, heard: () => ev(() => window.__heard) };
};

for (const [name, agent] of [["BitBrowser", BITBROWSER], ["the Quest's browser", QUEST]])
  for (const touch of [false, true]) {
    const v = await visit(agent, touch);
    const how = `${name}, ${touch ? "by touch" : "with a mouse"}`;
    const fine = await v.ev(() => matchMedia("(pointer: fine)").matches);
    const at = await v.until(v.vr, 20000);
    if (!touch) { await v.page.mouse.move(500, 250); await v.page.mouse.move((500 + at[0]) / 2, (250 + at[1]) / 2, { steps: 4 }); }
    // The world takes the screen by itself, with the hand on its way.
    await v.play(true);
    await v.page.waitForTimeout(400);
    if (touch) await v.page.touchscreen.tap(at[0], at[1]);
    else { await v.page.mouse.move(at[0], at[1], { steps: 4 }); await v.page.mouse.down(); await v.page.waitForTimeout(90); await v.page.mouse.up(); }
    const inVr = await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 15000);
    const heard = await v.heard();
    check(`${how}: the first press on VR asks for the session, and they are in VR`, !!inVr && heard.filter((h) => h.startsWith("press")).join() === "press on the bar" && heard.includes("session asked for"), { heard, fine });
    check(`${how}: nothing asks for the mouse`, !heard.includes("mouse asked for"), heard);
    await v.ctx.close();
  }

{
  // A slow page, as the Forge is while it loads: under two seconds of a pointer's way take many more to be drawn.
  const v = await visit(BITBROWSER);
  const at = await v.until(v.vr, 20000);
  await v.page.mouse.move(500, 100);
  await v.play(true);
  for (let i = 1; i <= 16; i++) { await v.page.mouse.move(500 + ((at[0] - 500) * i) / 16, 100 + ((at[1] - 100) * i) / 16); await v.page.waitForTimeout(200); }
  await v.page.mouse.down();
  await v.page.waitForTimeout(90);
  await v.page.mouse.up();
  const inVr = await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 15000);
  check("a pointer more than three seconds on its way to VR still finds it", !!inVr, await v.heard());
  await v.ctx.close();
}
{
  const v = await visit(BITBROWSER);
  const fine = await v.ev(() => matchMedia("(pointer: fine)").matches);
  await v.page.mouse.click(500, 250);
  await v.page.waitForTimeout(500);
  const heard = await v.heard();
  check("in a headset's browser that calls its pointer fine, a press on the world doesn't take the mouse", fine && heard.includes("press on the world") && !heard.includes("mouse asked for"), { fine, heard });
  // By itself, a moment later, with the pointer away from it.
  await v.page.waitForTimeout(1200);
  await v.play(true);
  await v.page.waitForTimeout(300);
  const soon = await v.vr();
  const gone = await v.until(async () => (await v.vr()) === null, 12000);
  check("the bar stays a moment as the world takes the screen, and then goes", !!soon && !!gone, { soon, gone });
  // Their own press began it: at once, as ever.
  await v.play(false);
  await v.until(v.vr, 5000);
  await v.page.mouse.click(500, 250);
  await v.play(true);
  await v.page.waitForTimeout(250);
  const after = await v.vr();
  check("and it goes at once where their own press began the game", after === null, after);
  await v.ctx.close();
}
for (const [name, agent, tile] of [["a headset's flat page", BITBROWSER, true], ["a phone", PHONE, false]]) {
  // Touch the main pointer, as BitBrowser says since its 176, and the world has the screen: the arch is all there is.
  const v = await visit(agent, true, true);
  await v.play(true);
  await v.until(async () => (await v.vr()) === null, 12000);
  await v.page.waitForTimeout(400);
  const arch = await v.ev(() => { const q = document.querySelector("nswp-hud").shadowRoot.querySelector("button.quiet"); const b = q.getBoundingClientRect(); return { across: Math.round(b.width), behind: getComputedStyle(q).backgroundColor, coarse: matchMedia("(pointer: coarse)").matches }; });
  const clear = /rgba\(0, 0, 0, 0\)|transparent/.test(arch.behind);
  check(`${name}: the arch ${tile ? "stands on its tile, at its full size" : "floats small with no tile, as before"}`, arch.coarse && (tile ? !clear && arch.across >= 44 : clear && arch.across < 44), arch);
  const corner = () => v.ev(() => { const b = document.querySelector("nswp-hud").shadowRoot.querySelector("button.quiet-vr"); if (!b || b.hidden) return null; const at = b.getBoundingClientRect(); return [at.x + at.width / 2, at.y + at.height / 2]; });
  const key = await corner();
  check(`${name}: ${tile ? "the way to VR stands beside it" : "no key beside it"}`, tile === !!key, key);
  if (process.env.SHOTS) await v.page.screenshot({ path: join(process.env.SHOTS, `vr-press-arch-${tile ? "headset" : "phone"}.png`) });
  if (key) {
    await v.page.touchscreen.tap(key[0], key[1]);
    check(`${name}: a tap on it asks for the session, and they are in VR`, !!(await v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 8000)), await v.heard());
  }
  await v.ctx.close();
}
{
  const v = await visit(DESK);
  await v.page.mouse.click(500, 250);
  const took = await v.until(() => v.ev(() => !!document.pointerLockElement), 5000);
  check("at a computer with a headset plugged in, a press on the world takes the mouse, as it did", !!took, await v.heard());
  await v.ctx.close();
}

check("no page errors", errors.length === 0, errors);
await browser.close();
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`vr-press: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`vr-press: ${Object.values(results).length} checks, every one as expected`);
