// The daily counts of the Tour and the Arcade (sites/shared/level-counts.ts), in a real browser at the worlds' real
// addresses, sealed: every request is answered here or refused, and what the page would have sent to BitPulse is read
// and kept on this machine. A visitor who hasn't been told finds a board by the arrival; nothing goes before they press
// OK on it (or have had it in view ten seconds), and nothing at all after "Turn off". It stands in front of no door,
// not the Tour's guide and not its first ring; goes by itself once it has been read; and is not there for somebody told
// on another page of bitblocks.network. A door counts when the page really goes, not when it was only asked about.
//
// Pictures of the board, at a desk, on a phone and in a made-up headset (iwer), go to SHOTS.
//
//   npm run build && npm run trial trials/level-counts.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".ogg": "audio/ogg" };
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const PORTAL = "https://portal.bitblocks.network";
const COLLECT = "https://collect.relay.bitblocks.network/v1/totals";
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got };
  if (!ok) fail.push(name);
};
mkdirSync(SHOTS, { recursive: true });
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });

/** What was counted, in order; how long the arrival took comes when the kit knows it, so it is asked for by itself. */
const counted = (sent, arrival) => sent.filter((b) => b.count && b.count.startsWith("world-") === arrival).map((b) => [b.count, b.a, b.b].filter(Boolean).join(" "));

const open = async (site, { headset = false, told = false, ...o }) => {
  const origin = `https://${site}.bitblocks.network`;
  const dist = join(NSWP, "sites", site, "dist");
  if (!existsSync(join(dist, "index.html"))) throw new Error("Build the sites first: npm run build");
  const sent = [];
  const errors = [];
  const ctx = await browser.newContext(o);
  // The counting leaves out a browser that says a script drives it, as this one does.
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  if (told) await ctx.addCookies([{ name: "__Secure-bpTold", value: "3", domain: ".bitblocks.network", path: "/", secure: true, sameSite: "Strict" }]);
  // What a page sends as its last act is kept on the page's own side too: nothing here can be sure to hear it.
  await ctx.addInitScript((to) => {
    const real = window.fetch;
    window.fetch = function (url, init) {
      if (String(url) === to) localStorage.setItem("trial:sent", (localStorage.getItem("trial:sent") ?? "") + init.body + "\n");
      return real.apply(this, arguments);
    };
  }, COLLECT);
  const portal = { opens: false, asked: 0 };
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => {
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    });
  });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.href === COLLECT) {
      sent.push(JSON.parse(route.request().postData() ?? "{}"));
      return route.fulfill({ status: 204, headers: { "Access-Control-Allow-Origin": origin } });
    }
    // BitPortal, a stand-in: it answers nothing (the page stays where it is), or with an empty page of its own.
    if (url.origin === PORTAL && route.request().isNavigationRequest()) {
      portal.asked++;
      return portal.opens ? route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>there</title>" }) : route.fulfill({ status: 204 });
    }
    if (url.origin !== origin) return route.abort();
    const on = normalize(join(dist, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (/content security policy/i.test(m.text())) errors.push(m.text()); });
  const load = async () => {
    await page.goto(`${origin}/`, { timeout: 60000 });
    await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && window.__nswpTest.crossing?.() === "none", null, { timeout: 60000 });
    await page.waitForTimeout(1200);
  };
  await load();
  /** Into the made-up headset with a real press on the page's VR button. */
  const enterHeadset = async () => {
    const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
    const presenting = () => page.evaluate(() => window.__nswpTest.state.xr === "presenting");
    await enter.waitFor({ state: "visible", timeout: 30000 });
    await enter.click();
    for (let i = 0; i < 60 && !(await presenting()); i++) await page.waitForTimeout(300);
    await page.waitForTimeout(800);
    return presenting();
  };
  return { ctx, page, sent, errors, load, portal, origin, enterHeadset, names: () => counted(sent, false), arrivals: () => counted(sent, true) };
};
/** The board as it stands on the screen: its corners and its three buttons, by the camera that draws it. */
const board = (page, things = []) => page.evaluate(async (things) => {
  const p = window.__nswpTest.panels.list().find((p) => p.source.title === "Daily counts");
  if (!p) return null;
  let body = null;
  p.group.traverse((o) => { if (o.material?.map && o.material.map === p.source.texture) body = o; });
  const worn = window.__nswpTest.state.xr === "presenting";
  const camera = body && await new Promise((done) => {
    const was = body.onBeforeRender;
    const over = (c) => { clearTimeout(late); body.onBeforeRender = was; done(c); };
    const late = setTimeout(() => over(null), 3000);
    // The visitor's own camera, not a door's window's.
    // In a headset, an eye: the session's own camera has a viewport.
    body.onBeforeRender = (_r, _s, c) => { if (worn ? c.viewport : Math.abs((c.aspect ?? 0) - innerWidth / innerHeight) < 0.02) over(c); };
  });
  if (!camera) return { drawn: false };
  const at = (x, y) => {
    const v = body.localToWorld(body.position.clone().set(x, y, 0)).project(camera);
    return [Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)];
  };
  // Where other things are on the screen: a box across the way it is looked at, or a ring on the floor.
  const eye = body.position.clone().setFromMatrixPosition(camera.matrixWorld);
  const covers = things.map(({ name, x, z, half, low = 0, high = 0, flat }) => {
    const far = Math.hypot(x - eye.x, z - eye.z);
    const points = flat
      ? Array.from({ length: 12 }, (_, i) => [x + Math.sin((i * Math.PI) / 6) * half, 0, z + Math.cos((i * Math.PI) / 6) * half])
      : [-1, 1].flatMap((s) => [low, high].map((y) => [x + (s * half * (eye.z - z)) / far, y, z + (s * half * (x - eye.x)) / far]));
    const on = points.map((p) => body.position.clone().set(...p).project(camera)).map((v) => [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight]);
    const mine = [at(-0.5, 0.5), at(0.5, 0.5), at(-0.5, -0.5), at(0.5, -0.5)];
    const range = (l, i) => [Math.min(...l.map((p) => p[i])), Math.max(...l.map((p) => p[i]))];
    const [a, b, c, d] = [range(on, 0), range(on, 1), range(mine, 0), range(mine, 1)];
    return Math.min(a[1], c[1]) - Math.max(a[0], c[0]) > 1 && Math.min(b[1], d[1]) - Math.max(b[0], d[0]) > 1 ? name : null;
  }).filter(Boolean);
  const foot = -0.5 + (86 / 1024) * p.source.aspect;
  const world = (x) => body.localToWorld(body.position.clone().set(x, foot, 0)).toArray();
  // What of it the page's own bar, name or buttons lie over: its corners with the title's bar and the frame, and its buttons.
  const corners = [-0.515, 0.515].flatMap((x) => [0.5 + 0.112 * p.source.aspect, -0.5 - 0.015 * p.source.aspect].map((y) => at(x, y)));
  const view = document.querySelector("canvas");
  const under = worn ? [] : [...corners, at(-0.31, foot), at(0, foot), at(0.31, foot)].filter(([x, y]) => document.elementFromPoint(x, y) !== view);
  return { ...p.place(), covers, under, whole: corners, eye: eye.toArray(), world: { ok: world(-0.31), off: world(0), more: world(0.31) }, aspect: p.source.aspect, corners: [at(-0.5, 0.5), at(0.5, 0.5), at(-0.5, -0.5), at(0.5, -0.5)], ok: at(-0.31, foot), off: at(0, foot), more: at(0.31, foot), screen: [innerWidth, innerHeight] };
}, things);
/** What the board must not stand in front of: this world's doors, and the Tour's guide and first ring (their places in its main.ts). */
const keepClear = (page, site) => page.evaluate((site) => {
  const main = window.__nswpTest.state.mainDoor;
  const doors = site === "tour" ? [["the Gallery's door", -2, -20.6], ["the Arcade's door", 2, -20.6]] : [["the Tour's door", -6.5, -3], ["the Grove's door", 6.5, -3]];
  return [
    ...doors.map(([name, x, z]) => ({ name, x, z, half: 1, low: 0, high: 3 })),
    ...(main ? [{ name: "the main door", x: main.x, z: main.z, half: 1.28, low: 0, high: 3.6 }] : []),
    ...(site === "tour" ? [{ name: "the guide", x: -2.2, z: 1.4, half: 0.35, low: 0, high: 1.75 }, { name: "the first ring", x: 0, z: 1, half: 1.05, flat: true }] : []),
  ];
}, site);
/**
 * Press one of its buttons as a visitor does: a tap, or a click. At a desk the mouse looks round from the start, and what
 * a click presses is what the dot in the middle is on, the first click too: so they turn to it first.
 */
const press = async (page, what, touch) => {
  const b = await board(page);
  if (!b?.[what]) return false;
  if (touch) await page.touchscreen.tap(...b[what]);
  else {
    if (!(await page.evaluate(() => !!document.pointerLockElement))) await page.mouse.move(b.screen[0] / 2, b.screen[1] / 2);
    await page.evaluate(([px, py, pz]) => {
      const t = window.__nswpTest;
      const [x, z] = t.where();
      const deg = 180 / Math.PI;
      t.face(Math.atan2(x - px, z - pz) * deg, Math.atan2(py - 1.6, Math.hypot(px - x, pz - z)) * deg);
    }, b.world[what]);
    await page.waitForTimeout(400);
    await page.mouse.down();
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  return true;
};
const inside = (b) => !!b?.corners && b.under.length === 0 && [...b.corners, ...b.whole].every(([x, y]) => x >= 0 && y >= 0 && x <= b.screen[0] && y <= b.screen[1]);
const walkTour = async (page) => {
  for (let i = 0; i < 5; i++) {
    await page.evaluate((z) => window.__nswpTest.teleport(0, z), 1 - i * 4.2);
    await page.waitForTimeout(400);
  }
};

try {
  for (const [site, view, o] of [["tour", "desk", { viewport: { width: 1280, height: 720 } }], ["arcade", "desk", { viewport: { width: 1280, height: 720 } }], ["tour", "phone", { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36" }]]) {
    const v = await open(site, o);
    const things = await keepClear(v.page, site);
    const b = await board(v.page, things);
    await v.page.screenshot({ path: join(SHOTS, `level-counts-${site}-${view}.png`) });
    check(`${site}, ${view}: a new visitor finds the board, all of it in view from where they arrive and nothing of the page over it`, inside(b), b);
    check(`${site}, ${view}: it stands in front of no door, guide or first ring`, b?.covers?.length === 0 && things.some((t) => t.name === "the main door"), { covers: b?.covers, things });
    const touch = view === "phone";
    await press(v.page, "more", touch);
    await v.page.screenshot({ path: join(SHOTS, `level-counts-${site}-${view}-whole.png`) });
    await press(v.page, "more", touch);
    check(`${site}, ${view}: "Read it all" and "Back" leave the board standing`, (await board(v.page)) !== null, null);
    check(`${site}, ${view}: nothing has gone yet`, v.sent.length === 0, v.sent);
    await press(v.page, "ok", touch);
    check(`${site}, ${view}: OK takes the board away, and the start is counted`, (await board(v.page)) === null && v.names().join() === `level-start ${site} ${view === "phone" ? "phone" : "desktop"}`, { board: await board(v.page), sent: v.sent });
    const device = view === "phone" ? "phone" : "desktop";
    check(`${site}, ${view}: the first picture is counted once, with the start`, v.arrivals().filter((n) => n.startsWith("world-drawn ")).length === 1 && !!v.arrivals()[0]?.endsWith(` ${device}`), v.arrivals());
    await v.page.waitForTimeout(11000);
    check(`${site}, ${view}: then how busy the page was, once, and no headset`, v.arrivals().filter((n) => n.startsWith("world-busy ")).length === 1 && v.arrivals().length === 2, v.arrivals());
    if (site === "tour") {
      await walkTour(v.page);
      const want = ["looking", "moving", "doors", "before-you-go", "home"].map((a) => `level-area tour.${a}`);
      check(`tour, ${view}: each stop is counted once, in order, then the finish and its time`, v.names().slice(1, 7).join() === [...want, "level-end tour finished"].join() && /^level-time tour (under-30s|30-60s)$/.test(v.names()[7] ?? ""), v.names());
      await v.load();
      check(`tour, ${view}: on the next visit there is no board, and the start is counted at once`, (await board(v.page)) === null && v.names().filter((n) => n.startsWith("level-start")).length === 2, v.names());
    }
    check(`${site}, ${view}: no page error, and nothing the content rules stopped`, v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
  {
    const v = await open("tour", { viewport: { width: 1280, height: 720 } });
    const pressed = await press(v.page, "off", false);
    await walkTour(v.page);
    await v.load();
    check("Turn off: the board goes, stays away on the next visit, and nothing is ever sent", pressed && (await board(v.page)) === null && v.sent.length === 0, { pressed, sent: v.sent });
    await v.ctx.close();
  }
  {
    const v = await open("tour", { viewport: { width: 1280, height: 720 } });
    await v.page.waitForTimeout(6000);
    const early = v.sent.length;
    await v.page.waitForTimeout(8000);
    check("left alone, the board counts as shown after ten seconds in view, and still stands", early === 0 && v.names().join() === "level-start tour desktop" && inside(await board(v.page)), { early, sent: v.sent });
    await v.page.waitForTimeout(12000);
    await v.page.evaluate(() => window.__nswpTest.teleport(0, 1));
    await v.page.waitForTimeout(400);
    check("then it goes by itself, and counting goes on", (await board(v.page)) === null && v.names().includes("level-area tour.looking"), v.names());
    await v.ctx.close();
  }
  {
    const v = await open("tour", { viewport: { width: 1280, height: 720 }, told: true });
    check("told on another page of bitblocks.network: no board, and the start is counted at once", (await board(v.page)) === null && v.names().join() === "level-start tour desktop", v.names());
    // The first door, the Gallery's, by the page's own way through it.
    const kept = () => v.page.evaluate(() => (localStorage.getItem("trial:sent") ?? "").split("\n").filter((l) => l.includes("level-next")));
    await v.page.evaluate(() => void window.__nswpTest.goThrough(0));
    for (let i = 0; i < 40 && !v.portal.asked; i++) await v.page.waitForTimeout(250);
    await v.page.waitForTimeout(12000);
    check("a door that didn't open counts nothing", v.portal.asked === 1 && (await kept()).length === 0, { asked: v.portal.asked, kept: await kept() });
    v.portal.opens = true;
    await v.page.evaluate(() => void window.__nswpTest.goThrough(0));
    await v.page.waitForURL(`${PORTAL}/**`, { timeout: 30000 });
    await v.load();
    const went = await kept();
    check("gone through, it is counted once, by the world it leads to", went.length === 1 && JSON.parse(went[0]).b === "gallery", went);
    await v.ctx.close();
  }
  for (const site of ["tour", "arcade"]) {
    const v = await open(site, { viewport: { width: 1100, height: 700 }, headset: true });
    const entered = await v.enterHeadset();
    // It takes its place anew for a headset once their head has settled.
    await v.page.waitForTimeout(1500);
    const stands = await v.page.evaluate(() => { const [x, z] = window.__nswpTest.where(); return { x, z }; });
    const b = await board(v.page, await keepClear(v.page, site));
    await v.page.screenshot({ path: join(SHOTS, `level-counts-${site}-headset.png`) });
    check(`${site}, headset: the board stands beside the view, in front of no door, guide or first ring`, entered && !!b && b.covers?.length === 0 && Math.hypot(b.eye[0] - stands.x, b.eye[2] - stands.z) < 0.3 && !(b.corners?.[0][0] < 550 && b.corners?.[1][0] > 550 && b.corners?.[0][1] < 350 && b.corners?.[2][1] > 350), { entered, stands, b });
    // The menu is open as somebody first puts a headset on, low and straight ahead, with how they want to move.
    const [xs, ys] = [0, 1].map((i) => b?.whole.map((p) => p[i]) ?? [NaN]);
    check(`${site}, headset: it stands clear of the menu that opens on a first visit`, Math.min(...xs) > 685 || Math.max(...xs) < 465 || Math.max(...ys) < 395, { whole: b?.whole });
    await v.page.waitForTimeout(24000);
    check(`${site}, headset: it goes by itself, and the start is counted`, (await board(v.page)) === null && v.names()[0]?.startsWith(`level-start ${site} `), v.names());
    check(`${site}, headset: no page error, and nothing the content rules stopped`, v.errors.length === 0, v.errors);
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `FAIL: ${fail.length} of ${Object.keys(results).length}\n${fail.join("\n")}` : `PASS: ${Object.keys(results).length} of ${Object.keys(results).length}`);
process.exit(fail.length ? 1 : 0);
