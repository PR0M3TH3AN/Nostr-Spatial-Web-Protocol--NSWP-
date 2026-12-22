// A world whose own `update` throws every frame (sites/shared/world.ts, its frame's steps each under a guard,
// packages/sdk/src/frame-guard.ts): in this checkout's Grove under its built rules.
//
//   - In a made-up Quest 3 (iwer), entered with a real press of Enter VR: the scene still draws, the menu opens from the arch on the left forearm,
//     and the menu's own "Leave VR" row, pointed at and pressed with the trigger, ends the session.
//   - At a desk: the scene still draws, M opens the menu, W walks.
//   - Each way: the failure is said in the console once (one guard line, nothing raw), and the visitor is told once,
//     in the kit's own words.
//
// What is real: the Grove as built, its rules, the kit in it. Made up: the headset and its buttons (iwer, pressed by
// this script), the world's fault (a trial's hook), and every relay (this script: nothing is sent anywhere).
//
//   npm run trial -- trials/world-frame-guard.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, siteRules, fulfill, releaseRead, openArmMenu } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the sites first: npm run build");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const WORDS = "Part of this world stopped working. The menu and the way out still work. Help has a fault log you can copy.";

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

/** A page of the Grove, its world's update made to throw every frame once it is ready. */
async function open(headset) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript(`window.__nswpTrial = { gate: true };`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((m) => {
      let msg;
      try { msg = JSON.parse(String(m)); } catch { return; }
      if (msg[0] === "REQ") ws.send(JSON.stringify(["EOSE", msg[1]]));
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
  const guardLines = [];
  const others = [];
  page.on("pageerror", (e) => others.push(String(e).slice(0, 200)));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    if (text.includes("[nswp] world frame")) guardLines.push(text.slice(0, 300));
    else if (text.includes("[nswp]") || /^(TypeError|ReferenceError|RangeError|Error):/.test(text)) others.push(text.slice(0, 300));
  });
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 60000);
  await ev(() => {
    window.__said = [];
    window.__nswpTest.controls.onSay((t) => window.__said.push(t));
  });
  return { ctx, page, guardLines, others, until, ev };
}

/** The world's update broken: frames go on being drawn, said once in the console and once to the visitor. */
async function breakIt({ page, ev, until, guardLines }, way) {
  const before = await ev(() => window.__nswpTest.framesDrawn());
  await ev(() => window.__nswpTest.breakWorldUpdate(true));
  await page.waitForTimeout(1500);
  const after = await until(async () => { const n = await ev(() => window.__nswpTest.framesDrawn()); return n > before + 3 ? n : null; }, 10000);
  check(`${way}: the world's update throwing every frame, the scene is still drawn`, !!after, { before, after: await ev(() => window.__nswpTest.framesDrawn()) });
  check(`${way}: it is said in the console once, as the world's own update`, guardLines.length === 1 && guardLines[0].includes(`"the world's own update"`), guardLines);
  const said = await ev(() => window.__said);
  check(`${way}: the visitor is told once, in the kit's words`, said.filter((s) => s === WORDS).length === 1, said);
}

try {
  // ---- In the made-up headset.
  {
    const w = await open(true);
    const { page, ev, until } = w;
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    check("headset: a session starts in the made-up headset", !!(await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000)), await ev(() => window.__nswpTest.state.xr));
    await page.waitForTimeout(800);
    await ev(() => { for (const side of ["left", "right"]) window.__xr.controllers[side].position.y = 0.6; });
    await breakIt(w, "headset");

    // Opened as a visitor opens it, from the arch on the left forearm: no controller button opens it since the owner's
    // word of 2026-12-09 (docs/backlog/headset-menu-on-the-arm.md). This pressed B until then, and failed since.
    const openNow = await openArmMenu(page);
    check("headset: the menu opens from the arch on the left forearm", !!openNow?.open, openNow);
    await page.waitForTimeout(700);

    /** Point a controller at a place in the room, from just below and beside the eyes (as menu-in-headset.mjs). */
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
      const wq = 1 - d.z;
      const n = Math.hypot(v.x, v.y, v.z, wq) || 1;
      const ctl = window.__xr.controllers[side];
      ctl.position.x = a.x; ctl.position.y = a.y; ctl.position.z = a.z;
      ctl.quaternion.x = v.x / n; ctl.quaternion.y = v.y / n; ctl.quaternion.z = v.z / n; ctl.quaternion.w = wq / n;
    }, [side, target]);
    const trigger = async (side) => {
      await ev((s) => window.__xr.controllers[s].updateButtonValue("trigger", 1), side);
      await page.waitForTimeout(150);
      await releaseRead(page, side);
      await page.waitForTimeout(400);
    };
    const where = (label) => ev((l) => window.__nswpTest.console.sheet?.whereIs(l) ?? null, label);
    // The View tab, pressed as a visitor would (the strip's arrow until it is in sight), then its Leave VR row.
    let tab = null;
    for (let i = 0; i < 8 && !tab; i++) {
      tab = await where("View");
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
    const row = await until(() => where("Leave VR"), 5000);
    if (row) {
      await aimAt("right", row);
      await page.waitForTimeout(300);
      await trigger("right");
    }
    check("headset: the menu's Leave VR row, pointed at and pressed with the trigger, ends the session", !!row && !!(await until(() => ev(() => window.__nswpTest.state.xr !== "presenting"), 10000)), { tab, row, xr: await ev(() => window.__nswpTest.state.xr), menu: await ev(() => window.__nswpTest.console.describe().section) });
    check("headset: nothing else said in the console", w.others.length === 0 && w.guardLines.length === 1, { others: w.others, guard: w.guardLines });
    await w.ctx.close();
  }

  // ---- At a desk.
  {
    const w = await open(false);
    const { page, ev, until } = w;
    await page.mouse.click(550, 600);
    await breakIt(w, "desk");
    const shown = await until(() => page.locator("nswp-hud").getByText(WORDS).first().isVisible(), 5000);
    check("desk: the words are on the screen", !!shown, null);
    await page.screenshot({ path: join(NSWP, ".shots", "world-frame-guard-desk.png") });
    const at = await ev(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.parent.position.toArray(); });
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(800);
    await page.keyboard.up("KeyW");
    const moved = await ev(() => { let top = window.__nswpTest.console.group; while (top.parent) top = top.parent; let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; }); return cam.parent.position.toArray(); });
    check("desk: W walks", Math.hypot(moved[0] - at[0], moved[2] - at[2]) > 0.2, { at, moved });
    await page.keyboard.press("KeyM");
    check("desk: M opens the menu", !!(await until(() => ev(() => window.__nswpTest.hud.open), 5000)), await ev(() => window.__nswpTest.hud.open));
    check("desk: nothing else said in the console", w.others.length === 0 && w.guardLines.length === 1, { others: w.others, guard: w.guardLines });
    // Its own again: the world's update runs, and nothing more is said.
    await ev(() => window.__nswpTest.breakWorldUpdate(false));
    await page.waitForTimeout(800);
    // Nothing more of the fault: its words said once in all. Other words the kit says meanwhile are not the guard's: the
    // room this world joins on arrival, among the stand-in relays, says "You are in the room" (since 2026-12-15).
    const saidNow = await ev(() => window.__said);
    check("desk: put right, nothing more is said of it", w.guardLines.length === 1 && saidNow.filter((s) => s === WORDS).length === 1, { guard: w.guardLines.length, said: saidNow });
    await w.ctx.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`world-frame-guard: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`world-frame-guard: ${Object.keys(results).length} checks, all as expected`);
