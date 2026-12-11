// A kit panel opened while the view holds the pointer lets the pointer go (fps.ts, a box to type in taking the focus),
// in this checkout's Grove under its built rules, in Playwright's Firefox and in Chrome. Found with keys step 2: in
// Firefox a key press takes the pointer again, so the kit's Note could come up over a held pointer, and a click meant
// for its box went to the view.
//   - the intense way, the pointer taken by a click on the view, and taken again by a key press;
//   - the Note opened (its own control, as a bar key or a world's code would open it): the pointer is let go;
//   - a real click into the note's box and real typing: the words arrive whole;
//   - no page errors.
//
// What is real: the Grove as built, its rules, the kit, each browser's own pointer lock, the clicks and the keys. A
// stand-in: opening the Note by its control with one evaluate, as a bar key's press would run it. Not a real Firefox:
// Playwright's build of it, run by another copy of Playwright on this machine where this checkout's names a build that
// isn't here (PW_OTHER, the folder of that playwright-core; nothing is downloaded). Every relay is closed; nothing is
// fetched from anywhere but the Grove's own files.
//
//   npm run build && PW_OTHER=… npm run trial -- trials/pointer-for-typing.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED_LAUNCH, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const pwOther = process.env.PW_OTHER ? await import(`${process.env.PW_OTHER}/index.mjs`) : null;

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const ENGINES = [
  { name: "firefox", type: (pwOther ?? pw).firefox, opts: { headless: true } },
  { name: "chrome", type: pw.chromium, opts: { channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
];

for (const engine of ENGINES) {
  const n = (s) => `${engine.name}: ${s}`;
  const browser = await engine.type.launch(SEALED_LAUNCH(engine.type, engine.opts));
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript(() => {
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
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
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    await ev(() => window.__nswpTest.fps.setEnabled(true));
    await until(() => ev(() => window.__nswpTest.moving() === "intense"), 5000);
    await page.mouse.click(550, 420);
    const taken = await until(() => ev(() => !!document.pointerLockElement), 5000);
    // Firefox takes it again at a key press; a walk forward and back.
    await page.keyboard.press("w");
    await page.keyboard.press("s");
    const stillTaken = await ev(() => !!document.pointerLockElement);
    if (!taken) {
      check(n("the view takes the pointer at a click"), false, { taken });
      continue;
    }
    await ev(() => window.__nswpTest.controls.run("panel-note"));
    const free = await until(() => ev(() => !document.pointerLockElement), 3000);
    check(n("the Note opened while the view holds the pointer: the pointer is let go"), stillTaken && !!free, { stillTaken, free });
    const spot = await until(() => ev(() => { const t = document.querySelector('dialog[aria-label="Write a note"] textarea'); if (!t) return null; const b = t.getBoundingClientRect(); return b.width > 0 ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }), 3000);
    let value = null;
    if (spot) {
      await page.mouse.click(spot.x, spot.y);
      await page.keyboard.type("A note, typed: wasd 123");
      value = await ev(() => document.querySelector('dialog[aria-label="Write a note"] textarea')?.value ?? null);
    }
    check(n("a click into the note's box and typing: the words arrive whole"), value === "A note, typed: wasd 123", { spot, value, locked: await ev(() => !!document.pointerLockElement) });
    check(n("no page errors"), errors.length === 0, errors);
    await ctx.close();
  } finally {
    await browser.close();
  }
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`pointer-for-typing: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`pointer-for-typing: ${Object.keys(results).length} checks, all as expected`);
