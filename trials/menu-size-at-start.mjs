// The headset menu is the same size from the first frames of a session as once the hands are tracked (the owner's
// Quest, 2026-12-16: "they got big when i was in VR. The menus got very large"). After a crossing, the controllers'
// poses come a moment after the session; a menu opened before them came up full size, 1.05 m ahead, 3.3 times the
// arm's, and stayed so. In the Gallery, in a made-up Quest 3 (iwer):
//   A. The session started with both controllers not there yet, the menu opened by the floating arch a second in: it
//      is drawn at the arm's size (`ARM_MENU.scale`), near, in front.
//   B. The controllers come, held down at the sides: the open menu keeps that size.
//   C. The left forearm turned palm up: the menu goes on to it, the same size in the room as before.
//   D. A visitor with no hand or controller at all (gaze and pinch) past `ARM_MENU.waitS`: the floating menu, full
//      size, as before. Their menu is the only way to it, and must be big enough to aim at.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset and its controllers (iwer). Sealed: nothing but this machine's own address resolves.
// Pictures go to SHOTS (menu-size-at-start-*.png).
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/menu-size-at-start.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
// The kit's own figures, from its source: the arm's size and how long a session without hands is waited on.
const ARM_UP = readFileSync(join(NSWP, "packages", "sdk", "src", "arm-up.ts"), "utf8");
const ARM_SCALE = Number(/ARM_MENU = \{ scale: ([\d.]+)/.exec(ARM_UP)[1]);
// (A kit from before it has no wait: then 4 s, so the trial says what such a kit does rather than stopping.)
const WAIT_S = Number(/ARM_MENU = \{[^}]*waitS: ([\d.]+)/.exec(ARM_UP)?.[1] ?? 4);

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
  console.log(`${ok ? "ok" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const signerPage = `<!doctype html><meta charset="utf-8"><script>
const say = (m) => parent.postMessage({ nswp: "nswp-signer", v: 1, ...m }, ${JSON.stringify(WORLD)});
addEventListener("message", (e) => { const d = e.data; if (!d || d.nswp !== "nswp-signer") return; if (d.t === "state") say({ t: "state", ...(d.id ? { id: d.id } : {}), unlocked: false }); });
say({ t: "ready" });
</script>`;

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"] });
const timer = setTimeout(() => {
  console.error("menu-size-at-start: out of time");
  process.exit(2);
}, 300000);
timer.unref();
const errors = [];
const elsewhere = new Set();

/** A visit to the Gallery in the made-up headset, its controllers not there (`connected = false`) until said. */
async function visit() {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(
    `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__xr.controllers.left.connected = false; window.__xr.controllers.right.connected = false;`,
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === SIGN_IN && url.pathname === "/signer/") return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: signerPage });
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
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  // Into the headset by a real press.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  const presenting = !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000));
  const startedAt = Date.now();
  /** What the console says, with the menu's size in the room and how far it is from the eyes. */
  const menu = () =>
    page.evaluate(() => {
      const c = window.__nswpTest.console;
      const d = c.describe();
      let top = c.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      c.group.updateMatrixWorld(true);
      const size = c.group.getWorldScale(c.group.position.clone()).x;
      const eyes = cam.getWorldPosition(cam.position.clone());
      const at = c.group.getWorldPosition(c.group.position.clone());
      return { open: d.open, mount: d.mount, arm: d.arm, buttons: d.buttons, scale: d.scale, size: Math.round(size * 1000) / 1000, away: Math.round(at.distanceTo(eyes) * 100) / 100 };
    });
  const shot = (name) => page.screenshot({ path: join(SHOTS, `menu-size-at-start-${name}.png`) });
  return { ctx, page, until, presenting, startedAt, menu, shot };
}

try {
  // ---- A to C: a Quest whose controllers come a moment after the session.
  {
    const v = await visit();
    check("a real press starts a session in the made-up headset, no controller there yet", v.presenting, null);
    await v.page.waitForTimeout(600);
    const before = await v.menu();
    const pressed = await v.page.evaluate(() => window.__nswpTest.console.pressLabelled("Menu"));
    await v.page.waitForTimeout(400);
    const a = await v.menu();
    const inS = (Date.now() - v.startedAt) / 1000;
    await v.shot("a-opened");
    check(`A. opened ${inS.toFixed(1)} s in, before any controller: at the arm's size (${ARM_SCALE}), near`, pressed && a.open && a.scale === ARM_SCALE && a.away < 0.7, { before, a });

    // B. The controllers come, down at the sides, as hands are while a menu is read.
    await v.page.evaluate(() => {
      for (const [side, x] of [["left", -0.25], ["right", 0.25]]) {
        const c = window.__xr.controllers[side];
        c.connected = true;
        c.position.set(x, 0.9, -0.2);
        c.quaternion.set(0, 0, 0, 1);
      }
    });
    await v.page.waitForTimeout(1200);
    const b = await v.menu();
    check("B. the controllers come, held down: the open menu keeps that size", b.open && b.scale === ARM_SCALE && Math.abs(b.size - a.size) < 0.005, { a, b });

    // C. The left forearm turned palm up in front: the menu goes on to it, the same size.
    await v.page.evaluate(() => {
      window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12));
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
      const at = rig.worldToLocal(eyes.clone().set(eyes.x - 0.06, eyes.y - 0.3, eyes.z - 0.32));
      const l = window.__xr.controllers.left;
      l.position.set(at.x, at.y, at.z);
      l.quaternion.set(0, 0, Math.SQRT1_2, Math.SQRT1_2);
    });
    const c = await v.until(async () => {
      const m = await v.menu();
      return m.mount === "wrist" ? m : null;
    }, 6000);
    await v.page.waitForTimeout(500);
    const cNow = await v.menu();
    await v.shot("c-on-the-arm");
    check("C. turned palm up: the menu goes on to the forearm, the same size in the room", !!c && cNow.open && cNow.mount === "wrist" && Math.abs(cNow.size - a.size) < 0.005, { a, c: cNow });
    check("A to C: no page errors", errors.length === 0, errors);
    await v.ctx.close();
  }

  // ---- D. No hand or controller at all, past the wait: the floating menu, full size.
  {
    const v = await visit();
    const n = errors.length;
    await v.page.waitForTimeout(WAIT_S * 1000 + 800);
    const pressed = await v.page.evaluate(() => window.__nswpTest.console.pressLabelled("Menu"));
    await v.page.waitForTimeout(400);
    const d = await v.menu();
    await v.shot("d-no-hands");
    check(`D. no controller at all, ${WAIT_S} s on: the floating menu, full size, a metre ahead`, v.presenting && pressed && d.open && d.mount === "floating" && d.scale === 1 && d.away > 0.9, d);
    check("D: no page errors", errors.length === n, errors.slice(n));
    await v.ctx.close();
  }
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nmenu-size-at-start: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${["a-opened", "c-on-the-arm", "d-no-hands"].map((n) => join(SHOTS, `menu-size-at-start-${n}.png`)).join(" ")}`);
process.exit(fail.length ? 1 : 0);
