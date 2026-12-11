// A click or a tap on a thing means what the world said of it (docs/plans/intent-in-every-mode.md, step 5; SDK
// means.ts `things`, sites/shared/world.ts): in this checkout's Grove under its built rules, the Grove's ball said
// to be taken ("Take the ball") by a few lines of a world's code run in the page.
//
//   - At a casual desk, by real mouse presses: the pointer over the ball shows "Take the ball" and a hand; a click
//     from across the Grove walks the visitor there first, and then the world is told `take`, with the ball; a
//     click again, near, tells it at once; said for `fire`, a click from afar is told at once, with no walk.
//   - On a phone (touch, a real tap): a tap on the ball walks there and takes it, the same.
//   - In a made-up headset (iwer), into it by a real press: a hand pointed at the ball and its trigger pulled from
//     across the Grove jumps the visitor to just inside reach, and the world is told `take`, with the ball; pulled
//     again, near, at once; said for `fire`, at once from afar, with no jump (docs/backlog/game-worlds-kit-gaps.md,
//     "A thing named for a meaning is not pressed by a headset's trigger").
//
// What is real: the Grove as built, its rules, the kit in it, the presses. Made up: the world's lines that say the
// ball's meaning (a trial's), the headset, and every relay (this script: nothing is sent anywhere).
//
//   npm run trial -- trials/clicks-by-meaning.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
/** MEAN_REACH (means.ts) and the walk's quarter metre of slack. */
const MEAN = 2.25;
const DIST = join(NSWP, "sites", "grove", "dist");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

setTimeout(() => {
  console.error("clicks-by-meaning: over eight minutes, stopped: something waited with no end");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(phone, headset = false) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } }) });
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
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
  page.on("console", (m) => m.type() === "error" && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // Drawing steadily before anything is looked at: a busy machine draws a frame or two a second at first, and what
  // is pointed at, and a walk, go by frames.
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, drawn0), 90000);
  // The world's lines: the ball, said to be taken; what it is told, kept for this script.
  await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    window.__scene = top;
    window.__ball = top.getObjectByName("grove-ball");
    window.__heard = [];
    window.__means = window.__nswpTest.controls.means([{ meaning: "take", says: "Take the ball", things: [window.__ball] }]);
    window.__means.on("take", (v, thing) => window.__heard.push({ meaning: "take", v, ball: thing === window.__ball }));
  });
  /** Where the ball is on the screen, in the page's pixels, and how far the visitor stands from it along the floor. */
  const ballOnScreen = () => ev(() => {
    let cam = null;
    window.__scene.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== window.__scene) cam = o; });
    cam.updateMatrixWorld(true);
    const at = window.__ball.getWorldPosition(window.__ball.position.clone());
    const head = cam.getWorldPosition(cam.position.clone());
    const s = at.clone().project(cam);
    return { x: ((s.x + 1) / 2) * innerWidth, y: ((1 - s.y) / 2) * innerHeight, ahead: s.z < 1, far: Math.hypot(at.x - head.x, at.z - head.z) };
  });
  return { ctx, page, errors, until, ev, ballOnScreen };
}

try {
  // ---- A casual desk.
  {
    const { ctx, page, errors, until, ev, ballOnScreen } = await open(false);
    const b0 = await ballOnScreen();
    check("desk: the ball is in view, out of reach", b0.ahead && b0.x > 0 && b0.x < 1100 && b0.y > 0 && b0.y < 700 && b0.far > 2.5, b0);
    await page.mouse.move(b0.x, b0.y);
    const over = await until(() => page.locator("nswp-hud").getByText("Take the ball").first().isVisible(), 10000);
    const cursor = await ev(() => document.querySelector("canvas")?.style.cursor);
    check("desk: over the ball, its words beside the controls and a hand", !!over && cursor === "pointer", { over, cursor });
    await page.mouse.click(b0.x, b0.y);
    const told = await until(async () => ((await ev(() => window.__heard.length)) ? await ev(() => window.__heard) : null), 15000);
    const b1 = await ballOnScreen();
    check("desk: a click from afar walks there first, then the world is told take, with the ball", !!told && told.length === 1 && told[0].v === true && told[0].ball && b1.far <= MEAN, { told, far: b1.far });
    // Walked to just inside the reach, the ball is clear of the bar at the foot of the view: what is clicked is it.
    const clearOfBar = await ev(([x, y]) => document.elementFromPoint(x, y)?.tagName === "CANVAS", [b1.x, b1.y]);
    check("desk: walked there, the ball is clear of the bar", clearOfBar && b1.far > 1.5, { b1, clearOfBar });
    await page.mouse.click(b1.x, b1.y);
    await page.waitForTimeout(400);
    const again = await ev(() => window.__heard);
    const b2 = await ballOnScreen();
    check("desk: near, a click tells it at once, with no walk", again.length === 2 && Math.abs(b2.far - b1.far) < 0.05, { again, before: b1, after: b2.far });
    // Said for fire instead, from across the Grove: told at once, with no walk.
    await ev(() => {
      window.__means.done();
      window.__means = window.__nswpTest.controls.means([{ meaning: "fire", says: "Fire at the ball", things: [window.__ball] }]);
      window.__means.on("fire", (v, thing) => window.__heard.push({ meaning: "fire", v, ball: thing === window.__ball }));
    });
    // Back across the Grove: held until they are well out of reach (frames are slow here).
    await page.keyboard.down("KeyS");
    await until(async () => (await ballOnScreen()).far > 3.5, 15000);
    await page.keyboard.up("KeyS");
    await page.waitForTimeout(300);
    const b3 = await ballOnScreen();
    await page.mouse.click(b3.x, b3.y);
    await page.waitForTimeout(500);
    const fired = (await ev(() => window.__heard)).filter((h) => h.meaning === "fire");
    const b4 = await ballOnScreen();
    check("desk: said for fire, a click from afar is told at once (down and up), with no walk", b3.far > 2.5 && fired.length === 2 && fired[0].v === true && fired[1].v === false && fired.every((f) => f.ball) && Math.abs(b4.far - b3.far) < 0.05, { far: b3.far, fired, after: b4.far });
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone.
  {
    const { ctx, page, errors, until, ev, ballOnScreen } = await open(true);
    const b0 = await ballOnScreen();
    check("phone: the ball is in view, out of reach", b0.ahead && b0.x > 0 && b0.x < 390 && b0.y > 0 && b0.y < 844 && b0.far > 2.5, b0);
    await page.touchscreen.tap(b0.x, b0.y);
    const told = await until(async () => ((await ev(() => window.__heard.length)) ? await ev(() => window.__heard) : null), 15000);
    const b1 = await ballOnScreen();
    check("phone: a tap walks there first, then the world is told take, with the ball", !!told && told.length === 1 && told[0].ball && b1.far <= MEAN, { told, far: b1.far });
    check("phone: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev, ballOnScreen } = await open(false, true);
    // Into it with a real press of Enter VR.
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: in, by a real press", !!presenting, await ev(() => window.__nswpTest.state.xr));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await page.waitForTimeout(800);
    /** The right hand held ahead of the head, pointing straight at the ball, its trigger pulled and let go. */
    const trigger = async () => {
      await ev(() => {
        let cam = null;
        window.__scene.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== window.__scene) cam = o; });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const p = { x: 0.05, y: 1.4, z: -0.2 };
        const at = rig.worldToLocal(window.__ball.getWorldPosition(window.__ball.position.clone()));
        let b = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
        const n = Math.hypot(b.x, b.y, b.z);
        b = { x: b.x / n, y: b.y / n, z: b.z / n };
        // The turn that takes the hand's own forward (0, 0, -1) to there.
        const q = [b.y, -b.x, 0, 1 - b.z];
        const m = Math.hypot(...q);
        const c = window.__xr.controllers.right;
        c.position.set(p.x, p.y, p.z);
        c.quaternion.set(q[0] / m, q[1] / m, q[2] / m, q[3] / m);
      });
      await page.waitForTimeout(500);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await page.waitForTimeout(250);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    };
    const start = await ev(() => window.__nswpTest.where());
    const b0 = await ballOnScreen();
    check("headset: the ball stands out of reach", b0.far > 2.5, b0);
    await trigger();
    const told = await until(async () => ((await ev(() => window.__heard.length)) ? await ev(() => window.__heard) : null), 15000);
    await page.waitForTimeout(600);
    const b1 = await ballOnScreen();
    check("headset: the trigger from afar jumps there first, then the world is told take, with the ball", !!told && told.length === 1 && told[0].v === true && told[0].ball && b1.far <= MEAN && b1.far < b0.far - 0.5, { told, from: b0.far, far: b1.far });
    await page.waitForTimeout(1500); // the pace between steps
    await trigger();
    await page.waitForTimeout(600);
    const again = await ev(() => window.__heard);
    const b2 = await ballOnScreen();
    check("headset: near, the trigger tells it at once, with no jump", again.length === 2 && Math.abs(b2.far - b1.far) < 0.05, { again, before: b1.far, after: b2.far });
    // Said for fire instead, back where they came in: told at once, with no jump.
    await ev(() => {
      window.__means.done();
      window.__means = window.__nswpTest.controls.means([{ meaning: "fire", says: "Fire at the ball", things: [window.__ball] }]);
      window.__means.on("fire", (v, thing) => window.__heard.push({ meaning: "fire", v, ball: thing === window.__ball }));
    });
    await ev(([x, z]) => window.__nswpTest.teleport(x, z), start);
    await page.waitForTimeout(1500);
    const b3 = await ballOnScreen();
    await trigger();
    await page.waitForTimeout(800);
    const fired = (await ev(() => window.__heard)).filter((h) => h.meaning === "fire");
    const b4 = await ballOnScreen();
    check("headset: said for fire, the trigger from afar is told at once (down and up), with no jump", b3.far > 2.5 && fired.length === 2 && fired[0].v === true && fired[1].v === false && fired.every((f) => f.ball) && Math.abs(b4.far - b3.far) < 0.05, { far: b3.far, fired, after: b4.far });
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`clicks-by-meaning: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`clicks-by-meaning: ${Object.keys(results).length} checks, all as expected`);
