// The clock above the open menu (packages/sdk/src/ui/clock.ts; the owner, 2026-12-30: "A, above the menu").
//
// Flat, the kit's own menu alone from this checkout's source, on a page with nothing else, in a real Chrome:
//
//   above     at a desk and on a phone held upright: over the menu's top right corner, its right edge the menu's, 8 px
//             up, clear of the name plate, "Full screen" and the menu's own button, and the menu still 330 px or more
//             tall, or as tall as it needs;
//   inside    on a phone held sideways, and in any window too short: in the menu's foot, clear of Close and its neighbour;
//   one       exactly one of the two is seen while the menu is open, and none while it is put away;
//   says      what the browser itself writes for that moment, in American English and in German (24 hours);
//   minute    it changes as the minute does, with nothing else drawn again, and no live region says so;
//   through   a press on it is a press on what is behind it.
//
// In a made-up Quest 3 (iwer), the Gallery from this checkout's build: the plate over the menu's corner, floating and on
// the arm; the same words as the flat one; a ray through it presses nothing and is stopped by nothing.
//
// Drawn in software, so it runs the same with a graphics card and without: it measures no times.
// Pictures go to SHOTS/menu-clock. Nothing is fetched.
//
//   npm run build && npm run trial -- trials/menu-clock.mjs            [ONLY=flat | ONLY=vr]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, SOFTWARE, ROOT as NSWP, SHOTS, fulfill, openArmMenu, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const OUT = join(SHOTS, "menu-clock");
mkdirSync(OUT, { recursive: true });
const ONLY = process.env.ONLY ?? "";
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  console.log(ok ? `ok    ${name}` : `RED   ${name}: ${JSON.stringify(got ?? null).slice(0, 700)}`);
  if (!ok) fail.push(name);
};
setTimeout(() => (console.error("menu-clock: over 6 minutes, stopped"), process.exit(2)), 360_000).unref();
const plain = (s) => String(s ?? "").replace(/\s+/g, " ").trim();
const over = (a, b) => !!a && !!b && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;

async function flat() {
  const bundle = await build({
    stdin: {
      contents: `import { createControls } from "./ui/model.js"; import { mountHud } from "./ui/hud.js"; import { fullscreenAction } from "./ui/fullscreen.js";
        const controls = createControls({ title: "Cyberspace", address: "portal.bitblocks.network" });
        controls.add(fullscreenAction(controls, () => false));
        for (let i = 1; i <= 14; i++) controls.add({ id: "row-" + i, section: "room", label: "Row " + i, primary: i < 4, act() {} });
        controls.add({ id: "short", section: "look", label: "The one row here", act() {} });
        window.controls = controls;
        window.hud = mountHud(controls);
        window.behind = 0;
        document.body.addEventListener("click", () => window.behind++);`,
      resolveDir: join(NSWP, "packages", "sdk", "src"),
      loader: "ts",
    },
    bundle: true, write: false, format: "iife", target: "es2022", logLevel: "error", nodePaths: [join(NSWP, "node_modules")],
  });
  const PAGE = "https://menu.test";
  const HTML = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,minimum-scale=1"><title>menu</title>
<style>html,body{margin:0;height:100%;background:linear-gradient(#233a55,#7d8fa0 46%,#4a5a48 47%,#26301f)}</style><body><script src="/menu.js"></script>`;
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED()] });
  const open = async (viewport, locale) => {
    const touch = Math.min(viewport.width, viewport.height) < 500;
    const ctx = await browser.newContext({ viewport, locale, timezoneId: "America/Chicago", ...(touch ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
    if (!touch)
      await ctx.addInitScript(() => {
        const media = window.matchMedia.bind(window);
        window.matchMedia = (q) => (/pointer:\s*fine|hover:\s*hover/.test(q) ? media("all") : media(q));
      });
    await ctx.route("**/*", (route) => {
      const at = new URL(route.request().url());
      if (at.origin !== PAGE) return route.abort();
      return at.pathname === "/menu.js" ? fulfill(route, { status: 200, contentType: "text/javascript", body: bundle.outputFiles[0].text }) : fulfill(route, { status: 200, contentType: "text/html", body: HTML });
    });
    const page = await ctx.newPage();
    page.errors = [];
    page.on("pageerror", (e) => page.errors.push(String(e).slice(0, 200)));
    return page;
  };
  const read = (page) =>
    page.evaluate(() => {
      const root = document.querySelector("nswp-hud").shadowRoot;
      const box = (s) => {
        const e = root.querySelector(s);
        const r = e?.getBoundingClientRect();
        return r && r.width > 0 && getComputedStyle(e).visibility !== "hidden" ? { l: r.left, t: r.top, r: r.right, b: r.bottom } : null;
      };
      const words = (s) => [...(root.querySelector(s)?.children ?? [])].map((e) => e.textContent).join(" ");
      const timeIn = (s) => { const e = root.querySelector(s); const [o, t] = [e, e.lastElementChild].map((x) => x.getBoundingClientRect()); return t.width > 0 && t.left >= o.left - 1 && t.right <= o.right + 1 && t.top >= o.top - 2 && t.bottom <= o.bottom + 2; };
      return { timeSeen: timeIn(".clock-in"), above: box(".clock"), inside: box(".clock-in"), sheet: box(".sheet"), tabs: box(".tabs"), id: box(".id"), full: box(".full"), menu: box(".menu"), close: box(".foot .close"), pin: box(".pin-it"),
        says: words(".clock"), saysInside: words(".clock-in"), wide: innerWidth, tall: innerHeight };
    });
  const settle = (page, ms = 450) => page.waitForTimeout(ms);
  const WINDOWS = [
    ["a desk", 1440, 900, "above"], ["a smaller desk", 1280, 720, "above"], ["a phone, upright", 390, 844, "above"], ["a phone, upright, in a browser with its bars", 390, 664, "above"],
    ["a small phone, upright", 320, 640, "above"], ["a small, short phone, upright", 320, 568, "inside"], ["a phone, sideways", 844, 390, "inside"], ["a wide, short window", 900, 470, "inside"],
  ];
  try {
    for (const [name, width, height, where] of WINDOWS) {
      const page = await open({ width, height }, "en-US");
      await page.goto(`${PAGE}/`);
      await settle(page, 900);
      const shut = await read(page);
      check(`${name}: no clock while the menu is put away`, !shut.above && !shut.inside && !shut.sheet, shut);
      for (const tab of ["room", "look"]) {
        await page.evaluate((tab) => window.hud.setOpen(true, tab), tab);
        await settle(page);
        const r = await read(page);
        const n = `${name} (${width} x ${height}), ${tab}`;
        await page.screenshot({ path: join(OUT, `${width}x${height}-${tab}.png`) });
        check(`${n}: the clock is ${where} the menu, and only there`, !!r[where] && !r[where === "above" ? "inside" : "above"], r);
        const c = r[where];
        if (!c) continue;
        check(`${n}: all of it in the window, over nothing`, c.l >= 0 && c.t >= 0 && c.r <= r.wide && c.b <= r.tall && !["id", "full", "menu", "tabs", "close", "pin"].some((k) => over(c, r[k])), r);
        if (where === "above") check(`${n}: its right edge the menu's, 8 px over it, the menu tall enough`, Math.abs(c.r - r.sheet.r) < 1.1 && Math.abs(r.sheet.t - c.b - 8) < 1.1 && r.sheet.b - r.sheet.t >= 325, r);
        else check(`${n}: inside the menu, the time in sight`, r.timeSeen && !over(c, r.close) && c.l >= r.sheet.l && c.r <= r.sheet.r && c.b <= r.sheet.b && c.r <= r.close.l, r);
      }
      // Turned, or made another size, with the menu up: it goes along.
      if (name === "a phone, upright") {
        await page.setViewportSize({ width: 844, height: 390 });
        await settle(page, 700);
        const side = await read(page);
        check("turned sideways with the menu up, it goes inside", !side.above && !!side.inside, side);
        await page.setViewportSize({ width: 390, height: 844 });
        await settle(page, 700);
        const back = await read(page);
        check("turned back, it is above again", !!back.above && !back.inside && Math.abs(back.above.r - back.sheet.r) < 1.1 && Math.abs(back.sheet.t - back.above.b - 8) < 1.1, back);
      }
      check(`${name}: no error`, !page.errors.length, page.errors);
      await page.context().close();
    }

    // The words, and the minute.
    for (const [locale, day, time, next] of [["en-US", "Wed, Dec 30", "9:41 PM", "9:42 PM"], ["de-DE", "Mi., 30. Dez.", "21:41", "21:42"]]) {
      const page = await open({ width: 1280, height: 800 }, locale);
      await page.clock.install({ time: new Date("2026-12-31T03:41:30Z") });
      await page.goto(`${PAGE}/`);
      await page.clock.runFor(1500);
      await page.evaluate(() => window.hud.setOpen(true, "room"));
      await page.clock.runFor(500);
      const at = await read(page);
      check(`${locale}: "${day} ${time}"`, plain(at.says) === `${day} ${time}` && plain(at.saysInside) === plain(at.says), at.says);
      await page.screenshot({ path: join(OUT, `says-${locale}.png`) });
      await page.evaluate(() => {
        const root = document.querySelector("nswp-hud").shadowRoot;
        window.row = root.querySelector('.rows [data-press], .rows button');
        window.changed = [];
        new MutationObserver((list) => window.changed.push(...list.map((m) => (m.target.nodeType === 3 ? m.target.parentElement : m.target)?.closest?.(".clock, .clock-in") ? "clock" : "else"))).observe(root, { subtree: true, childList: true, characterData: true });
        window.live = !!root.querySelector(".clock").closest("[aria-live], [role=status], [role=alert]") || !!root.querySelector(".clock-in").closest("[aria-live], [role=status], [role=alert]");
      });
      await page.clock.runFor(20_000);
      const still = await page.evaluate(() => window.changed.length);
      await page.clock.runFor(10_000);
      const turned = await read(page);
      const how = await page.evaluate(() => ({ changed: [...new Set(window.changed)], row: window.row?.isConnected, live: window.live }));
      check(`${locale}: as the minute turns it says "${next}", and nothing else is drawn again`, still === 0 && plain(turned.says) === `${day} ${next}` && how.changed.join() === "clock" && how.row === true, { still, says: turned.says, ...how });
      check(`${locale}: no screen reader is told of it each minute`, how.live === false, how);
      await page.context().close();
    }

    // A press on it is a press on what is behind: the menu goes away, as at a press anywhere beside it.
    const page = await open({ width: 1280, height: 800 }, "en-US");
    await page.goto(`${PAGE}/`);
    await settle(page, 900);
    await page.evaluate(() => window.hud.setOpen(true, "room"));
    await settle(page);
    const c = (await read(page)).above;
    if (c) await page.mouse.click((c.l + c.r) / 2, (c.t + c.b) / 2);
    await settle(page);
    const after = await read(page);
    check("a press on it goes through it, to what is beside the menu", !!c && !after.sheet && !after.above, after);
    await page.context().close();
  } finally {
    await browser.close();
  }
}

async function vr() {
  const WORLD = "https://gallery.test";
  const DIST = join(NSWP, "sites", "gallery", "dist");
  if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".webp": "image/webp", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".mp3": "audio/mpeg", ".ogg": "audio/ogg" };
  const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE] });
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 }, locale: "en-US" });
    await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
    const until = async (ask, ms = 15000) => {
      for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) {
        const got = await Promise.resolve().then(ask).catch(() => null);
        if (got || Date.now() > end) return got;
      }
    };
    await page.goto(`${WORLD}/`, { timeout: 60000 });
    await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
    await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a real press starts a session in the made-up headset", await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000), null);
    await page.waitForTimeout(1000);
    /** The clock's plate and the sheet in the menu's own space, in metres at the menu's own size. */
    const stands = () =>
      page.evaluate(() => {
        const con = window.__nswpTest.console;
        const find = (name) => { let got = null; con.group.traverse((o) => { if (!got && o.name === name) got = o; }); return got; };
        const [clock, sheet] = [find("clock"), find("sheet")];
        const of = (m) => ({ x: m.position.x, y: m.position.y, z: m.position.z, w: m.scale.x, h: m.scale.y, shown: m.visible });
        const d = con.describe();
        const now = new Date();
        const written = `${now.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })} ${now.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
        return { open: d.open, mount: d.mount, says: d.clock, written, clock: clock && of(clock), sheet: sheet && of(sheet), order: clock?.renderOrder };
      });
    const looks = async (how) => {
      // Asked again where the minute turned between the two.
      const s = await until(async () => { const got = await stands(); return got.open && got.says && got.says === got.written && got.clock?.shown ? got : null; }, 8000) ?? (await stands());
      const [c, m] = [s.clock, s.sheet];
      check(`headset, ${how}: it says what the browser writes for now`, !!s.says && s.says === s.written, s);
      check(`headset, ${how}: over the menu's top right corner, its edge the menu's, a little up, in the menu's own plane`,
        !!c?.shown && Math.abs(c.x + c.w / 2 - (m.x + m.w / 2)) < 0.001 && Math.abs(c.y - c.h / 2 - (m.y + m.h / 2) - (8 * m.w) / 780) < 0.001 && c.z === m.z, s);
      check(`headset, ${how}: drawn as the menu is, under the hands`, s.order === 30, s.order);
      return s;
    };
    await page.evaluate(() => window.__nswpTest.console.setOpen(true, "here"));
    await page.waitForTimeout(900);
    await looks("floating");
    await page.screenshot({ path: join(OUT, "headset-floating.png") });
    // A ray at its middle: the menu says there is nothing there.
    const at = await page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("clock") ?? null);
    const aimed = at && (await page.evaluate((at) => {
      const con = window.__nswpTest.console;
      let top = con.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const a = rig.worldToLocal(eyes.clone().set(eyes.x + 0.15, eyes.y - 0.2, eyes.z));
      const d = rig.worldToLocal(eyes.clone().set(...at)).sub(a).normalize();
      const [vx, vy, w] = [d.y, -d.x, 1 - d.z];
      const n = Math.hypot(vx, vy, w) || 1;
      const ctl = window.__xr.controllers.right;
      ctl.position.set(a.x, a.y, a.z);
      ctl.quaternion.set(vx / n, vy / n, 0, w / n);
      return true;
    }, at));
    await page.waitForTimeout(500);
    const pointed = await page.evaluate(() => [0, 1].map((s) => window.__nswpTest.pointedAt?.(s) ?? null));
    check("headset: a ray at the clock finds nothing of the menu's", !!aimed && !pointed.some((p) => /sheet|pane|bar:|console/.test(JSON.stringify(p) ?? "")), pointed);
    await page.evaluate(() => window.__nswpTest.console.setOpen(false));
    await page.waitForTimeout(400);
    const put = await stands();
    check("headset: none while the menu is put away", !put.open && !put.says, put);
    const arm = await openArmMenu(page);
    check("headset: the menu opened on the arm", arm?.open && arm.mount === "wrist", arm);
    await page.waitForTimeout(700);
    await looks("on the arm");
    await page.screenshot({ path: join(OUT, "headset-arm.png") });
    check("headset: no error", !errors.length, errors);
  } finally {
    await browser.close();
  }
}

if (ONLY !== "vr") await flat();
if (ONLY !== "flat") await vr();
console.log(JSON.stringify({ ok: !fail.length, checks: Object.keys(results).length, fail }, null, 2));
process.exit(fail.length ? 1 : 0);
