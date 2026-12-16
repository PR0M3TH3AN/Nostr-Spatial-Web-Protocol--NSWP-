// The menu on the arm stays with its arm, not the hand pressing it (docs/backlog/arm-menu-pressing-hand.md). BitPortal
// found it in a trial (2026-12-16, its runner's job 44): the menu open on the left forearm, the right hand pressing a
// row from close in with its wrist turned to the eyes; then the left palm turned away, and the menu went to the right
// wrist and stayed open. In the Gallery, in a made-up Quest 3 (iwer), the head tipped down to the forearm:
//   1. Where a tab is with the menu open on the left forearm, and which roll of the right wrist, pointing there from
//      about 30 cm in front of the eyes, is turned up enough to bring the arch to the right arm on its own.
//   2. The menu opened on the left forearm again; the right hand, so rolled, pressing that tab with its trigger and
//      keeping its ray there; then the left hand lowered. The menu must go, not move to the right wrist.
//   3. The right hand turned up so a moment later, pointing elsewhere: the arch comes to it as before.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset and its hands (iwer), and the world's tile. Sealed: nothing but this machine's own address resolves.
// Pictures go to SHOTS (arm-menu-pressing-hand-*.png).
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-menu-pressing-hand.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, releaseRead } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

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
  console.error("arm-menu-pressing-hand: out of time");
  process.exit(2);
}, 300000);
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
  const shot = (name) => page.screenshot({ path: join(SHOTS, `arm-menu-pressing-hand-${name}.png`) });
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  if (!(await until(() => page.evaluate(() => window.__nswpTest?.state?.ready === true), 60000))) throw new Error(`the Gallery didn't start: ${JSON.stringify(errors)}`);
  await page.evaluate(() => {
    const c = window.__nswpTest.controls;
    c.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
    c.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
    c.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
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
  const aimRight = (target, pull, roll = 0) =>
    page.evaluate(
      ({ target, pull, roll }) => {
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
        // Pointed so, then turned by `roll` degrees about its own ray: the wrist rolled, the ray where it was.
        const [ax, ay, az, aw] = [d.y / n, -d.x / n, 0, w / n];
        const rs = Math.sin((roll * Math.PI) / 360);
        const rc = Math.cos((roll * Math.PI) / 360);
        ctl.quaternion.set(ax * rc + ay * rs, -ax * rs + ay * rc, aw * rs + az * rc, aw * rc - az * rs);
        if (pull) ctl.updateButtonValue("trigger", 1);
      },
      { target, pull, roll },
    );
  // Let go, held let go until the headset has read it (`releaseRead`): waiting a while alone, the next aim and pull
  // could land between two headset frames, the trigger never read as let go. That was this trial's B and C failing, in
  // about half its runs on a busy machine, from before #1776 (2026-12-16): the trial's, not the kit's.
  const release = async () => {
    await page.waitForTimeout(120);
    await releaseRead(page);
  };

  const rest = () =>
    page.evaluate(() => {
      const r = window.__xr.controllers.right;
      r.position.set(0.25, 0.9, -0.2);
      r.quaternion.set(0, 0, 0, 1);
    });
  /** The left hand let fall to the side, as a hand is when the forearm is turned away. */
  const lowerLeft = () =>
    page.evaluate(() => {
      const l = window.__xr.controllers.left;
      l.position.set(-0.25, 0.9, -0.2);
      l.quaternion.set(0, 0, 0, 1);
    });
  const ahead = [-0.06, -0.3, 0.32];
  const palmUp = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  const leftArm = async () => {
    await rest();
    await pose(ahead, palmUp);
    return until(async () => {
      const d = await described();
      return d.arm === "left" && d.buttons.includes("Menu") ? d : null;
    }, 5000);
  };
  /** Opened from the arch, pressed with the right trigger as a visitor does. */
  const openMenu = async () => {
    const arch = await page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("Menu") ?? null);
    if (!arch) return false;
    await aimRight(arch, true);
    await release();
    await rest();
    return !!(await until(async () => {
      const d = await described();
      return d.open && d.mount === "wrist";
    }, 3000));
  };

  // ---- 1. Where a tab is, and the right wrist's roll that brings the arch on its own.
  check("turned palm up: the arch shows on the left forearm", !!(await leftArm()), await described());
  await page.waitForTimeout(500);
  check("1. the arch pressed: the menu opens on the left forearm", await openMenu(), await described());
  await page.waitForTimeout(600);
  const tab = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    const d = c.describe();
    for (const label of d.sections) {
      if (label.toLowerCase() === d.section) continue;
      const at = c.sheet?.whereIs(label) ?? null;
      if (at) return { label, at };
    }
    return null;
  });
  check("1. a tab not up, found by its words", !!tab, await described());
  // Put away, the left hand lowered: nothing on either arm.
  const archAgain = await page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("Menu") ?? null);
  if (archAgain) {
    await aimRight(archAgain, true);
    await release();
  }
  await rest();
  await lowerLeft();
  await until(async () => {
    const d = await described();
    return !d.open && d.arm === "" ? d : null;
  }, 3000);
  let roll = null;
  for (const r of [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330]) {
    if (!tab) break;
    await aimRight(tab.at, false, r);
    const took = await until(async () => (await described()).arm === "right", 900);
    await rest();
    await until(async () => (await described()).arm === "", 2000);
    if (took) {
      roll = r;
      break;
    }
  }
  console.log(`(the right wrist rolled ${roll}° about its ray, pointing at ${JSON.stringify(tab?.label)} from about 30 cm, brings the arch to the right arm on its own)`);
  check("1. a roll of the right wrist, pointing at the tab, that is turned up enough to take the arch", roll !== null, null);

  // ---- 2. That hand presses the tab, its ray kept there; the left hand lowered.
  check("2. turned palm up again: the arch on the left forearm", !!(await leftArm()), await described());
  await page.waitForTimeout(500);
  check("2. opened again on the left forearm", await openMenu(), await described());
  await page.waitForTimeout(600);
  const tabNow = tab ? await page.evaluate((label) => window.__nswpTest.console.sheet?.whereIs(label) ?? null, tab.label) : null;
  check("2. the tab is where it was, within 1 cm", !!tabNow && Math.hypot(tabNow[0] - tab.at[0], tabNow[1] - tab.at[1], tabNow[2] - tab.at[2]) < 0.01, { tabNow, was: tab?.at });
  await aimRight(tabNow ?? tab?.at ?? [0, 0, 0], true, roll ?? 0);
  await release();
  await page.waitForTimeout(500);
  const pressed = await described();
  check("2. the rolled right hand presses the tab: it is up, the menu still on the left arm", pressed.open && pressed.arm === "left" && pressed.section === tab?.label.toLowerCase(), pressed);
  await shot("pressed");
  await lowerLeft();
  const seen = [];
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(100);
    const d = await described();
    seen.push({ arm: d.arm, open: d.open, mount: d.mount });
  }
  const moved = seen.find((s) => s.arm === "right" && s.open);
  console.log(`(2, every 100 ms after the left hand fell: ${seen.map((s) => `${s.arm || "-"}${s.open ? "/open" : ""}`).join(" ")})`);
  check("2. the left hand lowered, the right still pointing at the menu: the menu never goes to the right wrist", !moved, seen);
  const end = seen.at(-1);
  check("2. and it is put away", !end.open, end);
  await shot("after");

  // ---- 3. The same right hand, turned up a moment later and pointing elsewhere, brings the arch as before.
  await rest();
  await page.waitForTimeout(800);
  const before = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    let top = c.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => {
      if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
    });
    return cam.getWorldPosition(cam.position.clone()).toArray();
  });
  // Pointing out past the forearm, low and to the left, at nothing of the menu's.
  await aimRight([before[0] - 0.6, before[1] - 1.2, before[2] - 0.4], false, roll ?? 0);
  const came = await until(async () => (await described()).arm === "right", 1500);
  check("3. turned up a moment later, pointing elsewhere: the arch comes to the right arm as before", !!came, await described());
  await rest();

  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\narm-menu-pressing-hand: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${["pressed", "after"].map((n) => join(SHOTS, `arm-menu-pressing-hand-${n}.png`)).join(" ")}`);
process.exit(fail.length ? 1 : 0);
