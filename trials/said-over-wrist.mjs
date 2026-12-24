// What the kit says while the menu is open on an arm is drawn over the wrist that wears it, and under the other hand
// (packages/sdk/src/said-over-wrist.ts). Pictures from each eye's place, 3.15 cm to a side of the head's middle, on both
// arms, palm up and back up, a short line and a long one: as the page draws it now, and as it was before (both hands last).
// How much of the letters each hand dims is counted in the picture: the wearing wrist none of them, now. Before must dim
// some, so a run that passes has shown that it can see the fault. The draws of one eye's picture are counted both ways too.
//
// What is real: this checkout's own build of the Gallery in a real Chrome, its console, hands and controllers. What is a
// stand-in: the headset (iwer). What it can't show: what two eyes make of the two pictures together.
//
//   node scripts/build-sites.mjs gallery && npm run trial -- trials/said-over-wrist.mjs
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
  console.error("said-over-wrist: out of time");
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
  const down = (side) => put(side, [side === "left" ? -0.25 : 0.25, -0.7, 0.2], { turn: [0, 0, 0, 1] });
  /** The said line as one eye sees it, `e` metres to the side of the head's middle; `before`: with both hands drawn last. */
  const fromAnEye = (e, before) =>
    page.evaluate(
      ({ e, before }) => {
        const [R, Target] = [window.__renderer, window.__Target];
        const group = window.__nswpTest.console.group;
        const line = group.getObjectByName("nswp-said");
        if (!R || !Target || !line?.visible) return null;
        let top = group;
        while (top.parent) top = top.parent;
        let cam = null;
        const [wearing, other] = [[], []];
        top.traverse((o) => {
          if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o;
          if (!(o.isMesh || o.isLineSegments) || !o.visible) return;
          if (o.renderOrder === 33 || o.renderOrder === 34) wearing.push(o);
          else if (o.renderOrder === 40 || o.renderOrder === 41) other.push(o);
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
        if (before) for (const o of wearing) o.renderOrder += 7;
        const [xr, old, reset] = [R.xr.enabled, R.getRenderTarget(), R.info.autoReset];
        R.xr.enabled = false;
        R.info.autoReset = true;
        let draws = 0;
        const shot = (withWearing, withOther, withLine) => {
          for (const o of wearing) o.visible = withWearing;
          for (const o of other) o.visible = withOther;
          line.visible = withLine;
          const px = new Uint8Array(W * H * 4);
          R.setRenderTarget(target);
          R.clear();
          R.render(top, eye);
          draws = R.info.render.calls;
          R.readRenderTargetPixels(target, 0, 0, W, H, px);
          return px;
        };
        const bare = shot(false, false, false);
        const alone = shot(false, false, true);
        const wrist = shot(true, false, false);
        const wristLine = shot(true, false, true);
        const points = shot(false, true, false);
        const pointsLine = shot(false, true, true);
        const both = shot(true, true, true);
        R.setRenderTarget(old);
        R.xr.enabled = xr;
        R.info.autoReset = reset;
        target.dispose();
        if (before) for (const o of wearing) o.renderOrder -= 7;
        const seen = (v) => 255 * (v / 255) ** (1 / 2.2);
        // As drawn, before the picture's own curve: only so do layers of glass multiply.
        const light = (px, i) => 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
        // Dim: a hand keeps more than a quarter of the letter's light from this eye. Under a hand the letter's light comes
        // through it, on top of the hand's own; over it, the letter is there as it is without the hand, or isn't.
        const under = (hand, withLine, i, own) => (light(withLine, i) - light(hand, i)) / own < 0.75;
        let [ink, byWrist, byOther] = [0, 0, 0];
        for (let i = 0; i < bare.length; i += 4) {
          const own = light(alone, i) - light(bare, i);
          if (own < 60) continue;
          ink++;
          if (before ? under(wrist, wristLine, i, own) : light(wristLine, i) / light(alone, i) < 0.75) byWrist++;
          if (under(points, pointsLine, i, own)) byOther++;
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
        const share = (n) => (ink ? Math.round((1000 * n) / ink) / 10 : null);
        return { url: canvas.toDataURL("image/png"), ink, byWrist: share(byWrist), byOther: share(byOther), draws, hands: [wearing.length, other.length] };
      },
      { e, before },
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
        for (const [eye, e] of [["left", -0.0315], ["right", 0.0315]]) {
          const draws = [];
          for (const drawn of ["before", "now"]) {
            const got = await fromAnEye(e, drawn === "before");
            const file = `said-over-wrist-${side}-arm-${name}-${line}-${drawn}-${eye}-eye.png`;
            check(`${file}: the line, the wrist drawn before it and the other hand after it are there`, !!got && got.ink > 200 && got.hands.every((n) => n > 0), got && { ink: got.ink, hands: got.hands });
            if (!got) continue;
            writeFileSync(join(SHOTS, file), Buffer.from(got.url.split(",")[1], "base64"));
            table.push({ arm: side, face: name, line, drawn, eye, "dim by the wrist %": got.byWrist, "dim by the other hand %": got.byOther, ink: got.ink, "draws for this eye": got.draws });
            if (drawn === "now") check(`${file}: no letter is dimmed by the wrist`, got.byWrist === 0, got.byWrist);
            draws.push(got.draws);
          }
          check(`${side} arm, ${name}, ${line}, ${eye} eye: two draws more than before`, draws[1] - draws[0] === 2, draws);
        }
      }
      await page.evaluate(() => { const c = window.__nswpTest.console; if (c.describe().open) c.press("open"); });
      await down(side);
      await until(async () => (await described()).arm !== side, 6000);
    }
  }
  check("before, the wrist dimmed letters: the count can see the fault", table.some((t) => t.drawn === "before" && t["dim by the wrist %"] > 10), null);
  // The line gone by itself: nothing of a hand is drawn before its usual place any more.
  const early = () =>
    page.evaluate(() => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let n = 0;
      top.traverse((o) => void ((o.isMesh || o.isLineSegments) && (o.renderOrder === 33 || o.renderOrder === 34) && n++));
      return { up: !!top.getObjectByName("nswp-said")?.visible, n };
    });
  await put("left", [0.1, -0.3, 0.32], { turn: rayTurn(0, 0, 90) });
  await until(async () => (await described()).arm === "left", 6000);
  await page.evaluate(() => { const c = window.__nswpTest.console; if (!c.describe().open) c.press("open"); });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__nswpTest.controls.say("Saved"));
  const during = await until(async () => { const got = await early(); return got.up && got.n > 0 ? got : null; }, 4000);
  check("a line up on the arm: its hand is drawn earlier", !!during, await early());
  const after = await until(async () => { const got = await early(); return !got.up ? got : null; }, 15000);
  check("the line gone, the menu still open on the arm: both hands are drawn last again", after?.n === 0 && (await described()).open, after ?? (await early()));
  console.table(table);
  writeFileSync(join(SHOTS, "said-over-wrist-table.json"), JSON.stringify(table, null, 1));
  check("the headset session goes on through all of it", await page.evaluate(() => window.__nswpTest.state.xr === "presenting"), null);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} catch (e) {
  check("the trial ran to its end", false, String(e?.stack ?? e).slice(0, 600));
}
await browser.close();
console.log(`\nsaid-over-wrist: ${Object.keys(results).length - fail.length} of ${Object.keys(results).length} passed${elsewhere.size ? `; asked of elsewhere and refused: ${[...elsewhere].join(", ")}` : ""}`);
if (fail.length) console.log(`failed: ${fail.join(" | ")}`);
console.log(`pictures: ${SHOTS}/said-over-wrist-*.png`);
process.exit(fail.length ? 1 : 0);
