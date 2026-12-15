// The game standard, run (docs/world-owned-interface.md; Astra's recommendation of 2026-12-14, item 1 of
// docs/backlog/game-port-lessons-astra.md): a game with its own interface, at a desk, on a phone and in a made-up
// headset, pressed by real mouse clicks, keys, taps and triggers. By default the game is our own reference,
// trials/game-example/game.js, drawn over this checkout's Gallery. With GAME_DIST (and GAME_ORIGIN, its address) it is
// another world's build, served under its own content rules: its interface marked `data-nswp-game` on its root and
// `data-nswp-game-panel` on each panel (the standard's "Checks" section), and the rows that read the reference
// game's own state are left out and said so. A build with no `data-nswp-game` whose world menu has tabs
// (`worldMenu({ tabs })`, the template's example game) is a game whose menu the kit draws: it is found by those tabs
// and gets the kit-menu rows below instead.
//
// The rows, each a check:
//   Arrive: the game's front page, BitPortal's arch quiet and reachable, no tile beside it, no sheet.
//   Play: the kit's bar steps aside.
//   The summons (the key left of 1; two fingers held still on a phone): the game's own menu, never BitPortal's; again,
//     back to play.
//   Escape in play: the game's pause, never BitPortal's sheet.
//   The arch: BitPortal's menu, the game's mark in the arch's spot, every game panel hidden, held keys let go, play
//     suspended. Back by the mark, by Close and by Escape: the same panel, scroll and focus, the arch back.
//   The saves panel's Sign in: the kit's own sign-in, and no password field of the game's anywhere.
//   A reload: the front page again, nothing of BitPortal's over it.
//   The headset: the arch alone on the forearm opens BitPortal's menu with the game hidden; the arch's spot goes back.
// A game whose menu the kit draws, the kit-menu rows:
//   Arrive: the arch quiet and reachable, the game's tile beside it, no sheet.
//   The summons: the game's own tab, never BitPortal's; again, put away. Escape puts it away.
//   The arch: BitPortal's menu, never the game's tab; again, put away. The game's tile: its own tab.
//   Its Sign in row, if it has one: in sight without a scroll, and the kit's own sign-in, no password field anywhere.
//   A reload: nothing of BitPortal's over it.
//   The headset: palm up, the arch and the game's tile on the forearm; the tile opens the game's tab there, the arch
//     BitPortal's menu, and the arch again puts it away.
// Pictures go to SHOTS (game-standard-*.png). Sealed: nothing but this machine's own address resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/game-standard.mjs
//   GAME_DIST=<a world's dist> GAME_ORIGIN=https://<its address> npm run trial -- trials/game-standard.mjs
//   (the template's example game: in a template checkout, src/scene.ts set to the game, npm run build, GAME_DIST=its dist)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const THREE = await import(`${NSWP}/node_modules/three/build/three.module.js`);
/** A ray's turn in the room from its yaw, pitch and roll, in degrees: as arm-up.test.ts makes them. */
const rayTurn = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, (roll * Math.PI) / 180, "YXZ")).toArray();

const WORLD = process.env.GAME_ORIGIN ?? "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = process.env.GAME_DIST ?? join(NSWP, "sites", "gallery", "dist");
// Our own reference game over the Gallery, unless another world's build is named: then its own interface is checked.
const OURS = !process.env.GAME_DIST;
/** Another world's game whose menu the kit draws (no `data-nswp-game`, a world menu with tabs): read from its first page. */
let KIT = false;
let KIT_READ = false;
const GAME = readFileSync(join(NSWP, "trials", "game-example", "game.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error(OURS ? "Build the Gallery first: node scripts/build-sites.mjs gallery" : `No index.html in ${DIST}`);
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const XR_INIT = `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a));`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const skipped = [];
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("game-standard: out of time");
  process.exit(2);
}, 420000);
timer.unref();
const errors = [];
const elsewhere = new Set();
let signInAsked = 0;

/** A page of the world in a context of its own, started, with the reference game drawn where it is ours. */
async function open(opts, xr = false) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...opts });
  if (xr) await ctx.addInitScript(XR_INIT);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    // The signer's own sign-in page, asked for (a window of its own at a desk): counted, and refused by the seal.
    if (url.origin === SIGN_IN && route.request().isNavigationRequest()) signInAsked++;
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms = 15000) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  const start = async () => {
    if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the world didn't start: ${JSON.stringify(errors)}`);
    if (OURS) await page.evaluate((code) => {
      (0, eval)(code);
      window.__startGame(window.__nswpTest.controls);
    }, GAME);
    await page.waitForTimeout(400);
    if (!OURS && !KIT_READ) {
      KIT = await page.evaluate(() => !document.querySelector("[data-nswp-game]") && (window.__nswpTest.controls.view().world?.tabs?.length ?? 0) > 0);
      KIT_READ = true;
    }
  };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await start();
  return { ctx, page, until, start };
}

/** What a visitor sees: the game's panels shown, BitPortal's sheet, the arch's spot, the bar, and what has focus. */
const seen = (page) =>
  page.evaluate(() => {
    const showing = (e) => !!e && e.checkVisibility?.({ checkOpacity: true, checkVisibilityCSS: true }) !== false && e.getBoundingClientRect().width > 0;
    const root = document.querySelector("nswp-hud")?.shadowRoot;
    const arch = [root?.querySelector(".menu"), root?.querySelector(".quiet")].find(showing) ?? null;
    const r = arch?.getBoundingClientRect();
    const deep = (d) => (d?.activeElement?.shadowRoot ? deep(d.activeElement.shadowRoot) : d?.activeElement);
    const g = window.__game;
    const tile = root?.querySelector(".world-tile");
    const t = showing(tile) ? tile.getBoundingClientRect() : null;
    return {
      panels: [...document.querySelectorAll("[data-nswp-game-panel]")].filter(showing).map((e) => e.dataset.nswpGamePanel),
      game: showing(document.querySelector("[data-nswp-game]")),
      sheet: showing(root?.querySelector(".sheet")),
      bar: showing(root?.querySelector(".bar")),
      tile: showing(root?.querySelector(".world-tile")),
      tileAt: t ? [t.x + t.width / 2, t.y + t.height / 2] : null,
      menuOf: window.__nswpTest?.controls?.menuOf ?? null,
      arch: arch ? { label: arch.getAttribute("aria-label"), back: arch.classList.contains("back"), at: [r.x + r.width / 2, r.y + r.height / 2] } : null,
      focus: deep(document)?.id ?? "",
      scroll: document.querySelector("[data-nswp-game] .slots")?.scrollTop ?? null,
      passwords: document.querySelectorAll("input[type=password]").length,
      // A sign-in a visitor can see: a shown frame of the signer's (the kit keeps a hidden one from arrival).
      signer: [...document.querySelectorAll("iframe"), ...(root?.querySelectorAll("iframe") ?? [])].some((f) => (f.src || "").startsWith("https://bitlogin.network") && showing(f)),
      ours: g ? { panel: g.panel, paused: g.paused, presses: g.presses, held: [...g.held], ticks: g.playTicks } : null,
    };
  });

/** Two fingers held still on the screen for a moment, as raw touches (CDP's own touch events, not a script's). */
const twoFingers = async (page) => {
  const cdp = await page.context().newCDPSession(page);
  const points = [{ x: 150, y: 420, id: 1 }, { x: 240, y: 420, id: 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points });
  await page.waitForTimeout(900);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
};

/**
 * The rows for a game whose menu the kit draws (its own tabs, `worldMenu({ tabs })`): the summons and its tile open
 * those tabs, the arch opens BitPortal's. `press` is a real click or tap at a place.
 */
async function kitRows({ form, page, press, touch, summon, shot, row }) {
  const button = (name) => page.locator("nswp-hud").getByRole("button", { name }).first();
  /**
   * A row of the game's tab, pressed. One below the fold of the tab's own scrolling list (a long said line took its
   * room from there) is scrolled to by a real wheel over the list, as a visitor scrolls, and pressed; that it needed
   * the scroll is a failure of its own (docs/backlog/room-notice-one-line.md: "Sign in must never need a scroll on a
   * phone or at a desk").
   */
  const pressButton = async (name) => {
    let b = await button(name).boundingBox({ timeout: 5000 }).catch(() => null);
    let scrolled = false;
    const list = await page.evaluate(() => {
      const r = document.querySelector("nswp-hud")?.shadowRoot?.querySelector(".sheet .rows")?.getBoundingClientRect();
      return r ? [r.x + r.width / 2, r.y + r.height / 2, r.bottom] : null;
    });
    if (b && list && b.y + b.height > list[2]) {
      await page.mouse.move(list[0], list[1]);
      await page.mouse.wheel(0, Math.ceil(b.y + b.height - list[2]) + 8);
      await page.waitForTimeout(400);
      scrolled = true;
      b = await button(name).boundingBox({ timeout: 5000 }).catch(() => null);
    }
    if (b) await press([b.x + b.width / 2, b.y + b.height / 2]);
    await page.waitForTimeout(500);
    return { pressed: !!b, scrolled };
  };
  let s = await seen(page);
  const quietTabs = await page.evaluate(() => window.__nswpTest.controls.view().presence === "quiet" && window.__nswpTest.controls.view().level === "quiet");
  row("arrive: reachable arch, tile only in full mode, no sheet", !!s.arch && s.arch.label === "Menu" && (quietTabs ? !s.tileAt && !s.bar : !!s.tileAt) && !s.sheet, s);
  await shot("arrive");
  await summon();
  s = await seen(page);
  // The game's rows, as the kit has them: its tabs are the sections the world gave.
  const rows = await page.evaluate(() => {
    const v = window.__nswpTest.controls.view();
    return v.sections.filter((x) => v.world.tabs.includes(x.id)).flatMap((x) => x.items.map((i) => i.label));
  });
  const first = rows.find((l) => typeof l === "string" && l.length > 0);
  const shown = async () => (first ? await button(first).isVisible().catch(() => false) : false);
  row("the summons: the game's own tab, never BitPortal's", s.sheet && s.menuOf === "world" && (await shown()), { s, rows });
  await shot("summons");
  await summon();
  s = await seen(page);
  row("the summons again: put away", !s.sheet, s);
  if (!touch) {
    await summon();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    s = await seen(page);
    row("Escape: the game's tab put away", !s.sheet, s);
  }
  if (s.arch) await press(s.arch.at);
  await page.waitForTimeout(600);
  s = await seen(page);
  row("the arch: BitPortal's menu, never the game's tab", s.sheet && s.menuOf === "kit" && !(await shown()), s);
  if (quietTabs) row("the game mark replaces the arch while Portal is open", s.arch?.back && !s.tileAt, s);
  await shot("arch-open");
  if (s.arch) await press(s.arch.at);
  await page.waitForTimeout(600);
  s = await seen(page);
  row("the arch again: put away, the arch back", !s.sheet && s.arch?.label === "Menu", s);
  if (quietTabs) await summon();
  else if (s.tileAt) await press(s.tileAt);
  await page.waitForTimeout(600);
  s = await seen(page);
  row("reopening the game shows its own tab", s.sheet && s.menuOf === "world" && (await shown()), s);
  if (rows.includes("Sign in")) {
    const asked = signInAsked;
    const said = await page.evaluate(() => document.querySelector("nswp-hud")?.shadowRoot?.querySelector(".sheet .says .say:last-child")?.textContent?.trim() ?? "");
    const { pressed, scrolled } = await pressButton(/^Sign in$/);
    row("its Sign in row: in sight without a scroll, whatever is said in the strip", pressed && !scrolled, { scrolled, said });
    await page.waitForTimeout(600);
    s = await seen(page);
    await shot("sign-in");
    // The kit's own sign-in: the signer's window at a desk, its panel, or BitPortal's sheet at its You row.
    row("its Sign in row: the kit's own sign-in, and no password field anywhere", pressed && (signInAsked > asked || s.signer || (s.sheet && s.menuOf === "kit")) && s.passwords === 0, { pressed, asked, now: signInAsked, pages: page.context().pages().length, signerRow: await page.evaluate(() => window.__nswpTest.controls.view().sections.flatMap((x) => x.items).find((i) => i.id === "signer") ?? null), s });
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(400);
  } else skipped.push(`${form}: the game's tab has no Sign in row, so none was pressed`);
}

/** The rows at a desk or on a phone. `press` is a real click or tap at a place. */
async function flatRows(form, opts) {
  const { ctx, page, start } = await open(opts);
  const touch = form === "phone";
  const press = (at) => (touch ? page.touchscreen.tap(at[0], at[1]) : page.mouse.click(at[0], at[1]));
  const pressId = async (id) => {
    const b = await page.locator(`#${id}`).boundingBox();
    if (b) await press([b.x + b.width / 2, b.y + b.height / 2]);
    await page.waitForTimeout(350);
  };
  const shot = (name) => page.screenshot({ path: join(SHOTS, `game-standard-${form}-${name}.png`) });
  const summon = async () => {
    if (touch) await twoFingers(page);
    else await page.keyboard.press("Backquote");
    await page.waitForTimeout(500);
  };
  const row = (name, ok, got) => check(`${form}: ${name}`, ok, got);
  if (KIT) {
    await kitRows({ form, page, press, touch, summon, shot, row });
    await page.reload({ timeout: 60000 });
    await start();
    const s = await seen(page);
    row("a reload: nothing of BitPortal's over it", !s.sheet, s);
    await ctx.close();
    return;
  }

  let s = await seen(page);
  row("arrive: the game's front page, the arch quiet and reachable, no tile beside it, no sheet", s.panels.includes("front") && !s.sheet && !s.tile && !!s.arch && s.arch.label === "Menu", s);
  await shot("arrive");
  if (OURS) {
    await pressId("play");
    s = await seen(page);
    row("play: the kit's bar steps aside", s.panels.includes("play") && !s.bar && !s.sheet, s);
    await summon();
    s = await seen(page);
    row("the summons in play: the game's own pause, never BitPortal's sheet", s.panels.includes("pause") && !s.sheet && s.ours?.presses === 1, s);
    await summon();
    s = await seen(page);
    row("the summons again: back to play, nothing of BitPortal's left up", s.panels.includes("play") && !s.sheet && !s.bar, s);
    if (!touch) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      s = await seen(page);
      row("Escape in play: the game's pause, never BitPortal's sheet", s.panels.includes("pause") && !s.sheet, s);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
    // The arch over play, with a key held down.
    if (!touch) await page.keyboard.down("w");
    s = await seen(page);
    const before = s;
    if (s.arch) await press(s.arch.at);
    await page.waitForTimeout(600);
    s = await seen(page);
    const t0 = s.ours?.ticks ?? 0;
    await page.waitForTimeout(500);
    const t1 = (await seen(page)).ours?.ticks ?? 0;
    await shot("arch-open");
    row("the arch over play: BitPortal's menu, the game's mark in the arch's spot, every game panel hidden", s.sheet && !s.game && s.panels.length === 0 && s.arch?.back === true && s.arch?.label === "Back to Lantern Run", { before, after: s });
    row("the arch over play: held keys let go and play suspended", (s.ours?.held.length ?? 1) === 0 && t1 === t0, { held: s.ours?.held, t0, t1 });
    if (!touch) await page.keyboard.up("w");
    if (s.arch) await press(s.arch.at);
    await page.waitForTimeout(600);
    s = await seen(page);
    row("back by the game's mark: play again, the arch back, the sheet gone", s.panels.includes("play") && !s.sheet && s.arch?.label === "Menu" && !s.arch?.back, s);

    // The saves panel, scrolled, a slot focused: the arch, and back by Close.
    await summon();
    await pressId("pause-saves");
    await page.evaluate(() => {
      document.querySelector("[data-nswp-game] .slots").scrollTop = 120;
      document.getElementById("slot-7").focus();
    });
    s = await seen(page);
    const saves = s;
    if (s.arch) await press(s.arch.at);
    await page.waitForTimeout(600);
    const close = await page.locator("nswp-hud").getByRole("button", { name: "Close", exact: true }).first().boundingBox().catch(() => null);
    if (close) await press([close.x + close.width / 2, close.y + close.height / 2]);
    await page.waitForTimeout(600);
    s = await seen(page);
    row("back by Close: the saves panel, scrolled where it was, the same slot focused", s.panels.includes("saves") && !s.sheet && s.scroll === saves.scroll && s.focus === "slot-7", { before: saves, after: s, close: !!close });
    if (!touch) {
      await pressId("saves-back");
      s = await seen(page);
      if (s.arch) await press(s.arch.at);
      await page.waitForTimeout(600);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
      s = await seen(page);
      row("back by Escape: the pause panel, still paused, its own first button focused", s.panels.includes("pause") && !s.sheet && s.ours?.paused === "menu" && s.focus === "resume", s);
    }

    // The saves panel's Sign in: the kit's own sign-in, never a form of the game's.
    if (!(await seen(page)).panels.includes("saves")) await pressId("pause-saves");
    const asked = signInAsked;
    await pressId("sign-in");
    await page.waitForTimeout(900);
    s = await seen(page);
    await shot("sign-in");
    const ran = await page.evaluate(() => window.__game?.signIn ?? null);
    row("the saves panel's Sign in: the kit's own sign-in (the signer's window, its panel or the sheet), and no password field anywhere", ran === true && (signInAsked > asked || s.signer || s.sheet) && s.passwords === 0, { ran, asked: signInAsked - asked, ...s });
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(400);
  } else {
    skipped.push(`${form}: play, the summons, Escape, the arch and back, and Sign in read the reference game's own state; run against our own to see them`);
  }

  await page.reload({ timeout: 60000 });
  await start();
  s = await seen(page);
  row("a reload: the front page again, nothing of BitPortal's over it", s.panels.includes("front") && !s.sheet, s);
  await ctx.close();
}

try {
  await flatRows("desk", { viewport: { width: 1100, height: 700 } });
  await flatRows("phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });

  // ---- The headset.
  const { page, until } = await open({ viewport: { width: 1100, height: 700 } }, true);
  const shot = (name) => page.screenshot({ path: join(SHOTS, `game-standard-headset-${name}.png`) });
  if (OURS) await page.evaluate(() => document.getElementById("play").click());
  const quiet = KIT && await page.evaluate(() => window.__nswpTest.controls.view().presence === "quiet" && window.__nswpTest.controls.view().level === "quiet");
  if (quiet) await page.locator("nswp-hud").getByRole("button", { name: "Menu", exact: true }).click();
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "view"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("headset: a real press starts a session in the made-up headset", !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  const described = () => page.evaluate(() => window.__nswpTest.console.describe());
  await page.evaluate(() => {
    window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
    const r = window.__xr.controllers.right;
    r.position.set(0.25, 0.9, -0.2);
    r.quaternion.set(0, 0, 0, 1);
  });
  /**
   * The left controller's ray placed from the eyes (`from`, metres: right, up, ahead) and turned by `turn` (a
   * quaternion in the room); then, in the room: the eyes, the grip worked out from the ray (Meta's Touch Plus grip
   * offset), the forearm from the grip, and what the kit drew: the arch, the world's tile and the menu.
   */
  const pose = (from, turn) =>
    page.evaluate(
      ({ from, turn }) => {
        const c = window.__nswpTest.console;
        let top = c.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const at = rig.worldToLocal(eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]));
        const ctl = window.__xr.controllers.left;
        ctl.position.set(at.x, at.y, at.z);
        ctl.quaternion.set(...turn);
      },
      { from, turn },
    );
  /** The right controller pointed at a place in the room from beside the eyes; its trigger pulled, if `pull`. */
  const aimRight = (target, pull) =>
    page.evaluate(
      ({ target, pull }) => {
        const c = window.__nswpTest.console;
        let top = c.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const from = eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1);
        const p = rig.worldToLocal(from.clone());
        const q = rig.worldToLocal(eyes.clone().set(...target));
        const d = q.clone().sub(p).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, 0, w) || 1;
        const ctl = window.__xr.controllers.right;
        ctl.position.set(p.x, p.y, p.z);
        ctl.quaternion.set(d.y / n, -d.x / n, 0, w / n);
        if (pull) ctl.updateButtonValue("trigger", 1);
      },
      { target, pull },
    );
  const release = async () => {
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
  };
  const rest = () =>
    page.evaluate(() => {
      const r = window.__xr.controllers.right;
      r.position.set(0.25, 0.9, -0.2);
      r.quaternion.set(0, 0, 0, 1);
    });
  /** Where the arch is in the room, or another of the arm's tiles by its name. */
  const archAt = (name = "nswp-arch") =>
    page.evaluate((name) => {
      let o = null;
      window.__nswpTest.console.group.traverse((n) => {
        if (n.name === name && n.visible) o = n;
      });
      return o ? o.getWorldPosition(o.position.clone()).toArray() : null;
    }, name);
  const ahead = [-0.06, -0.3, 0.32];
  const palmUp = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  await pose(ahead, palmUp);
  const up = await until(async () => {
    const d = await described();
    return d.arm === "left" && d.buttons.includes("Menu") ? d : null;
  }, 5000);
  const tileName = KIT ? await page.evaluate(() => window.__nswpTest.controls.view().world?.name ?? "") : "";
  if (KIT) check("headset: palm up, the arch and the game's tile on the forearm", !!up && up.buttons.length === 2 && up.buttons.includes(tileName), await described());
  else check("headset: palm up, the arch alone on the forearm", !!up && up.buttons.length === 1, await described());
  await page.waitForTimeout(800);
  const pressArch = async (name) => {
    const at = await archAt(name);
    await aimRight(at, false);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await release();
    await rest();
    await page.waitForTimeout(900);
  };
  if (KIT) {
    await pressArch("nswp-world-tile");
    let d = await described();
    await shot("tile");
    check("headset: the game's tile opens its own tab on the arm", d.open && d.mount === "wrist" && d.menu === "world", d);
    await pressArch();
    d = await described();
    await shot("open");
    if (quiet) check("headset: only the return mark remains beside the Portal sheet", d.buttons.includes(`Back to ${tileName}`) && !d.buttons.includes(tileName), d);
    check("headset: the arch opens BitPortal's menu there", d.open && d.mount === "wrist" && d.menu === "kit", d);
    await pressArch();
    d = await described();
    check("headset: the arch again puts it away, the arch and the tile in their spots", !d.open && d.buttons.includes("Menu") && d.buttons.includes(tileName), d);
  } else {
    const was = await seen(page);
    await pressArch();
    let d = await described();
    let s = await seen(page);
    await shot("open");
    check("headset: the arch opens BitPortal's menu on the arm, the game hidden, the arch's spot the way back", d.open && d.mount === "wrist" && !s.game && d.buttons.some((b) => b.startsWith("Back to ")), { d, s });
    await pressArch();
    d = await described();
    s = await seen(page);
    check("headset: pressed there, the menu is put away and the game's panel is back, the arch in its spot", !d.open && s.game && JSON.stringify(s.panels) === JSON.stringify(was.panels) && d.buttons.includes("Menu"), { was: was.panels, d, s });
  }
  check("headset: the session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
} finally {
  clearTimeout(timer);
  await browser.close();
}
for (const s of skipped) console.log(`not checked: ${s}`);
console.log(`\ngame-standard (${OURS ? "our reference game over the Gallery" : `${DIST}${KIT ? ", a game whose menu the kit draws" : ""}`}): ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
process.exit(fail.length ? 1 : 0);
