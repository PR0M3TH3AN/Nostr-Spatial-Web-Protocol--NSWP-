// The daily counts of the Tour and the Arcade (sites/shared/level-counts.ts), in a real browser at the worlds' real
// addresses, sealed: every request is answered here or refused, and what the page would have sent to BitPulse is read
// and kept on this machine. A visitor who hasn't been told finds a board by the arrival; nothing goes before they press
// OK on it (or have had it in view ten seconds), and nothing at all after "Turn off".
//
// Pictures of the board, at a desk and on a phone, go to SHOTS.
//
//   npm run build && npm run trial trials/level-counts.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".wasm": "application/wasm", ".ogg": "audio/ogg" };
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

const open = async (site, o) => {
  const origin = `https://${site}.bitblocks.network`;
  const dist = join(NSWP, "sites", site, "dist");
  if (!existsSync(join(dist, "index.html"))) throw new Error("Build the sites first: npm run build");
  const sent = [];
  const errors = [];
  const ctx = await browser.newContext(o);
  // The counting leaves out a browser that says a script drives it, as this one does.
  await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "webdriver", { get: () => false }));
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
  return { ctx, page, sent, errors, load, names: () => counted(sent, false), arrivals: () => counted(sent, true) };
};
/** The board as it stands on the screen: its corners and its three buttons, by the camera that draws it. */
const board = (page) => page.evaluate(async () => {
  const p = window.__nswpTest.panels.list().find((p) => p.source.title === "Daily counts");
  if (!p) return null;
  let body = null;
  p.group.traverse((o) => { if (o.material?.map && o.material.map === p.source.texture) body = o; });
  const camera = body && await new Promise((done) => {
    const was = body.onBeforeRender;
    const over = (c) => { clearTimeout(late); body.onBeforeRender = was; done(c); };
    const late = setTimeout(() => over(null), 3000);
    // The visitor's own camera, not a door's window's.
    body.onBeforeRender = (_r, _s, c) => { if (Math.abs((c.aspect ?? 0) - innerWidth / innerHeight) < 0.02) over(c); };
  });
  if (!camera) return { drawn: false };
  const at = (x, y) => {
    const v = body.localToWorld(body.position.clone().set(x, y, 0)).project(camera);
    return [Math.round(((v.x + 1) / 2) * innerWidth), Math.round(((1 - v.y) / 2) * innerHeight)];
  };
  const foot = -0.5 + (86 / 1024) * p.source.aspect;
  const world = (x) => body.localToWorld(body.position.clone().set(x, foot, 0)).toArray();
  return { ...p.place(), world: { ok: world(-0.31), off: world(0), more: world(0.31) }, aspect: p.source.aspect, corners: [at(-0.5, 0.5), at(0.5, 0.5), at(-0.5, -0.5), at(0.5, -0.5)], ok: at(-0.31, foot), off: at(0, foot), more: at(0.31, foot), screen: [innerWidth, innerHeight] };
});
/**
 * Press one of its buttons as a visitor does: a tap, or a click. At a desk the first click takes the mouse, and after
 * that what is pressed is what they look at, so they turn to it first.
 */
const press = async (page, what, touch) => {
  const b = await board(page);
  if (!b?.[what]) return false;
  if (touch) await page.touchscreen.tap(...b[what]);
  else if (await page.evaluate(() => !!document.pointerLockElement)) {
    await page.evaluate(([px, py, pz]) => {
      const t = window.__nswpTest;
      const [x, z] = t.where();
      const deg = 180 / Math.PI;
      t.face(Math.atan2(x - px, z - pz) * deg, Math.atan2(py - 1.6, Math.hypot(px - x, pz - z)) * deg);
    }, b.world[what]);
    await page.waitForTimeout(400);
    await page.mouse.down();
    await page.mouse.up();
  } else await page.mouse.click(...b[what]);
  await page.waitForTimeout(500);
  return true;
};
const inside = (b) => !!b?.corners && b.corners.every(([x, y]) => x >= 0 && y >= 0 && x <= b.screen[0] && y <= b.screen[1]);
const walkTour = async (page) => {
  for (let i = 0; i < 5; i++) {
    await page.evaluate((z) => window.__nswpTest.teleport(0, z), 1 - i * 4.2);
    await page.waitForTimeout(400);
  }
};

try {
  for (const [site, view, o] of [["tour", "desk", { viewport: { width: 1280, height: 720 } }], ["arcade", "desk", { viewport: { width: 1280, height: 720 } }], ["tour", "phone", { viewport: { width: 390, height: 760 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, userAgent: "Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36" }]]) {
    const v = await open(site, o);
    const b = await board(v.page);
    await v.page.screenshot({ path: join(SHOTS, `level-counts-${site}-${view}.png`) });
    check(`${site}, ${view}: a new visitor finds the board, all of it in view from where they arrive`, inside(b), b);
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
    check("left alone, the board counts as shown after ten seconds in view, and stays until it is answered", early === 0 && v.names().join() === "level-start tour desktop" && inside(await board(v.page)), { early, sent: v.sent });
    await v.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `FAIL: ${fail.length} of ${Object.keys(results).length}\n${fail.join("\n")}` : `PASS: ${Object.keys(results).length} of ${Object.keys(results).length}`);
process.exit(fail.length ? 1 : 0);
