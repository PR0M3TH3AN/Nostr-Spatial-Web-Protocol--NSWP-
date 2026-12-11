// Items in play handed to a world's own code (`kit.play`, packages/sdk/src/world-play.ts): in this checkout's Grove
// under its built rules, with items in play (`?items=play`, which the kit takes only on the maker's own network: the
// page is served at a private address), the dart blaster in hand as it would be signed again (signed here by a key
// made for the run), and a target the world's code puts up.
//
//   - At a desk: a real click on the target fires the blaster at it, and the world's code is told it came to rest
//     on the world, on that target, sent by this visitor.
//   - In a made-up Quest 3 (iwer), entered with a real press of Enter VR: the trigger, the hand pointed at the
//     target, the same.
//   - A world's own body takes the blaster (`bodyHolds`) and fires it at the target (`sendFor`): the world's code is
//     told it came to rest there, sent by the body, and counts it (`sentBy`).
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's model and script, the presses. Made up:
// the world's lines (a trial's), the headset, and every relay (this script: nothing is sent anywhere).
//
//   npm run trial -- trials/world-play.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

// A private address: the kit takes `?items=play` only on the maker's own network. Nothing is served there for real.
const WORLD = "https://192.168.77.7";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("world-play stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function open(headset) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] !== "REQ") return;
      if (msg.slice(2).some((f) => f.kinds?.includes(BLASTER.kind) && f.authors?.includes(BLASTER.pubkey))) ws.send(JSON.stringify(["EVENT", msg[1], BLASTER]));
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin === REAL && url.pathname.startsWith("/items/")) {
      const file = join(NSWP, "sites", "items", "models", url.pathname.slice("/items/".length));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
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
  await page.goto(`${WORLD}/?items=play`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  // The world's lines: a target in front of where visitors arrive, and every landing kept for this script.
  const has = await ev(() => {
    const play = window.__nswpTest.worldPlay();
    if (!play) return false;
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    // Three's own classes aren't on the page: the target is a copy of a mesh of the Grove's, of a fitting size, set
    // up where the visitor arrives looking, by its own bounds.
    let source = null;
    top.traverse((o) => {
      // A plain mesh: one made again without a count of copies (an instanced one) would draw, and meet, nothing.
      if (source || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.visible || !o.geometry?.attributes?.position) return;
      // Something solid to a thing sent (play.ts): not a glow, not see-through, not drawn from the inside.
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!m || m.transparent || m.blending !== 1 || m.side === 1) return;
      o.geometry.computeBoundingBox();
      const b = o.geometry.boundingBox;
      const size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
      if (size > 0.3 && size < 1.5) source = o;
    });
    if (!source) return "no mesh to copy";
    const geometry = source.geometry.clone();
    geometry.computeBoundingBox();
    const b = geometry.boundingBox;
    const size = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
    // Met from either side, whichever way the copied shape's faces were wound.
    const material = source.material.clone();
    material.side = 2;
    const target = new source.constructor(geometry, material);
    target.name = "trial-target";
    target.scale.setScalar(0.9 / size);
    const middle = b.min.clone().add(b.max).multiplyScalar(0.5).multiplyScalar(0.9 / size);
    target.position.set(0, 1.45, 2.4).sub(middle);
    top.add(target);
    target.updateMatrixWorld(true);
    window.__scene = top;
    window.__target = target;
    window.__landed = [];
    play.onLanded((l) => window.__landed.push({ by: l.by, on: l.on, who: l.who, how: l.how, target: l.object === target, item: l.item }));
    return true;
  });
  return { ctx, page, errors, until, ev, has };
}
const hold = async (ev, until) => {
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await ev(() => window.__nswpTest.play()))?.script === "running", 20000);
  return held.ok;
};
const onTarget = (ev, by) => ev((by) => window.__landed.filter((l) => l.on === "world" && l.target && (by === null || l.by === by)).length, by);

try {
  // ---- A desk.
  {
    const { ctx, page, errors, until, ev, has } = await open(false);
    check("desk: kit.play is there where items are in play, and a target stands up", has === true, has);
    check("desk: the blaster in hand, its script running", await hold(ev, until), await ev(() => window.__nswpTest.play()));
    const at = await ev(() => {
      let cam = null;
      window.__scene.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== window.__scene) cam = o; });
      const p = window.__target.getWorldPosition(window.__target.position.clone()).project(cam);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight };
    });
    await page.mouse.click(at.x, at.y);
    const landed = await until(() => onTarget(ev, null), 8000);
    await page.screenshot({ path: join(NSWP, ".shots", "world-play-desk.png") });
    const me = await ev(() => window.__landed.find((l) => l.target));
    check("desk: a real click fires at the target, and the world's code is told it came to rest on it, sent by this visitor (\"\" while not in a room)", !!landed && me?.how === "flown" && me?.who === null && (me?.by === "" || /^[0-9a-f]{64}$/.test(me?.by ?? "")), { at, landed: await ev(() => window.__landed) });

    // ---- A world's own body takes the blaster and fires it at the target.
    const body = await ev(async (c) => {
      const play = window.__nswpTest.worldPlay();
      // A group, made as the kit's own console group is.
      const Group = window.__nswpTest.console.group.constructor;
      const head = new Group();
      const hand = new Group();
      head.position.set(1.5, 1.5, 4.5);
      hand.position.set(1.7, 1.2, 4.3);
      window.__scene.add(head, hand);
      const drawn = await play.bodyHolds({ id: "trial-guard", head, hand }, c);
      return { drawn: !!drawn, inHand: !!drawn && hand.children.includes(drawn) };
    }, COORD);
    check("a body takes the blaster: drawn in its hand", body.drawn && body.inHand, body);
    const before = await onTarget(ev, "trial-guard");
    const sent = await ev(() => window.__nswpTest.worldPlay().sendFor("trial-guard", { at: window.__target.getWorldPosition(window.__target.position.clone()) }));
    const byBody = await until(async () => ((await onTarget(ev, "trial-guard")) > before ? true : null), 8000);
    const count = await ev(() => window.__nswpTest.worldPlay().sentBy("trial-guard"));
    check("the body fires at the target: the world's code is told it came to rest on it, sent by the body, and counts it", sent && !!byBody && count === 1, { sent, landed: await ev(() => window.__landed), count });
    // A body's id that looks like a person's key is refused.
    const refused = await ev(async (c) => {
      const Group = window.__nswpTest.console.group.constructor;
      return window.__nswpTest.worldPlay().bodyHolds({ id: "d".repeat(64), head: new Group(), hand: new Group() }, c);
    }, COORD);
    check("a body's id that looks like a person's key is refused", refused === null, refused);
    check("desk: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
  // ---- A made-up headset.
  {
    const { ctx, page, errors, until, ev, has } = await open(true);
    check("headset: kit.play is there, and a target stands up", has === true, has);
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
    check("headset: the blaster in hand, its script running", await hold(ev, until), await ev(() => window.__nswpTest.play()));
    await page.waitForTimeout(1000);
    // The right hand, which holds it, pointed at the target, from beside and below the eyes.
    await ev(() => {
      let cam = null;
      window.__scene.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== window.__scene) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const from = eyes.clone().set(eyes.x + 0.15, eyes.y - 0.25, eyes.z);
      const to = window.__target.getWorldPosition(window.__target.position.clone());
      const a = rig.worldToLocal(from.clone());
      const b = rig.worldToLocal(to.clone());
      const d = b.clone().sub(a).normalize();
      const v = { x: d.y, y: -d.x, z: 0 };
      const w = 1 - d.z;
      const n = Math.hypot(v.x, v.y, v.z, w) || 1;
      const ctl = window.__xr.controllers.right;
      ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
      ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
    });
    await page.waitForTimeout(600);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    await page.waitForTimeout(250);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    const landed = await until(() => onTarget(ev, null), 10000);
    check("headset: the trigger fires at the target, and the world's code is told it came to rest on it", !!landed, { landed: await ev(() => window.__landed), play: await ev(() => window.__nswpTest.play()) });
    check("headset: no page errors", errors.length === 0, errors);
    await ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`world-play: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`world-play: ${Object.keys(results).length} checks, all as expected`);
