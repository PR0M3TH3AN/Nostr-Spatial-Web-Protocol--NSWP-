// The arch is a toggle with a game's own interface (the owner, 2026-12-14: "I see the arch icon as a toggle";
// docs/world-owned-interface.md, "The Arch is a toggle"): a world gives `worldMenu({ name, icon, press, toggle: true })`,
// and there is no tile beside the arch; while BitPortal's menu is open, the arch's own spot shows the game's tile, and
// pressing it puts BitPortal's menu away and calls the game's press. In the Gallery, with that tile given:
//   Desk (1100 x 700, a mouse): no tile beside the arch; the arch clicked opens BitPortal's menu and its spot then says
//      "Back to The Range" with the game's face; clicked again, the menu is put away, the game's press isn't called (the game hears the menu close),
//      and the arch is back.
//   Phone (390 x 844, touch): the same, by taps.
//   Arm (a made-up Quest 3, iwer): palm up, the arch alone on the forearm (no tile beside it); pressed with the right
//      trigger, BitPortal's menu opens and the arch's spot is "Back to The Range"; pressed there, the menu is put away,
//      the game's press isn't called (the game hears the menu close), and the arch is back.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome, real mouse
// clicks and touch taps. Made up: the headset and its hands (iwer), and the game's tile. Sealed: nothing but this
// machine's own address resolves. Pictures go to SHOTS (arch-toggle-*.png).
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arch-toggle.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const THREE = await import(`${NSWP}/node_modules/three/build/three.module.js`);
/** A ray's turn in the room from its yaw, pitch and roll, in degrees: as arm-up.test.ts makes them. */
const rayTurn = (yaw, pitch, roll) => new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, (roll * Math.PI) / 180, "YXZ")).toArray();

const WORLD = "https://gallery.test";
const SIGN_IN = "https://bitlogin.network";
const DIST = join(NSWP, "sites", "gallery", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".hdr": "application/octet-stream", ".woff2": "font/woff2" };
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build the Gallery first: node scripts/build-sites.mjs gallery");
mkdirSync(SHOTS, { recursive: true });
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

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
  console.error("arch-toggle: out of time");
  process.exit(2);
}, 240000);
timer.unref();
const errors = [];
const elsewhere = new Set();

try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a));`);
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
  const shot = (name) => page.screenshot({ path: join(SHOTS, `arch-toggle-${name}.png`) });
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  // ---- The desk and a phone first, each in a page of its own, pressed by real clicks and taps on the HUD.
  const flatTrial = await flat();
  for (const [k, v] of Object.entries(flatTrial)) check(k, v.ok, v.got);
  // The game's own tile, as a toggle: what a game that draws its own interface gives.
  await page.evaluate(() => {
    window.__backs = 0;
    window.__nswpTest.controls.worldMenu({ name: "The Range", icon: "trophy", press: () => window.__backs++, toggle: true });
  });

  // Into the headset by a real press.
  await page.evaluate(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const vr = await enter.boundingBox({ timeout: 5000 }).catch(() => null);
  if (vr) await page.mouse.click(vr.x + vr.width / 2, vr.y + vr.height / 2);
  check("a real press starts a session in the made-up headset", !!(await until(() => page.evaluate(() => window.__nswpTest.state.xr === "presenting"), 30000)), null);
  await page.waitForTimeout(800);
  const described = () => page.evaluate(() => window.__nswpTest.console.describe());

  // Looking down at the forearm, as one does: the head tipped 30 degrees; the right hand down at the side.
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
  /** Where the arch is, in the room. */
  const archAt = () =>
    page.evaluate(() => {
      let o = null;
      window.__nswpTest.console.group.traverse((n) => {
        if (n.name === "nswp-arch" && n.visible) o = n;
      });
      return o ? o.getWorldPosition(o.position.clone()).toArray() : null;
    });
  // Palm up: the arch alone on the left forearm.
  const ahead = [-0.06, -0.3, 0.32];
  const palmUp = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  await pose(ahead, palmUp);
  const up = await until(async () => {
    const d = await described();
    return d.arm === "left" && d.buttons.includes("Menu") ? d : null;
  }, 5000);
  check("arm: palm up, the arch alone on the forearm, no tile beside it", !!up && !up.buttons.includes("The Range"), await described());
  await page.waitForTimeout(800);
  const pressArch = async () => {
    const at = await archAt();
    await aimRight(at, false);
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await release();
    await rest();
    await page.waitForTimeout(900);
  };
  await pressArch();
  const opened = await described();
  await shot("arm-open");
  check("arm: the arch pressed opens BitPortal's menu on the arm, and its spot is then \"Back to The Range\"", opened.open && opened.mount === "wrist" && opened.buttons.includes("Back to The Range") && !opened.buttons.includes("The Range") && (await page.evaluate(() => window.__backs)) === 0, opened);
  await pressArch();
  const after = await described();
  const backs = await page.evaluate(() => window.__backs);
  await shot("arm-back");
  check("arm: pressed in the arch's spot, the menu is put away, the game's press isn't called (the game hears the menu close), and the arch is back", !after.open && backs === 0 && after.buttons.includes("Menu"), { after, backs });
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
} finally {
  clearTimeout(timer);
  await browser.close();
}
console.log(`arch-toggle: ${Object.values(results).filter((r) => r === "ok").length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) process.exit(1);

/**
 * The desk and a phone: a page of the Gallery with the game's toggle tile, the arch pressed by a real click or tap, and
 * pressed again in its spot. Each answer is { ok, got }.
 */
async function flat() {
  const out = {};
  for (const [form, opts] of [
    ["desk", { viewport: { width: 1100, height: 700 } }],
    ["phone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }],
  ]) {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true, ...opts });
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
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
    await p.goto(`${WORLD}/`, { timeout: 60000 });
    const end = Date.now() + 60000;
    while (!(await p.evaluate(() => window.__nswpTest?.state?.ready === true).catch(() => false)) && Date.now() < end) await p.waitForTimeout(200);
    await p.evaluate(() => {
      window.__backs = 0;
      window.__nswpTest.controls.worldMenu({ name: "The Range", icon: "trophy", press: () => window.__backs++, toggle: true });
    });
    await p.waitForTimeout(400);
    const read = () =>
      p.evaluate(() => {
        const root = document.querySelector("nswp-hud")?.shadowRoot;
        const menu = root?.querySelector(".menu");
        const tile = root?.querySelector(".world-tile");
        const r = menu?.getBoundingClientRect();
        return {
          label: menu?.getAttribute("aria-label") ?? null,
          back: !!menu?.classList.contains("back"),
          face: !!menu?.querySelector(".back-face svg"),
          tileShown: !!tile && !tile.hidden && tile.getBoundingClientRect().width > 0,
          at: r && r.width > 0 ? [r.x + r.width / 2, r.y + r.height / 2] : null,
          open: window.__nswpTest.console ? null : null,
          sheet: !!root?.querySelector(".sheet:not([hidden])"),
          backs: window.__backs,
        };
      });
    const press = async (at) => (form === "phone" ? p.touchscreen.tap(at[0], at[1]) : p.mouse.click(at[0], at[1]));
    const before = await read();
    out[`${form}: no tile beside the arch; the arch is the menu's`] = { ok: !before.tileShown && before.label === "Menu" && !before.back && !!before.at, got: before };
    if (before.at) await press(before.at);
    await p.waitForTimeout(600);
    const opened = await read();
    await p.screenshot({ path: join(SHOTS, `arch-toggle-${form}-open.png`) });
    out[`${form}: the arch pressed opens BitPortal's menu, and its spot is then "Back to The Range", with the game's face`] = { ok: opened.sheet && opened.back && opened.face && opened.label === "Back to The Range" && opened.backs === 0, got: opened };
    if (opened.at) await press(opened.at);
    await p.waitForTimeout(600);
    const after = await read();
    await p.screenshot({ path: join(SHOTS, `arch-toggle-${form}-back.png`) });
    out[`${form}: pressed in the arch's spot, the menu is put away, the game's press isn't called (the game hears the menu close), and the arch is back`] = { ok: !after.sheet && after.backs === 0 && !after.back && after.label === "Menu", got: after };
    await ctx.close();
  }
  return out;
}
