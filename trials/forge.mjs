// The Forge (sites/forge), as built for the public (node sites/forge/build.mjs, or npm run build), under its own rules: sculpted at a
// desk by real mouse presses and in a made-up headset (iwer) by its trigger, undone and redone, and reopened from
// its hash, on this device and in a clean one.
//
//   - Desk: Add ground and Dig by real presses on its bar; a drag on the hills adds a hill, another digs a cave; the
//     state root changes with each stroke and goes back with Ctrl+Z, forward with Ctrl+Y; a big stroke over the
//     visitor's own head brings them up out of the rock.
//   - Walking: the terrain is followed (eased) while they move, and kept while they stand and sculpt.
//   - Headset: into it by a real press of Enter VR; the right hand points at the hills and its trigger is held while
//     it sweeps: one stroke, and the visitor is not stepped to where it points.
//   - Reopen: the same page again with ?root=<hash> (kept on this device) gives the same root; a clean context given
//     the recipe as a file (?recipe=) gives the same root and the same terrain, sample for sample (a digest of every
//     chunk's field).
//   - No page errors anywhere; the laptop's mesh times are printed (each chunk, each stroke).
//
// What is real: the Forge as built, its rules, the kit, the presses. Made up: the headset, and every relay (nothing
// is sent anywhere: every address but the made-up site is refused, every socket answered here).
//
//   node sites/forge/build.mjs && npm run trial -- trials/forge.mjs
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://forge.test";
const DIST = join(NSWP, "sites", "forge", "dist");
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp" };
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build the Forge first: node sites/forge/build.mjs");
mkdirSync(SHOTS, { recursive: true });

/** STEREO=1: the made-up headset draws both eyes, as a Quest does (twice the drawing; the default draws one). */
const STEREO = process.env.STEREO === "1";
const results = {};
const fail = [];
const shots = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const asked = new Set();
/** Recipes served as files, by path: what a clean context is given. */
const files = new Map();

setTimeout(() => {
  console.error("forge: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });

async function context(headset = false) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: ${STEREO} }); window.__xr.installRuntime({ forceInstall: true });`);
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
    if (url.origin !== WORLD) {
      asked.add(url.origin);
      return route.abort();
    }
    if (files.has(url.pathname)) return fulfill(route, { status: 200, contentType: "application/json", headers: siteRules(DIST)(url.pathname), body: files.get(url.pathname) });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  return ctx;
}

async function open(ctx, query = "") {
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => (m.type() === "error" || m.type() === "warning") && (m.text().includes("[nswp]") || /shader|WebGL|GLSL|Content Security|^(TypeError|ReferenceError|RangeError|Error):/i.test(m.text())) && errors.push(m.text().slice(0, 300)));
  const until = async (ask, ms = 15000) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(100); } };
  const ev = (fn, arg) => page.evaluate(fn, arg);
  await page.goto(`${WORLD}/${query}`, { timeout: 60000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.state?.["forge-ready"] === true), 120000);
  const d0 = await ev(() => window.__nswpTest.framesDrawn());
  await until(() => ev((d) => window.__nswpTest.framesDrawn() > d + 20, d0), 90000);
  const forge = () => ev(() => window.__nswpTest.state.forge ?? null);
  /** Frames drawn since now: what is pointed at, a walk and a mesh arriving all go by frames. */
  const frames = async (n) => {
    const d = await ev(() => window.__nswpTest.framesDrawn());
    await until(() => ev(([d, n]) => window.__nswpTest.framesDrawn() > d + n, [d, n]), 30000);
  };
  /** Wait until the Forge has this many strokes and nothing being made. */
  const settled = (strokes) => until(async () => { const f = await forge(); return f && f.strokes === strokes && !f.stroking ? f : null; }, 30000);
  const press = async (name) => {
    const b = await page.locator("nswp-hud").getByRole("button", { name }).first().boundingBox({ timeout: 10000 }).catch(() => null);
    if (b) await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    return !!b;
  };
  const shot = async (name) => {
    const path = join(SHOTS, `forge-${name}.png`);
    await page.screenshot({ path });
    shots.push(path);
  };
  return { page, errors, until, ev, forge, frames, settled, press, shot };
}

/** A drag across the view by real mouse presses, from (x0, y0) to (x1, y1) in steps. */
async function drag(page, [x0, y0], [x1, y1], steps = 12) {
  await page.mouse.move(x0, y0);
  await page.waitForTimeout(150);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
}

let timing = null;
try {
  // ---- Arriving, as a visitor does: the address alone, a fresh device. What the kit owes every world is here: its menu
  // (the mark) and the way to Cyberspace on its bar; and the picture is the look a visitor arrives to.
  {
    const arriveCtx = await context();
    const a = await open(arriveCtx, "");
    const { page, errors, ev, shot } = a;
    await page.waitForTimeout(600);
    await shot("arrive");
    const rows = await ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap((x) => x.items).map((i) => [i.id, typeof i.label === "string" ? i.label : null])));
    check("arrive: the kit's way to Cyberspace is a row of its menu", rows.main === "Go to Cyberspace", rows.main ?? Object.keys(rows));
    const hud = page.locator("nswp-hud");
    const bar = await hud.getByRole("button", { name: /^(Go to )?Cyberspace\b/ }).first().isVisible({ timeout: 5000 }).catch(() => false);
    check("arrive: Cyberspace is a key on the bar a visitor sees", bar, bar);
    const doors = await ev(() => ({ to: window.__nswpTest.doors().map((d) => d.url), feet: window.__forge.doors() }));
    check("arrive: two doors onward (the Gallery, the Workshop), each standing on the ground under it", doors.to.length === 2 && doors.to.some((u) => /gallery\./.test(u)) && doors.to.some((u) => /workshop\./.test(u)) && doors.feet?.length === 2 && doors.feet.every((f) => Math.abs(f.off) < 0.01), doors);
    // Enter VR is offered only where a headset is (a desk without one is shown none): the headset part below goes in
    // by a real press of it.
    const menu = await hud.getByRole("button", { name: /menu/i }).first().isVisible({ timeout: 5000 }).catch(() => false);
    check("arrive: the kit's menu button is shown", menu, menu);
    const f = await a.forge();
    const opened = await ev(() => window.__nswpTest.state["forge-open"]);
    check("arrive: a fresh device opens a new world, its terrain made and its root shown", opened?.from === "new" && !opened.refused && f?.strokes === 0 && f.chunks > 0 && /^[0-9a-f]{64}$/.test(f.root), { opened, f });
    check("arrive: no page errors", errors.length === 0, errors);
    await arriveCtx.close();
  }
  // ---- A desk.
  const deskCtx = await context();
  const d = await open(deskCtx, "?seed=7");
  {
    const { page, errors, ev, forge, frames, settled, press, shot } = d;
    const f0 = await forge();
    check("desk: the Forge is made from seed 7, its root shown", !!f0 && /^[0-9a-f]{64}$/.test(f0.root) && f0.strokes === 0 && f0.chunks > 0, f0);
    const signs0 = await ev(() => window.__forge.signs());
    check("desk: its two signs (what it is for, its hash) hang 1.7 m above the ground under them, in air", signs0?.length === 2 && signs0.every((s) => s.air && Math.abs(s.lift - 1.7) < 0.01), signs0);
    /** After each stroke: the eye, and 0.3 m from it each way, in air. */
    const eyes = [];
    const eye = async (when) => eyes.push([when, await ev(() => window.__forge.eyeClear())]);
    await ev(() => window.__nswpTest.face(0, -15));
    await frames(8);
    await shot("desk-0");
    const where0 = await ev(() => window.__nswpTest.where());
    // Ground added under the welcome sign, by a real drag where its foot is on the screen: the sign rises with it.
    const rowIcons = await ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap((x) => x.items).filter((i) => i.id === "forge-add" || i.id === "forge-dig").map((i) => [i.id, i.icon])));
    check("desk: Add ground and Dig wear the kit's raise and dig icons", rowIcons["forge-add"] === "raise" && rowIcons["forge-dig"] === "dig", rowIcons);
    check("desk: Add ground pressed on its bar", await press(/Add ground/), null);
    const addMode = await d.until(async () => (await forge())?.mode === "add", 5000);
    check("desk: in add mode", !!addMode, await forge());
    const foot = await ev(() => {
      const s = window.__forge.signs().find((s) => s.x < 0);
      let top = window.__nswpTest.console.group;
      while (top.parent) top = top.parent;
      let cam = null;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      cam.updateMatrixWorld(true);
      const p = new cam.position.constructor(...s.ground).project(cam);
      return { x: ((p.x + 1) / 2) * innerWidth, y: ((1 - p.y) / 2) * innerHeight, ahead: p.z < 1, before: s };
    });
    await drag(page, [foot.x, foot.y], [foot.x + 2, foot.y - 1], 2);
    const fs = await settled(1);
    await eye("the add under the sign");
    const lifted = (await ev(() => window.__forge.signs())).find((s) => s.x < 0);
    check("desk: ground added under the welcome sign lifts it: still in air, 1.7 m above the new ground", !!fs && foot.ahead && lifted.air && Math.abs(lifted.lift - 1.7) < 0.01 && lifted.top > foot.before.top + 0.2, { foot, lifted });
    await page.keyboard.press("Control+KeyZ");
    await settled(0);
    const down = (await ev(() => window.__forge.signs())).find((s) => s.x < 0);
    check("desk: undone, the sign comes down with the ground", down.air && Math.abs(down.lift - 1.7) < 0.01 && Math.abs(down.top - foot.before.top) < 0.01, { down, before: foot.before });
    // A press at the sky with a brush chosen: no stroke, no walk, and never nothing: told why, in a few words.
    await ev(() => window.__nswpTest.face(0, 35));
    await frames(6);
    const r0 = (await forge()).refused.n;
    const w0 = await ev(() => window.__nswpTest.where());
    await page.mouse.click(550, 300);
    const told = await d.until(async () => { const f = await forge(); return f.refused.n > r0 ? f : null; }, 5000);
    const w1 = await ev(() => window.__nswpTest.where());
    check("desk: a press at the sky makes no stroke and no walk, and says why", !!told && told.strokes === 0 && /Point at the ground/.test(told.refused.why) && Math.hypot(w1[0] - w0[0], w1[1] - w0[1]) < 0.05, { told: told?.refused, strokes: told?.strokes, w0, w1 });
    await ev(() => window.__nswpTest.face(0, -15));
    await frames(6);
    // A hill: a sweep across the hills ahead.
    await drag(page, [430, 410], [670, 400]);
    const f1 = await settled(1);
    const where1 = await ev(() => window.__nswpTest.where());
    check("desk: a drag adds one stroke, a new root", !!f1 && f1.root !== f0.root, f1);
    check("desk: sculpting is not a walk: they stand where they stood", Math.hypot(where1[0] - where0[0], where1[1] - where0[1]) < 0.05, { where0, where1 });
    await eye("the hill");
    await frames(8);
    await shot("desk-hill");
    // A cave: dig into the same ground.
    check("desk: Dig pressed on its bar", await press(/^Dig/), null);
    await d.until(async () => (await forge())?.mode === "dig", 5000);
    // The wheel over the view (the mouse is still on the bar's Dig).
    await page.mouse.move(550, 380);
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -100);
    await drag(page, [520, 405], [580, 402], 8);
    const f2 = await settled(2);
    check("desk: a dig is a second stroke, another root", !!f2 && f2.root !== f1.root && f2.radiusM > f1.radiusM, { f1: f1?.radiusM, f2 });
    check("desk: a hill and a cave made a few metres ahead bury nobody", f0?.respawns === 0 && f1?.respawns === 0 && f2?.respawns === 0, { f0: f0?.respawns, f1: f1?.respawns, f2: f2?.respawns, lastRespawn: f2?.lastRespawn, recipe: await ev(() => window.__forge.recipe()) });
    await eye("the cave");
    await frames(8);
    await shot("desk-cave");
    // Undo and redo, by the keys.
    await page.keyboard.press("Control+KeyZ");
    const u = await settled(1);
    check("desk: Ctrl+Z undoes the cave: the hill's root again", !!u && u.root === f1.root && u.redoable === 1, u);
    await page.keyboard.press("Control+KeyY");
    const r = await settled(2);
    check("desk: Ctrl+Y redoes it: the cave's root again", !!r && r.root === f2.root && r.redoable === 0, r);
    const feet = await ev(() => window.__forge.doors());
    check("desk: after the strokes, the doors still stand on the ground", feet?.length === 2 && feet.every((f) => Math.abs(f.off) < 0.01), feet);
    // Kept on this device under its hash.
    const kept = await ev((root) => ({ text: localStorage.getItem(`forge:${root}`), last: localStorage.getItem("forge:last") }), f2.root);
    check("desk: the recipe kept on this device under its hash", !!kept.text && kept.last === f2.root, { last: kept.last, has: !!kept.text });
    files.set(`/recipes/${f2.root}.json`, kept.text ?? "");
    // Walking: the terrain followed, eased, while they move (the brush put away: Dig again, as the cave left it on).
    await press(/^Dig/);
    await d.until(async () => (await forge())?.mode === "off", 5000);
    const off0 = await ev(() => window.__forge.offset());
    await ev(() => window.__nswpTest.teleport(-6, -6));
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1500);
    await page.keyboard.up("KeyW");
    await frames(30);
    const walked = await ev(() => ({ off: window.__forge.offset(), where: window.__nswpTest.where() }));
    check("desk: walking elsewhere, the ground under them is followed", walked.off !== off0, { off0, walked });
    // Buried: the biggest add over their own head brings them up out of it.
    await press(/Add ground/);
    await d.until(async () => (await forge())?.mode === "add", 5000);
    await page.mouse.move(550, 380);
    for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -100);
    await ev(() => window.__nswpTest.face(0, -70));
    await frames(8);
    const before = (await forge()).respawns;
    const offBefore = await ev(() => window.__forge.offset());
    await drag(page, [550, 420], [552, 418], 2);
    const b = await settled(3);
    await d.until(async () => !(await forge())?.settling, 5000);
    await eye("the add over their head");
    check("desk: an add over their own head brings them up out of the rock", !!b && b.respawns > before && b.groundOffset > offBefore, { before, offBefore, b, now: b ? null : await forge(), under: await ev(() => { const e = document.elementFromPoint(550, 420); return e ? `${e.tagName}${e.id ? `#${e.id}` : ""}` : null; }) });
    // Undone, the mound goes from under them: standing still, they are settled onto the ground beneath, once, eased.
    await d.until(async () => !(await forge())?.settling, 5000);
    const s0 = (await forge()).settles;
    const top = await ev(() => window.__forge.offset());
    await page.keyboard.press("Control+KeyZ");
    await settled(2);
    await d.until(async () => !(await forge())?.settling, 5000);
    const s1 = await forge();
    await eye("the undo of it");
    const here = await ev(() => ({ off: window.__forge.offset(), ground: window.__forge.groundHere() }));
    check("desk: an undo under a visitor standing still settles them onto the ground beneath, once", s1.settles === s0 + 1 && here.ground !== null && Math.abs(here.off - here.ground) < 0.03 && here.off < top - 0.5, { s0, s1: s1.settles, top, here });
    // Eased over 0.3 s of the page's own frame time: more than one frame unless a frame here took longer than that.
    const ls = s1.lastSettle;
    check("desk: the settle is eased over about 0.3 s, not a jump", !!ls && ls.ms >= 290 && ls.ms < 1500 && ls.m < 0, ls);
    check("desk: after every stroke and undo, air round the eye (0.3 m each way)", eyes.length === 5 && eyes.every(([, ok]) => ok === true), eyes);
    check("desk: no page errors", errors.length === 0, errors);
    timing = (await forge()).ms;
  }

  // ---- The same page again, from its hash (this device).
  const root2 = (await d.forge()).root;
  files.set(`/recipes/${root2}.json`, (await d.ev((root) => localStorage.getItem(`forge:${root}`), root2)) ?? "");
  {
    const again = await open(deskCtx, `?root=${root2}`);
    const f = await again.forge();
    const from = await again.ev(() => window.__nswpTest.state["forge-open"]);
    check("again: ?root= opens what is kept under it: the same root", !!f && f.root === root2 && from?.from === "root", { f: f?.root, from, root2 });
    check("again: no page errors", again.errors.length === 0, again.errors);
    await again.page.close();
  }
  const digest1 = await d.ev(() => window.__forge.terrainDigest());
  await deskCtx.close();

  // ---- A clean context, given the recipe as a file: the same root, the same terrain.
  {
    const ctx = await context();
    const c = await open(ctx, `?recipe=/recipes/${root2}.json`);
    const f = await c.forge();
    const from = await c.ev(() => window.__nswpTest.state["forge-open"]);
    const digest2 = await c.ev(() => window.__forge.terrainDigest());
    const nothingKept = await c.ev(() => localStorage.length);
    check("clean: a clean context given the recipe file: the same root", !!f && f.root === root2 && from?.from === "recipe", { f: f?.root, from, root2, nothingKept });
    check("clean: the same terrain, sample for sample (every chunk's field digest)", !!digest1 && digest1 === digest2, { digest1, digest2 });
    await c.shot("clean-reopened");
    check("clean: no page errors", c.errors.length === 0, c.errors);
    await ctx.close();
  }

  // ---- A made-up headset.
  {
    const ctx = await context(true);
    const h = await open(ctx, "?seed=7");
    const { page, ev, forge, frames, settled, press } = h;
    // Add mode from the page's bar first: in a headset the bar is the console's.
    check("headset: Add ground pressed on its bar", await press(/Add ground/), null);
    await h.until(async () => (await forge())?.mode === "add", 5000);
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const box = await page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first().boundingBox({ timeout: 15000 }).catch(() => null);
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const presenting = await h.until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    check("headset: in, by a real press", !!presenting, await ev(() => window.__nswpTest.state.xr));
    await ev(() => window.__xr.position.set(0, 1.6, 0));
    await frames(10);
    const m = await forge();
    const f0h = m;
    check("headset: in add mode", m?.mode === "add", m);
    const where0 = await ev(() => window.__nswpTest.where());
    const off0 = await ev(() => window.__forge.offset());
    /** The right hand ahead and low, pointing down and ahead at the hills, swept from left to right by `s`. */
    const aim = (s) => ev((s) => {
      const c = window.__xr.controllers.right;
      c.position.set(0.1, 1.2, -0.3);
      // Down 35 degrees, turned from 20 left to 20 right.
      const yaw = (-20 + 40 * s) * (Math.PI / 180), pitch = -35 * (Math.PI / 180);
      const cy = Math.cos(-yaw / 2), sy = Math.sin(-yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
      c.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp);
    }, s);
    await aim(0);
    await frames(6);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
    for (let i = 1; i <= 10; i++) {
      await aim(i / 10);
      await frames(3);
    }
    const offHeld = await ev(() => window.__forge.offset());
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0));
    const f1 = await settled(1);
    await h.until(async () => !(await forge())?.settling, 5000);
    const where1 = await ev(() => window.__nswpTest.where());
    const after = await ev(() => ({ off: window.__forge.offset(), ground: window.__forge.groundHere() }));
    check("headset: one held trigger sweep is one stroke", !!f1 && f1.strokes === 1, f1);
    check("headset: the trigger on the hills is the Forge's: no step to where it points", Math.hypot(where1[0] - where0[0], where1[1] - where0[1]) < 0.05, { where0, where1 });
    check("headset: while the trigger is held, the ground they stand on is kept", Math.abs(offHeld - off0) < 1e-6 || (f1?.respawns ?? 0) > 0, { off0, offHeld });
    check("headset: once the stroke is done, their feet are on the ground", after.ground !== null && Math.abs(after.off - after.ground) < 0.03, { after, lastSettle: (await forge())?.lastSettle });
    const eyeH = await ev(() => window.__forge.eyeClear());
    check("headset: after the stroke, air round the eye", eyeH === true, eyeH);
    await h.shot("headset-stroke");
    // B on the right hand, with a brush chosen: the stroke undone.
    await ev(() => window.__xr.controllers.right.updateButtonValue("b-button", 1));
    await frames(4);
    await ev(() => window.__xr.controllers.right.updateButtonValue("b-button", 0));
    const u = await settled(0);
    check("headset: B undoes the stroke", !!u && u.redoable === 1 && u.root === f0h.root, { u, f0h: f0h?.root });
    check("headset: no page errors", h.errors.length === 0, h.errors);
    timing = { desk: timing, headset: (await forge())?.ms };
    await ctx.close();
  }
} catch (e) {
  fail.push(`threw: ${String(e?.stack ?? e).slice(0, 600)}`);
} finally {
  await browser.close();
}

// The kit asks for its own two (a visitor's signer in a frame, the room's ICE service): refused here like any other.
const KIT_ASKS = new Set(["https://bitlogin.network", "https://bitblocks-ice.bitunlock.workers.dev"]);
check("sealed: nothing reached anywhere; asked of nowhere but the kit's own two", [...asked].every((o) => KIT_ASKS.has(o)), [...asked]);
console.log(JSON.stringify({ results, timing, shots, asked: [...asked] }, null, 2));
if (fail.length) {
  console.error(`forge: ${fail.length} failed:\n  ${fail.join("\n  ")}`);
  process.exit(1);
}
console.log(`forge: all ${Object.keys(results).length} checks passed`);
