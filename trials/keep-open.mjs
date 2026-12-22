// A game a slip of the fingers can't close (nswp-sdk/keep-open; docs/plans/keys-held-while-playing.md, step 2), in
// this checkout's Grove under its built rules, in Chrome and then in Playwright's Firefox and WebKit (WebKit is
// Safari's engine, not Safari). At a desk, the intense way, with a world that means crouch, use, reload and jump:
//   - full screen from the kit's own button: the game's keys held with Escape (Chrome), or the kit's one line saying
//     this browser can't (where Keyboard Lock isn't offered);
//   - crouched on Ctrl, Space jumps, F uses and R reloads, as crouched on C; Ctrl+R, Ctrl+F, Ctrl+S and Ctrl+D are
//     refused (the page is not reloaded); M with Ctrl opens the menu, as M does;
//   - typing in a note's row with the keys held arrives whole, and Ctrl+A there still selects it all;
//   - while a round is played, leaving the page asks first (the browser's own question); through a door it doesn't.
//
// What is real: the Grove as built, its rules, the kit in it, every key press and click, each browser's own
// fullscreen, Keyboard Lock and "Leave site?". Stand-ins: a world's code saying what it means and that a round is
// played (one evaluate each, as a world's code would call them), and that the page has a mouse (a headless browser
// reports none). What a trial can't show: whether Ctrl+W really stays inside the page. A scripted press never reaches
// the browser's own shortcuts, so that is for the owner's own browser. Every relay is closed; nothing is fetched from
// anywhere but the Grove's own files.
//
//   npm run build && npm run trial -- trials/keep-open.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED_LAUNCH, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const pwOther = process.env.PW_OTHER ? await import(`${process.env.PW_OTHER}/index.mjs`) : null;

const WORLD = "https://grove.test";
// This checkout's Grove, or a template world's build (TPL_DIST, its dist), which wires the same parts of the kit itself.
const DIST = process.env.TPL_DIST || join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
// The kit's own list and line, read from its source.
const keepSource = readFileSync(join(NSWP, "packages", "sdk", "src", "keep-open.ts"), "utf8");
const GAME_KEYS = [...keepSource.match(/export const GAME_KEYS = \[([\s\S]*?)\] as const/)[1].matchAll(/"([A-Za-z0-9]+)"/g)].map((m) => m[1]);
const CANT_HOLD_KEYS = keepSource.match(/export const CANT_HOLD_KEYS = "([^"]+)"/)[1];

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const seen = {};

const ENGINES = [
  { name: "chrome", type: pw.chromium, opts: { channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] } },
  // Firefox and WebKit by another copy of Playwright on this machine whose own builds of them are here, where this
  // checkout's names builds that aren't (nothing is downloaded): PW_OTHER, the folder of that playwright-core.
  { name: "firefox", type: (pwOther ?? pw).firefox, opts: { headless: true } },
  { name: "webkit", type: (pwOther ?? pw).webkit, opts: { headless: true } },
];
const only = process.argv[2];

for (const engine of ENGINES.filter((e) => !only || e.name === only)) {
  const n = (s) => `${engine.name}: ${s}`;
  const browser = await engine.type.launch(SEALED_LAUNCH(engine.type, engine.opts));
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
    await ctx.addInitScript(() => {
      // A headless browser has no mouse to report. The page is told it has one, as a desk does: a stand-in.
      const media = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q));
      window.__mark = Math.random();
      window.__pointer = [];
      const exitLock = Document.prototype.exitPointerLock;
      Document.prototype.exitPointerLock = function () { window.__pointer.push("exit asked"); return exitLock.call(this); };
      document.addEventListener("pointerlockchange", () => window.__pointer.push(document.pointerLockElement ? "locked" : "let go"));
      document.addEventListener("pointerlockerror", () => window.__pointer.push("error"));
      window.__asked = [];
      const kb = navigator.keyboard;
      if (kb?.lock) {
        const lock = kb.lock.bind(kb);
        kb.lock = (keys) => { window.__asked.push(`lock ${keys}`); return lock(keys).then(() => window.__asked.push("locked"), (e) => { window.__asked.push(`refused ${e?.name}`); throw e; }); };
      }
      // What became of each Ctrl press, read after every listener of the page's own (bubbling, on the window).
      window.__ctrl = [];
      addEventListener("keydown", (e) => { if (e.ctrlKey && e.code !== "ControlLeft") window.__ctrl.push([e.code, e.defaultPrevented]); });
    });
    const navigations = [];
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== WORLD) {
        if (route.request().isNavigationRequest()) navigations.push(url.origin);
        return route.abort();
      }
      const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    const dialogs = [];
    page.on("dialog", (d) => { dialogs.push(d.type()); void d.dismiss().catch(() => {}); });
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
    const ev = (fn, a) => page.evaluate(fn, a);
    await page.goto(`${WORLD}/`, { timeout: 120000 });
    const ready = await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000);
    if (!ready) {
      check(n("the Grove came up"), false, { errors });
      continue;
    }
    // The world's own code says what can be meant here, and listens; and the kit's lines are kept as they are said.
    await ev(() => {
      window.__heard = [];
      window.__said = [];
      window.__nswpTest.controls.onSay((t) => window.__said.push(t));
      window.__means = window.__nswpTest.controls.means([{ meaning: "crouch" }, { meaning: "use" }, { meaning: "reload" }, { meaning: "jump" }]);
      for (const m of ["crouch", "use", "reload", "jump"]) window.__means.on(m, (v) => window.__heard.push([m, v]));
    });
    const heard = () => ev(() => window.__heard.splice(0));
    // ---- Full screen, from the kit's own button: a real click.
    const button = page.locator("nswp-hud").getByRole("button", { name: "Full screen" });
    await until(() => button.isVisible(), 20000);
    await button.click();
    const filled = await until(() => ev(() => !!document.fullscreenElement), 8000);
    const lockOffered = await ev(() => typeof navigator.keyboard?.lock === "function");
    seen[n("full screen")] = !!filled;
    seen[n("Keyboard Lock offered")] = lockOffered;
    // The intense way: the mouse is the view.
    await ev(() => window.__nswpTest.fps.setEnabled(true));
    await until(() => ev(() => window.__nswpTest.moving() === "intense"), 5000);
    await page.mouse.click(550, 420);
    if (lockOffered) {
      const asked = await until(() => ev(() => (window.__asked.includes("locked") && window.__asked.some((a) => a.startsWith("lock ") && a.includes("KeyW")) ? window.__asked.slice() : null)), 8000);
      const last = (asked ?? []).filter((a) => a.startsWith("lock ")).at(-1) ?? "";
      const keys = last.slice(5).split(",");
      check(n("in full screen at a desk the game's keys are held with Escape, never M"), !!filled && keys.includes("Escape") && keys.includes("KeyW") && keys.includes("KeyR") && !keys.includes("KeyM") && (!GAME_KEYS || GAME_KEYS.every((k) => keys.includes(k))), { filled, asked });
    }
    // ---- Crouched on Ctrl: the other keys count as themselves.
    await heard();
    await page.keyboard.down("Control");
    const crouched = await ev(() => window.__means.is("crouch"));
    await page.keyboard.press("Space");
    await page.keyboard.press("f");
    await page.keyboard.press("r");
    await page.waitForTimeout(200);
    const asWithC = await heard();
    check(n("crouched on Ctrl, Space jumps, F uses and R reloads"), crouched && JSON.stringify(asWithC.filter(([m]) => m !== "crouch")) === JSON.stringify([["jump", true], ["use", true], ["reload", true]]), { crouched, asWithC });
    if (!lockOffered) {
      const said = await ev(() => window.__said.slice());
      check(n("where the keys can't be held, the kit says so once"), filled ? said.filter((t) => t === CANT_HOLD_KEYS).length === 1 : true, { filled, said });
    }
    // The browser's own shortcuts for those keys are refused: not saved, bookmarked, found or reloaded.
    await ev(() => (window.__ctrl.length = 0));
    for (const k of ["s", "d", "f", "r"]) await page.keyboard.press(k);
    await page.waitForTimeout(400);
    const refused = await ev(() => window.__ctrl.slice());
    const same = await ev(() => window.__mark).catch(() => null);
    check(n("crouched on Ctrl, Ctrl+S, Ctrl+D, Ctrl+F and Ctrl+R are refused, and the page isn't reloaded"), JSON.stringify(refused) === JSON.stringify([["KeyS", true], ["KeyD", true], ["KeyF", true], ["KeyR", true]]) && typeof same === "number", { refused, same });
    // M with Ctrl: the menu, as M does.
    await page.keyboard.press("m");
    const menuUp = await until(() => ev(() => window.__nswpTest.hud?.open === true), 3000);
    await page.keyboard.up("Control");
    await page.waitForTimeout(150);
    const stood = await ev(() => !window.__means.is("crouch"));
    check(n("M with Ctrl opens the menu, and Ctrl let go stands"), !!menuUp && stood, { menuUp, stood });
    // ---- Typing with the keys held: the kit's note panel's row (opened by its own control, as the menu's Note row
    // does) gets every key, clicked into and typed for real.
    // From the menu still up (the pointer free), as a visitor opens a note from its row.
    await ev(() => window.__nswpTest.controls.run("panel-note"));
    const spot = await until(() => ev(() => { let found = null; const walk = (root) => { for (const el of root.querySelectorAll("*")) { if (!found && el.tagName === "INPUT" && el.type === "text" && el.placeholder !== "Write to the room") { const b = el.getBoundingClientRect(); if (b.width > 0) found = { x: b.x + b.width / 2, y: b.y + b.height / 2 }; } if (el.shadowRoot) walk(el.shadowRoot); } }; walk(document); return found; }), 5000);
    const typed = "wasd, then crouch: 123";
    let value = null;
    let afterSelectAll = null;
    if (spot) {
      await page.mouse.click(spot.x, spot.y);
      seen[n("focus after the click")] = await ev(() => { let a = document.activeElement; const path = [a?.tagName]; while (a?.shadowRoot?.activeElement) { a = a.shadowRoot.activeElement; path.push(a.tagName); } return { path, locked: !!document.pointerLockElement, pointer: window.__pointer.slice() }; });
      await page.keyboard.type(typed);
      const read = () => ev(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a?.value ?? null; });
      value = await read();
      await page.keyboard.press("Control+a");
      await page.keyboard.type("x");
      afterSelectAll = await read();
    }
    const stillFilled = await ev(() => !!document.fullscreenElement);
    const keysStill = lockOffered ? await ev(() => window.__asked.at(-1)) : null;
    check(n("typing in a note's row with the keys held arrives whole, and Ctrl+A still selects it"), !!spot && value === typed && afterSelectAll === "x" && (!filled || stillFilled), { spot, value, afterSelectAll, stillFilled, keysStill });
    // ---- While a round is played, leaving asks first; through a door it doesn't.
    await ev(() => window.__nswpTest.controls.setPlaying(true));
    await page.close({ runBeforeUnload: true });
    await page.waitForTimeout(1500);
    const asked = dialogs.slice();
    const open = !page.isClosed();
    check(n("while a round is played, leaving asks first (the browser's own question)"), asked.includes("beforeunload") && open, { dialogs: asked, open });
    if (open) {
      dialogs.length = 0;
      const doors = await ev(() => (window.__nswpTest.doors?.() ?? window.__nswpTest.portals()).length);
      navigations.length = 0;
      await ev(() => void window.__nswpTest.goThrough(0));
      // The page went on to the visitor's Airlock (refused here, as every other address is).
      const went = !!(await until(() => navigations.length > 0, 20000));
      await page.waitForTimeout(800);
      check(n("through a door, with the round still played, nothing asks"), doors > 0 && went && !dialogs.includes("beforeunload"), { doors, went, dialogs: dialogs.slice() });
    }
    check(n("no page errors"), errors.length === 0, errors);
    await ctx.close();
  } finally {
    await browser.close();
  }
}
console.log(JSON.stringify({ results, seen }, null, 1));
if (fail.length) {
  console.error(`keep-open: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`keep-open: ${Object.keys(results).length} checks, all as expected`);
