// Not a trial to keep: pictures of a line said while the wrist menu is open, from each eye's place, on both arms, palm up
// and back up: as today, under the hand that wears it, and drawn over that wrist. Nothing of the kit is changed: the page's
// own line is drawn later for the second picture. With how much of the letters the hand dims, counted in the picture.
// And of the menu with its row "BitAgents · opens in your room", at both text sizes (bitagents-row-*.png).
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/wrist-line-pictures.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill, headsetFrames } from "./lib.mjs";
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
  console.error("wrist-line-pictures: out of time");
  process.exit(2);
}, 560000);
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
  const down = (side) => put(side, [side === "left" ? -0.25 : 0.25, -0.7, 0.2], { turn: [0, 0, 0, 1] });
  /**
   * The said line as one eye sees it, 3.15 cm to a side of the head's middle, and how much of its ink is dimmed by the
   * hand: the same view drawn with and without the hands, each with and without the line.
   */
  const fromAnEye = (e, over) =>
    page.evaluate(
      ({ e, over }) => {
        const [R, Target] = [window.__renderer, window.__Target];
        const group = window.__nswpTest.console.group;
        const line = group.getObjectByName("nswp-said");
        if (!R || !Target || !line?.visible) return null;
        let top = group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const head = cam.getWorldPosition(cam.position.clone());
        const [W, H] = [1000, 800];
        const eye = new cam.constructor(48, W / H, 0.01, 200);
        eye.position.set(head.x + e, head.y, head.z);
        // Looking at the painted part of the line, near the arch: its top edge's middle.
        const arch = group.getObjectByName("nswp-arch").getWorldPosition(head.clone());
        const at = line.localToWorld(head.clone().set(0, line.geometry.parameters.height / 2 - 0.03, 0)).lerp(arch, 0.3);
        eye.lookAt(at);
        eye.updateMatrixWorld(true);
        const target = new Target(W, H, { samples: 4 });
        const hands = [];
        top.traverse((o) => {
          if ((o.isMesh || o.isLineSegments) && o.visible && o.renderOrder >= 40 && o.renderOrder < 45) hands.push(o);
        });
        const order = line.renderOrder;
        if (over) line.renderOrder = 45;
        const [xr, old] = [R.xr.enabled, R.getRenderTarget()];
        const shot = (withHands, withLine) => {
          for (const o of hands) o.visible = withHands;
          line.visible = withLine;
          const px = new Uint8Array(W * H * 4);
          R.setRenderTarget(target);
          R.clear();
          R.render(top, eye);
          R.readRenderTargetPixels(target, 0, 0, W, H, px);
          return px;
        };
        R.xr.enabled = false;
        const bare = shot(false, false);
        const alone = shot(false, true);
        const hand = shot(true, false);
        const both = shot(true, true);
        R.setRenderTarget(old);
        R.xr.enabled = xr;
        target.dispose();
        line.renderOrder = order;
        const seen = (v) => 255 * (v / 255) ** (1 / 2.2);
        // As drawn, before the picture's own curve: only so do layers of glass multiply.
        const light = (px, i) => 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
        let [ink, dim] = [0, 0];
        for (let i = 0; i < bare.length; i += 4) {
          const own = light(alone, i) - light(bare, i);
          if (own < 60) continue;
          ink++;
          // Dim: the hand keeps more than a quarter of the letter's light from this eye. Under the hand the letter's light
          // comes through it, on top of the hand's own; over it, the letter is there as it is without the hand, or isn't.
          if ((over ? light(both, i) / light(alone, i) : (light(both, i) - light(hand, i)) / own) < 0.75) dim++;
        }
        const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H });
        const g = canvas.getContext("2d");
        const image = g.createImageData(W, H);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const [i, o] = [((H - 1 - y) * W + x) * 4, (y * W + x) * 4];
            for (let k = 0; k < 3; k++) image.data[o + k] = seen(both[i + k]);
            image.data[o + 3] = 255;
          }
        g.putImageData(image, 0, 0);
        return { url: canvas.toDataURL("image/png"), ink, dim: ink ? Math.round((1000 * dim) / ink) / 10 : null, hands: hands.length };
      },
      { e, over },
    );

  // Looking down at the forearm, as one does: the head tipped 30 degrees.
  await page.evaluate(() => window.__xr.quaternion.set(-Math.sin(Math.PI / 12), 0, 0, Math.cos(Math.PI / 12)));
  const LINES = [["short", "You are in the room", "Everybody here hears you."], ["refresh", "Refresh now? This leaves VR and loads the world again. Press again to go on, or do nothing to stay.", ""]];
  await keysOnBar(6);
  const table = [];
  for (const side of ["left", "right"]) {
    const other = side === "left" ? "right" : "left";
    const s = side === "left" ? 1 : -1;
    for (const [name, turn] of [["palm-up", rayTurn(0, 0, 90 * s)], ["back-up", rayTurn(0, 15, -90 * s)]]) {
      await down(other);
      await put(side, [0.1 * s, -0.3, 0.32], { turn });
      const up = await until(async () => { const d = await described(); return d.arm === side && d.buttons.includes("Menu") ? d : null; }, 6000);
      check(`${side} arm, ${name}: the arch shows`, !!up, null);
      if (!up) continue;
      await page.evaluate(() => { const c = window.__nswpTest.console; if (!c.describe().open) c.press("open"); });
      await page.waitForTimeout(900);
      for (const [line, words, more] of LINES) {
        await page.evaluate(([words, more]) => window.__nswpTest.controls.say(words, more), [words, more]);
        await page.waitForTimeout(600);
        for (const over of [false, true])
          for (const [eye, e] of [["left", -0.0315], ["right", 0.0315]]) {
            const got = await fromAnEye(e, over);
            const file = `wrist-line-${side}-arm-${name}-${line}-${over ? "over-the-wrist" : "today"}-${eye}-eye.png`;
            check(`${file}: drawn`, !!got && got.ink > 200 && got.hands > 0, got && { ink: got.ink, hands: got.hands });
            if (!got) continue;
            writeFileSync(join(SHOTS, file), Buffer.from(got.url.split(",")[1], "base64"));
            table.push({ arm: side, face: name, line, drawn: over ? "over the wrist" : "today", eye, "dim %": got.dim, ink: got.ink });
          }
      }
      await page.evaluate(() => { const c = window.__nswpTest.console; if (c.describe().open) c.press("open"); });
      await down(side);
      await until(async () => (await described()).arm !== side, 6000);
    }
  }
  console.table(table);
  writeFileSync(join(SHOTS, "wrist-line-table.json"), JSON.stringify(table, null, 1));
  // The menu with the row for the visitor's agents ("BitAgents · opens in your room"), as each eye sees it on either arm, at
  // both of the kit's text sizes: the whole menu, and the row near. Seen before a release (the orchestrator, 2026-12-23).
  const ROW = "BitAgents · opens in your room";
  const menuFromAnEye = (e, fov, near) =>
    page.evaluate(
      ({ e, fov, near }) => {
        const [R, Target, con] = [window.__renderer, window.__Target, window.__nswpTest.console];
        const at = con.sheet.whereIs(near);
        if (!R || !Target || !at) return null;
        let top = con.group;
        while (top.parent) top = top.parent;
        let cam = null;
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
        });
        const head = cam.getWorldPosition(cam.position.clone());
        const [W, H] = [1200, 900];
        const eye = new cam.constructor(fov, W / H, 0.01, 200);
        eye.position.set(head.x + e, head.y, head.z);
        eye.lookAt(head.clone().set(...at));
        eye.updateMatrixWorld(true);
        const target = new Target(W, H, { samples: 4 });
        const px = new Uint8Array(W * H * 4);
        const [xr, old] = [R.xr.enabled, R.getRenderTarget()];
        R.xr.enabled = false;
        R.setRenderTarget(target);
        R.clear();
        R.render(top, eye);
        R.readRenderTargetPixels(target, 0, 0, W, H, px);
        R.setRenderTarget(old);
        R.xr.enabled = xr;
        target.dispose();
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
        return canvas.toDataURL("image/png");
      },
      { e, fov, near },
    );
  for (const side of ["left", "right"]) {
    const other = side === "left" ? "right" : "left";
    const s = side === "left" ? 1 : -1;
    await down(other);
    await put(side, [0.1 * s, -0.3, 0.32], { turn: rayTurn(0, 0, 90 * s) });
    const up = await until(async () => { const d = await described(); return d.arm === side && d.buttons.includes("Menu") ? d : null; }, 6000);
    check(`${side} arm: the arch shows, for the menu's row`, !!up, null);
    if (!up) continue;
    for (const [size, scale] of [["normal", 1], ["larger", 1.25]]) {
      await page.evaluate((scale) => window.__nswpTest.controls.setTheme({ scale }), scale);
      const shown = await until(async () => {
        await page.evaluate(() => {
          const c = window.__nswpTest.console;
          if (!c.describe().open) c.press("open");
          else if (c.describe().section !== "travel" && !c.pressLabelled("Travel")) c.press("open");
        });
        await page.waitForTimeout(500);
        return page.evaluate((row) => { const d = window.__nswpTest.console.describe(); return d.section === "travel" && d.buttons.includes(row) && d.mount === "wrist"; }, ROW);
      }, 8000);
      check(`${side} arm, letters ${size}: Travel is open on the wrist, with the row`, !!shown, await described());
      if (!shown) continue;
      // Below the list's end it isn't drawn, or is cut in two. More than five rows over it then give way, in this page only: what is looked at is this row.
      let given = 0;
      while (given < 30 && !(await page.evaluate((row) => !!window.__nswpTest.console.sheet.whereIs(row) && window.__nswpTest.controls.view().sections.find((x) => x.id === "travel").items.findIndex((i) => i.label === row) <= 5, ROW))) {
        const gone = await page.evaluate((row) => {
          const c = window.__nswpTest.controls;
          const first = c.view().sections.find((x) => x.id === "travel").items[0];
          if (!first || first.label === row) return false;
          c.remove(first.id);
          return true;
        }, ROW);
        if (!gone) break;
        given++;
        await page.waitForTimeout(200);
      }
      if (given) console.log(`${side} arm, letters ${size}: ${given} rows over it were taken away to bring it into view`);
      await page.waitForTimeout(600);
      for (const [what, fov, near] of [["menu", 44, ROW], ["row", 14, ROW]])
        for (const [eye, e] of [["left", -0.0315], ["right", 0.0315]]) {
          const url = await menuFromAnEye(e, fov, near);
          const file = `bitagents-row-${side}-arm-letters-${size}-${what}-${eye}-eye.png`;
          check(`${file}: drawn`, !!url, null);
          if (url) writeFileSync(join(SHOTS, file), Buffer.from(url.split(",")[1], "base64"));
        }
    }
    await page.evaluate(() => { window.__nswpTest.controls.setTheme({ scale: 1 }); const c = window.__nswpTest.console; if (c.describe().open) c.press("open"); });
    await down(side);
    await until(async () => (await described()).arm !== side, 6000);
  }
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nwrist-line-pictures: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${SHOTS}/wrist-line-*.png and bitagents-row-*.png`);
process.exit(fail.length ? 1 : 0);
