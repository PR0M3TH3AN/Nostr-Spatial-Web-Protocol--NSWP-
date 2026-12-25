// One HUD on every device (docs/backlog/headset-menu-on-the-arm.md, "The same HUD on every device, one step to reach
// it"), in the Gallery, with a world's own tile given as a world gives it (`controls.worldMenu`): at a desk by a real
// mouse and keys, on a phone by touch, and in a made-up Quest 3 (iwer) by the hands.
//
//   - At a desk: the world's tile beside the arch; pressed, the world's menu in the same sheet, in its colour; the arch
//     at the head of its tabs, one left arrow away, Enter, and BitPortal's menu, drawn over everything.
//   - A round played (quiet): the mark alone. The summons (~) brings the whole HUD up with the world's menu first, lets
//     the mouse go, and leaves full screen alone; ~ again puts it all away.
//   - On a phone, a round played: the mark floats alone, smaller, with no tile behind it; a tap brings the HUD up with
//     the world's menu; a tap on the game puts it away.
//   - In the headset: no floating arch; B and Y open nothing; a hand turned palm up shows the arch and the world's
//     tile on its forearm; the other hand's trigger on the arch opens BitPortal's menu there, on the world's tile the
//     world's own.
//
// Pictures go to SHOTS. What is real: this checkout's build of the Gallery under its own content rules, its kit, a
// real Chrome. Made up: the headset (iwer), the world's tile (given through the page's test hooks), and BitLogin.
//
//   npm run build && npm run trial -- trials/one-hud.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;
/** Each section's checks, printed as it finishes: a run stopped later keeps what was found before. */
const printed = new Set();
const finish = (title) => {
  const now = Object.entries(results).filter(([name]) => !printed.has(name));
  for (const [name] of now) printed.add(name);
  console.log(`\n-- ${title}: ${now.filter(([, v]) => v === "ok").length} of ${now.length} passed`);
  console.log(JSON.stringify(Object.fromEntries(now), null, 2));
};
const shot = (page, name) => page.screenshot({ path: join(SHOTS, `one-hud-${name}.png`) });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND", "--disable-features=WebRtcHideLocalIpsWithMdns"] });
const timer = setTimeout(() => { console.error("one-hud: out of time"); process.exit(2); }, 300000);
timer.unref();
const elsewhere = new Set();
const errors = [];

/** A context serving this build of the Gallery and nothing else. */
const open = async (ctxOptions, headset = false) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...ctxOptions });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
    if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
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
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  // The world's own tile, as a world gives it: two tabs of its own, in its own colour.
  await page.evaluate(() => {
    const c = window.__nswpTest.controls;
    c.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
    c.addSection({ id: "range", label: "Range", icon: "trophy" });
    let rifle = true;
    c.add(
      { id: "rifle", section: "loadout", icon: "check", label: () => (rifle ? "Rifle: in hand" : "Rifle"), on: () => rifle, act: () => { rifle = !rifle; } },
      { id: "pistol", section: "loadout", icon: "bag", label: "Pistol", act: () => {} },
      { id: "best", section: "range", icon: "trophy", label: "Best round: 41", act: () => {} },
      { id: "again", section: "range", icon: "turn", label: "Start a round", act: () => {} },
    );
    window.__worldTile = c.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout", "range"] });
  });
  await page.waitForTimeout(400);
  const hud = page.locator("nswp-hud");
  const view = () => page.evaluate(() => { const c = window.__nswpTest.controls; const v = c.view(); return { world: v.world, presence: v.presence, menuOf: c.menuOf, open: window.__nswpTest.hud.open ?? null }; });
  const sheetTabs = () => hud.locator('.sheet [role="tab"]').allInnerTexts();
  const box = async (sel) => (await hud.locator(sel).first().boundingBox({ timeout: 3000 }).catch(() => null));
  const shown = async (sel) => !!(await box(sel));
  return { ctx, page, until, hud, view, sheetTabs, box, shown };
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
  // ---- At a desk.
  {
    const { ctx, page, until, view, sheetTabs, box, shown } = await open({ viewport: { width: 1280, height: 800 } });
    check("a world gives its tile with one call", await page.evaluate(() => window.__worldTile === true), null);
    const tile = await box(".world-tile");
    const arch = await box(".menu");
    check("the world's tile is beside the arch, just to its left, the same size", !!tile && !!arch && tile.x + tile.width <= arch.x && arch.x - (tile.x + tile.width) < 16 && Math.abs(tile.y - arch.y) < 1 && Math.abs(tile.width - arch.width) < 1, { tile, arch });
    await shot(page, "desk-tile");
    await page.mouse.click(tile.x + tile.width / 2, tile.y + tile.height / 2);
    await page.waitForTimeout(400);
    const tabsWorld = await sheetTabs();
    check("pressed, it opens the world's own menu in the same sheet: the arch first, then its tabs", JSON.stringify(tabsWorld) === JSON.stringify(["BitPortal", "Loadout", "Range"]) && (await view()).menuOf === "world", { tabsWorld, view: await view() });
    await shot(page, "desk-world-menu");
    // The arch beside it, from the keyboard: one left arrow from the world's first tab, then Enter.
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(400);
    const tabsKit = await sheetTabs();
    check("one left arrow and Enter, and BitPortal's menu: its own tabs, and the world's tile first to go back", tabsKit[0] === "The Range" && tabsKit.includes("Travel") && !tabsKit.includes("Loadout") && (await view()).menuOf === "kit", { tabsKit });
    check("BitPortal's menu is drawn over everything", await page.evaluate(() => getComputedStyle(document.querySelector("nswp-hud")).zIndex) === "2147483647", null);
    await shot(page, "desk-bitportal-menu");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // A round played: the mark alone, then the step in.
    await page.evaluate(() => window.__nswpTest.controls.setPlaying(true));
    await page.waitForTimeout(500);
    check("a round played: only the mark stays", (await shown(".quiet")) && !(await shown(".world-tile")) && !(await shown(".menu")) && !(await shown(".bar")), null);
    await shot(page, "desk-quiet");
    // A line said over the view is near-opaque: a world's own label behind it can't be read through it.
    const behind = await page.evaluate(() => [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".by-sign:not([hidden]), .says:not(.sheet > .says) .say")].map((e) => Number((getComputedStyle(e).backgroundColor.match(/rgba?\([^)]*,\s*([\d.]+)\)/) ?? [0, 1])[1])));
    check("the lines said over the view are near-opaque", behind.length > 0 && behind.every((a) => a >= 0.9), behind);
    await page.mouse.click(640, 400);
    await page.keyboard.press("Backquote");
    await page.waitForTimeout(500);
    const stepped = await view();
    check("~ brings the whole HUD up in its places, the world's menu first", (await shown(".world-tile")) && (await shown(".menu")) && (await shown(".id")) && stepped.menuOf === "world" && JSON.stringify(await sheetTabs()) === JSON.stringify(["BitPortal", "Loadout", "Range"]), { stepped });
    check("and leaves the screen as it was, and lets no mouse stay captured", await page.evaluate(() => !document.fullscreenElement && !document.pointerLockElement), null);
    await shot(page, "desk-stepped-in");
    await page.keyboard.press("Backquote");
    await page.waitForTimeout(400);
    check("~ again puts it all away, and play goes on", (await shown(".quiet")) && !(await shown(".world-tile")) && !(await shown(".sheet")), null);
    // Shift with ~ is the world's: nothing of the HUD's.
    await page.keyboard.press("Shift+Backquote");
    await page.waitForTimeout(300);
    check("Shift and ~ is the world's: the HUD stays away", !(await shown(".world-tile")), null);
    // The same line said again while it is still up stands once, its time begun again (the Forge, 2026-12-22).
    const say = (...lines) => page.evaluate((lines) => { for (const l of lines) window.__nswpTest.controls.say(l); }, lines);
    const up = () => page.evaluate(() => [...document.querySelector("nswp-hud").shadowRoot.querySelectorAll(".says .say")].map((e) => e.textContent));
    // Once nothing else is up: "You are in the room", with its More, stays as long as the whole of it takes to read.
    await page.waitForTimeout(4600);
    for (const end = Date.now() + 10_000; (await up()).length && Date.now() < end; ) await page.waitForTimeout(200);
    await say("Preview · My cottage.", "Preview · My cottage.");
    const twice = await up();
    check("the same line said twice stands once", JSON.stringify(twice) === '["Preview · My cottage."]', twice);
    await page.waitForTimeout(3000);
    await say("Saved.", "Preview · My cottage.");
    const order = await up();
    check("said again after another line, it is the last of the two", JSON.stringify(order) === '["Saved.","Preview · My cottage."]', order);
    await page.waitForTimeout(2400);
    const stays = await up();
    check("and stays its whole time from then, past when the first would have gone", stays.includes("Preview · My cottage."), stays);
    await page.waitForTimeout(2600);
    const after = await up();
    check("then goes, as any line does", !after.includes("Preview · My cottage."), after);
    await say("One.", "Two.", "Three.", "Four.", "One.");
    const most = await up();
    check("three lines at most, and one that had to go can be said anew", JSON.stringify(most) === '["Three.","Four.","One."]', most);
    await ctx.close();
  }
  finish("at a desk");

  // ---- On a phone.
  {
    const { ctx, page, view, shown, box } = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await page.evaluate(() => window.__nswpTest.controls.setPlaying(true));
    // The bar stays a moment where no press of theirs began the round (ui/bar-stays.ts).
    await page.waitForTimeout(2500);
    const mark = await box(".quiet");
    const bg = await page.evaluate(() => getComputedStyle(document.querySelector("nswp-hud").shadowRoot.querySelector(".quiet")).backgroundColor);
    check("a round played on a phone: the mark floats alone, smaller, with no tile behind it, and no bar", !!mark && mark.width < 44 && /rgba\(0, 0, 0, 0\)|transparent/.test(bg) && !(await shown(".bar")), { mark, bg });
    await shot(page, "phone-mark");
    // The line that says so goes by itself, so it doesn't sit over the round.
    const saidFirst = await bySign(page);
    await page.waitForTimeout(4600);
    const saidLater = await bySign(page);
    check("a line under the sign says the menu is behind it, and is gone again by itself within five seconds", /^Your menu is behind this sign(, top right)?\.$/.test(saidFirst?.words ?? "") && saidFirst.beside && !saidLater, { saidFirst, saidLater });
    await page.touchscreen.tap(mark.x + mark.width / 2, mark.y + mark.height / 2);
    await page.waitForTimeout(500);
    check("a tap brings the HUD up, the world's menu first", (await shown(".world-tile")) && (await shown(".sheet")) && (await view()).menuOf === "world", await view());
    await shot(page, "phone-tapped");
    await page.touchscreen.tap(195, 120);
    await page.waitForTimeout(400);
    check("a tap on the game puts it away", (await shown(".quiet")) && !(await shown(".sheet")) && !(await shown(".world-tile")), null);
    await ctx.close();
  }
  finish("on a phone");

  // ---- In the headset.
  {
    const { ctx, page, until, hud } = await open({ viewport: { width: 1100, height: 700 } }, true);
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = hud.getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
    if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
    check("a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
    await page.waitForTimeout(800);
    const described = () => page.evaluate(() => window.__nswpTest.console.describe());
    // Hands low at the sides, palms in: nothing of the menu shows.
    await page.evaluate(() => { for (const side of ["left", "right"]) { const c = window.__xr.controllers[side]; c.position.set(side === "left" ? -0.25 : 0.25, 0.9, -0.2); c.quaternion.set(0, 0, 0, 1); } });
    await page.waitForTimeout(600);
    const resting = await described();
    check("no floating arch: with the hands down nothing of the menu shows", resting.buttons.length === 0 && !resting.open, resting);
    // B and Y held: the world's, nothing opens.
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("b-button", 1));
    await page.waitForTimeout(1200);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("b-button", 0));
    check("B held opens nothing: every face button is the world's", !(await described()).open, await described());

    /** The left hand held out in front, low, turned palm up: its grip's x, out of a left palm, turned to point up. */
    const palmUp = () => page.evaluate(() => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
      const ctl = window.__xr.controllers.left;
      ctl.position.set(at.x, at.y, at.z);
      // A quarter turn about the forward line: x (out of the left palm) to up.
      ctl.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
    });
    // Looking down at the forearm, as one does: the head tipped 30 degrees.
    await page.evaluate(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
    await palmUp();
    await page.waitForTimeout(900);
    const onArm = await described();
    check("the left hand turned palm up shows the arch and the world's tile on its forearm", onArm.arm === "left" && onArm.buttons.includes("Menu") && onArm.buttons.includes("The Range"), onArm);
    await shot(page, "headset-arm");

    /** Point the right controller at a place in the room, from beside the eyes. */
    const aimAt = (target) => page.evaluate((target) => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const from = eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1);
      const a = rig.worldToLocal(from.clone());
      const b = rig.worldToLocal(eyes.clone().set(...target));
      const d = b.clone().sub(a).normalize();
      const v = { x: d.y, y: -d.x, z: 0 };
      const w = 1 - d.z;
      const n = Math.hypot(v.x, v.y, v.z, w) || 1;
      const ctl = window.__xr.controllers.right;
      ctl.position.set(a.x, a.y, a.z);
      ctl.quaternion.set(v.x / n, v.y / n, v.z / n, w / n);
    }, target);
    const tileAt = (name) => page.evaluate((name) => {
      let found = null;
      window.__nswpTest.console.group.traverse((o) => { if (o.name === name && o.visible) found = o.getWorldPosition(o.position.clone()).toArray(); });
      return found;
    }, name);
    const trigger = async () => {
      await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await page.waitForTimeout(150);
      await releaseRead(page);
      await page.waitForTimeout(400);
    };
    await palmUp();
    await aimAt(await tileAt("nswp-arch"));
    await page.waitForTimeout(300);
    await trigger();
    await page.waitForTimeout(600);
    const kitOpen = await described();
    check("the other hand's trigger on the arch opens BitPortal's menu on the arm", kitOpen.open && kitOpen.mount === "wrist" && kitOpen.menu === "kit" && kitOpen.sections.includes("Travel") && !kitOpen.sections.includes("Loadout"), kitOpen);
    await shot(page, "headset-arm-bitportal-menu");
    await palmUp();
    await aimAt(await tileAt("nswp-world-tile"));
    await page.waitForTimeout(300);
    await trigger();
    await page.waitForTimeout(600);
    const worldOpen = await described();
    check("on the world's tile, the world's own menu, in the same place", worldOpen.open && worldOpen.menu === "world" && JSON.stringify(worldOpen.sections) === JSON.stringify(["Loadout", "Range"]), worldOpen);
    await shot(page, "headset-arm-world-menu");
    // Turned back to palm in, as a controller is held: the arch goes, and the menu with it. (Palm down shows the back of
    // the wrist to the eyes, a watch check, which keeps it since 2026-12-11.)
    await page.evaluate(() => window.__xr.controllers.left.quaternion.set(0, 0, 0, 1));
    await page.waitForTimeout(1000);
    const down = await described();
    check("turned back to palm in, the arch goes, and the menu with it", !down.open && down.buttons.length === 0, down);
    check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
    await ctx.close();
  }
  finish("in the headset");
  // ---- A Godot world, at a desk: the add-on's `world_menu`, as it calls the kit's script. A machine with no Godot
  // export fails here at once, in one line, with the sections above already printed.
  const GODOT = join(NSWP, "engines", "godot", "dist");
  if (!existsSync(join(GODOT, "index.html"))) {
    console.error("\none-hud: no Godot export: run build:godot (engines/godot/dist/index.html is missing)");
    check("a Godot world: the example is exported here", false, "no Godot export: run build:godot");
  } else {
    const ORIGIN = `https://${HOST}:4309`;
    const GTYPES = { ...TYPES, ".wasm": "application/wasm", ".pck": "application/octet-stream", ".json": "application/json; charset=utf-8" };
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage.replaceAll(JSON.stringify(WORLD), JSON.stringify(ORIGIN)) });
      if (url.origin === "https://bitblocks-ice.bitunlock.workers.dev") return fulfill(route, { status: 403, contentType: "text/plain", body: "" });
      if (url.origin !== ORIGIN) {
        elsewhere.add(url.origin);
        return route.abort();
      }
      const on = normalize(join(GODOT, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
      if (!on.startsWith(GODOT) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      return fulfill(route, { status: 200, contentType: GTYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(GODOT)(url.pathname), body: readFileSync(on) });
    });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    const page = await ctx.newPage();
    // Godot's audio worklets are fetched past the routes, from the local sites service (as trials/godot-menu-sheet.mjs
    // says): with it down they fail, which is the trial's own and nothing of the HUD's.
    page.on("pageerror", (e) => { if (!/Failed to load worklet module script/.test(String(e))) errors.push(`godot: ${String(e).slice(0, 200)}`); });
    const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
    await page.goto(`${ORIGIN}/`, { timeout: 180000, waitUntil: "domcontentloaded" });
    const up = await until(() => page.evaluate(() => JSON.parse(window.nswpExample ?? "{}").ready === true), 180000);
    check("the Godot example comes up", !!up, await page.evaluate(() => ({ example: window.nswpExample ?? null, script: typeof window.NSWP })).catch(() => null));
    // Not up, it has no kit script to ask: the rest of this section would only throw.
    if (up) {
    // What `Nswp.world_menu("The Range", "trophy", tabs)` hands the kit's script.
    const taken = await page.evaluate(() => window.NSWP.worldMenu(JSON.stringify({ name: "The Range", icon: "trophy", press: false, tabs: [{ id: "loadout", label: "Loadout", icon: "bag", rows: [{ id: "rifle", label: "Rifle" }, { id: "pistol", label: "Pistol" }] }] })));
    const refused = await page.evaluate(() => window.NSWP.worldMenu(JSON.stringify({ name: "Menu", press: true, tabs: [] })));
    check("a Godot world's tile is taken through the add-on's call, and one named Menu is refused", taken === true && refused === false, { taken, refused });
    await page.evaluate(() => window.NSWP.worldMenu(JSON.stringify({ name: "The Range", icon: "trophy", press: false, tabs: [{ id: "loadout", label: "Loadout", icon: "bag", rows: [{ id: "rifle", label: "Rifle" }, { id: "pistol", label: "Pistol" }] }] })));
    await page.waitForTimeout(600);
    const hud = page.locator("nswp-hud");
    const tile = await hud.locator(".world-tile").first().boundingBox({ timeout: 5000 }).catch(() => null);
    check("the tile stands beside the arch in a Godot world too", !!tile, null);
    await shot(page, "godot-tile");
    if (tile) await page.mouse.click(tile.x + tile.width / 2, tile.y + tile.height / 2);
    await page.waitForTimeout(500);
    const tabs = await hud.locator('.sheet [role="tab"]').allInnerTexts().catch(() => []);
    check("pressed, its own menu, drawn by the kit", JSON.stringify(tabs) === JSON.stringify(["BitPortal", "Loadout"]), tabs);
    await shot(page, "godot-world-menu");
    }
    await ctx.close();
  }
  finish("a Godot world");
  check("nothing went wrong on the pages", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} catch (e) {
  // Whatever stopped it is a failed check, and what was found before it is still said below.
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 400));
} finally {
  await browser.close();
}

finish("to the end");
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
