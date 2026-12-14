// A world's page under a client refuses the browser's Ctrl shortcuts for the game's keys (nswp-sdk/keep-open,
// `refuseShortcuts`), in this checkout's Grove under its built rules, shown in a frame of another page standing in for
// a client's (BitPortal's finding: with the world's frame focused, Ctrl+R reached the world's page, and reloaded the
// shell). In Chrome, at a casual desk, with the world meaning crouch:
//   - in the frame, the refusing alone runs: the world asks nothing before leaving and holds no keys (those are the
//     client page's);
//   - Ctrl+R, Ctrl+F, Ctrl+S and Ctrl+D pressed into the focused frame are refused, and the page above isn't reloaded;
//   - typing in a box in the frame keeps Ctrl+A;
//   - with nothing meant and no round played, nothing is refused.
//
// What is real: the Grove as built, its rules, the kit, a real frame of another origin, every click and key. Stand-ins:
// the page above (a plain page with the frame at BitPortal's address, served by this script, not BitPortal's shell), and the world's code meaning crouch. A scripted
// press never reaches the browser's own shortcuts, so "refused" is what the world's page did with the press; whether
// Chrome's Keyboard Lock in the client page's full screen also covers presses inside the frame isn't seen here. Every
// relay is closed; nothing is fetched from anywhere but the Grove's own files.
//
//   npm run build && npm run trial -- trials/keep-open-frame.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, HOST, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// The client page's address: the one the Grove's own rules let frame it (frame-ancestors). Served by this script,
// never fetched from the real one.
const ABOVE = "https://portal.bitblocks.network";
const WORLD = `https://${HOST}:4394`;
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`keep-open-frame: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(HOST), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    const media = window.matchMedia.bind(window);
    window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
    window.__mark = Math.random();
    // What became of each Ctrl press in this page, read after the page's own listeners.
    window.__ctrl = [];
    addEventListener("keydown", (e) => { if (e.ctrlKey && e.code !== "ControlLeft") window.__ctrl.push([e.code, e.defaultPrevented, e.target?.tagName ?? ""]); });
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === ABOVE) return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><title>a client's page</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe src="${WORLD}/" allow="fullscreen; autoplay; clipboard-write"></iframe>` });
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${ABOVE}/`, { timeout: 120000 });
  const frame = await until(() => page.frames().find((f) => f.url().startsWith(WORLD)) ?? null, 30000);
  const fev = (fn, a) => frame.evaluate(fn, a);
  await until(() => fev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
  const markAbove = await page.evaluate(() => window.__mark);
  // The world's code means something a desk key gives: the game's keys are in use.
  await fev(() => { window.__means = window.__nswpTest.controls.means([{ meaning: "crouch", says: "Crouch" }]); });
  const kept = await fev(() => window.__nswpTest.keepOpen?.() ?? null);
  check("in the frame the refusing alone runs: nothing held, nothing asked (the client page's to do)", !!kept && kept.refusing === true && kept.holding === false, kept);
  // Focus in the frame: a real click on the world's view.
  await page.mouse.click(550, 420);
  await fev(() => (window.__ctrl.length = 0));
  for (const k of ["r", "f", "s", "d"]) await page.keyboard.press(`Control+${k}`);
  await page.waitForTimeout(400);
  const refused = await fev(() => window.__ctrl.map(([c, p]) => [c, p]));
  const sameAbove = await page.evaluate(() => window.__mark).catch(() => null);
  check("Ctrl+R, Ctrl+F, Ctrl+S and Ctrl+D into the focused frame are refused, and the page above isn't reloaded", JSON.stringify(refused) === JSON.stringify([["KeyR", true], ["KeyF", true], ["KeyS", true], ["KeyD", true]]) && sameAbove === markAbove, { refused, sameAbove, markAbove });
  // A box in the frame: the kit's note, from its own control; Ctrl+A in it is the visitor's.
  await fev(() => window.__nswpTest.controls.run("panel-note"));
  const box = await until(() => fev(() => { const t = document.querySelector('dialog[aria-label="Write a note"] textarea'); if (!t) return null; const b = t.getBoundingClientRect(); return b.width > 0 ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }), 5000);
  let typed = null;
  if (box) {
    const off = await frame.frameElement().then((el) => el.boundingBox());
    await page.mouse.click(off.x + box.x, off.y + box.y);
    await page.keyboard.type("abc");
    await fev(() => (window.__ctrl.length = 0));
    await page.keyboard.press("Control+a");
    await page.keyboard.type("x");
    typed = await fev(() => ({ value: document.querySelector('dialog[aria-label="Write a note"] textarea')?.value, ctrl: window.__ctrl.slice() }));
    await page.keyboard.press("Escape");
  }
  check("typing in a box in the frame keeps Ctrl+A", !!typed && typed.value === "x" && typed.ctrl.every(([, p]) => p === false), { box, typed });
  // Nothing meant, no round: nothing refused.
  await fev(() => window.__means.done());
  await page.mouse.click(550, 420);
  await fev(() => (window.__ctrl.length = 0));
  await page.keyboard.press("Control+s");
  await page.waitForTimeout(200);
  const free = await fev(() => window.__ctrl.map(([c, p]) => [c, p]));
  check("with nothing meant and no round played, nothing is refused", JSON.stringify(free) === JSON.stringify([["KeyS", false]]), free);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`keep-open-frame: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`keep-open-frame: ${Object.keys(results).length} checks, all as expected`);
