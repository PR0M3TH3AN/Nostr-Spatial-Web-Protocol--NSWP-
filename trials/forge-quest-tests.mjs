// Quest tests in a made-up headset: the panel, the list, both tests. Sealed: every host but Forge is refused.
// node --import tsx trials/forge-quest-tests.mjs      (after building Forge; DIST=<folder> for another build)
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("walk: over 4 minutes"); process.exit(2); }, 240000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0; const refused = new Set(); let sends = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (url.hostname === "collect.relay.bitblocks.network") sends++; return route.abort(); }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(150)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const ray = async (label) => {
    const at = await until(() => ev((label) => {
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
    if (at) {
      await page.waitForTimeout(500);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(300);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
    }
    check("pressed in VR: " + label, !!at, at ? "" : JSON.stringify(await ev(() => window.__nswpTest.console.describe())).slice(0, 700));
  };

  const pic = (n) => page.screenshot({ path: join(SHOTS, "quest-tests-" + n + ".png") });
  const state = () => ev(() => ({ con: window.__nswpTest.console.describe(), panels: window.__nswpTest.panels?.info().map((p) => p.title + (p.ready ? "" : " (not ready)")), xr: window.__nswpTest.state.xr }));
  const ready = () => until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000);
  const inVr = () => until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000);
  // Point the right hand at a spot on the panel (shares of its picture) and pull the trigger.
  const board = async (x, y, what) => {
    const ok = await ev(([x, y]) => {
      const T = window.__nswpTest, info = T.panels.info().find((p) => p.title === "Quest tests"); if (!info) return false;
      const id = info.id, g = T.panels.pointOf(id + ":body"); if (!g) return false;
      const yaw = info.place.yaw * Math.PI / 180, w = info.place.width, h = w * 720 / 1024;
      const at = [g.x + Math.cos(yaw) * (x - .5) * w, g.y + (.5 - y) * h, g.z - Math.sin(yaw) * (x - .5) * w];
      // The panel's place is the world's; the hand's is the headset's own space, which stands at the visitor's feet.
      let top = T.console.group; while (top.parent) top = top.parent;
      let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
      c.parent.updateMatrixWorld(true);
      const spot = c.parent.worldToLocal(c.position.clone().set(...at)), local = [spot.x, spot.y, spot.z];
      const r = window.__xr.controllers.right, from = [.25, 1.25, -.1], d = local.map((v, i) => v - from[i]), n = Math.hypot(...d), [dx, dy, dz] = d.map((v) => v / n);
      const pitch = Math.asin(dy), turn = Math.atan2(-dx, -dz), cy = Math.cos(turn / 2), sy = Math.sin(turn / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2);
      r.position.set(...from); r.quaternion.set(cy * sp, sy * cp, -sy * sp, cy * cp); return true;
    }, [x, y]);
    await page.waitForTimeout(500);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(150);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
    check("pressed on the panel: " + what, ok);
  };
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  await page.goto(WORLD + "/");
  check("Forge is ready", await ready());
  await page.waitForTimeout(2500);
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  await ev(() => window.__nswpTest.controls.run("vr"));
  check("in VR", await inVr());
  await page.waitForTimeout(3500);
  let at = await state(); console.log("     as VR starts:", JSON.stringify(at.panels), "menu open:", at.con.open); await pic("1-opening");
  check("the panel stands there", at.panels?.includes("Quest tests"));
  await board(.5, .87, "Open");
  at = await state(); console.log("     list:", at.con.section, JSON.stringify(at.con.buttons)); await pic("2-list");
  check("the list is open", at.con.section === "forge-quest-tests" && at.con.buttons.some((b) => b.startsWith("Sculpting")));
  await wrist(); await page.waitForTimeout(1200);
  await ray("Sculpting · 4 minutes");
  check("Lantern Tarn, Raise and the table", await until(() => ev(() => window.__nswpTest.panels.info().some((p) => p.title === "Quest tests") && window.__forge.recipe().boundsMm[3] === 320000 && !!window.__forge.performance()), 60000));
  await page.waitForTimeout(2500); at = await state(); console.log("     sculpting:", JSON.stringify(at.panels), "menu open:", at.con.open); await pic("3-sculpting");
  const root = await ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length);
  // One stroke across the table.
  await ev(() => { const r = window.__xr.controllers.right; r.position.set(.05, 1.35, -.35); r.quaternion.set(-.42, 0, 0, .907); r.updateButtonValue("trigger", 1); });
  for (let i = 0; i < 12; i++) { await ev((i) => window.__xr.controllers.right.position.set(.05 + i * .012, 1.35, -.35), i); await page.waitForTimeout(80); }
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(3000);
  check("the stroke changed the ground", root !== await ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length));
  await board(.27, .87, "Done"); await pic("4-how");
  await board(.5, .87, "A beat behind"); await pic("5-done");
  // Now the speed test, from the list.
  await ev(() => window.__nswpTest.controls.signal?.("show:forge-quest-tests")); await wrist(); await page.waitForTimeout(1200);
  await ray("Speed test · 4 minutes");
  check("Bellwater's own page", await until(() => ev(() => location.search === "?example=stress640"), 30000));
  check("it is ready", await ready());
  let vr = await inVr(); if (!vr) { await ev(() => window.__nswpTest.controls.run("vr")); vr = await inVr(); console.log("     VR had to be pressed again"); }
  await page.waitForTimeout(4000); at = await state(); console.log("     on arrival:", at.con.section, JSON.stringify(at.con.buttons), JSON.stringify(at.panels)); await pic("6-speed");
  check("straight to Run & send", at.con.section === "forge-compare" && at.con.buttons.some((b) => b.endsWith("Run & send")));
  check("nothing was sent", sends === 0, String(sends)); check("no page errors", !errors.length, errors.join(" ; "));
  console.log("     refused hosts:", [...refused].join(" ") || "none"); console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
} finally { await browser.close(); }
