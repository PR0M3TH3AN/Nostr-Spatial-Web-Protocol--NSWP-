// One wall taken out of a room: with the mouse from above, and in a made-up headset by pointing a controller, once from
// above the map and once standing beside the wall. Each time: the room, one wall, what Delete would take, the bin, Undo.
// Sealed: every host but Forge is refused.
// node --import tsx trials/forge-wall.mjs      (after building Forge; DIST=<folder> for another build). About a minute.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-wall: over 4 minutes"); process.exit(2); }, 240000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("forge.bitblocks.network"), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0, sends = 0; const refused = new Set();
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
// The engine itself, for the station a visitor walks up to.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine was not found in app.js"); return out; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1200 }, serviceWorkers: "block", userAgent: process.env.AGENT });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => (window.__session = await ask(...a)); }`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (route.request().method() === "POST") sends++; return route.abort(); }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const aim = (label) => until(() => ev((label) => {
      const con = window.__nswpTest.console, spot = con.sheet.whereIs(label);
      if (!spot) return false;
      let top = con.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      const rig = c.parent; rig.updateMatrixWorld(true);
      const eyes = c.getWorldPosition(c.position.clone()), p = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1));
      const d = rig.worldToLocal(eyes.clone().set(...spot)).sub(p).normalize(), w = 1 - d.z, n = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      return true;
    }, label), 6000);
  const ray = async (label) => {
    const at = await aim(label);
    if (at) {
      await page.waitForTimeout(500);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(300);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
    }
    check("pressed in VR: " + label, !!at, at ? "" : JSON.stringify(await ev(() => window.__nswpTest.console.describe())).slice(0, 700));
  };

  const pic = (n) => page.screenshot({ path: join(SHOTS, "forge-" + n + ".png") });
  const ready = () => until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000);
  const inVr = () => until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000);
  const enter = async () => { await ev(() => window.__xr.position.set(0, 1.6, 0)); if (!await ev(() => window.__nswpTest?.state?.xr === "presenting")) await ev(() => window.__nswpTest.controls.run("vr")); return inVr(); };
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  const rest = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.15, -.3); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.15, -.3); r.quaternion.set(0, 0, 0, 1); });
  const menu = () => ev(() => window.__nswpTest.console.describe());
  const close = async () => { console.log("     refused hosts:", [...refused].join(" ") || "none"); check("no page errors", !errors.length, errors.join(" ; ")); console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0; };
  await page.goto(WORLD + "/"); check("Forge is ready", await ready()); await page.waitForTimeout(1500);
  const button = () => ev(() => { const find = (r) => { for (const e of r.querySelectorAll("*")) { if (e.tagName === "BUTTON" && e.classList.contains("delete")) return e; if (e.shadowRoot) { const g = find(e.shadowRoot); if (g) return g; } } }; const b = find(document); if (!b) return null; const r = b.getBoundingClientRect(); return { off: b.disabled, title: b.title, x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; });
  const room = () => ev(() => { const b = window.__forge.it().blockout, r = b.state.blocks.find((x) => x.type === "room"); return { gone: r?.gone ?? [], cuts: r?.openings?.map((o) => o.wall) ?? [], signs: b.state.decals?.length ?? 0, wall: b.wallTarget?.wall ?? null, picked: b.selectedBlock?.type ?? null, n: b.state.blocks.length }; });
  await ev(async () => { const f = window.__forge.it(), s = structuredClone(f.blockout.state);
    s.blocks.push({ type: "room", x: -3000, y: 5000, z: -3000, w: 6000, d: 6000, h: 3000, thickness: 200, finish: "gray", openings: [{ wall: "+Z", offset: 1800, width: 900, sill: 900, height: 1200 }] });
    s.decals = [{ kind: "Crack", x: -1800, y: 6500, z: 3010, size: 800, angle: 0, normal: [0, 0, 1000] }, { kind: "Crack", x: 3010, y: 6500, z: 0, size: 800, angle: 0, normal: [1000, 0, 0] }];
    await f.change(s); f.setMode("off", "select"); });
  await page.waitForTimeout(1200);
  const spot = (x, y, z) => ev(([x, y, z]) => { const f = window.__forge.it(), v = f.camera.position.clone().set(x, y, z); f.group.localToWorld(v); v.project(f.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, [x, y, z]);
  const click = async (...a) => { const p = await spot(...a); await page.mouse.move(p.x, p.y); await page.waitForTimeout(300); await page.mouse.click(p.x, p.y); await page.waitForTimeout(700); };
  await click(0, 7.6, 3); let r = await room(); check("the first press takes the room", r.picked === "room" && r.wall === null, JSON.stringify(r)); await pic("wall-1-room");
  await click(0, 7.6, 3); r = await room(); check("the second one the wall there", r.wall === "+Z", JSON.stringify(r)); await pic("wall-2-chosen");
  await click(0, 7.6, 3); r = await room(); check("a third one the room again", r.wall === null && r.picked === "room", JSON.stringify(r));
  await click(-1.6, 8, 2.9); r = await room(); check("beside the dot, on the wall itself, too", r.wall === "+Z", JSON.stringify(r));
  let b = await button(); check("Delete names the wall", !b?.off && /the wall/.test(b?.title ?? ""), JSON.stringify(b));
  await page.keyboard.press("Delete"); await page.waitForTimeout(1500); r = await room(); check("it goes with its window and its crack, the rest stays", r.gone.join() === "+Z" && !r.cuts.length && r.signs === 1 && r.n === 1, JSON.stringify(r)); await pic("wall-3-gone");
  await ev(() => window.__nswpTest.controls.run("forge-undo")); await page.waitForTimeout(1400); r = await room(); check("Undo brings back the wall, its window and its crack", !r.gone.length && r.cuts.length === 1 && r.signs === 2, JSON.stringify(r));
  check("in VR", await enter()); await page.waitForTimeout(2500);
  await ev(() => { const c = window.__forge.it().kit.controls, was = c.say; window.__words = []; c.say = function (w) { window.__words.push(w); return was.apply(this, arguments); }; });
  const words = () => ev(() => window.__words.splice(0));
  // A hand's own way: the controller beside the eyes, its ray on this place of the world, the trigger pulled and let go.
  const point = async (x, y, z, hold = 250) => {
    const ok = await ev(([x, y, z]) => {
      const f = window.__forge.it(), con = window.__nswpTest.console; let top = con.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      const rig = c.parent; rig.updateMatrixWorld(true); f.group.updateMatrixWorld(true);
      const spot = f.group.localToWorld(c.position.clone().set(x, y, z)), eyes = c.getWorldPosition(c.position.clone());
      const p = rig.worldToLocal(eyes.clone().set(eyes.x + .15, eyes.y - .25, eyes.z - .1)), d = rig.worldToLocal(spot).sub(p).normalize(), w = 1 - d.z, n = Math.hypot(d.y, -d.x, 0, w) || 1, r = window.__xr.controllers.right;
      r.position.set(p.x, p.y, p.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n); return true; }, [x, y, z]);
    await page.waitForTimeout(500);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(hold);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
    return ok;
  };
  const open = async () => { await wrist(); await page.waitForTimeout(1200); for (let i = 0; i < 3 && !(await menu()).open; i++) { await ev(() => window.__nswpTest.console.pressLabelled("Forge")); await page.waitForTimeout(1200); } };
  const round = async (where, wall, a, bb) => {
    await rest(); await page.waitForTimeout(800); await ev(() => { const f = window.__forge.it(); f.setMode("off", "select"); f.blockout.pick = null; f.blockout.wallTarget = undefined; f.blockout.highlight(); }); await words();
    await point(...a); let r = await room(); check(where + ": the first pull takes the room", r.picked === "room" && r.wall === null, JSON.stringify([r, await words()])); await pic("wallvr-" + where + "-1-room");
    await point(...bb); r = await room(); const w = await words(); check(where + ": the second one the wall there", r.wall === wall, JSON.stringify([r, w])); check(where + ": it says what Delete takes", w.some((t) => /only this wall/.test(t)), w.join(" | ")); await pic("wallvr-" + where + "-2-wall");
    await open(); await pic("wallvr-" + where + "-3-menu"); await ray("Delete"); await page.waitForTimeout(1200); r = await room(); check(where + ": the bin takes that wall only", r.gone.join() === wall && r.n === 1, JSON.stringify([r, await words()])); await pic("wallvr-" + where + "-4-gone");
    check(where + ": the bin is off now", !(await ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === "forge-delete"))));
    await ray("Undo"); await page.waitForTimeout(1200); r = await room(); check(where + ": Undo brings it back", !r.gone.length && r.n === 1, JSON.stringify(r));
  };
  await round("above", "+Z", [-1.6, 6.6, 3], [-1.6, 6.6, 3]);
  await rest(); await ev(() => window.__nswpTest.controls.run("forge-view")); await page.waitForTimeout(2500);
  
  await round("beside", "-Z", [-1, 6.8, -2.8], [-1, 6.8, -2.8]);
  check("nothing sent", sends === 0, String(sends)); await close();
} finally { await browser.close(); }
