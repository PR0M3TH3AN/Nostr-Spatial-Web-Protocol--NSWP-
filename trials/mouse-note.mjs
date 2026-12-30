// The first time a world really takes the mouse at a desk, it says once how to get the menu (fps.ts, `mouseNote`), in
// this checkout's Grove under its built rules, in Chrome with its own pointer lock and raw mouse presses:
//   - a visitor who has chosen nothing starts the intense way, and nothing is said before the mouse is taken;
//   - their first click takes the mouse, and the line is on the screen and read out;
//   - M really brings the menu up, and so does Escape's letting go of the mouse;
//   - it isn't said a second time, nor on the next visit;
//   - while the mouse is held the menu's button has its key on its corner, whole and in the window, also in a narrow
//     window, and not while the pointer is free or the menu is up;
//   - no page errors.
//
// Every relay is closed, and nothing is fetched from anywhere but the Grove's own files.
//
//   npm run build && npm run trial -- trials/mouse-note.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED_LAUNCH, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = process.env.GROVE ?? join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const browser = await pw.chromium.launch(SEALED_LAUNCH(pw.chromium, { channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }));
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    // What the browser last told the page of the mouse: it has it some 10 to 50 ms before the page hears of it.
    window.__told = false;
    document.addEventListener("pointerlockchange", () => (window.__told = !!document.pointerLockElement), true);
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
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (fn, a) => page.evaluate(fn, a);
  const until = async (ask, ms = 5000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const locked = () => ev(() => !!document.pointerLockElement);
  // Taken, and the page told so. Let go before that, the page hears of both at once and rightly does nothing: no
  // visitor's Escape comes so soon after (failed on the desktop and the laptop, 2026-12-21, letting go 7 to 18 ms on).
  const held = () => ev(() => !!document.pointerLockElement && window.__told);
  const LINE = "The mouse looks round now. Press M or Esc for the menu.";
  // Every line said, wherever the kit's own panels draw it, with whether it is read out (a live region).
  const watch = () => ev((line) => {
    window.__seen = 0;
    window.__live = false;
    const text = (root) => {
      for (const el of root.querySelectorAll("*")) {
        if (el.shadowRoot && text(el.shadowRoot)) return true;
        if (!el.children.length && el.textContent.trim() === line) {
          const live = el.closest("[aria-live],[role=status],[role=alert]");
          if (live) window.__live = true;
          if (el.getClientRects().length) return true;
        }
      }
      return false;
    };
    let on = false;
    setInterval(() => {
      const now = text(document);
      if (now && !on) window.__seen++;
      on = now;
    }, 50);
  }, LINE);
  const seen = () => ev(() => window.__seen);
  const open = () => ev(() => window.__nswpTest.hud?.open === true);
  const arrive = async () => {
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await watch();
  };
  // The key on the menu's button: its word, and whether it can be read there. "" while nothing is drawn.
  const keySaid = () => ev(() => {
    const find = (root) => { for (const el of root.querySelectorAll("*")) { if (el.matches("button.menu")) return el; const got = el.shadowRoot && find(el.shadowRoot); if (got) return got; } return null; };
    const tag = find(document)?.querySelector("kbd.num");
    // A browser with no mouse of its own (headless, on some machines) says nothing can hover, and the kit then draws no
    // keys at all: what a desk draws is asked for here.
    if (tag && matchMedia("(hover: none)").matches && !window.__deskKeys) {
      window.__deskKeys = true;
      const sheet = new CSSStyleSheet();
      sheet.replaceSync("kbd.num:not(:empty) { display: block; }");
      tag.getRootNode().adoptedStyleSheets.push(sheet);
    }
    const b = tag?.getBoundingClientRect();
    if (!b?.width) return "";
    return b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight ? tag.textContent : `${tag.textContent} (cut off)`;
  });
  const click = async () => {
    await page.mouse.down();
    await page.mouse.up();
    return until(held);
  };
  await arrive();
  const intense = await until(() => ev(() => window.__nswpTest.moving() === "intense"));
  // Looking up at the air, so the click presses nothing.
  await ev(() => window.__nswpTest.face(0, 60));
  await page.mouse.move(550, 350);
  await page.waitForTimeout(1500);
  check("someone who chose nothing moves the intense way, and nothing is said yet", !!intense && !(await locked()) && (await seen()) === 0, { intense, seen: await seen() });
  check("the button names no key while the pointer is free", (await keySaid()) === "", await keySaid());
  const taken = await click();
  const told = await until(async () => (await seen()) === 1);
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "mouse-note.png") });
  check("the first click takes the mouse, and the line is on the screen", !!taken && !!told, { taken, seen: await seen() });
  check("while the mouse is held, M stands on the menu's button", await until(async () => (await keySaid()) === "M"), await keySaid());
  await page.setViewportSize({ width: 480, height: 600 });
  check("in a narrow window too", await until(async () => (await locked()) && (await keySaid()) === "M"), { locked: await locked(), key: await keySaid() });
  if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, "mouse-note-narrow.png") });
  await page.setViewportSize({ width: 1100, height: 700 });
  check("the line is read out", await until(() => ev(() => window.__live)));
  await page.keyboard.press("m");
  check("M brings the menu up, and the mouse is free for it", !!(await until(async () => (await open()) && !(await locked()))), { open: await open(), locked: await locked() });
  check("and with the menu up the button names no key", await until(async () => (await keySaid()) === ""), await keySaid());
  // Closing the menu asks for the mouse again. A browser may say no for a moment after giving it back: then a click asks.
  const back = async () => {
    await page.keyboard.press("m");
    await until(async () => !(await open()));
    if (await until(held, 2500)) return true;
    return !!(await click());
  };
  const again = await back();
  // Chrome's own Escape gives the pointer back before a page hears of it; from here that is the same letting go.
  await ev(() => document.exitPointerLock());
  check("the browser's letting go, as at Escape, brings the menu up", again && !!(await until(open)), { again, open: await open() });
  const third = await back();
  await page.waitForTimeout(1000);
  check("with the mouse held again the key is back, long after the line", third && (await keySaid()) === "M", { third, key: await keySaid() });
  check("it is not said a second time", third && (await seen()) === 1, { third, seen: await seen() });
  await arrive();
  await ev(() => window.__nswpTest.face(0, 60));
  await page.waitForTimeout(1500);
  const next = await click();
  await page.waitForTimeout(1000);
  check("nor on the next visit", !!next && (await seen()) === 0, { next, seen: await seen() });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`mouse-note: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`mouse-note: ${Object.keys(results).length} checks, all as expected`);
