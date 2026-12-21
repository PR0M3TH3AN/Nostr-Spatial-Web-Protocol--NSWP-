// A scene asks the visitor for words (`ctx.ask`; docs/backlog/a-scene-asks-for-words.md), in a world made from the
// template, as built:
//   - in a made-up Quest 3: the kit's keyboard comes up; letters are pointed at and pressed with the trigger; Done, and
//     the scene has the words, trimmed and no longer than asked; asked twice, the second gets nothing; Cancel, and VR
//     left, answer nothing;
//   - at a desk: a box on the page; words typed on a real keyboard, Enter, and the scene has them; the world hears none
//     of the keys (nobody walks); Escape answers nothing, and the menu doesn't open by it.
// Sealed: Chrome's own resolver finds no host, every request is answered here, and no relay is answered at all.
// Real: the template's world as built, its rules, the kit vendored in it. Made up: the headset (iwer).
//
//   TEMPLATE_DIST=<a template's dist> npm run trial -- trials/ask-for-words.mjs     (left out, ../nswp-world-template/dist)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";

setTimeout(() => (console.error("ask-for-words: gave up after 6 minutes"), process.exit(2)), 6 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const WORLD = "https://made-from-it.localhost";
const DIST = process.env.TEMPLATE_DIST || join(NSWP, "..", "nswp-world-template", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error(`Build a template world first: ${DIST}`);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".wasm": "application/wasm" };
const out = join(SHOTS, "ask-for-words");
mkdirSync(out, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`ask-for-words: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const visit = async (headset) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${headset ? `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); { const start = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await start(...a)); }` : ""} window.__nswpTrial = { gate: true };`);
  await ctx.routeWebSocket(/^wss?:/, (ws) => ws.close());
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
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  /** Ask as a scene does, and keep the answer by a name; "waiting" until there is one. */
  const ask = (name, o) => page.evaluate(([name, o]) => { (window.__said ??= {})[name] = "waiting"; void window.__nswpTest.askFor(o).then((text) => (window.__said[name] = text)); }, [name, o]);
  const said = (name) => page.evaluate((n) => window.__said[n], name);
  const answered = (name) => until(async () => ((await said(name)) !== "waiting" ? { text: await said(name) } : null), 5000);
  return { ctx, page, errors, until, ask, said, answered };
};

try {
  // ---- In a headset.
  {
    const { ctx, page, errors, until, ask, said, answered } = await visit(true);
    const enter = page.locator("nswp-hud").getByRole("button", { name: /^(Enter )?VR\b/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a session starts", !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
    await page.waitForTimeout(800);
    /** Point a controller at a place in the room, from just below and beside the eyes, as a hand held out does. */
    const aimAt = (side, target) => page.evaluate(([side, target]) => {
      const c = window.__nswpTest.console;
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const from = eyes.clone().set(eyes.x + (side === "right" ? 0.15 : -0.15), eyes.y - 0.25, eyes.z);
      const to = eyes.clone().set(...target);
      const a = rig.worldToLocal(from.clone());
      const b = rig.worldToLocal(to.clone());
      const d = b.clone().sub(a).normalize();
      // The turn that takes "ahead", (0, 0, -1), to d: about their cross product, (d.y, -d.x, 0), by 1 + their dot, 1 - d.z.
      const v = { x: d.y, y: -d.x, z: 0 };
      const w = 1 - d.z;
      const n = Math.hypot(v.x, v.y, v.z, w) || 1;
      const ctl = window.__xr.controllers[side];
      ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
      ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
    }, [side, target]);
    const key = (k) => page.evaluate((k) => window.__nswpTest.panels.keyboard.pointOf(k)?.toArray() ?? null, k);
    const kb = () => page.evaluate(() => window.__nswpTest.panels.keyboard.info());
    const press = async (k) => {
      await aimAt("right", await key(k));
      await page.waitForTimeout(250);
      await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await page.waitForTimeout(150);
      await releaseRead(page, "right");
      await page.waitForTimeout(300);
    };
    await ask("name", { title: "Name your boat", maxLength: 3 });
    const up = await until(async () => ((await kb()).open ? await kb() : null), 5000);
    check("headset: the kit's keyboard comes up, saying what is asked", up?.title === "Name your boat", up);
    const letter = (c) => up.keys.find((k) => k === `kb:${c}` || k === c || k.endsWith(`:${c}`));
    const named = (c) => { const k = letter(c) ?? c; return k.startsWith("kb:") ? k : `kb:${k}`; };
    await ask("second", { title: "Something else" });
    check("headset: asked again meanwhile, the second gets nothing and the first goes on", (await answered("second"))?.text === null && (await said("name")) === "waiting" && (await kb()).title === "Name your boat", { second: await said("second"), kb: await kb() });
    await press(named("i"));
    await press(named("v"));
    await page.screenshot({ path: join(out, "headset.png") });
    const wrote = (await kb()).value;
    await press("kb:done");
    const got = await answered("name");
    check("headset: letters pointed at, then Done, and the scene has the words", /^iv$/i.test(got?.text ?? "") && /^iv$/i.test(wrote), { got, wrote, kb: await kb() });
    await ask("gaveUp", { title: "Name it" });
    await until(async () => (await kb()).open, 5000);
    await press("kb:cancel");
    check("headset: Cancel answers nothing", (await answered("gaveUp"))?.text === null, await said("gaveUp"));
    await ask("tookOff", { title: "Name it" });
    await until(async () => (await kb()).open, 5000);
    await page.evaluate(() => window.__session.end());
    check("headset: VR left with the keyboard up, it closes and answers nothing", (await answered("tookOff"))?.text === null && !(await kb()).open, { said: await said("tookOff"), kb: await kb() });
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- At a desk.
  {
    const { ctx, page, errors, until, ask, said, answered } = await visit(false);
    const where = () => page.evaluate(() => window.__nswpTest.where?.() ?? null);
    const before = await where();
    await ask("name", { title: "Name your boat", maxLength: 12 });
    const field = page.locator("dialog.nswp-ask input");
    check("desk: a box on the page, ready to write in", !!(await until(() => field.evaluate((el) => document.activeElement === el), 5000)), null);
    await page.keyboard.type("  wasd wasd wasd", { delay: 40 });
    await page.screenshot({ path: join(out, "desk.png") });
    await page.keyboard.press("Enter");
    const got = await answered("name");
    check("desk: written, Enter, and the scene has the words, no longer than asked", got?.text === "wasd wasd", got);
    await page.waitForTimeout(400);
    check("desk: the world heard none of the keys", JSON.stringify(await where()) === JSON.stringify(before), { before, after: await where() });
    await ask("gaveUp", { title: "Name it" });
    await until(() => field.isVisible(), 5000);
    await page.keyboard.press("Escape");
    check("desk: Escape answers nothing, the box goes, and the menu stays shut", (await answered("gaveUp"))?.text === null && (await page.locator("dialog.nswp-ask").count()) === 0 && !(await page.evaluate(() => window.__nswpTest.hud.open)), await said("gaveUp"));
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`ask-for-words: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`ask-for-words: ${Object.keys(results).length} checks, all as expected`);
