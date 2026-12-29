// What the kit says, in a headset (packages/sdk/src/said-line.ts): one line low in view for a few seconds, the
// menu open or not. In this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real
// press of Enter VR, holding the dart blaster as it would be signed again (signed here by a key made for the run):
//
//   - the menu put away, the world's own update broken (a trial's hook): the kit's words are up, low in view, below
//     the middle, and gone after as long as the desk's strip keeps them;
//   - the menu open, a row of the People tab (Profile pictures) pointed at and pressed with the trigger: its long
//     words are up, wrapped, under the open menu, not over it. (Taking a thing from the bag says it is held, but
//     signed out there is no bag: the take here is the trial's hook, which says nothing.)
//   - the line takes no ray: the row under it is what is pointed at;
//   - pictures from the wearer's view, the menu closed and open (to .shots/, never committed).
//
// What is real: the Grove as built, its rules, the kit in it, the blaster's model. Made up: the headset and its
// buttons (iwer, pressed by this script), the world's fault, and every relay (this script).
//
//   npm run trial -- trials/headset-said.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill, releaseRead, openArmMenu } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const REAL = "https://grove.bitblocks.network";
const DIST = join(NSWP, "sites", "grove", "dist");
const SHOTS = join(NSWP, ".shots");
mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const core = await import(`${NSWP}/packages/core/dist/index.js`);
const { createHash } = await import("node:crypto");
const described = JSON.parse(readFileSync(join(NSWP, "sites", "items", "items.json"), "utf8")).find((i) => i.d === "dart-blaster");
const BLASTER = core.finalizeEvent(core.buildItem({ ...described, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("headset-said stand-in maker").digest()));
const COORD = `${BLASTER.kind}:${BLASTER.pubkey}:dart-blaster`;
const BROKEN = "Part of this world stopped working. The menu and the way out still work. Help has a fault log you can copy.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); window.__nswpTrial = { gate: true };`);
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
  page.on("console", (m) => m.type() === "error" && !m.text().includes("[nswp] world frame") && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  // Every line said, and when: the kit's one-time hint for the menu waits for a line to go and then comes at once, so
  // "nothing is said" isn't the end of the line asked about.
  await ev(() => window.__nswpTest.controls.onSay((text) => void (window.__lines ??= []).push({ text, at: performance.now() })));
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
  await page.waitForTimeout(800);
  await ev(() => { for (const side of ["left", "right"]) window.__xr.controllers[side].position.y = 0.6; });

  /**
   * Where things are in the wearer's view, as the made-up headset draws it: the said line's box, and the open menu's
   * (its sheet and bar), each as the least and most of its corners on the screen, -1 to 1 each way (up is +).
   */
  const inView = () => ev(() => {
    const g = window.__nswpTest.console.group;
    let top = g;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    cam.updateMatrixWorld(true);
    const box = (o) => {
      if (!o || !o.visible) return null;
      o.updateMatrixWorld(true);
      const pos = o.geometry?.attributes?.position;
      const pts = [];
      if (pos) for (let i = 0; i < pos.count; i++) pts.push(new cam.position.constructor().fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld));
      const s = pts.map((p) => p.project(cam));
      if (!s.length) return null;
      return { x: [Math.min(...s.map((p) => p.x)), Math.max(...s.map((p) => p.x))], y: [Math.min(...s.map((p) => p.y)), Math.max(...s.map((p) => p.y))] };
    };
    const merge = (list) => {
      const l = list.filter(Boolean);
      return l.length ? { x: [Math.min(...l.map((b) => b.x[0])), Math.max(...l.map((b) => b.x[1]))], y: [Math.min(...l.map((b) => b.y[0])), Math.max(...l.map((b) => b.y[1]))] } : null;
    };
    const said = g.getObjectByName("nswp-said");
    const menuParts = [];
    for (const n of ["sheet", "bar"]) { const o = g.getObjectByName(n); if (o?.visible) o.traverse((m) => m.isMesh && m.visible && menuParts.push(box(m))); }
    return { said: box(said), opacity: said?.material?.opacity ?? 0, menu: merge(menuParts), saying: window.__nswpTest.console.saying };
  });
  // ---- The blaster in hand.
  let held = await ev((c) => window.__nswpTest.hold(c), COORD);
  if (!held.ok) held = await ev((c) => window.__nswpTest.hold(c), COORD);
  await until(async () => (await ev(() => window.__nswpTest.play()))?.script === "running", 20000);
  check("the blaster in hand", held.ok, held);

  // ---- The menu put away, the world's update broken: the kit's words are up, low in view.
  await ev(() => window.__nswpTest.breakWorldUpdate(true));
  const up = await until(async () => { const v = await inView(); return v.saying === BROKEN && v.said && v.opacity > 0.9 ? v : null; }, 5000);
  check("the menu put away: the kit's words are up, in view", !!up && up.said.x[0] > -1 && up.said.x[1] < 1 && up.said.y[0] > -1 && up.said.y[1] < 1, up ?? (await inView()));
  check("low in view: wholly below the middle", !!up && up.said.y[1] < -0.15, up?.said);
  await page.screenshot({ path: join(SHOTS, "headset-said-1-closed.png") });
  // By the page's own clock, from when the words were said to when they are gone.
  const gone = await until(() => ev((broken) => (window.__nswpTest.console.saying === broken ? null : (performance.now() - window.__lines.findLast((l) => l.text === broken).at) / 1000), BROKEN), 12000);
  const lasted = gone;
  // The desk's strip keeps it 4.2 s and 0.07 s for each letter past sixty.
  const keeps = 4.2 + 0.07 * Math.max(0, BROKEN.length - 60);
  check("gone after as long as the desk's strip keeps it", !!gone && lasted > keeps - 1.5 && lasted < keeps + 2, { lasted, keeps });
  const lines = await ev(() => window.__lines.map((l) => [+(l.at / 1000).toFixed(2), l.text.slice(0, 60)]));
  console.log(`lasted ${gone ? lasted.toFixed(2) : "over 12"} s of ${keeps.toFixed(2)}; every line said so far, in seconds since the page began: ${JSON.stringify(lines)}`);
  await ev(() => window.__nswpTest.breakWorldUpdate(false));

  // ---- The menu open: a row of the People tab pressed with the trigger says its words, under the menu.
  // Opened as a visitor opens it, from the arch on the left forearm: no controller button opens it since the owner's
  // word of 2026-12-09 (docs/backlog/headset-menu-on-the-arm.md). This pressed Y until then, and failed since.
  const openNow = await openArmMenu(page);
  check("the menu opens from the arch on the left forearm", !!openNow?.open, openNow);
  await page.waitForTimeout(700);
  const aimAt = (side, target) => ev(([side, target]) => {
    let top = window.__nswpTest.console.group;
    while (top.parent) top = top.parent;
    let cam = null;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
    const rig = cam.parent;
    rig.updateMatrixWorld(true);
    const eyes = cam.getWorldPosition(cam.position.clone());
    const from = eyes.clone().set(eyes.x + (side === "right" ? 0.15 : -0.15), eyes.y - 0.25, eyes.z);
    const a = rig.worldToLocal(from.clone());
    const b = rig.worldToLocal(eyes.clone().set(...target));
    const d = b.clone().sub(a).normalize();
    const v = { x: d.y, y: -d.x, z: 0 };
    const w = 1 - d.z;
    const n = Math.hypot(v.x, v.y, v.z, w) || 1;
    const ctl = window.__xr.controllers[side];
    ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
    ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = w / n;
  }, [side, target]);
  const trigger = async (side) => {
    await ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 1), side);
    await page.waitForTimeout(150);
    await releaseRead(page, side);
    await page.waitForTimeout(400);
  };
  const where = (label) => ev((l) => window.__nswpTest.console.sheet?.whereIs(l) ?? null, label);
  let tab = null;
  for (let i = 0; i < 8 && !tab; i++) {
    tab = await where("People");
    if (tab) break;
    const arrow = await where("tabs-right");
    if (!arrow) break;
    await aimAt("right", arrow);
    await page.waitForTimeout(250);
    await trigger("right");
  }
  if (tab) {
    await aimAt("right", tab);
    await page.waitForTimeout(250);
    await trigger("right");
  }
  const rowLabel = await until(() => ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "people")?.items.find((i) => i.id === "people-pictures")?.label ?? null), 5000);
  const row = rowLabel ? await until(() => where(rowLabel), 5000) : null;
  if (row) {
    // Looking at the row pressed, as a visitor does: the menu is on the left forearm, low and to the left, not ahead.
    await ev((target) => {
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent;
      rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone());
      const d = rig.worldToLocal(eyes.clone().set(...target)).sub(rig.worldToLocal(eyes.clone())).normalize();
      const yaw = Math.atan2(-d.x, -d.z);
      const pitch = Math.asin(Math.max(-1, Math.min(1, d.y)));
      const q = new cam.quaternion.constructor().setFromEuler(new cam.rotation.constructor(pitch, yaw, 0, "YXZ"));
      window.__xr.quaternion.set(q.x, q.y, q.z, q.w);
    }, row);
    await page.waitForTimeout(400);
    await aimAt("right", row);
    await page.waitForTimeout(300);
    await trigger("right");
  }
  // A long line (some 150 letters): wrapped, three rows at most.
  const said = await until(async () => { const v = await inView(); return /pictures/.test(v.saying) && v.said && v.opacity > 0.9 ? v : null; }, 6000);
  check("the menu open: a row pressed with the trigger (People, Profile pictures) says its words in view", !!said && said.said.y[0] > -1 && said.said.y[1] < 1 && said.said.x[0] > -1 && said.said.x[1] < 1, { tab, rowLabel, row, now: await inView() });
  const clear = !!said?.menu && (said.said.y[1] < said.menu.y[0] || said.said.x[1] < said.menu.x[0] || said.said.x[0] > said.menu.x[1]);
  check("under the open menu, not over it", clear, { said: said?.said, menu: said?.menu });
  check("the menu still open, the blaster still in hand", (await ev(() => window.__nswpTest.console.describe().open)) && (await ev(() => window.__nswpTest.play()))?.script === "running", null);
  await page.screenshot({ path: join(SHOTS, "headset-said-2-open.png") });

  // ---- It takes no ray.
  const takes = await ev(() => {
    const g = window.__nswpTest.console.group;
    const o = g.getObjectByName("nswp-said");
    const hits = [];
    o.raycast({ ray: { origin: { x: 0, y: 0, z: 0 } } }, hits);
    return hits.length;
  });
  check("the line takes no ray", takes === 0, takes);
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`headset-said: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`headset-said: ${Object.keys(results).length} checks, all as expected`);
