// On foot in the Forge at a desk: how fast one walks, sprints and crouches, how high one jumps, climbing onto things by crouching in the
// air, staying low where there is no room to stand, and the closer look by the right mouse button, Z and the left button. While building the
// left button sculpts and Ctrl Z is Undo; from above nothing of it is on. And a phone and a made-up headset move as they did. By real keys
// and presses, in a small yard (sites/forge/test/desk-course.ts). `water`: a jump from 3 m into a pond, diving, climbing out and walking out. Sealed: every host but the Forge is refused.
// node --import tsx trials/forge-desk-controls.mjs [desk] [water] [phone] [headset]     (after building the Forge; DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
import { recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { course, COURSE_GROUND, swimYard } from "../sites/forge/test/desk-course.ts";
const DIST = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), WORLD = "https://forge.bitblocks.network", yard = recipeText(course()), pond = recipeText(swimYard());
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".ogg": "audio/ogg" };
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-desk-controls: over 11 minutes"); process.exit(2); }, 660000).unref();
const asked = process.argv.slice(2), modes = asked.length ? asked : ["desk", "water", "phone", "headset"];
const swap = (js, from, to) => { const out = js.replace(from, to); if (out === js) throw Error("not found in app.js: " + from); return out; };
const opened = (js) => swap(js, /groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&");
let bad = 0;
const near = (a, b, by) => Math.abs(a - b) <= by;

async function visit(mode, browser) {
  const phone = mode === "phone", xr = mode === "headset", errors = [];
  const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", mode + ": " + n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 800 } }) });
  if (xr) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/yard.json") return route.fulfill({ status: 200, contentType: "application/json", body: mode === "water" ? pond : yard });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST + "/") || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), wait = (ms) => page.waitForTimeout(ms), { keyboard, mouse } = page;
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (f, ms = 8000) => { for (const end = Date.now() + ms; ; await wait(60)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const pic = (n) => page.screenshot({ path: join(SHOTS, "desk-controls-" + mode + "-" + n + ".png") });
  await page.goto(WORLD + "/?recipe=/yard.json");
  check("the yard is ready", await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000));
  if (phone) { const b = page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }); if (await b.isVisible().catch(() => false)) await b.tap(); }
  await wait(800);
  // What is so in every drawn frame: the time, the place, the eye over the recipe's zero, the camera's view and the kit's word on it.
  await ev(() => {
    let cam = null;
    window.__now = () => {
      const f = window.__forge.it();
      if (!cam) { let top = f.group; while (top.parent) top = top.parent; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && !o.parent.isCubeCamera) cam = o; }); }
      const p = cam.getWorldPosition(cam.position.clone()), b = window.__nswpTest.brisk?.() ?? null;
      return { t: performance.now() / 1000, x: p.x, z: p.z, eye: p.y + f.groundOffset, feet: f.groundOffset + (b?.feet ?? 0), fov: cam.fov, b, swims: f.swimsNow };
    };
    window.__film = [];
    const turn = () => { window.__film.push(window.__now()); if (window.__film.length > 4000) window.__film.shift(); requestAnimationFrame(turn); };
    turn();
  });
  const now = () => ev(() => window.__now()), film = () => ev(() => { window.__film.length = 0; }), filmed = () => ev(() => window.__film.slice());
  const go = async (x, z, yaw = 0, pitch = 0) => {
    await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch]);
    await until(async () => { const a = await now(); await wait(150); const b = await now(); return near(a.eye, b.eye, .001) && !b.b?.airborne; }); };
  // Kept for the report: how long the slowest picture took. The page counts no picture as longer than a tenth of a second.
  let slowest = 0;
  const steady = (l, from = .4) => {
    const at = l.findIndex((p) => p.t > l[0].t + from), a = l[at], b = l.at(-1); let time = 0;
    for (let i = at + 1; i < l.length; i++) { const dt = l[i].t - l[i - 1].t; slowest = Math.max(slowest, dt); time += Math.min(dt, .1); }
    return Math.hypot(b.x - a.x, b.z - a.z) / time; };
  // The film may begin a picture or two into the jump: the height is told from the ground they stood on.
  // And its time lies between the pictures that show them in the air and the ones on the ground before and after.
  const jumpOf = (l, base = COURSE_GROUND + 1.6) => {
    const up = (p) => p.eye > base + .004, a = l.findIndex(up), b = l.findLastIndex(up), s = (i, k) => l[i] && l[k] ? +(l[k].t - l[i].t).toFixed(3) : null;
    return { high: +(Math.max(...l.map((p) => p.eye)) - base).toFixed(3), inTheAir: s(a, b), groundToGround: s(a - 1, b + 1) }; };
  const settledWorld = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 15000);
  const exploring = () => ev(() => window.__forge.it().exploring && !window.__forge.it().view.active);
  const bar = page.getByLabel("Forge workspace");
  const explore = async () => { if (!await exploring()) { const b = bar.getByRole("button", { name: "Explore", exact: true }); await (phone ? b.tap() : b.click()); } return until(exploring, 10000); };

  if (!xr) check("Explore stands one in the yard", await explore());
  await settledWorld(); await wait(700);

  if (phone || xr) {
    if (xr) {
      await ev(() => { window.__xr.position.set(0, 1.6, 0); window.__nswpTest.controls.run("vr"); });
      check("in VR", await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await wait(1200);
      await ev(() => { const f = window.__forge.it(); if (f.view.active) f.toggleView(false); }); await until(() => ev(() => !window.__forge.it().view.active)); await wait(900);
      await ev(() => { window.__forge.it().exploring = true; }); await wait(300);
    }
    await go(0, 6);
    const stood = await now();
    check("the livelier way isn't on", stood.b === null);
    await film();
    if (xr) { await ev(() => window.__xr.controllers.right.updateButtonValue("a-button", 1)); await wait(120); await ev(() => window.__xr.controllers.right.updateButtonValue("a-button", 0)); }
    else await ev(() => window.__nswpTest.controls.run("jump"));
    await wait(1600);
    const j = jumpOf(await filmed(), stood.eye);
    check("a jump is as high as it was, 0.45 m", near(j.high, .45, .03), j);
    if (phone) { await go(0, 6); await film(); await page.touchscreen.tap(195, 560); await wait(700); const l = await filmed(); check("a tap walks at the old pace at most", steady(l, .1) <= 4.3, +steady(l, .1).toFixed(2)); }
    check("the view is as wide as before", near((await now()).fov, (await filmed())[0].fov, .001));
    await pic("standing");
    check("no page errors", !errors.length, errors);
    return ctx.close();
  }

  // Moving the casual way first: keys walk, a click walks, a drag looks round.
  await ev(() => { if (window.__nswpTest.fps.enabled) window.__nswpTest.controls.run("fps"); if (window.__nswpTest.hud.open) window.__nswpTest.hud.setOpen(false); }); await wait(600);
  check("moving the casual way", await ev(() => !window.__nswpTest.fps.enabled && !document.pointerLockElement && window.__nswpTest.moving() === "casual"));
  const hold = async (keys, ms) => { for (const k of keys) await keyboard.down(k); await film(); await wait(ms); const l = await filmed(); for (const k of [...keys].reverse()) await keyboard.up(k); await wait(350); return l; };
  await mouse.move(640, 400);
  const lookOf = async (way) => { const l = []; await film(); await way(true); await wait(700); l.push(await now()); await way(false); await wait(500); l.push(await now()); return l; };
  if (mode === "water") {
    const low = (p) => +(p.feet - COURSE_GROUND).toFixed(2), eye = (p) => +(p.eye - COURSE_GROUND).toFixed(2);
    // Up on the deck 3 m over the ground, and off its end into the pond.
    const plunge = async (sprint) => {
      // From down on the bed no shore is in reach: up first, as Explore may set them down in the pond.
      await until(async () => { const p = await now(); return !p.swims || eye(p) > .35; }, 12000);
      await go(1.2, -7, 180, -10); await until(async () => !(await now()).swims); await wait(600); await ev((y) => { window.__forge.it().groundOffset = y; }, COURSE_GROUND + 3); await wait(500);
      const from = low(await now()), keys = [...(sprint ? ["ShiftLeft"] : []), "KeyW"];
      for (const k of keys) await keyboard.down(k); await film(); await until(async () => (await now()).z > -5.1, 4000); await keyboard.press("Space");
      // At a sprint the pond is soon crossed: the keys are let go in the air.
      if (sprint) { await wait(450); for (const k of keys) await keyboard.up(k); }
      await until(async () => (await now()).swims, 4000); await wait(120); if (sprint) await pic("diving-in"); else for (const k of keys) await keyboard.up(k); await wait(4500);
      const l = await filmed(), end = l.at(-1), into = l.findIndex((p) => p.swims), fastest = Math.max(...l.slice(1).map((q, i) => Math.abs(q.eye - l[i].eye) / Math.max(.012, q.t - l[i].t)));
      return { from, began: low(l[into] ?? l[0]), deepest: Math.min(...l.map(low)), swamOn: into > 0 && l.slice(into).every((p) => p.swims && !p.b.airborne), rests: eye(end), at: +end.z.toFixed(1), fastest: +fastest.toFixed(1) };
    };
    for (const sprint of [false, true]) { const j = await plunge(sprint); check((sprint ? "at a sprint" : "at a walk") + " a jump from 3 m goes into the water, under, and up again", near(j.from, 3, .02) && j.began <= -1.3 && j.began > -2 && j.deepest < -1.8 && j.swamOn && near(j.rests, .4, .1) && j.fastest < 20, j); }
    const told = page.getByText("C also crouches. Ctrl+W would close this tab.");
    for (const key of ["KeyC", "KeyQ", "ControlLeft"]) { await go(0, 4, 180); await wait(2500); await keyboard.down(key); await wait(1600); const p = await now(), said = await told.count(); await keyboard.up(key); await wait(300); check(key + " swims down, standing tall", low(p) < -2.5 && near(p.eye - p.feet, 1.6, .02) && (key !== "ControlLeft" || said === 1), [low(p), +(p.eye - p.feet).toFixed(2), said]); if (key === "KeyC") await pic("down-there"); }
    await keyboard.down("Space"); await wait(1800); const up = await now(); await keyboard.up("Space"); check("Space swims up", eye(up) > .4, eye(up));
    for (const keys of [["KeyW"], ["ShiftLeft", "KeyW"], ["AltLeft", "KeyW"]]) { await go(1.7, -3, 180); await wait(700); const v = steady(await hold(keys, 1500), .5); check(keys.join(" and ") + " swims at 2.4", near(v, 2.4, .12), +v.toFixed(2)); }
    // A block 1 m over the water: not without Space, and out with it.
    await go(-4, 3.4, 0, -5); await wait(1500); await hold(["KeyW"], 1500); let p = await now(); check("a block 1 m over the water stops a swimmer", p.swims && p.z > 1.4, [low(p), +p.z.toFixed(2)]);
    await keyboard.down("KeyW"); await keyboard.down("Space"); await until(async () => (await now()).feet > COURSE_GROUND, 4000); await pic("climbing-out"); await wait(500); await keyboard.up("Space"); await keyboard.up("KeyW"); await wait(700); p = await now();
    check("with Space they climb out onto it", !p.swims && near(low(p), 1, .02) && near(p.eye - p.feet, 1.6, .02), [low(p), +p.z.toFixed(2)]);
    await go(4, 3.4, 0); await wait(1500); await keyboard.down("Space"); await hold(["KeyW"], 2500); await keyboard.up("Space"); p = await now(); check("nobody climbs 1.6 m", p.swims && p.z > 1.4, [low(p), +p.z.toFixed(2)]);
    // Out over the shore, and by a jump with a crouch onto the crate there.
    await go(0, 3.4, 180, -5); await wait(1500); await hold(["KeyW"], 2300); await wait(300); p = await now(); check("they walk out over the shore", !p.swims && near(low(p), 0, .02) && p.z > 7, [low(p), +p.z.toFixed(2)]);
    await go(0, 8.1, 180, -5); await keyboard.down("KeyW"); await wait(60); await keyboard.press("Space"); await wait(60); await keyboard.down("KeyC"); await wait(650); await keyboard.up("KeyW"); await wait(300); await keyboard.up("KeyC"); await wait(700); p = await now();
    check("and jump with a crouch onto the bank 1.3 m high", near(low(p), 1.3, .02), [low(p), +p.z.toFixed(2)]);
    await ev(() => { window.__forge.it().exploring = false; }); await go(0, 4, 180); await wait(2500); p = await now(); check("while building they walk on the bed", !p.swims && near(low(p), -3, .05), low(p));
    check("no page errors", !errors.length, errors); console.log("     the slowest picture took", Math.round(slowest * 1000), "ms");
    return ctx.close();
  }
  const wide = (await now()).fov, closer = (p) => Math.tan(wide * Math.PI / 360) / Math.tan(p.fov * Math.PI / 360);
  const speeds = async (say) => {
    await go(0, 30); check(say + "walks 3.6 m a second", near(steady(await hold(["KeyW"], 1300)), 3.6, .15), +steady(await hold(["KeyW"], 1300)).toFixed(2));
    await go(0, 30); let v = steady(await hold(["ShiftLeft", "KeyW"], 1500)); check(say + "sprints 6.5", near(v, 6.5, .25), +v.toFixed(2));
    await go(0, 30); v = steady(await hold(["AltLeft", "KeyW"], 1300)); check(say + "walks slowly at 2.4 with Alt", near(v, 2.4, .12), +v.toFixed(2));
    await go(0, 30); await keyboard.down("KeyC"); await wait(600); v = steady(await hold(["KeyW"], 1300)); await keyboard.up("KeyC"); await wait(400); check(say + "goes 1.2 crouched", near(v, 1.2, .08), +v.toFixed(2));
  };
  const leaps = async (say) => {
    await go(0, 30); await film(); await wait(150); await keyboard.press("Space"); await wait(1100);
    const j = jumpOf(await filmed()); check(say + "jumps 0.75 m, for 0.63 s", near(j.high, .75, .03) && j.inTheAir <= .628 && j.groundToGround >= .626 && j.groundToGround - j.inTheAir < .13, j);
    for (const key of ["KeyC", "ControlLeft"]) {
      await film(); await keyboard.down(key); await wait(key === "KeyC" ? 700 : 1200); const p = await now(); if (key === "KeyC" && !say) await pic("crouched"); await keyboard.up(key); await wait(500); const q = await now();
      check(say + key + " crouches to 0.75 m, and stands up again", near(p.eye - p.feet, .75, .02) && near(q.eye - q.feet, 1.6, .02), [p.eye - p.feet, q.eye - q.feet].map((v) => +v.toFixed(3)));
    }
  };
  const climb = async (x, crouch) => {
    await go(x, 2.35); await keyboard.down("KeyW"); await wait(60); await film(); await keyboard.press("Space");
    if (crouch) { await wait(60); await keyboard.down("KeyC"); } await wait(650); await keyboard.up("KeyW"); await wait(300); if (crouch) await keyboard.up("KeyC"); await wait(700);
    const l = await filmed(), p = await now(), steps = l.slice(1).map((q, i) => Math.abs(q.eye - l[i].eye) / Math.max(.012, q.t - l[i].t));
    return { up: +(p.feet - COURSE_GROUND).toFixed(2), eye: +(p.eye - p.feet).toFixed(2), fastest: +Math.max(...steps).toFixed(1) };
  };
  const looks = async (say, left) => {
    await go(0, 30);
    for (const [name, way] of [["the right button", (on) => on ? mouse.down({ button: "right" }) : mouse.up({ button: "right" })], ["Z", (on) => on ? keyboard.down("KeyZ") : keyboard.up("KeyZ")], ...(left ? [["the left button, on nothing", (on) => on ? mouse.down() : mouse.up()]] : [])]) {
      const [p, q] = await lookOf(way);
      check(say + "looks 3.5 times closer with " + name + ", and back", near(closer(p), 3.5, .05) && near(q.fov, wide, .01), [+closer(p).toFixed(2), +closer(q).toFixed(2)]);
    }
  };
  const told = page.getByText("C also crouches. Ctrl+W would close this tab."), ctrlFor = async (ms) => { await keyboard.down("ControlLeft"); await wait(ms); const n = await told.count(); await keyboard.up("ControlLeft"); await wait(300); return n; };
  await go(0, 30); { const first = await ctrlFor(700), gone = await until(async () => await told.count() === 0, 30000), again = await ctrlFor(700); check("crouching on Ctrl tells what Ctrl+W does, once", first === 1 && gone && again === 0, [first, gone, again]); }
  await speeds(""); await leaps(""); await looks("", false);
  await go(0, 30); await keyboard.down("AltLeft");
  for (const key of ["KeyC", "ControlLeft"]) { await keyboard.down(key); await wait(700); const q = await now(); await keyboard.up(key); await wait(500); check("with Alt held " + key + " crouches as well", near(q.eye - q.feet, .75, .02), +(q.eye - q.feet).toFixed(2)); }
  await keyboard.up("AltLeft");
  await go(0, 30); await keyboard.down("KeyZ"); await wait(600); await pic("zoomed");
  await ev(() => window.dispatchEvent(new Event("blur"))); await wait(500); check("a window left behind ends the closer look", near((await now()).fov, wide, .01)); await keyboard.up("KeyZ");
  await pic("standing");
  const menuOf = await lookOf((on) => on ? mouse.down({ button: "right" }) : mouse.up({ button: "right" })); check("and it can be held again", near(closer(menuOf[0]), 3.5, .05));
  await ev(() => { window.__menus = 0; window.addEventListener("contextmenu", (e) => { if (!e.defaultPrevented) window.__menus++; }); });
  await mouse.click(640, 420, { button: "right" }); await wait(300); check("the right button brings no browser menu", await ev(() => window.__menus) === 0);
  { await go(0, 30); const a = await now(); await mouse.click(640, 640); await wait(1500); const b = await now(); check("a click on the ground still walks there", Math.hypot(a.x - b.x, a.z - b.z) > .5, +Math.hypot(a.x - b.x, a.z - b.z).toFixed(2)); }

  // Onto things, under things.
  let c = await climb(-6, false); check("a jump gets onto the crate 0.7 m high", near(c.up, .7, .02) && near(c.eye, 1.6, .02), c);
  c = await climb(-10, false); check("a jump alone doesn't get onto the ledge 1.3 m high", c.up < .1, c);
  c = await climb(-10, true); check("jump and crouch does, and the view never jumps", near(c.up, 1.3, .02) && near(c.eye, 1.6, .02) && c.fastest < 9, c); await ev(() => window.__nswpTest.face(-60, -15)); await wait(300); await pic("on-the-ledge");
  c = await climb(-14, true); check("nothing gets onto 1.6 m", c.up < .1, c);
  await go(24, 3); await hold(["KeyW"], 1200); check("an unseen solid volume stops them", (await now()).z > 1.1, +(await now()).z.toFixed(2));
  c = await climb(24, true); check("jump and crouch gets onto its top, not into it", near(c.up, 1, .02), c); await hold(["KeyW"], 1500); await wait(500); { const q = await now(); check("and they walk off it again", q.z < -1.2 && near(q.feet, COURSE_GROUND, .02), [+q.z.toFixed(2), +q.feet.toFixed(2)]); }
  await climb(-10, true); await film(); await hold(["KeyW"], 1400); const off = await filmed(); await wait(500);
  check("off its edge one falls to the ground", near((await now()).feet, COURSE_GROUND, .02) && Math.max(...off.map((p) => p.b.airborne ? 1 : 0)) === 1, +(await now()).feet.toFixed(2));
  await go(6, 3.2); await hold(["KeyW"], 1200); check("standing one doesn't fit under 1 m", (await now()).z > 1.9, +(await now()).z.toFixed(2));
  await go(6, 3.2); await keyboard.down("KeyC"); await wait(600); await hold(["KeyW"], 2300); let p = await now(); check("crouched one does", p.z < 1.2 && p.z > -1.6, +p.z.toFixed(2)); await pic("under-the-passage");
  await keyboard.up("KeyC"); await wait(700); p = await now(); check("and stays low there with the key let go", near(p.eye - p.feet, .75, .03), +(p.eye - p.feet).toFixed(2));
  await film(); await keyboard.press("Space"); await wait(600); check("a jump doesn't lift them into it", Math.max(...(await filmed()).map((q) => q.eye)) < COURSE_GROUND + 1, 1);
  await hold(["KeyW"], 3200); await wait(500); p = await now(); check("past it they stand up by themselves", p.z < -2 && near(p.eye - p.feet, 1.6, .02), [+p.z.toFixed(2), +(p.eye - p.feet).toFixed(2)]);
  await go(18, 5); await hold(["ShiftLeft", "KeyW"], 1800); check("a sprint doesn't go through a thin wall", (await now()).z > .05, +(await now()).z.toFixed(2));

  // The intense way: the mouse looks, and the left button looks closer where there is nothing to use.
  await go(0, 30); await ev(() => { if (!window.__nswpTest.fps.enabled) window.__nswpTest.controls.run("fps"); }); await wait(500);
  if (!await ev(() => !!document.pointerLockElement)) { await mouse.click(640, 300); }
  check("moving the intense way", await until(() => ev(() => !!document.pointerLockElement && window.__nswpTest.fps.enabled)));
  await speeds("intense, "); await leaps("intense, "); await looks("intense, ", true);
  await go(0, 30);
  const yaw = () => ev(() => window.__nswpTest.headLook().yaw), turn = async () => { const a = await yaw(); await mouse.move(400, 300); await mouse.move(500, 300, { steps: 5 }); await wait(150); const b = await yaw(); await mouse.move(400, 300, { steps: 5 }); await wait(100); return Math.abs(((b - a + 540) % 360) - 180); };
  await mouse.move(400, 300); await wait(200); const wideTurn = await turn(); await keyboard.down("KeyZ"); await wait(600); const closeTurn = await turn(); await keyboard.up("KeyZ"); await wait(300);
  check("the mouse slows with the closer look", wideTurn > 3 && near(wideTurn / closeTurn, 3.5, .8), [+wideTurn.toFixed(2), +closeTurn.toFixed(2)]);
  await keyboard.down("KeyZ"); await wait(600); await ev(() => document.exitPointerLock()); await wait(700); check("the pointer let go ends the closer look", near((await now()).fov, wide, .01)); await keyboard.up("KeyZ");
  await ev(() => { if (window.__nswpTest.hud.open) window.__nswpTest.hud.setOpen(false); if (window.__nswpTest.fps.enabled) window.__nswpTest.controls.run("fps"); }); await wait(500);

  // Building, on foot.
  const back = async () => { await ev(() => { const f = window.__forge.it(); f.exploring = false; if (f.view.active) f.toggleView(false); }); await until(() => ev(() => !window.__forge.it().view.active && !window.__forge.it().transitioning)); await settledWorld(); await wait(600); };
  await back(); await go(0, 30, 0, -25);
  const strokes = () => ev(() => window.__forge.it().strokes);
  check("building on foot is lively too", (await now()).b !== null);
  await film(); await keyboard.press("Space"); await wait(1000); const j = jumpOf(await filmed()); check("one can jump while building", near(j.high, .75, .03), j);
  { await go(0, 30, 0, -25); const a = await now(); await film(); await keyboard.down("ControlLeft"); await wait(60); await keyboard.down("KeyA"); await wait(150); await keyboard.up("KeyA"); await keyboard.up("ControlLeft"); await wait(300); const l = await filmed(), b = await now();
    check("a quick Ctrl shortcut on a walking key neither dips the view nor moves them", l.every((q) => q.eye - q.feet > 1.58) && Math.hypot(a.x - b.x, a.z - b.z) < .02, +Math.min(...l.map((q) => q.eye - q.feet)).toFixed(2)); }
  // A walking key brings a tilted view level: tilted again for the stroke.
  await go(0, 30, 0, -25);
  await ev(() => { const f = window.__forge.it(); f.lowering = false; f.useShape(); f.radiusM = 2; f.profile.height = 600; }); await wait(400);
  const had = await strokes(); await film(); await mouse.move(640, 520); await wait(200); await mouse.down(); await wait(700); const pressed = await now(); await mouse.up(); await until(async () => (await strokes()) > had); await settledWorld();
  check("the left button with a tool sculpts, and doesn't look closer", (await strokes()) === had + 1 && near(pressed.fov, wide, .01), [had, await strokes(), pressed.fov]); await pic("sculpted");
  await go(0, 30, 0, -25); await film(); await keyboard.press("Control+KeyZ"); await wait(700); const undone = await filmed(); await settledWorld();
  check("Ctrl Z is Undo: no closer look, no bob", (await strokes()) === had && undone.every((q) => near(q.fov, wide, .01) && q.eye - q.feet > 1.58), [await strokes(), Math.min(...undone.map((q) => q.eye - q.feet))]);

  // From above nothing of it is on, whatever they were doing.
  await go(0, 30); await keyboard.down("KeyZ"); await wait(500); await keyboard.press("Space"); await wait(200);
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active && !window.__forge.it().transitioning)); await wait(600);
  const above = await now(); check("going above in the middle of a jump and a closer look ends both", above.b === null, above); await keyboard.up("KeyZ"); await wait(300);
  const mapFov = (await now()).fov; await mouse.move(640, 400); await mouse.down({ button: "right" }); await mouse.move(760, 400, { steps: 5 }); await wait(500); const orbit = await now(); await mouse.up({ button: "right" });
  await keyboard.down("KeyZ"); await wait(500); const zAbove = await now(); await keyboard.up("KeyZ");
  check("from above the right button and Z don't look closer", near(orbit.fov, mapFov, .01) && near(zAbove.fov, mapFov, .01), [mapFov, orbit.fov, zAbove.fov]); await pic("above");
  await back(); p = await now(); check("and down again they stand on the ground", near(p.eye - p.feet, 1.6, .03) && !p.b?.airborne && near(p.fov, wide, .01), p);
  // Into the passage while building, up to the map, and back.
  await go(6, 3.2); await keyboard.down("KeyC"); await wait(700); await hold(["KeyW"], 2300); await keyboard.up("KeyC"); await wait(400);
  const within = await now(); check("while building they go under the passage crouched, too", within.z < 1.6 && within.z > -1.6 && near(within.eye - within.feet, .75, .03), [+within.x.toFixed(2), +within.z.toFixed(2), +(within.eye - within.feet).toFixed(2)]);
  await ev(() => window.__forge.it().toggleView(true)); await until(() => ev(() => window.__forge.it().view.active && !window.__forge.it().transitioning)); await wait(600); await back(); await wait(500); p = await now();
  check("from the map they are back in it, low", near(p.x, within.x, .1) && near(p.z, within.z, .1) && near(p.feet, COURSE_GROUND, .02) && near(p.eye - p.feet, .75, .03), [+p.x.toFixed(2), +p.z.toFixed(2), +p.feet.toFixed(2), +(p.eye - p.feet).toFixed(2)]);
  await ev(() => window.__nswpTest.face(0, 0)); await hold(["KeyW"], 4000); await wait(500); p = await now(); check("and walk out behind it, and stand up", p.z < -2 && near(p.eye - p.feet, 1.6, .03), [+p.z.toFixed(2), +(p.eye - p.feet).toFixed(2)]);
  check("no page errors", !errors.length, errors); console.log("     the slowest picture took", Math.round(slowest * 1000), "ms");
  await ctx.close();
}

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try { for (const mode of modes) await visit(mode, browser); }
catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
