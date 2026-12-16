// A portal window's water (packages/sdk/src/three.ts, `createPortalWindow`, `ripplePortal`), in this checkout's
// Grove, standing in front of a door whose preview is shown:
//   - the surface moves: two pictures of the door a moment apart differ, where glass (the same window, its water
//     turned off) doesn't;
//   - a ripple shows where it is asked for: just after it, the door differs most near that point, little far from it;
//   - with the visitor's Motion off, the surface is still, and a ripple is a brightening near its point that fades;
//   - what it costs: how often the world drew a frame over a few seconds with the door filling most of the view,
//     water against glass, twice each way.
// Its picture is decoded off the page's thread (`decodePanorama`). Pictures of it (water, a ripple) go to SHOTS, for the report: never committed.
//
// What is real: this checkout's build of the Grove and its kit, a real Chrome. Made up: where the visitor stands (the
// trial puts them in front of the door), and the ripple's moment (the world's test hook, as a crossing makes it).
// It draws with SwiftShader, on this machine's processor: a frame costs far more than on a headset's graphics, so
// the cost is said as how much more the water takes than glass here, not as a headset's milliseconds. Nothing is
// fetched from anywhere else.
//
//   npm run build && npm run trial -- trials/portal-water.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { NO_ICE, SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// A local address (`.localhost`): the room keeps to `NO_ICE` only on one (room.ts `trialAsksNoIce`).
const WORLD = "https://grove.localhost";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "portal-water");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const measured = {};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  // Its room asks nowhere for TURN servers (room.ts `ICE_FROM`): sealed, nothing is asked of anywhere else.
  await ctx.addInitScript(NO_ICE);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((m) => { let msg; try { msg = JSON.parse(String(m)); } catch { return; } if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]])); }));
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    // The world names its visitor's sign-in address, which is refused here: nothing of this trial needs it.
    if (url.origin === "https://bitlogin.network") return route.abort();
    if (url.origin !== WORLD) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // A shader that doesn't compile is said on the console, not thrown: it is an error here too.
  page.on("console", (m) => { if (m.type() === "error" && /shader|THREE\.WebGLProgram/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(150); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000);
  const which = await until(() => page.evaluate(() => { const w = window.__nswpTest.windows?.() ?? []; const i = w.findIndex(Boolean); return i >= 0 ? i + 1 : 0; }), 30000);
  check("a door shows its preview through a window", which > 0, await page.evaluate(() => (window.__nswpTest.windows?.() ?? []).map(Boolean)));
  const door = which - 1;
  // Its picture was decoded off the page's thread (`decodePanorama`): a bitmap the right way up, uploaded as it is.
  const picture = await page.evaluate((i) => { const t = window.__nswpTest.windows()[i].material.uniforms.pano.value; return { kind: t.image?.constructor?.name ?? null, flipY: t.flipY, w: t.image?.width, h: t.image?.height }; }, door);
  check("its picture was decoded off the page's thread: a bitmap, uploaded as it is", picture.kind === "ImageBitmap" && picture.flipY === false, picture);

  // Stand 1.6 m in front of that door, facing it, the menu put away.
  await page.evaluate((i) => {
    const t = window.__nswpTest;
    t.hud?.setOpen(false);
    const w = t.windows()[i];
    let top = w;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    const at = w.getWorldPosition(w.position.clone());
    const normal = w.getWorldDirection(w.position.clone()).setY(0).normalize();
    rig.position.set(at.x + normal.x * 1.6, rig.position.y, at.z + normal.z * 1.6);
    rig.rotation.set(0, Math.atan2(normal.x, normal.z), 0);
    cam.rotation.set(0, 0, 0);
    const eye = cam.getWorldPosition(w.position.clone());
    cam.rotation.x = Math.atan2(at.y - eye.y, 1.6);
    window.__door = { at: at.toArray() };
  }, door);
  await page.waitForTimeout(800);
  /** Where the door's window is on the screen, as a box, and a point on it to ripple from. */
  const frame = await page.evaluate((i) => {
    const t = window.__nswpTest;
    const w = t.windows()[i];
    let top = w;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    w.geometry.computeBoundingBox();
    const b = w.geometry.boundingBox;
    const corners = [[b.min.x, b.min.y], [b.max.x, b.min.y], [b.min.x, b.max.y], [b.max.x, b.max.y]].map(([x, y]) => { const p = w.localToWorld(w.position.clone().set(x, y, 0)).project(cam); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight]; });
    const xs = corners.map((c) => c[0]);
    const ys = corners.map((c) => c[1]);
    // A point a third of the way up the window, left of its middle, in the world and on the screen.
    const pt = w.localToWorld(w.position.clone().set(b.min.x + (b.max.x - b.min.x) * 0.35, b.min.y + (b.max.y - b.min.y) * 0.35, 0));
    const ps = pt.clone().project(cam);
    return { box: { x: Math.max(0, Math.min(...xs)), y: Math.max(0, Math.min(...ys)), w: Math.max(...xs) - Math.max(0, Math.min(...xs)), h: Math.max(...ys) - Math.max(0, Math.min(...ys)) }, point: pt.toArray(), screen: [((ps.x + 1) / 2) * innerWidth, ((1 - ps.y) / 2) * innerHeight] };
  }, door);
  check("the door's window fills much of the view", frame.box.w > 200 && frame.box.h > 250, frame.box);
  // Compared only inside the arch: its corners outside it show the door's own veil and frame, which move of themselves.
  frame.box = { x: frame.box.x + frame.box.w * 0.22, y: frame.box.y + frame.box.h * 0.45, w: frame.box.w * 0.56, h: frame.box.h * 0.45 };

  /** The door's box, as greys, for comparing two moments. */
  const grab = async () => {
    const png = await page.screenshot({ clip: { x: Math.round(frame.box.x), y: Math.round(frame.box.y), width: Math.round(Math.min(frame.box.w, 960 - frame.box.x)), height: Math.round(Math.min(frame.box.h, 640 - frame.box.y)) } });
    return page.evaluate(async (b64) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, img.width, img.height).data;
      const grey = [];
      for (let i = 0; i < d.length; i += 4) grey.push((d[i] + d[i + 1] + d[i + 2]) / 3);
      return { w: img.width, h: img.height, grey };
    }, png.toString("base64"));
  };
  /** How different two moments are: overall, and near and far from a point on the screen (mean grey difference). */
  const differ = (a, b, near = null) => {
    let all = 0, nearSum = 0, nearN = 0, farSum = 0, farN = 0;
    for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) {
      const k = y * a.w + x;
      const dd = Math.abs(a.grey[k] - b.grey[k]);
      all += dd;
      if (near) {
        const dist = Math.hypot(x + frame.box.x - near[0], y + frame.box.y - near[1]);
        if (dist < 60) { nearSum += dd; nearN++; } else if (dist > 160) { farSum += dd; farN++; }
      }
    }
    return { all: all / (a.w * a.h), near: nearN ? nearSum / nearN : 0, far: farN ? farSum / farN : 0 };
  };
  const meanNear = (a, near) => { let s = 0, n = 0; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) if (Math.hypot(x + frame.box.x - near[0], y + frame.box.y - near[1]) < 60) { s += a.grey[y * a.w + x]; n++; } return n ? s / n : 0; };
  const setWater = (on) => page.evaluate(({ i, on }) => { window.__nswpTest.windows()[i].material.uniforms.water.value = on ? 1 : 0; }, { i: door, on });

  // ---- 1. The surface moves, and glass doesn't.
  await page.screenshot({ path: join(shots, "water.png") });
  const w1 = await grab();
  await page.waitForTimeout(700);
  const w2 = await grab();
  const waterMoved = differ(w1, w2).all;
  await setWater(false);
  await page.waitForTimeout(300);
  const g1 = await grab();
  await page.waitForTimeout(700);
  const g2 = await grab();
  const glassMoved = differ(g1, g2).all;
  await setWater(true);
  measured.surface = { waterChange: +waterMoved.toFixed(2), glassChange: +glassMoved.toFixed(2) };
  check("the water moves: two moments differ", waterMoved > 1 && waterMoved > glassMoved * 3, measured.surface);
  check("glass, the same window without its water, is still", glassMoved < 0.6, measured.surface);

  // ---- 2. A ripple shows where it is asked for.
  // Against the water's own change over the same time: what the ripple adds, near its point and far from it. A
  // picture takes a second or more here, longer than a ripple's front stays near its point, so the page's clock is
  // slowed tenfold for this (performance.now, which the window keeps its time by), and put back after.
  await page.evaluate(() => { const real = performance.now.bind(performance); const t0 = real(); window.__realNow = real; performance.now = () => t0 + (real() - t0) * 0.1; });
  await page.waitForTimeout(300);
  const a0 = await grab();
  await page.waitForTimeout(250);
  const a1 = await grab();
  await page.evaluate(({ i, at }) => window.__nswpTest.rippleDoor(i, at, 1.5), { i: door, at: frame.point });
  await page.waitForTimeout(250);
  const during = await grab();
  await page.screenshot({ path: join(shots, "ripple.png") });
  const calm = differ(a0, a1, frame.screen);
  const rippled = differ(a1, during, frame.screen);
  measured.ripple = { near: +rippled.near.toFixed(2), far: +rippled.far.toFixed(2), calmNear: +calm.near.toFixed(2), calmFar: +calm.far.toFixed(2) };
  const addsNear = rippled.near - calm.near;
  const addsFar = rippled.far - calm.far;
  check("a ripple changes the water most near where it was asked", addsNear > 2 && addsNear > addsFar * 2, measured.ripple);
  await page.evaluate(() => { performance.now = window.__realNow; });
  await page.waitForTimeout(2800);

  // ---- 3. Motion off: the surface still, a ripple a brightening that fades, near its point.
  await page.evaluate(() => window.__nswpTest.controls.setTheme({ motion: false }));
  await page.waitForTimeout(300);
  const s1 = await grab();
  await page.waitForTimeout(700);
  const s2 = await grab();
  const stillMoved = differ(s1, s2).all;
  check("with Motion off, the water is still", stillMoved < 0.6, { stillMoved });
  await page.evaluate(({ i, at }) => window.__nswpTest.rippleDoor(i, at, 1.5), { i: door, at: frame.point });
  await page.waitForTimeout(150);
  const bright = await grab();
  const lit = differ(s2, bright, frame.screen);
  await page.waitForTimeout(2700);
  const faded = await grab();
  measured.reduced = { stillMoved: +stillMoved.toFixed(2), near: +lit.near.toFixed(2), far: +lit.far.toFixed(2), brighterBy: +(meanNear(bright, frame.screen) - meanNear(s2, frame.screen)).toFixed(2), afterFade: +differ(s2, faded).all.toFixed(2) };
  check("a ripple is a brightening near its point", measured.reduced.brighterBy > 2 && lit.near > lit.far * 2, measured.reduced);
  check("which fades, leaving the water as it was", measured.reduced.afterFade < 0.6, measured.reduced);
  await page.evaluate(() => window.__nswpTest.controls.setTheme({ motion: true }));

  // ---- 4. What it costs: frames drawn in four seconds, water and glass, twice each way.
  const frames = (ms) => page.evaluate((ms) => new Promise((done) => { let n = 0; const end = performance.now() + ms; const tick = () => { n++; if (performance.now() < end) requestAnimationFrame(tick); else done(n); }; requestAnimationFrame(tick); }), ms);
  const runs = { water: [], glass: [] };
  for (const way of ["water", "glass", "glass", "water"]) {
    await setWater(way === "water");
    await page.waitForTimeout(400);
    runs[way].push(await frames(4000));
  }
  const fps = (k) => runs[k].reduce((a, b) => a + b, 0) / runs[k].length / 4;
  measured.cost = { waterFps: +fps("water").toFixed(1), glassFps: +fps("glass").toFixed(1), waterMsPerFrame: +(1000 / fps("water")).toFixed(1), glassMsPerFrame: +(1000 / fps("glass")).toFixed(1), doorPixels: Math.round(frame.box.w * frame.box.h), viewPixels: 960 * 640, drawnWith: "SwiftShader (processor)" };
  check("nothing went wrong on the page", errors.length === 0, errors);
  check("nothing was asked of anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}

console.log(JSON.stringify({ results, measured }, null, 2));
const total = Object.keys(results).length;
console.log(fail.length ? `\n${fail.length} of ${total} checks failed: ${fail.join("; ")}` : `\nall ${total} checks passed`);
process.exit(fail.length ? 1 : 0);
