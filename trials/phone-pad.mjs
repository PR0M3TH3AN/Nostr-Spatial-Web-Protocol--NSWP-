// The kit's own stick and buttons on a touch screen (packages/sdk/src/touch-pad.ts; docs/plans/intent-in-every-mode.md,
// step 6), in this checkout's Grove under its built rules, on a phone held upright and on its side, the dart blaster in
// hand as it would be signed again (signed here by a key made for the run). A few lines of a world's code offer the
// pad and mean fire, reload and crouch.
//
//   - "Controls" on the bar, tapped for real: the pad comes up, the bar steps aside, the thumb buttons give way to it.
//   - The blaster held clear of every part of the pad, low and right of the middle (upright: HELD_HOLD_TOUCH).
//   - Fire, tapped: the blaster fires ("4 / 5"), and the world hears fire, down and up.
//   - Crouch, held: the world hears crouch, down and up.
//   - The stick, pushed ahead: the visitor walks.
//   - The place left (the offer put away): the pad goes and the bar is back.
//   - Pictures of each, upright and on its side (.shots/, never committed).
//
// What is real: the Grove as built, its rules, the kit in it, the blaster, the taps. Made up: the world's lines (a
// trial's), and every relay (this script).
//
//   npm run trial -- trials/phone-pad.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
// This checkout's Grove, or a template world's build (TPL_DIST, its dist), which wires the same parts of the kit itself.
const DIST = process.env.TPL_DIST || join(NSWP, "sites", "grove", "dist");
const SHOTS = join(NSWP, ".shots");
mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("phone-pad stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  for (const upright of [true, false]) {
    const way = upright ? "upright" : "on its side";
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: upright ? { width: 390, height: 844 } : { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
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
    // A finger held and moved: touch as the screen sends it (the page's pointer events come from it), not the mouse,
    // which would make this a visit by mouse and put the pad away.
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    const ev = (fn, arg) => page.evaluate(fn, arg);
    await page.goto(`${WORLD}/`, { timeout: 60000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
    const d0 = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
    let held = await ev((c) => window.__nswpTest.hold(c), COORD);
    if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
    await until(async () => (await ev(() => window.__nswpTest.play()))?.script === "running", 20000);
    // The world's lines: what it means here, and the pad offered.
    await ev(() => {
      const c = window.__nswpTest.controls;
      window.__said = [];
      c.onSay((t) => window.__said.push(t));
      window.__heard = [];
      window.__means = c.means([{ meaning: "fire", says: "Fire" }, { meaning: "reload", says: "Reload" }, { meaning: "crouch", says: "Crouch" }]);
      for (const m of ["fire", "reload", "crouch"]) window.__means.on(m, (v) => window.__heard.push([m, v]));
      window.__offered = c.offer({ pad: true, says: "The Grove is played with a stick and buttons today." });
    });
    const offer = page.locator("nswp-hud").getByRole("button", { name: /Show game controls|Controls/ }).first();
    await until(() => offer.isVisible(), 8000);
    const ob = await offer.boundingBox();
    if (ob) await page.touchscreen.tap(ob.x + ob.width / 2, ob.y + ob.height / 2);
    const padInfo = await until(async () => { const p = await ev(() => window.__nswpTest.touchPad?.()); return p?.up ? p : null; }, 6000);
    await page.waitForTimeout(800);
    const barShown = await ev(() => [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".bar") ?? [])].some((b) => b.getBoundingClientRect().height > 0 && getComputedStyle(b).display !== "none"));
    const thumbs = await ev(() => { const h = document.querySelector('[data-nswp="thumb-presses"]'); return !!h && h.style.display !== "none"; });
    // The held item's hint, said again as the pad comes up: the stick walks, not a tap.
    const hintUp = await until(() => ev(() => window.__said.some((t) => /The stick walks; drag to look round\./.test(t))), 4000);
    check(`${way}: with the pad up, the held item's hint says the stick walks`, !!hintUp, await ev(() => window.__said));
    check(`${way}: Controls tapped, the pad comes up with Fire, Reload and Crouch; the bar steps aside; the thumb buttons give way`, !!padInfo && ["stick", "fire", "reload", "crouch"].every((p) => padInfo.parts.some((x) => x.part === p)) && !barShown && !thumbs, { padInfo, barShown, thumbs });
    // Clear of every part of the pad.
    await page.waitForTimeout(800);
    const clear = await ev(() => {
      const b = window.__nswpTest.heldOnView();
      const parts = window.__nswpTest.touchPad().parts;
      const over = b ? parts.filter((p) => p.x < b.x + b.w && p.x + p.w > b.x && p.y < b.y + b.h && p.y + p.h > b.y).map((p) => p.part) : null;
      return { held: b, over, middle: b ? (b.x + b.w / 2) / innerWidth : null };
    });
    check(`${way}: the blaster held clear of every part of the pad, right of the middle`, !!clear.held && clear.over.length === 0 && clear.middle > 0.5, clear);
    await page.screenshot({ path: join(SHOTS, `phone-pad-${upright ? "upright" : "side"}.png`) });
    // Fire, tapped: the blaster fires, and the world hears it.
    const part = async (p) => (await ev(() => window.__nswpTest.touchPad().parts)).find((x) => x.part === p);
    const fire = await part("fire");
    await page.touchscreen.tap(fire.x + fire.w / 2, fire.y + fire.h / 2);
    const fired = await until(async () => (await ev(() => window.__nswpTest.play()))?.words === "4 / 5", 5000);
    const heardFire = (await ev(() => window.__heard)).filter(([m]) => m === "fire").map(([, v]) => v);
    check(`${way}: Fire tapped: the blaster fires, and the world hears fire down and up`, !!fired && JSON.stringify(heardFire) === "[true,false]", { words: (await ev(() => window.__nswpTest.play()))?.words, heardFire });
    // Crouch, held a moment.
    const crouch = await part("crouch");
    await touch("touchStart", crouch.x + crouch.w / 2, crouch.y + crouch.h / 2);
    // While it is held the view is down (keys plan, step 3: CROUCH_DROP), and back up once it is let go. The drop eases
    // over 0.15 s of frame time and a frame's step is at most 0.1 s, so on a busy machine drawing a frame or two in
    // 400 ms it was looked at part-way (0.342 m, 0.388 m): it is waited for, up to 2 s, and what was seen is said.
    const crouchFrom = Date.now();
    const downHeld = (await until(async () => { const c = await ev(() => window.__nswpTest.crouch?.() ?? null); return c && c.down && Math.abs(c.drop - 0.45) < 1e-6 ? c : null; }, 2000)) ?? (await ev(() => window.__nswpTest.crouch?.() ?? null));
    const crouchMs = Date.now() - crouchFrom;
    results[`${way}: Crouch held: the drop seen, and after how long`] = { drop: downHeld?.drop ?? null, ms: crouchMs };
    await touch("touchEnd");
    const upAfter = await until(async () => { const c = await ev(() => window.__nswpTest.crouch?.() ?? null); return c && !c.down && c.drop === 0 ? c : null; }, 3000);
    const heardCrouch = (await ev(() => window.__heard)).filter(([m]) => m === "crouch").map(([, v]) => v);
    check(`${way}: Crouch held: the world hears crouch down, then up`, JSON.stringify(heardCrouch) === "[true,false]", heardCrouch);
    check(`${way}: Crouch held: the view goes down 0.45 m, and back up once it is let go`, !!downHeld && downHeld.down && Math.abs(downHeld.drop - 0.45) < 1e-6 && !!upAfter, { downHeld, upAfter });
    // The stick, pushed ahead.
    const rigAt = () => ev(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.parent.position.toArray(); });
    const before = await rigAt();
    const stick = await part("stick");
    if (!stick) {
      check(`${way}: the pad still up after Fire and Crouch`, false, { pad: await ev(() => window.__nswpTest.touchPad()), hudOpen: await ev(() => window.__nswpTest.hud.open), pad2: await ev(() => window.__nswpTest.controls.pad), xr: await ev(() => window.__nswpTest.state.xr) });
      await ctx.close();
      continue;
    }
    const cx = stick.x + stick.w / 2;
    const cy = stick.y + stick.h / 2;
    await touch("touchStart", cx, cy);
    for (let k = 1; k <= 4; k++) await touch("touchMove", cx, cy - stick.h * 0.1 * k);
    await page.waitForTimeout(1500);
    const pushed = !!(await ev(() => window.__nswpTest.touchPad()?.up));
    await touch("touchEnd");
    const after = await rigAt();
    const walked = Math.hypot(after[0] - before[0], after[2] - before[2]);
    check(`${way}: the stick pushed ahead walks them`, pushed && walked > 0.2, { before, after, walked });
    // The place left: the pad goes, the bar is back.
    await ev(() => window.__offered.done());
    const gone = await until(async () => !(await ev(() => window.__nswpTest.touchPad()?.up)), 4000);
    await page.waitForTimeout(500);
    const barBack = await ev(() => [...(document.querySelector("nswp-hud")?.shadowRoot?.querySelectorAll(".bar") ?? [])].some((b) => b.getBoundingClientRect().height > 0 && getComputedStyle(b).display !== "none"));
    check(`${way}: the place left: the pad goes and the bar is back`, !!gone && barBack, { gone, barBack });
    const hintBack = await until(() => ev(() => window.__said.slice(-3).some((t) => /Tap to walk; drag to look round\./.test(t))), 4000);
    check(`${way}: the pad put away, the hint says a tap walks again`, !!hintBack, await ev(() => window.__said.slice(-3)));
    check(`${way}: no page errors`, errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`phone-pad: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`phone-pad: ${Object.values(results).filter((v) => v === "ok" || v?.failed).length} checks, all as expected`);
