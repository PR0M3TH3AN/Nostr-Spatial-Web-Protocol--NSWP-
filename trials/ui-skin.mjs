// A world's skin, drawn by the kit (protocol/11-the-visitors-console.md, "A world's skin"; docs/plans/worlds-skin-their-ui.md):
// the three levels (full, restyled, own) at a desk, on a phone and in a made-up Quest 3, each with a picture, and each
// way back to the console from `own`, where only the mark is drawn: the mark clicked or tapped, the menu's key, the
// summons (the key left of 1, two fingers held, B held), and a world's own button (`controls.openMenu`). Then the
// visitor's own look in every world (D2), turned on from its row. Pictures in SHOTS/ui-skin/ (never committed).
//
// Sealed: no host resolves, every request answered here, no relay answered. Real: the Grove as built, the kit.
// Made up: the phone (Chrome's touch emulation, raw touches), the headset and its buttons (iwer).
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/ui-skin.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";

setTimeout(() => {
  console.error("ui-skin: gave up after 6 minutes");
  process.exit(2);
}, 6 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.localhost";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

/** The three levels, as a world.json would say them. Orange and square, mono type, bold icons, the bar on top. */
const LEVELS = {
  full: { hud: "full", skin: { accent: "#ff9f1c", corners: "square", type: "mono" } },
  restyled: { hud: "restyled", skin: { accent: "#ff9f1c", glass: "#101418", corners: "square", type: "mono", icons: "bold", bar: "top", size: 1.1, pieces: { console: { glass: "#f3efe4", ink: "#1d1d1d", accent: "#b85c00" } } } },
  own: { hud: "own", skin: { accent: "#ff9f1c", corners: "square", type: "mono", icons: "bold" }, mark: { corner: "bottom-left", dim: 0.5 } },
};

const shots = join(SHOTS, "ui-skin");
mkdirSync(shots, { recursive: true });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A sealed context on the Grove: the world's own files, the Grove's items, and nothing else anywhere. */
const open = async (mode) => {
  const phone = mode === "touch";
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: phone ? { width: 390, height: 760 } : { width: 1100, height: 700 }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  if (mode === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
  else await ctx.addInitScript(() => { window.__nswpTrial = { gate: true }; });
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
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true), 60000);
  return { ctx, page, errors, until, ev };
};

/** What the flat HUD draws now: its level, the bar and where, the mark, corners and type, and whether the sheet is open. */
const hudNow = (ev) =>
  ev(() => {
    const host = document.querySelector("nswp-hud");
    const r = host.shadowRoot;
    const shown = (el) => !!el && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" && el.getBoundingClientRect().width > 0;
    const bar = r.querySelector(".bar");
    const quiet = r.querySelector(".quiet");
    const sheet = r.querySelector(".sheet");
    const menu = r.querySelector(".menu");
    const box = (el) => (el ? (({ x, y, width, height }) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(width), h: Math.round(height) }))(el.getBoundingClientRect()) : null);
    return {
      hud: host.dataset.hud,
      bar: shown(bar),
      barBox: box(bar),
      barTop: host.hasAttribute("data-bar-top"),
      barRadius: bar ? getComputedStyle(bar).borderTopLeftRadius : null,
      quiet: shown(quiet),
      quietBox: box(quiet),
      quietOpacity: quiet ? Number(getComputedStyle(quiet).opacity) : null,
      menuShown: shown(menu),
      font: getComputedStyle(menu ?? host).fontFamily,
      open: !!sheet && !sheet.hidden,
      sheetRadius: sheet ? getComputedStyle(sheet).borderTopLeftRadius : null,
      sheetFont: sheet ? getComputedStyle(sheet).fontFamily : null,
      sheetGlass: sheet ? getComputedStyle(sheet).getPropertyValue("--glass").trim() : null,
      vw: innerWidth,
      vh: innerHeight,
    };
  });

/** Set a level as a world would, and mean an action where it is `own`, so the bar steps aside (D1). */
const setLevel = async (ev, level) => {
  await ev(([ui, own]) => {
    const c = window.__nswpTest.controls;
    window.__trialMeans?.done();
    window.__trialMeans = own ? c.means([{ meaning: "use", says: "Use" }]) : null;
    c.setSkin(ui);
  }, [LEVELS[level], level === "own"]);
};

try {
  // ------------------------------------------------------------------ at a desk
  {
    const { ctx, page, errors, until, ev } = await open("desk");
    for (const level of ["full", "restyled", "own"]) {
      await setLevel(ev, level);
      await page.waitForTimeout(400);
      const h = await hudNow(ev);
      await page.screenshot({ path: join(shots, `desk-${level}.png`) });
      if (level === "full") check("desk full: the bar below, round corners, the kit's type", h.hud === "full" && h.bar && !h.barTop && h.barRadius !== "0px" && !/mono/i.test(h.font), h);
      if (level === "restyled") check("desk restyled: square corners, mono type, the bar along the top", h.hud === "restyled" && h.bar && h.barTop && h.barRadius === "0px" && /mono/i.test(h.font) && h.barBox.y < h.vh / 2, h);
      if (level === "own") check("desk own: no bar, only the mark, bottom left, dimmed", h.hud === "own" && !h.bar && h.quiet && h.quietBox.x < 100 && h.quietBox.y > h.vh / 2 && Math.abs(h.quietOpacity - 0.5) < 0.05, h);
    }
    // The ways back from own. The mark, clicked by a real mouse.
    const q = (await hudNow(ev)).quietBox;
    await page.mouse.click(q.x + q.w / 2, q.y + q.h / 2);
    check("desk own: the mark clicked opens the console", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(shots, "desk-own-mark-opens.png") });
    const sheet = await hudNow(ev);
    check("desk own: the console is drawn in the skin (square, mono)", sheet.sheetRadius === "0px" && /mono/i.test(sheet.sheetFont ?? ""), sheet);
    await page.keyboard.press("Escape");
    await until(async () => !(await hudNow(ev)).open, 3000);
    // The menu's key, M.
    await page.keyboard.press("m");
    check("desk own: the menu's key opens it", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    await page.keyboard.press("Escape");
    await until(async () => !(await hudNow(ev)).open, 3000);
    // The summons, the key left of 1.
    await page.keyboard.press("Backquote");
    check("desk own: the summons (the key left of 1) opens it", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    await page.keyboard.press("Backquote");
    await until(async () => !(await hudNow(ev)).open, 3000);
    // A world's own button: controls.openMenu.
    await ev(() => window.__nswpTest.controls.openMenu());
    check("desk own: a world's own button (openMenu) opens it", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    await page.keyboard.press("Escape");
    await until(async () => !(await hudNow(ev)).open, 3000);

    // The visitor's own look in every world (D2), from its row, on a restyled world: the kit's own look, the bar below.
    await setLevel(ev, "restyled");
    await page.keyboard.press("m");
    await until(async () => (await hudNow(ev)).open, 3000);
    const lookTab = page.locator("nswp-hud").getByRole("tab", { name: /Display/ }).first();
    await lookTab.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    const tabBox = await lookTab.boundingBox().catch(() => null);
    if (tabBox) await page.mouse.click(tabBox.x + tabBox.width / 2, tabBox.y + tabBox.height / 2);
    const row = page.locator("nswp-hud").getByRole("button", { name: /Use BitPortal's look in every world/ }).first();
    await until(() => row.isVisible(), 3000);
    await row.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    const rowBox = await row.boundingBox().catch(() => null);
    if (rowBox) await page.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(shots, "desk-own-look-on.png") });
    const mine = await hudNow(ev);
    const travels = await ev(() => window.__nswpTest.controls.view().looks);
    check("desk: the visitor's own look drops the skin (round, the kit's type, the bar below)", !!rowBox && !mine.barTop && mine.sheetRadius !== "0px" && !/mono/i.test(mine.sheetFont ?? "") && Object.keys(travels.whole).length === 0, { rowBox, mine, travels });
    // Found again: the sheet is drawn in other type and size now, so the row has moved.
    await row.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
    const again = await row.boundingBox().catch(() => null);
    if (again) await page.mouse.click(again.x + again.width / 2, again.y + again.height / 2);
    await page.waitForTimeout(400);
    const back = await hudNow(ev);
    const said = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "look")?.items.find((i) => i.id === "look-own")?.on);
    check("desk: turned off, the world's skin is drawn again", !!again && said === false && back.barTop === true && back.sheetRadius === "0px", { again, said, back });
    check("desk: nothing thrown", errors.length === 0, errors);
    await ctx.close();
  }

  // ------------------------------------------------------------------ on a phone
  {
    const { ctx, page, errors, until, ev } = await open("touch");
    const cdp = await ctx.newCDPSession(page);
    const touch = async (points) => cdp.send("Input.dispatchTouchEvent", { type: points.length ? "touchStart" : "touchEnd", touchPoints: points.map(([x, y], i) => ({ x, y, id: i + 1 })) });
    for (const level of ["full", "restyled", "own"]) {
      await setLevel(ev, level);
      await page.waitForTimeout(400);
      const h = await hudNow(ev);
      await page.screenshot({ path: join(shots, `touch-${level}.png`) });
      if (level === "full") check("phone full: the bar, round corners", h.hud === "full" && h.bar && !h.barTop && h.barRadius !== "0px", h);
      if (level === "restyled") check("phone restyled: square corners, mono, the bar along the top, under the name and mark", h.hud === "restyled" && h.bar && h.barTop && h.barRadius === "0px" && /mono/i.test(h.font) && h.barBox.y < h.vh / 3 && h.barBox.y > 50, h);
      if (level === "own") check("phone own: no bar on a touch screen too (D1), only the mark, bottom left", h.hud === "own" && !h.bar && h.quiet && h.quietBox.x < 100 && h.quietBox.y > h.vh / 2, h);
    }
    // The mark, tapped.
    const q = (await hudNow(ev)).quietBox;
    await page.touchscreen.tap(q.x + q.w / 2, q.y + q.h / 2);
    check("phone own: the mark tapped opens the console", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(shots, "touch-own-mark-opens.png") });
    await page.touchscreen.tap(q.x + q.w / 2, q.y + q.h / 2);
    await until(async () => !(await hudNow(ev)).open, 3000);
    if ((await hudNow(ev)).open) await page.keyboard.press("Escape");
    // The summons: two fingers held still, on the world.
    const mid = [195, 330];
    await touch([[mid[0] - 40, mid[1]], [mid[0] + 40, mid[1]]]);
    await page.waitForTimeout(900);
    await touch([]);
    check("phone own: the summons (two fingers held) opens it", await until(async () => (await hudNow(ev)).open, 3000), await hudNow(ev));
    check("phone: nothing thrown", errors.length === 0, errors);
    await ctx.close();
  }

  // ------------------------------------------------------------------ in a headset
  {
    const { ctx, page, errors, until, ev } = await open("headset");
    const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
    const presenting = () => ev(() => window.__nswpTest.state.xr === "presenting");
    for (let tries = 0; tries < 3 && !(await presenting()); tries++) {
      await until(() => enter.isVisible(), 30000);
      const box = await enter.boundingBox();
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await until(presenting, 20000);
    }
    check("headset: a session starts in the made-up headset", await presenting(), await ev(() => window.__nswpTest.state.xr));
    const said = () => ev(() => window.__nswpTest.console.describe());
    const hold = async (side, id, ms) => {
      await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]);
      await page.waitForTimeout(ms);
      await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]);
      await page.waitForTimeout(350);
    };
    // The console up for each level's picture, by the summons, and its look read from the controls.
    for (const level of ["full", "restyled", "own"]) {
      await setLevel(ev, level);
      await page.waitForTimeout(500);
      const closed = await said();
      if (level === "own") check("headset own: nothing of the client's until called (no Menu, no wrist)", closed.buttons.length === 0 && !closed.open, closed);
      else check(`headset ${level}: the Menu button is there`, closed.buttons.includes("Menu"), closed);
      await page.screenshot({ path: join(shots, `headset-${level}-closed.png`) });
      await hold("right", "b-button", 900);
      const opened = await until(async () => (await said()).open && (await said()), 4000);
      check(`headset ${level}: the summons (B held) opens the console`, !!opened, await said());
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(shots, `headset-${level}-open.png`) });
      const looks = await ev(() => window.__nswpTest.controls.view().looks);
      if (level === "restyled") check("headset restyled: the console's piece look (pale glass) is what it is drawn from", looks.pieces.console?.glass === "#f3efe4" && looks.whole.corners === "square", looks);
      await hold("right", "b-button", 900);
      await until(async () => !(await said()).open, 4000);
    }
    check("headset: nothing thrown", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results, pictures: shots }, null, 2));
if (fail.length) {
  console.error(`ui-skin: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log("ui-skin: all passed");
