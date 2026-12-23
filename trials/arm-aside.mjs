// The open menu on the arm's side toward the hand that presses (docs/backlog/arch-covered-by-the-menu.md), in the
// Gallery, in a made-up Quest 3 (iwer): the arm before the chest or farther to the other side, its palm up, or its back.
// There the menu is slid along the arm toward the hand (arm-up.ts `FOREARM.aside`), so that nothing of it is between
// the arch and the hand that presses. What should hold, on the left arm and on the right, with four and with six keys
// on the menu's bar, from three places of the pressing hand, by its own trigger:
//   A. The world's tile pressed with the menu open: the world's own tab.
//   B. The bar's last key pressed: what it does is done.
//   C. The arch pressed after the world's tile: BitPortal's own menu in its place. Pressed again: the menu is put away.
//   D. The menu opened by the arch, and another of its tabs chosen: one press of the arch puts it away (from one place).
//   E. No press goes past the menu to the floor: the visitor stands where they stood.
// The hand stands where the arch faces it. From behind its face, level with the arm or lower, no press reaches it, at any
// kit: such a press goes on to the floor and takes the visitor there.
// Pictures go to SHOTS (arm-aside-*.png): from the eyes, and from the pressing hand, a red cross where its ray at the
// arch goes, taken before anything is pressed. With --pictures they are all it does: so for an older kit's "before", where a
// press at the arch meets the bar's keys, and one of those leaves VR.
// What is real: this checkout's build of the Gallery under its own content rules, its kit, a real Chrome. Made up: the
// headset and its hands (iwer), the world's tile and the bar's last key. Sealed: nothing but this machine's own address
// resolves.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/arm-aside.mjs [--pictures]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, releaseRead, headsetFrames } from "./lib.mjs";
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
  console.error("arm-aside: out of time");
  process.exit(2);
}, 400000);
timer.unref();
const errors = [];
const elsewhere = new Set();

try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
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
  await page.evaluate(() => {
    const c = window.__nswpTest.controls;
    c.addSection({ id: "loadout", label: "Loadout", icon: "bag" });
    c.add({ id: "rifle", section: "loadout", icon: "check", label: "Rifle", act: () => {} });
    c.worldMenu({ name: "The Range", icon: "trophy", tabs: ["loadout"] });
    window.__pressed = 0;
    // The renderer, and the kind of target it draws a headset's picture into, for the pictures from the hand.
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    const was = top.onBeforeRender;
    top.onBeforeRender = function (renderer, scene, camera, target) {
      window.__renderer = renderer;
      if (target) window.__Target ??= target.constructor;
      return was.call(this, renderer, scene, camera, target);
    };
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

  /** Exactly so many keys on the bar, the last of them the trial's own: asked again before each press, since a key of the
   *  Gallery's that comes later (Sit, by a bench) takes the sixth place, and the last one is off the bar. */
  const keysOnBar = (count) =>
    page.evaluate((count) => {
      const c = window.__nswpTest.controls;
      c.remove("trial-key");
      const own = c.view().hotbar.map((k) => k.id);
      for (const id of own.slice(count - 1)) c.remove(id);
      c.add({ id: "trial-key", section: "loadout", icon: "bag", label: "Bag", hotbar: true, order: 999, act: () => window.__pressed++ });
      return c.view().hotbar.map((k) => k.label);
    }, count);

  /** A controller's ray put at a place from the eyes (metres: right, up, ahead) and turned: a quaternion, or toward a place in the room. */
  const put = (side, from, { turn, at }) =>
    page.evaluate(
      ({ side, from, turn, at }) => {
        let top = window.__nswpTest.console.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const rig = cam.parent;
        rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone());
        const room = eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]);
        const p = rig.worldToLocal(room.clone());
        const ctl = window.__xr.controllers[side];
        ctl.position.set(p.x, p.y, p.z);
        if (turn) return void ctl.quaternion.set(...turn);
        const d = rig.worldToLocal(eyes.clone().set(...at)).sub(p).normalize();
        const w = 1 - d.z;
        const n = Math.hypot(d.y, -d.x, 0, w) || 1;
        ctl.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      },
      { side, from, turn, at },
    ).then(() => headsetFrames(page));
  /** Where the visitor's own eyes are over the floor. */
  const stands = () =>
    page.evaluate(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => {
        if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
      });
      const p = cam.getWorldPosition(cam.position.clone());
      return [p.x, p.z];
    });
  const whereIs = (label) => page.evaluate((label) => window.__nswpTest.console.sheet.whereIs(label), label);
  const down = (side) => put(side, [side === "left" ? -0.25 : 0.25, -0.7, 0.2], { turn: [0, 0, 0, 1] });
  /** The pressing hand's trigger, pulled from a place at a thing of the menu's by its words. */
  const press = async (side, from, label) => {
    const at = await whereIs(label);
    if (!at) return false;
    await put(side, from, { at });
    await page.waitForTimeout(250);
    await page.evaluate((side) => window.__xr.controllers[side].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(120);
    await releaseRead(page, side);
    await page.waitForTimeout(250);
    return true;
  };
  /** What is seen from the pressing hand, looking at the arch, its own controller out of the way. */
  const fromTheHand = (from, at) =>
    page.evaluate(
      ({ from, at }) => {
        const [R, Target] = [window.__renderer, window.__Target];
        if (!R || !Target) return null;
        let top = window.__nswpTest.console.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const eyes = cam.getWorldPosition(cam.position.clone());
        const hand = eyes.clone().set(eyes.x + from[0], eyes.y + from[1], eyes.z - from[2]);
        const hidden = [];
        cam.parent.traverse((o) => {
          if (o !== cam.parent && o !== cam && o.visible && o.children.length && o.getWorldPosition(eyes.clone()).distanceTo(hand) < 0.12) {
            o.visible = false;
            hidden.push(o);
          }
        });
        const [W, H] = [900, 700];
        const eye = new cam.constructor(60, W / H, 0.01, 200);
        eye.position.copy(hand);
        eye.lookAt(eyes.clone().set(...at));
        eye.updateMatrixWorld(true);
        const target = new Target(W, H, { samples: 4 });
        const [xr, old] = [R.xr.enabled, R.getRenderTarget()];
        const px = new Uint8Array(W * H * 4);
        R.xr.enabled = false;
        R.setRenderTarget(target);
        R.clear();
        R.render(top, eye);
        R.readRenderTargetPixels(target, 0, 0, W, H, px);
        R.setRenderTarget(old);
        R.xr.enabled = xr;
        target.dispose();
        for (const o of hidden) o.visible = true;
        const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
        const g = canvas.getContext("2d");
        const image = g.createImageData(W, H);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const [i, o] = [((H - 1 - y) * W + x) * 4, (y * W + x) * 4];
            for (let k = 0; k < 3; k++) image.data[o + k] = 255 * (px[i + k] / 255) ** (1 / 2.2);
            image.data[o + 3] = 255;
          }
        g.putImageData(image, 0, 0);
        g.strokeStyle = "#ff3030";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(W / 2 - 14, H / 2);
        g.lineTo(W / 2 + 14, H / 2);
        g.moveTo(W / 2, H / 2 - 14);
        g.lineTo(W / 2, H / 2 + 14);
        g.stroke();
        return canvas.toDataURL("image/png");
      },
      { from, at },
    );

  // Looking down at the forearm, as one does: the head tipped 30 degrees.
  await page.evaluate(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
  /** From the arm's hand: how far to the side of the pressing hand, how far below the eyes, how far ahead of them. */
  const picturesOnly = process.argv.includes("--pictures");
  const SPOTS = [["beside", 0.26, -0.2, 0.1], ["low and near the arm", 0.2, -0.24, 0.14], ["high and wide", 0.34, -0.12, 0.02]];
  for (const count of [6, 4]) {
    const keys = await keysOnBar(count);
    check(`${count} keys on the menu's bar`, keys.length === count, keys);
    for (const side of ["left", "right"]) {
      const other = side === "left" ? "right" : "left";
      const s = side === "left" ? 1 : -1;
      for (const [name, turn] of [["palm up", rayTurn(0, 0, 90 * s)], ["back up", rayTurn(0, 15, -90 * s)]]) {
        const tag = `${side} arm, ${name}, ${count} keys`;
        await down(other);
        await put(side, [0.1 * s, -0.3, 0.32], { turn });
        const up = await until(async () => { const d = await described(); return d.arm === side && d.buttons.includes("Menu") ? d : null; }, 6000);
        if (!up) { check(`${tag}: the arch shows`, false, await described()); continue; }
        await page.waitForTimeout(400);
        const wrong = [];
        const twice = [];
        let once = null;
        const stood = await stands();
        for (const [spot, x, y, z] of SPOTS) {
          const from = [(0.1 + x) * s, y, z];
          await page.evaluate(() => { const c = window.__nswpTest.console; if (!c.describe().open) c.press("open"); });
          await page.waitForTimeout(700);
          const now = await keysOnBar(count);
          if (now.length !== count || now.at(-1) !== "Bag") wrong.push({ spot, bar: now });
          await page.evaluate(() => { const c = window.__nswpTest.console; c.pressLabelled(c.describe().sections[0]); });
          await page.waitForTimeout(150);
          if (spot === "beside") {
            const file = `arm-aside-${side}-${name.replace(" ", "-")}-${count}`;
            const at = await whereIs("Menu");
            await put(other, from, { at });
            await page.waitForTimeout(500);
            await page.screenshot({ path: join(SHOTS, `${file}-from-the-eyes.png`) });
            const url = await fromTheHand(from, at);
            if (url) writeFileSync(join(SHOTS, `${file}-from-the-hand.png`), Buffer.from(url.split(",")[1], "base64"));
            else console.log(`no picture from the hand: ${file}`);
            // A line said while the menu is open, with More at its end: beside the arch, not along with the menu behind the
            // fingers. It is still up as the presses begin.
            if (count === 6) {
              await page.evaluate(() => window.__nswpTest.controls.say("You are in the room", "Everybody here hears you."));
              await page.waitForTimeout(500);
              await page.screenshot({ path: join(SHOTS, `${file}-a-line-said.png`) });
            }
          }
          if (picturesOnly) break;
          const before = await described();
          await press(other, from, "The Range");
          const a = await described();
          if (before.buttons.includes("Rifle") || !a.open || !a.buttons.includes("Rifle")) wrong.push({ spot, tile: a.section, open: a.open });
          if (!a.open) await page.evaluate(() => window.__nswpTest.console.press("open"));
          const n = await page.evaluate(() => window.__pressed);
          const found = await press(other, from, "bar:Bag");
          if ((await page.evaluate(() => window.__pressed)) !== n + 1) wrong.push({ spot, key: "Bag", found });
          await press(other, from, "Menu");
          const b = await described();
          if (!b.open || b.buttons.includes("Rifle")) twice.push({ spot, first: "not BitPortal's own tabs", open: b.open, section: b.section });
          if (b.open) await press(other, from, "Menu");
          const c = await described();
          if (c.open) twice.push({ spot, second: "the menu is still open", section: c.section });
          if (spot !== "beside" || c.open) continue;
          // Opened by the arch itself, on another tab than its first.
          await press(other, from, "Menu");
          await page.waitForTimeout(500);
          const first = (await described()).section;
          await page.evaluate(() => { const c = window.__nswpTest.console; c.pressLabelled(c.describe().sections[1]); });
          await page.waitForTimeout(150);
          const d = await described();
          await press(other, from, "Menu");
          once = { opened: d.open, on: d.section, first, open: (await described()).open };
        }
        if (!picturesOnly) {
          check(`${tag}: the world's tile and the bar's last key take the press from three places`, wrong.length === 0, wrong);
          check(`${tag}: after the world's tile the arch brings BitPortal's menu, and its second press puts it away`, twice.length === 0, twice);
          check(`${tag}: opened by the arch and on another tab, one press of the arch puts it away`, once?.opened === true && once.on !== once.first && once.open === false, once);
          const now = await stands();
          check(`${tag}: no press went on to the floor`, Math.hypot(now[0] - stood[0], now[1] - stood[1]) < 0.05, { stood, now });
        }
        await page.evaluate(() => { const c = window.__nswpTest.console; if (c.describe().open) c.press("open"); });
        await down(other);
        await down(side);
        await until(async () => (await described()).arm !== side, 6000);
      }
    }
    // The Gallery's own keys come back with a fresh page only: six first, then four.
  }
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\narm-aside: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${SHOTS}/arm-aside-*.png`);
process.exit(fail.length ? 1 : 0);
