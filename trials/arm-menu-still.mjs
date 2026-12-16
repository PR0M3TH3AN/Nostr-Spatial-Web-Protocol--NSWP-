// The menu on the arm holds still from the frame it opens (docs/backlog/arm-menu-holds-still.md): BitPortal measured it
// sliding about 3.8 cm along its up over its first 0.5 to 0.8 s on the Quest, so a quick press on a tab missed. In the
// Gallery, in a made-up Quest 3 (iwer), the left forearm turned palm up and the arch pressed with the right trigger:
//   A. Where the "You" tab is, every 16 ms for 1.5 s from the press that opens the menu: how far it ever is from where
//      it comes to rest. It should be within 5 mm from the first frame drawn open.
//   B. The menu put away and opened again, and the right controller turned at once to where another tab comes to rest
//      (the first the sheet shows that isn't up), its trigger pulled in the first frames: that tab is up after.
//   C. BitPortal's test (2026-12-14): the menu opened by the arch, and on the first frame of the headset's own that
//      finds it open, the right controller turned to where You rests and its trigger pulled, so the press is read on
//      the next frame: You is up after. Then the same with the page's processor slowed four times (CDP's CPU
//      throttling), for a busy machine's frame rate; the frames' own rate is said.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset and its hands (iwer), and the world's tile. Sealed: nothing but this machine's own address resolves.
// Pictures go to SHOTS (arm-menu-still-*.png).
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-menu-still.mjs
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
  console.error("arm-menu-still: out of time");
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
  const shot = (name) => page.screenshot({ path: join(SHOTS, `arm-menu-still-${name}.png`) });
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
  /** Headset frames run in the page, two of them: what was set before is read by the frame after it. */
  const frames = (count = 2) =>
    page.evaluate(
      (count) =>
        new Promise((done) => {
          const step = () => (--count <= 0 ? done(null) : window.__session.requestAnimationFrame(step));
          window.__session.requestAnimationFrame(step);
        }),
      count,
    );
  // Let go, and held let go until the headset has read it (its `select` is dispatched then, from where the hand points).
  // Only waiting a while, the next aim and pull could land between two headset frames: the trigger never read as let
  // go, no press, and the hand already turned to the next target. That was this trial's B and C failing, in about half
  // its runs on a busy machine, from before #1776 (2026-12-16): the trial's, not the kit's.
  const release = async () => {
    await page.waitForTimeout(120);
    await frames();
    await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    await frames();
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
  /** Start noting where a thing is every 16 ms in the page, for `ms`: [ms since start, x, y, z] or [ms, null]. */
  const watch = (label, ms) =>
    page.evaluate(
      ({ label, ms }) => {
        const t0 = performance.now();
        const seen = [];
        window.__still = seen;
        const id = setInterval(() => {
          const at = window.__nswpTest.console.sheet?.whereIs(label) ?? null;
          seen.push(at ? [performance.now() - t0, ...at] : [performance.now() - t0, null]);
          if (performance.now() - t0 > ms) clearInterval(id);
        }, 16);
      },
      { label, ms },
    );
  // Palm up: the arch on the left forearm.
  const ahead = [-0.06, -0.3, 0.32];
  const palmUp = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  await pose(ahead, palmUp);
  const up = await until(async () => {
    const d = await described();
    return d.arm === "left" && d.buttons.includes("Menu") ? d : null;
  }, 5000);
  check("turned palm up: the arch shows on the left forearm", !!up, await described());
  await page.waitForTimeout(800);

  // ---- A. Opened by the arch, the You tab watched from the press.
  // Found by the words that press it, as a client's trial finds it (`console.sheet.whereIs("Menu")`; BitPortal's
  // computers trial looked for the arch by its plane's width, which stopped matching at kit 0.159.0), and pressed there.
  const archByName = await archAt();
  const arch = await page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("Menu") ?? null);
  check(
    'the console\'s test aid finds the arch by its words: whereIs("Menu") is where the arch is, within 1 mm',
    !!arch && !!archByName && Math.hypot(arch[0] - archByName[0], arch[1] - archByName[1], arch[2] - archByName[2]) < 0.001,
    { arch, archByName },
  );
  await aimRight(arch ?? archByName, false);
  await page.waitForTimeout(300);
  await watch("You", 1500);
  await page.evaluate(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
  await release();
  await rest();
  await page.waitForTimeout(1700);
  const d = await described();
  check("A. the arch pressed: BitPortal's menu opens on the arm", d.open && d.mount === "wrist", d);
  const seen = await page.evaluate(() => window.__still);
  const shown = seen.filter((s) => s[1] !== null);
  const last = shown.at(-1);
  const off = shown.map((s) => [Math.round(s[0]), Math.hypot(s[1] - last[1], s[2] - last[2], s[3] - last[3])]);
  const most = off.reduce((m, s) => Math.max(m, s[1]), 0);
  const settled = off.findLast((s) => s[1] > 0.005);
  console.log(`(A: ${shown.length} samples with the You tab shown, the first at ${off[0]?.[0]} ms; farthest from rest ${(most * 100).toFixed(2)} cm; last more than 5 mm off at ${settled ? `${settled[0]} ms` : "never"})`);
  console.log(`(A, cm from rest by ms: ${off.filter((_, i) => i % 3 === 0).map((s) => `${s[0]}:${(s[1] * 100).toFixed(1)}`).join(" ")})`);
  check("A. the You tab is within 5 mm of where it comes to rest from the first frame drawn open", shown.length > 10 && most <= 0.005, { most, settled });
  // Another tab than the one up: the first the sheet can say where it is.
  const other = await page.evaluate(() => {
    const c = window.__nswpTest.console;
    const d = c.describe();
    for (const label of d.sections) {
      if (label.toLowerCase() === d.section) continue; // the tab up is said by its id, its label's own word
      const at = c.sheet?.whereIs(label) ?? null;
      if (at) return { label, at };
    }
    return null;
  });
  console.log(`(tabs: ${JSON.stringify(d.sections)}, up: ${JSON.stringify(d.section)}; pressing ${JSON.stringify(other?.label)})`);
  await shot("open");

  // ---- B. Put away, opened again, and Help pressed at once, where it comes to rest.
  await aimRight(arch, true);
  await release();
  await rest();
  await page.waitForTimeout(800);
  check("B. the arch pressed again: the menu is put away", !(await described()).open, await described());
  const section = (await described()).section;
  await aimRight(arch, true);
  await release();
  const before = await described();
  if (other) await aimRight(other.at, true);
  await release();
  await rest();
  await page.waitForTimeout(800);
  const after = await described();
  console.log(`(B: opened on ${JSON.stringify(before.section || section)}, after the quick press: ${JSON.stringify(after.section)})`);
  check("B. opened again and another tab pressed in its first frames, where it comes to rest: that tab is up", !!other && after.open && after.section === other.label.toLowerCase(), { other, before: before.section, after: after.section });
  await shot("quick-press");

  // ---- C. You pressed from the first frame the menu shows, at the page's own speed and at a quarter of it. Where You
  // comes to rest, read with the menu open on the arm (put away, the sheet is where the hand is, not where it opens).
  if (!(await described()).open) {
    await page.evaluate(() => window.__nswpTest.controls.signal("show:travel"));
    await page.waitForTimeout(400);
  }
  const youAt = (await described()).open ? await page.evaluate(() => window.__nswpTest.console.sheet?.whereIs("You") ?? null) : null;
  const cdp = await ctx.newCDPSession(page);
  for (const slow of [1, 4]) {
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: slow });
    // Put away on Travel, so You is not up when it opens: the kit's own "show:travel" opens it there on the arm, and the
    // arch, pressed, puts it away.
    await page.evaluate(() => window.__nswpTest.controls.signal("show:travel"));
    await page.waitForTimeout(400 * slow);
    if ((await described()).open) {
      await aimRight(arch, true);
      await release();
      await rest();
    }
    await page.waitForTimeout(600 * slow);
    const shut = await described();
    // The arch pressed, and the page itself waiting, frame by frame, for the first that finds the menu open.
    const run = await page.evaluate(
      ({ arch, you }) =>
        new Promise((done) => {
          const session = window.__session;
          const c = window.__nswpTest.console;
          let top = c.group;
          while (top.parent) top = top.parent;
          let cam = null;
          top.traverse((o) => {
            if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
          });
          const rig = cam.parent;
          const ctl = window.__xr.controllers.right;
          const aim = (target) => {
            rig.updateMatrixWorld(true);
            const eyes = cam.getWorldPosition(cam.position.clone());
            const from = eyes.clone().set(eyes.x + 0.2, eyes.y - 0.2, eyes.z - 0.1);
            const p = rig.worldToLocal(from.clone());
            const q = rig.worldToLocal(eyes.clone().set(...target));
            const d = q.clone().sub(p).normalize();
            const w = 1 - d.z;
            const n = Math.hypot(d.y, -d.x, 0, w) || 1;
            ctl.position.set(p.x, p.y, p.z);
            ctl.quaternion.set(d.y / n, -d.x / n, 0, w / n);
          };
          aim(arch);
          let frames = 0;
          let t0 = 0;
          let pressedAt = -1;
          const frame = (t) => {
            frames++;
            if (!t0) {
              t0 = t;
              ctl.updateButtonValue("trigger", 1); // the arch, from this frame
            } else if (frames === 3) ctl.updateButtonValue("trigger", 0);
            const d = c.describe();
            if (pressedAt < 0 && d.open && d.mount === "wrist") {
              // The first frame that finds it open: straight to You, and pulled.
              aim(you);
              ctl.updateButtonValue("trigger", 1);
              pressedAt = frames;
            } else if (pressedAt > 0 && frames === pressedAt + 2) ctl.updateButtonValue("trigger", 0);
            if (frames > pressedAt + 30 && pressedAt > 0) return done({ frames, pressedAt, ms: t - t0, fps: (frames - 1) / ((t - t0) / 1000) });
            if (frames > 600) return done({ frames, pressedAt, ms: t - t0, fps: (frames - 1) / ((t - t0) / 1000) });
            session.requestAnimationFrame(frame);
          };
          session.requestAnimationFrame(frame);
        }),
      { arch, you: youAt },
    );
    await rest();
    await page.waitForTimeout(300 * slow);
    const after = await described();
    console.log(`(C, processor ${slow}x slower: ${run.fps.toFixed(1)} frames a second; the menu found open on frame ${run.pressedAt}, You pressed then; up after: ${JSON.stringify(after.section)}; shut before: ${!shut.open})`);
    check(`C. processor ${slow}x slower (${run.fps.toFixed(0)} fps): You pressed from the first frame the menu shows on the arm lands`, !!youAt && !shut.open && run.pressedAt > 0 && after.open && after.section === "you", { youAt, run, before: shut.section, after: after.section });
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\narm-menu-still: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${["open", "quick-press"].map((n) => join(SHOTS, `arm-menu-still-${n}.png`)).join(" ")}`);
process.exit(fail.length ? 1 : 0);
