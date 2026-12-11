// What is pointed at in a headset's menu comes forward as a piece of its own (console-sheet.ts). A switch row pressed
// while the ray is still on it changes its words ("Profile pictures: on", then "off"): the piece must be cut again
// from the menu drawn anew, not keep the old words until the ray moves off. Found in PR 830's picture (2026-12-01).
// In this checkout's Grove under its built rules, in a made-up Quest 3 (iwer) entered with a real press of Enter VR;
// the row pointed at and pressed with the trigger, as a visitor does. A picture from the wearer's view goes to .shots/.
//
// What is real: the Grove as built, its rules, the kit in it. Made up: the headset and its buttons (iwer, pressed by
// this script), and every relay (this script).
//
//   npm run trial -- trials/forward-repaint.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const SHOTS = join(NSWP, ".shots");
mkdirSync(SHOTS, { recursive: true });
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");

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
      ws.send(JSON.stringify(["EOSE", msg[1]]));
    }),
  );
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
  page.on("console", (m) => m.type() === "error" && !m.text().includes("[nswp] world frame") && (m.text().includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
  const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
  await until(() => enter.isVisible(), 10000);
  const box = await enter.boundingBox();
  if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  check("a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
  await page.waitForTimeout(800);
  await ev(() => { for (const side of ["left", "right"]) window.__xr.controllers[side].position.y = 0.6; });

  const press = async (side, id) => {
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]);
    await page.waitForTimeout(350);
    await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]);
    await page.waitForTimeout(350);
  };

  // ---- The menu open on People, the Profile pictures row pointed at and pressed with the trigger.
  await press("left", "y-button");
  const openNow = await until(() => ev(() => window.__nswpTest.console.describe().open), 5000);
  check("Y on the free hand opens the menu", !!openNow, await ev(() => window.__nswpTest.console.describe()));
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
    await ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 0), side);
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
  const piece = () => ev(() => {
    const p = window.__nswpTest.console.group.getObjectByName("forward");
    return { shown: !!p?.visible, forward: window.__nswpTest.console.sheet.state.forward };
  });
  if (row) {
    await aimAt("right", row);
    await page.waitForTimeout(300);
    await until(async () => (await piece()).shown, 5000);
    await page.waitForTimeout(500);
  }
  const before = await piece();
  await ev(() => (window.__pieceWas = window.__nswpTest.console.group.getObjectByName("forward")?.material?.map?.image ?? null));
  check("pointed at, the row comes forward", before.shown && before.forward === "sheet:act:people-pictures", before);
  if (row) await trigger("right");
  await page.waitForTimeout(1200);
  const after = await piece();
  const model = await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "people")?.items.find((i) => i.id === "people-pictures")?.label);
  const cutAgain = await ev(() => { const now = window.__nswpTest.console.group.getObjectByName("forward")?.material?.map?.image ?? null; return !!now && now !== window.__pieceWas; });
  check("pressed, its words change", rowLabel === "Profile pictures: on" && model === "Profile pictures: off", { rowLabel, model });
  check("and the piece still forward is cut again from the menu drawn anew, the ray still on it", after.shown && after.forward === "sheet:act:people-pictures" && cutAgain, { after, cutAgain });
  await page.screenshot({ path: join(SHOTS, "forward-repaint.png") });
  check("no page errors", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`forward-repaint: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`forward-repaint: ${Object.keys(results).length} checks, all as expected`);
