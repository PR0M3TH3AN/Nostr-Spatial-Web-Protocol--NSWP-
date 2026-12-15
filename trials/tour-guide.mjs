// The Tour's guide (dialogue PR 3; docs/backlog/dialogue-into-the-kit.md): a Docent by the start that talks, in this
// checkout's Tour under its built rules.
//
//   - Its look: in sight from where visitors arrive, standing on the floor; pictures to .shots/ to look at.
//   - A casual desk, by real mouse and keys: a click on it (out of reach: walked to first) opens its conversation; its
//     face speaks while a line is said, then settles; a click on a line says it, and the face speaks again; a branch
//     that ends closes it; asked again, it greets them as someone it has met; Escape leaves.
//   - A phone, by real taps: a tap on it opens it, a tap on a line says it.
//   - A made-up headset (iwer), into it by a real press: the trigger aimed at it opens it, aimed at a line says it;
//     walking away ends it.
//
// What is real: the Tour as built, its rules, the kit, the Docent's files, the presses. Made up: the headset, and every
// relay (nothing is sent anywhere).
//
//   npm run trial -- trials/tour-guide.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://tour.test";
const DIST = join(NSWP, "sites", "tour", "dist");
const SHOTS = join(NSWP, ".shots");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
mkdirSync(SHOTS, { recursive: true });

const HELLO = "Hello! I'm the guide. This path is your first minute on the spatial web.";
const BACK = "Welcome back. The rings are where you left them.";
const RINGS = "Walk along the path. Each ring teaches one thing: stand in it, and it lights up.";
const AFTER = "Then the doors ahead lead on. And the menu always has a way back home.";
const MOVE = "Drag to look. Walk with W A S D, or point at the floor and press. In a headset, use the stick.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

setTimeout(() => {
  console.error("tour-guide: over ten minutes, stopped: something waited with no end");
  process.exit(2);
}, 10 * 60 * 1000).unref();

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
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) || /shader|WebGL/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const drawn0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 30, drawn0), 90000);
  await ev(() => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    window.__scene = top;
    window.__guide = top.getObjectByName("tour-guide");
    window.__cam = () => {
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      return cam;
    };
  });
  /** A point in the room on the screen, in the page's pixels. */
  const onScreen = (p) => ev((p) => {
    const cam = window.__cam();
    const s = cam.position.clone().set(p[0], p[1], p[2]).project(cam);
    return { x: ((s.x + 1) / 2) * innerWidth, y: ((1 - s.y) / 2) * innerHeight, ahead: s.z < 1 };
  }, p);
  /** The guide's middle, in the room: its feet are where its group is. */
  const guideAt = () => ev(() => { const p = window.__guide.getWorldPosition(window.__guide.position.clone()); return [p.x, p.y + 1.1, p.z]; });
  const talk = () => ev(() => window.__nswpTest.talks()[0] ?? null);
  const line = (i) => ev((i) => window.__nswpTest.talkLine(0, i), i);
  const shot = (name) => page.screenshot({ path: join(SHOTS, `tour-guide-${name}.png`) });
  return { ctx, page, errors, until, ev, onScreen, guideAt, talk, line, shot };
}

const inView = (p, w, h) => p.ahead && p.x > 0 && p.x < w && p.y > 0 && p.y < h;

try {
  // ---- Its look, and a casual desk.
  {
    const { ctx, page, errors, until, ev, onScreen, guideAt, talk, line, shot } = await open(false);
    const stands = await ev(() => {
      const d = window.__scene.getObjectByName("tour-guide-docent");
      if (!d || !window.__guide) return null;
      const head = d.children.find((c) => c.type === "Group");
      const at = window.__guide.getWorldPosition(window.__guide.position.clone());
      const lods = [];
      d.traverse((o) => o.name.startsWith("LOD") && !o.name.includes("-") && o.visible && lods.push(o.name));
      return { feet: at.toArray(), head: head.getWorldPosition(at.clone()).toArray().map((v) => Math.round(v * 100) / 100), drawn: lods };
    });
    check("look: the guide is there and drawn, its head at a standing visitor's eyes over where a press meets it", !!stands && stands.drawn.length === 1 && Math.abs(stands.head[1] - 1.6) < 0.05 && Math.hypot(stands.head[0] - stands.feet[0], stands.head[2] - stands.feet[2]) < 0.05, stands);
    const t0 = await talk();
    check("look: it talks (kit.talk), and is shut until used", !!t0 && !t0.open && t0.name === "Guide" && t0.speaking === false, t0);
    const g = await onScreen(await guideAt());
    check("look: in sight from where visitors arrive", inView(g, 1100, 700), g);
    await page.waitForTimeout(1500);
    await shot("arrival");
    await page.mouse.move(g.x, g.y);
    const over = await until(() => page.locator("nswp-hud").getByText("Talk to Guide").first().isVisible(), 10000);
    check("desk: over it, the kit says Talk to Guide", !!over, over);
    await page.mouse.click(g.x, g.y);
    const opened = await until(async () => { const t = await talk(); return t?.open ? t : null; }, 20000);
    check("desk: a click on it (out of reach: walked to first) opens it: its greeting, three questions and Goodbye", !!opened && opened.says === HELLO && opened.lines.length === 4 && opened.lines[3] === "Goodbye.", opened ?? (await talk()));
    check("desk: its face speaks while it says its line", !!opened && opened.speaking === true, opened);
    const settled = await until(async () => { const t = await talk(); return t && t.open && t.speaking === false ? t : null; }, 9000);
    check("desk: and settles when the line is said", !!settled, await talk());
    await shot("talking");
    const l0 = await onScreen(await line(0));
    await page.mouse.click(l0.x, l0.y);
    const rings = await until(async () => { const t = await talk(); return t?.says === RINGS ? t : null; }, 5000);
    check("desk: a click on a line says it, and the face speaks again", !!rings && rings.speaking === true && rings.lines[0] === "And after all five?", rings ?? { at: l0, now: await talk() });
    await page.waitForTimeout(700);
    const a0 = await onScreen(await line(0));
    await page.mouse.click(a0.x, a0.y);
    const after = await until(async () => { const t = await talk(); return t?.says === AFTER ? t : null; }, 5000);
    const gone = await until(async () => !(await talk()).open, 12000);
    check("desk: a branch that ends says its last line, keeps it up a moment, then closes", !!after && !!gone, { after, now: await talk() });
    // Asked again: it has met them.
    const g2 = await onScreen(await guideAt());
    await page.mouse.click(g2.x, g2.y);
    const again = await until(async () => { const t = await talk(); return t?.open ? t : null; }, 15000);
    check("desk: used again, it greets them as someone it has met (the story kept)", !!again && again.says === BACK, again ?? (await talk()));
    await page.waitForTimeout(600);
    await page.keyboard.press("Escape");
    const esc = await until(async () => { const t = await talk(); return !t.open && t.speaking === false ? t : null; }, 4000);
    check("desk: Escape leaves, and its face stops speaking", !!esc, await talk());
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A phone.
  {
    const { ctx, page, errors, until, ev, onScreen, guideAt, talk, line, shot } = await open(true);
    // A phone held upright sees little to the side: turned to it first, as a visitor looks round (looking is the
    // Tour's first stop, and trials/moving.mjs's).
    await ev(() => {
      const cam = window.__cam();
      const g = window.__guide.getWorldPosition(window.__guide.position.clone());
      const eyes = cam.getWorldPosition(cam.position.clone());
      window.__nswpTest.face((Math.atan2(-(g.x - eyes.x), -(g.z - eyes.z)) * 180) / Math.PI, -8);
    });
    await page.waitForTimeout(600);
    const g = await onScreen(await guideAt());
    check("phone: turned to it, it is in view", inView(g, 390, 844), g);
    await page.touchscreen.tap(g.x, g.y);
    const opened = await until(async () => { const t = await talk(); return t?.open ? t : null; }, 20000);
    check("phone: a tap on it opens it, with the tap hint", !!opened && opened.way === "touch" && opened.hint === "Tap a line", opened ?? (await talk()));
    await page.waitForTimeout(800);
    const l1 = await onScreen(await line(1));
    check("phone: its lines are on the screen", inView(l1, 390, 844), l1);
    await shot("phone");
    await page.touchscreen.tap(l1.x, l1.y);
    const said = await until(async () => { const t = await talk(); return t?.says === MOVE ? t : null; }, 6000);
    check("phone: a tap on a line says it", !!said, { at: l1, now: await talk() });
    check("phone: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev, guideAt, talk, line } = await open(false, true);
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: in, by a real press", !!presenting, await ev(() => window.__nswpTest.state.xr));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await page.waitForTimeout(800);
    const frames = (k) => ev((k) => new Promise((done) => { const next = (j) => (j ? requestAnimationFrame(() => next(j - 1)) : done(true)); next(k); }), k);
    /** The right hand held low ahead of the head, pointed straight at `target` in the room, its trigger pulled and let go. */
    const triggerAt = async (target) => {
      await ev((t) => {
        const rig = window.__cam().parent;
        rig.updateMatrixWorld(true);
        const p = { x: 0.08, y: 1.35, z: -0.2 };
        const at = rig.worldToLocal(rig.position.clone().set(t[0], t[1], t[2]));
        let b = { x: at.x - p.x, y: at.y - p.y, z: at.z - p.z };
        const n = Math.hypot(b.x, b.y, b.z);
        b = { x: b.x / n, y: b.y / n, z: b.z / n };
        const q = [b.y, -b.x, 0, 1 - b.z];
        const m = Math.hypot(...q);
        const c = window.__xr.controllers.right;
        c.position.set(p.x, p.y, p.z);
        c.quaternion.set(q[0] / m, q[1] / m, q[2] / m, q[3] / m);
      }, target);
      await page.waitForTimeout(400);
      await frames(2);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await page.waitForTimeout(150);
      await frames(2);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
      await frames(2);
      await page.waitForTimeout(400);
    };
    await triggerAt(await guideAt());
    const opened = await until(async () => { const t = await talk(); return t?.open ? t : null; }, 15000);
    check("headset: the trigger aimed at it (out of reach: jumped to first) opens it, with the trigger's hint", !!opened && opened.way === "headset" && /trigger/.test(opened.hint), opened ?? (await talk()));
    await page.waitForTimeout(800);
    const l2 = await line(2);
    if (l2) await triggerAt(l2);
    const said = await until(async () => { const t = await talk(); return t?.says?.startsWith("To the Gallery") ? t : null; }, 6000);
    check("headset: the trigger aimed at a line says it, and the face speaks", !!said && said.speaking === true, { at: l2, now: await talk() });
    await ev(() => {
      const g = window.__guide.getWorldPosition(window.__guide.position.clone());
      window.__nswpTest.teleport(g.x + 1, g.z + 6);
    });
    const gone = await until(async () => { const t = await talk(); return !t.open && t.speaking === false ? t : null; }, 8000);
    check("headset: walking away ends it, and its face stops", !!gone, await talk());
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} catch (e) {
  check("ran to the end", false, String(e?.message ?? e).slice(0, 400));
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`tour-guide: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`tour-guide: ${Object.keys(results).length} checks, all as expected; pictures in .shots/tour-guide-*.png`);
