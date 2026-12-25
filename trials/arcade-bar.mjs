// The Arcade's bar, in every form (spec §21.3; the owner, 2026-11-30: "all worlds should have the same HUD with user
// pinned items traveling across worlds seamlessly"). The Arcade asks for the kit's quiet level, which is now drawn as
// every world is, with its bar, its card and "Keep this tab on your bar"; quiet means only that the keyboard is the
// world's. The bar steps aside only while a round is being played (the Arcade's run, from the first lantern caught
// to the last, or to "Start the run again"): one mark in the world's corner, a line by it saying the menu is behind
// it, and the bar is back the moment the round ends. On a phone too, the mark floats alone through a round, and a tap
// on it brings the whole HUD up, bar and all (the owner, 2026-12-09, "One HUD on every device", which takes the place
// of 2026-11-24's "the bar stays on a phone").
//
// What is real: this checkout's own build of the Arcade (sites/arcade/dist, so run `npm run build` first), opened by
// its address in a real Chrome, once as a phone (a touch screen, its main pointer a finger, real taps) and once at
// a desk (a mouse). A round is begun as a visitor begins it, by walking into a lantern: the trial steps the visitor
// about where a lantern drifts until one is caught. Nothing is fetched from anywhere else, and no relay is reached.
//
//   npm run build && node trials/arcade-bar.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { mkdirSync } from "node:fs";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://arcade.test";
const DIST = join(NSWP, "sites", "arcade", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webp": "image/webp", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got };
  if (!ok) fail.push(name);
};

const SOFTWARE = process.argv.includes("--software");
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(SOFTWARE ? [] : ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"])] });
const sockets = new Set();
const open = async (o) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...o });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    sockets.add(new URL(ws.url()).host);
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && document.querySelector("nswp-hud"), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  return { ctx, page };
};

/** Everything this trial reads of the menu, in one go. */
const read = (page) =>
  page.evaluate(() => {
    const root = document.querySelector("nswp-hud").shadowRoot;
    const host = document.querySelector("nswp-hud");
    const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && getComputedStyle(e).display !== "none";
    const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
    const bar = root.querySelector(".bar");
    const keys = bar ? [...bar.querySelectorAll("button")].filter(seen) : [];
    // A key can be pressed where it is what is on top at its middle.
    const pressable = keys.filter((k) => { const b = k.getBoundingClientRect(); const top = root.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return top === k || k.contains(top); });
    const sheet = root.querySelector("section.sheet");
    const pin = root.querySelector(".pin-it");
    return {
      presence: host.dataset.presence,
      touch: matchMedia("(pointer: coarse)").matches,
      bar: seen(bar) ? box(bar) : null,
      keys: keys.length,
      pressable: pressable.length,
      // The first key that keeps the visitor here: the place's own keys lead the bar (Cyberspace, Home, Leave), and a
      // press of those goes, which would end the trial's page.
      firstKey: (() => {
        const label = (k) => (k.getAttribute("aria-label") || k.textContent || "").trim().slice(0, 30);
        const k = pressable.find((k) => !/Cyberspace|Home|Leave|Join|Back/i.test(label(k))) ?? null;
        return k ? { box: box(k), label: label(k) } : null;
      })(),
      mark: seen(root.querySelector(".quiet")) ? box(root.querySelector(".quiet")) : null,
      card: seen(root.querySelector(".id")),
      menuButton: seen(root.querySelector(".menu")),
      sheetUp: !!sheet && !sheet.hidden,
      sheet: sheet && !sheet.hidden ? box(sheet) : null,
      pin: seen(pin),
      cover: window.__nswpTest.hud.cover?.() ?? null,
      height: innerHeight,
    };
  });

/** Walk into a lantern, as a visitor does: stepped about its home, where it drifts, until it is caught. */
const catchOne = async (page) => {
  const home = await page.evaluate(() => window.__nswpTest.state.lantern0);
  const spots = [];
  for (let dx = -1.4; dx <= 1.41; dx += 0.7) for (let dz = -1.4; dz <= 1.41; dz += 0.7) spots.push([home[0] + dx, home[1] + dz]);
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    for (const [x, z] of spots) {
      await page.evaluate(([x, z]) => window.__nswpTest.teleport(x, z), [x, z]);
      await page.waitForTimeout(60);
      if ((await page.evaluate(() => window.__nswpTest.state.caught)) >= 1) return true;
    }
  }
  return false;
};
/** The line that says where the menu went, and whether it stands by the sign: under it, near it, inside the view. */
const bySign = (page) => page.evaluate(() => {
  const root = document.querySelector("nswp-hud").shadowRoot;
  const [line, sign] = [".by-sign", ".quiet"].map((q) => root.querySelector(q)?.getBoundingClientRect());
  if (!line?.width) return null;
  return { words: root.querySelector(".by-sign").textContent, line: [line.x, line.y, line.right, line.bottom].map(Math.round), sign: [sign.x, sign.y, sign.right, sign.bottom].map(Math.round),
    beside: sign.width > 0 && line.y >= sign.bottom && line.y - sign.bottom < 24 && line.x < sign.right && line.right > sign.x && line.x >= 0 && line.right <= innerWidth };
});

try {
  // ---- A phone: a touch screen, its main pointer a finger.
  {
    const { ctx, page } = await open({ viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    const down = await read(page);
    results["on a phone, with the menu down"] = down;
    check("on a phone, the Arcade (quiet) is drawn as every world is, and the device's main pointer is a finger", down.presence === "full" && down.touch === true && (await page.evaluate(() => window.__nswpTest.controls.view().level)) === "quiet", { presence: down.presence, touch: down.touch });
    check("on a phone, the Arcade has its bar, with its keys seen", !!down.bar && down.keys > 0, { bar: down.bar, keys: down.keys });
    check("on a phone, every key of the bar is what is on top at its middle: nothing lies over it", down.keys > 0 && down.pressable === down.keys, { keys: down.keys, pressable: down.pressable });
    check("on a phone, the world's card is there, as in every world", down.card === true, { card: down.card, mark: down.mark, menuButton: down.menuButton });
    check("on a phone, what the menu says it covers counts the bar, from its top to the foot of the screen", !!down.cover && !!down.bar && down.cover.bottom === down.height - down.bar[1], { cover: down.cover, bar: down.bar, height: down.height });
    // A real tap on a key of the bar is a press of it.
    if (down.firstKey) {
      await page.evaluate(() => {
        window.__tapped = 0;
        const root = document.querySelector("nswp-hud").shadowRoot;
        for (const k of root.querySelectorAll(".bar button")) k.addEventListener("click", () => window.__tapped++, true);
      });
      const [l, t, r, b] = down.firstKey.box;
      await page.touchscreen.tap((l + r) / 2, (t + b) / 2);
      await page.waitForTimeout(400);
      check(`on a phone, a tap on a key of the bar ("${down.firstKey.label}") is a press of it`, (await page.evaluate(() => window.__tapped)) === 1, await page.evaluate(() => window.__tapped));
      // Whatever that key did (a sheet, a chat), put away again for what follows.
      await page.evaluate(() => { window.__nswpTest.hud.setOpen(false); window.__nswpTest.hud.setChatOpen?.(false); });
      await page.waitForTimeout(300);
    }
    // A round, begun by walking into a lantern: on a phone the bar stays, and the corner mark is there to bring the
    // menu up.
    check("on a phone, a lantern is caught, and the round has begun", await catchOne(page), await page.evaluate(() => window.__nswpTest.state.caught));
    const playing = await read(page);
    results["on a phone, while a round is played"] = playing;
    check("on a phone, while a round is played, the mark floats alone: no bar until a tap", playing.presence === "quiet" && !playing.bar && !!playing.mark, { presence: playing.presence, bar: playing.bar, mark: playing.mark });
    // The menu brought up by a tap on the corner mark: the sheet stands above the bar.
    const mark = playing.mark;
    if (mark) {
      await page.touchscreen.tap((mark[0] + mark[2]) / 2, (mark[1] + mark[3]) / 2);
      await page.waitForFunction(() => window.__nswpTest.hud.open === true, null, { timeout: 5000 }).catch(() => undefined);
      await page.waitForTimeout(500);
    }
    const up = await read(page);
    results["on a phone, with the menu up"] = up;
    check("on a phone, a tap on the corner mark brings the menu up, and the bar with it", up.sheetUp && !!up.bar, { sheetUp: up.sheetUp, bar: up.bar });
    check("on a phone, the sheet's foot stands above the bar: the bar is not under the sheet", !!up.sheet && !!up.bar && up.sheet[3] <= up.bar[1], { sheet: up.sheet, bar: up.bar });
    check('on a phone, "Keep this tab on your bar" is offered: there is a bar to keep it on', up.pin === true, up.pin);
    // The menu's button is the mark with no words, and on a touch screen no hint shows, even after a tap on it: the
    // one shown, the arch now that the HUD is up (a hidden element's innerText is its whole text, shown or not).
    const markHint = await page.evaluate(() => { const root = document.querySelector("nswp-hud").shadowRoot; const b = [root.querySelector("button.quiet"), root.querySelector("button.menu")].find((e) => e && getComputedStyle(e).display !== "none"); const h = b.querySelector(".hint"); return { words: b.innerText.trim(), hint: h && getComputedStyle(h).display !== "none" }; });
    check("on a phone, the menu's button has no words, and no hint shows after a tap on it", markHint.words === "" && markHint.hint === false, markHint);
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, "arcade-bar-phone.png") }).catch(() => undefined);
    await ctx.close();
  }

  // ---- A desk: a mouse. The same console as every world, the keyboard the Arcade's; the bar aside for a round.
  {
    const { ctx, page } = await open({ viewport: { width: 1100, height: 700 } });
    // Where they arrived, clear of every lantern's path: they go back there before starting the run again.
    const arrived = await page.evaluate(() => window.__nswpTest.where());
    const down = await read(page);
    results["at a desk, with the menu down"] = down;
    check("at a desk, the Arcade (quiet) is drawn as every world is: the bar, the card and the Menu button, no corner mark", down.presence === "full" && !!down.bar && down.card && down.menuButton && !down.mark, { presence: down.presence, bar: down.bar, card: down.card, menuButton: down.menuButton, mark: down.mark });
    check("at a desk, the keyboard is the Arcade's: the bar's number keys, M and T are off", JSON.stringify(await page.evaluate(() => window.__nswpTest.controls.view().keys)) === JSON.stringify({ menu: null, hotbar: false, chat: null }), await page.evaluate(() => window.__nswpTest.controls.view().keys));
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true));
    await page.waitForTimeout(500);
    const up = await read(page);
    check('at a desk, "Keep this tab on your bar" is offered: there is a bar to keep it on', up.sheetUp && up.pin === true, { sheetUp: up.sheetUp, pin: up.pin });
    await page.evaluate(() => window.__nswpTest.hud.setOpen(false));
    await page.waitForTimeout(300);
    // A round, begun by walking into a lantern: the bar and the card step aside, one mark in the Arcade's corner.
    check("at a desk, a lantern is caught, and the round has begun", await catchOne(page), await page.evaluate(() => window.__nswpTest.state.caught));
    await page.waitForTimeout(400);
    const playing = await read(page);
    results["at a desk, while a round is played"] = playing;
    check("at a desk, while a round is played, the bar and the card step aside, and one mark sits in the corner", playing.presence === "quiet" && !playing.bar && !playing.card && !!playing.mark, { presence: playing.presence, bar: playing.bar, card: playing.card, mark: playing.mark });
    check("at a desk, the mark is in the Arcade's corner, top right", !!playing.mark && playing.mark[2] > 1000 && playing.mark[1] < 100, playing.mark);
    const where = await bySign(page);
    check("and a line under the sign says the menu is behind it", where?.words === "Your menu is behind this sign, top right." && where.beside, where);
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, "arcade-bar-desk-playing.png") }).catch(() => undefined);
    // The round is over ("Start the run again"): the bar is back at once. They step back to where they arrived first:
    // the run again brings every lantern back, and one passing where they stand would be caught at once and begin
    // the next round, as it should (which this trial once read as the bar not coming back).
    await page.evaluate(([x, z]) => window.__nswpTest.teleport(x, z), arrived);
    await page.waitForTimeout(200);
    await page.evaluate(() => window.__nswpTest.controls.run("again"));
    await page.waitForTimeout(400);
    const after = await read(page);
    results["at a desk, caught after starting again"] = await page.evaluate(() => window.__nswpTest.state.caught);
    check("at a desk, the round over, the bar and the card are back at once", after.presence === "full" && !!after.bar && after.card === true && !after.mark, { presence: after.presence, bar: after.bar, card: after.card, mark: after.mark });
    await page.screenshot({ path: join(SHOTS, "arcade-bar-desk.png") }).catch(() => undefined);
    await ctx.close();
  }
} finally {
  await browser.close();
}
results["relays asked for, and answered here with nothing"] = [...sockets];
console.log(JSON.stringify(results, null, 2));
if (fail.length) {
  console.error(`\nFAILED: ${fail.length} of ${Object.values(results).filter((r) => r === "ok" || r?.failed !== undefined).length}\n- ${fail.join("\n- ")}`);
  process.exit(1);
}
console.log(`\nall ${Object.values(results).filter((r) => r === "ok").length} checks passed`);
