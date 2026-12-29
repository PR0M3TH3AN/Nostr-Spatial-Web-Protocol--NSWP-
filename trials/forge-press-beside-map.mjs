// In a made-up headset: a press just beside the map becomes a line where the ray first lands on it, if the trigger is still
// held and the press is fresh. Never through a menu, never for what one press puts down. No outside network.
// After building Forge: node --import tsx trials/forge-press-beside-map.mjs     (DIST=<folder>, SHOTS=<folder>)
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.test", shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
setTimeout(() => { console.error("forge-press-beside-map: over 4 minutes"); process.exit(2); }, 240000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".ogg": "audio/ogg", ".svg": "image/svg+xml" };
let bad = 0;
const check = (name, ok, got = "") => { console.log(ok ? "ok  " : "FAIL", name, ok ? "" : JSON.stringify(got)); if (!ok) bad++; };
const until = async (what, ok = Boolean, ms = 12000) => { const end = performance.now() + ms; for (;;) { const got = await Promise.resolve().then(what).catch(() => undefined); if (ok(got) || performance.now() > end) return got; await new Promise((r) => setTimeout(r, 100)); } };

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 900 } }), errors = [];
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true }); const ask = navigator.xr.requestSession.bind(navigator.xr); navigator.xr.requestSession = async (...a) => (window.__session = await ask(...a));`);
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage(), ev = (f, a) => page.evaluate(f, a), wait = (ms) => page.waitForTimeout(ms);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  const forge = () => ev(() => window.__nswpTest.state.forge), run = (id, v) => ev(([id, v]) => window.__nswpTest.controls.run(id, v), [id, v]);
  const count = () => ev(() => { const r = window.__forge.recipe(), f = window.__nswpTest.state.forge; return { strokes: r.edits.length, signs: r.studio?.signs?.length ?? 0, said: f.refused.n, why: f.refused.why }; });
  const trigger = (v) => ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v);
  // How far down the hand points: 0 is level, over the far edge of the map; -.42 is on it.
  const point = (tip, side = .05) => ev(([tip, side]) => { const r = window.__xr.controllers.right; r.position.set(side, 1.35, -.35); r.quaternion.set(tip, 0, 0, Math.sqrt(1 - tip * tip)); }, [tip, side]);
  const down = async () => { for (let i = 1; i <= 5; i++) { await point(-.42 * i / 5); await wait(50); } };
  const along = async () => { for (let i = 0; i < 12; i++) { await point(-.42, .05 + i * .012); await wait(60); } };
  const rest = async () => { await trigger(0); await wait(200); await point(0); await until(forge, (f) => f.ready); await wait(500); };

  await ev(() => window.__xr.position.set(0, 1.6, 0)); await run("vr");
  await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 }); await wait(2000);
  if (!(await forge()).overview) { await run("forge-view"); await until(forge, (f) => f.overview); }
  await ev(() => { const l = window.__xr.controllers.left; l.position.set(-.4, .8, 0); });
  await run("arm-raise"); await wait(500);
  check("Raise is in the hand", (await forge()).mode === "add", (await forge()).mode);
  await ev(() => window.__nswpTest.console.setOpen?.(false)); await wait(700);
  check("and still is once the menu is closed", (await forge()).mode === "add", (await forge()).mode);
  await point(0); await wait(300);
  let was = await count();
  const now = async () => { const n = await count(), d = { strokes: n.strokes - was.strokes, signs: n.signs - was.signs, said: n.said - was.said, why: n.why }; was = n; return d; };

  await trigger(1); await wait(100);
  check("beside the map it says nothing yet", (await count()).said === was.said, await count());
  await down(); await along();
  if (shots) await page.screenshot({ path: join(shots, "beside-drawing.png") });
  await rest();
  let got = await now();
  check("pressed beside the map and drawn onto it: one line, and no refusal", got.strokes === 1 && got.said === 0, got);

  await trigger(1); await wait(1500);
  check("held in the air for longer than a second: the hint comes, once", (await count()).said === was.said + 1, await count());
  await down(); await along(); await rest(); got = await now();
  check("and no line begins after it", got.strokes === 0 && got.said === 1 && /that is sky/.test(got.why), got);

  await trigger(1); await wait(200); await rest(); got = await now();
  check("let go beside the map: no line, and the hint once", got.strokes === 0 && got.said === 1, got);

  // A page of the menu that isn't the tools comes up while the trigger is held, and goes again. (The tools go straight to the
  // other arm, and somebody may draw beside them.)
  await trigger(1); await wait(100);
  const lifted = await ev(async () => {
    const { console: c, controls } = window.__nswpTest, was = !!c.open, other = controls.view().sections.find((s) => !s.world)?.id;
    c.setOpen(true, "here"); controls.signal("show:" + other); await new Promise((r) => setTimeout(r, 200));
    const up = !!c.open && !!other && c.section === other; c.setOpen(false); return [was, up, other];
  });
  check("the menu did come up in between", lifted[1] && !lifted[0], lifted);
  await down(); await along(); await rest(); got = await now();
  check("a press with a menu in between is no line", got.strokes === 0, got);

  // The hand sweeps over the open tools on its way to the map, with the trigger held: neither a line nor a press on them.
  await ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); window.__nswpTest.controls.signal("show:forge"); });
  const spot = () => ev(() => { const s = window.__nswpTest.console.sheet?.whereIs("Raise"); return s ? [...s] : null; });
  let at = null; for (let i = 0, still = 0; i < 40 && still < 3; i++) { await wait(150); const now = await spot(); still = now && at && Math.hypot(...now.map((v, k) => v - at[k])) < .002 ? still + 1 : 0; at = now; }
  check("the tools are open beside the map", !!at, at);
  if (at) {
    await point(0, .6); await wait(200); await trigger(1); await wait(100);
    const aimed = await ev((target) => {
      const c = window.__nswpTest.console; let top = c.group; while (top.parent) top = top.parent;
      let cam = null; top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top) cam = o; });
      const rig = cam.parent; rig.updateMatrixWorld(true);
      const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z);
      const a = rig.worldToLocal(from), d = rig.worldToLocal(eyes.clone().set(...target)).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
      r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      return true;
    }, at);
    await wait(150); if (shots) await page.screenshot({ path: join(shots, "beside-over-menu.png") });
    await ev(() => { window.__nswpTest.console.setOpen(false); const l = window.__xr.controllers.left; l.position.set(-.4, .8, 0); });
    await wait(150); await down(); await along(); await rest(); got = await now();
    check("swept over the tools with the trigger held: no line, and Raise stays", aimed && got.strokes === 0 && (await forge()).mode === "add", got);
  }
  // The headset's own keyboard in front, in a browser that goes on saying what the controllers do.
  const front = (on) => ev((on) => { const s = window.__session; if (on) Object.defineProperty(s, "visibilityState", { configurable: true, get: () => "visible-blurred" }); else delete s.visibilityState; s.dispatchEvent(new Event("visibilitychange")); }, on);
  await now(); await front(true); await wait(200); await trigger(1); await wait(150); await front(false); await down(); await along(); await rest(); got = await now();
  check("a press while the headset's keyboard was in front is no line", got.strokes === 0, got);

  // On the map from the start, as always.
  await point(-.42); await wait(200); await trigger(1); await along(); await rest(); got = await now();
  check("a press on the map draws as before", got.strokes === 1 && got.said === 0, got);

  // What one press puts down never lands at the edge by itself.
  await run("arm-signs"); await wait(500); check("a sign is in the hand", (await forge()).tool === "sign", await forge()); await ev(() => window.__nswpTest.console.setOpen(false)); await wait(600); await point(0); await wait(200); await now();
  await trigger(1); await wait(100); await down(); await along(); await rest(); got = await now();
  check("a sign isn't put down by a press beside the map, and it says so", got.signs === 0 && got.said === 1, got);
  check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); }
finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
