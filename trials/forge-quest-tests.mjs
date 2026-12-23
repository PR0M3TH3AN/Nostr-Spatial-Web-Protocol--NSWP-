// Quest tests in a made-up headset: the panel, the list, both tests. Sealed: every host but Forge is refused.
// node --import tsx trials/forge-quest-tests.mjs      (after building Forge; DIST=<folder> for another build)
// With --order: only the drawing order test, from its button to its result. About three minutes.
// With --nature: only "Trees, land and sea", from its button to what it would send. About two and a half minutes. REPORT=<file> keeps the body.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-quest-tests: over 8 minutes"); process.exit(2); }, 480000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0; const refused = new Set(); let sends = 0, body = null;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => (window.__session = await ask(...a)); }`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (url.hostname === "collect.relay.bitblocks.network") { sends++; body = route.request().postData(); } return route.abort(); }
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
  const aim = (x, y) => ev(([x, y]) => {
      const T = window.__nswpTest, info = T.panels.info().find((p) => p.title === "Quest tests"); if (!info) return false;
      // The kit's pointOf knows keys and files, not a panel's picture: its middle is where the panel hangs.
      const [gx, gy, gz] = info.place.position, g = { x: gx, y: gy, z: gz };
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
  const board = async (x, y, what) => {
    const ok = await aim(x, y);
    await page.waitForTimeout(500);
    const on = await pointer(); check("the line and the dot show on the panel: " + what, on.shows && on.panel, JSON.stringify(on));
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(150);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(900);
    check("pressed on the panel: " + what, ok);
  };
  // Whether the kit's short line and dot (`createPressPointer`) are there, and whether the hand's ray is on a panel.
  const pointer = () => ev(() => {
    let top = window.__nswpTest.console.group; while (top.parent) top = top.parent;
    return { shows: !!top.getObjectByName("nswp-press-pointer")?.visible, panel: window.__nswpTest.state.aimLit?.panel ?? null };
  });
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  await page.goto(WORLD + "/");
  check("Forge is ready", await ready());
  await page.waitForTimeout(2500);
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  // Someone who has never used these tests isn't met by them.
  await ev(() => window.__nswpTest.controls.run("vr"));
  check("a newcomer is in VR", await inVr());
  await page.waitForTimeout(3500);
  check("and no panel comes up by itself", !(await state()).panels?.includes("Quest tests")); await pic("0-newcomer");
  await ev(() => localStorage.setItem("forge:quest-tests-used", "1"));
  await page.goto(WORLD + "/");
  check("Forge is ready again", await ready());
  await page.waitForTimeout(2500);
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  await ev(() => window.__nswpTest.controls.run("vr"));
  check("in VR", await inVr());
  await page.waitForTimeout(3500);
  let at = await state(); console.log("     as VR starts:", JSON.stringify(at.panels), "menu open:", at.con.open); await pic("1-opening");
  check("the panel stands there", at.panels?.includes("Quest tests"));
  const where = () => ev(() => {
    const T = window.__nswpTest, info = T.panels.info().find((p) => p.title === "Quest tests"); if (!info) return null;
    let top = T.console.group; while (top.parent) top = top.parent;
    let c = null; top.traverse((o) => { if (!c && o.isPerspectiveCamera && o.parent && o.parent !== top) c = o; });
    c.parent.updateMatrixWorld(true);
    const at = c.parent.worldToLocal(c.position.clone().set(...info.place.position)), head = window.__xr.position, q = window.__xr.quaternion;
    const d = [at.x - head.x, at.y - head.y, at.z - head.z], look = Math.atan2(-2 * (q.x * q.z + q.w * q.y), -(1 - 2 * (q.x * q.x + q.y * q.y)));
    const off = ((Math.atan2(d[0], d[2]) - look) * 180 / Math.PI + 540) % 360 - 180;
    return { metres: Math.hypot(d[0], d[2]), below: -d[1], degrees: off };
  });
  if (process.argv.includes("--order")) {
    await board(.5, .569, "Drawing order · 2 minutes");
    check("Bellwater's own page", await until(() => ev(() => location.search === "?example=stress640"), 30000));
    check("it is ready", await ready());
    if (!await inVr()) { await ev(() => window.__nswpTest.controls.run("vr")); await inVr(); console.log("     VR had to be pressed again"); }
    const still = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.15, -.3); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.15, -.3); r.quaternion.set(0, 0, 0, 1); });
    await still(); await page.waitForTimeout(4000); await pic("order-1-start");
    // Which orders were really drawn: the ground's, and that of the plants farther off, three times a second.
    await ev(() => {
      let top = window.__nswpTest.console.group; while (top.parent) top = top.parent;
      window.__orders = [];
      window.__ordersNow = () => {
        let ground = 0, far = 0;
        top.traverse((o) => { if (!o.isMesh || [o.material].flat().some((m) => m.transparent)) return; if (o.userData.detail === 0 || o.userData.detail === 1) far = Math.max(far, o.renderOrder); else if (o.renderOrder === 1) ground = 1; });
        return ground + "" + far;
      };
      setInterval(() => { const now = window.__ordersNow(); if (now !== window.__orders.at(-1)) window.__orders.push(now); }, 300);
    });
    await board(.27, .85, "Start");
    const says = () => ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^forge-route-(verdict|status|order-\d|share-send)$/.test(i.id) && i.label).map((i) => [i.id.slice(12), i.label])));
    const began = Date.now(); await still();
    check("it measures, with the panel out of the picture", await until(() => ev(() => !window.__nswpTest.panels.info().some((p) => p.title === "Quest tests")), 30000));
    check("the result comes up", await until(() => ev(() => window.__nswpTest.panels.info().some((p) => p.title === "Quest tests")), 240000));
    console.log("     it took " + Math.round((Date.now() - began) / 1000) + " s");
    await page.waitForTimeout(2000); await pic("order-2-result");
    const told = await says(), orders = await ev(() => window.__orders); console.log("     it says:", JSON.stringify(told, null, 1)); console.log("     orders drawn:", orders.join(" "));
    check("both places in all three orders, there and back", orders.join(" ") === "00 10 12 10 00 10 12 10 00", orders.join(" "));
    check("a verdict, a line for each place and one for the clock", !!told.verdict && /^Fires: today \d/.test(told["order-0"]) && /^Ridge: today \d/.test(told["order-1"]) && !!told["order-2"], JSON.stringify(told));
    check("nothing to send, and nothing was sent", !told["share-send"] && sends === 0, String(sends)); check("no page errors", !errors.length, errors.join(" ; "));
    console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
    await browser.close(); process.exit();
  }
  if (process.argv.includes("--nature")) {
    const { writeFileSync } = await import("node:fs");
    await board(.5, .269, "Trees, land and sea · 4 minutes");
    check("Palm Bay's own page", await until(() => ev(() => location.search === "?example=palmbay640"), 30000));
    check("it is ready", await ready());
    if (!await inVr()) { await ev(() => window.__nswpTest.controls.run("vr")); await inVr(); console.log("     VR had to be pressed again"); }
    const still = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.15, -.3); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.15, -.3); r.quaternion.set(0, 0, 0, 1); });
    await still(); await page.waitForTimeout(4000); await pic("nature-1-start");
    const refusedSpot = await ev(() => window.__nswpTest.state["forge-arrival-fallback"] ?? null); check("they arrive on the beach, not at a spare place", !refusedSpot, JSON.stringify(refusedSpot));
    await board(.27, .85, "Start"); await still();
    const up = () => ev(() => window.__nswpTest.panels.info().some((p) => p.title === "Quest tests"));
    check("it measures, with the panel out of the picture", await until(async () => !await up(), 30000));
    check("the result comes up", await until(up, 200000));
    await page.waitForTimeout(2000); await pic("nature-2-result");
    // For one release the new plants and the sea stay here (sites/forge/src/new-kinds.ts): no tool on this page keeps a copy.
    const kept = await ev(() => ({ tools: ["fg-save", "fg-as", "fg-download", "fg-explore", "fg-plant"].filter((id) => window.__nswpTest.controls.run(id)), stored: Object.keys(localStorage).filter((k) => /^forge:([0-9a-f]{64}|last|list)$/.test(k)) }));
    check("Palm Bay can't be kept as an own world", !kept.tools.length && !kept.stored.length, JSON.stringify(kept));
    const says = await ev(() => Object.fromEntries(window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^forge-route-/.test(i.id) && i.label).map((i) => [i.id.slice(12), i.label])));
    const views = Array.from({ length: 9 }, (_, i) => says["view-" + i] ?? ""); console.log("     " + [says.verdict, ...views].join("\n     "));
    check("a line for each of the nine views", ["beach", "surf", "reef", "palms", "jungle", "clearing", "ridge", "summit", "return"].every((name, i) => views[i].toLowerCase().includes(name)));
    check("nothing has gone yet", sends === 0, String(sends));
    await ev(() => window.__nswpTest.controls.run("forge-route-share-send")); await until(() => sends > 0, 8000);
    const sent = JSON.parse(body ?? "null");
    check("one press, one report: this map, nine views, marked as ours", sends === 1 && sent?.v === 4 && sent.test === "views" && sent.map === "palmbay640" && sent.synthetic === true && sent.rows.length === 9, JSON.stringify(sent)?.slice(0, 300));
    if (process.env.REPORT) writeFileSync(process.env.REPORT, body ?? "");
    check("no page errors", !errors.length, errors.join(" ; "));
    console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
    await browser.close(); process.exit();
  }
  let spot = await where(); console.log("     the panel, from the eyes:", JSON.stringify(spot));
  check("it is straight ahead, a little under the eyes, an arm and a half away", spot && Math.abs(spot.degrees) < 5 && spot.below > 0 && spot.below < .2 && spot.metres > 1 && spot.metres < 1.4, JSON.stringify(spot));
  // They turn a quarter round as VR begins: it comes too.
  await ev(() => window.__xr.quaternion.set(0, -Math.SQRT1_2, 0, Math.SQRT1_2)); await page.waitForTimeout(1600); spot = await where();
  check("it comes round to where they look", spot && Math.abs(spot.degrees) < 5, JSON.stringify(spot)); await pic("2-turned");
  await ev(() => window.__xr.quaternion.set(0, 0, 0, 1)); await page.waitForTimeout(1600);
  await board(.5, .719, "Sculpting · 4 minutes");
  check("Lantern Tarn, Raise and the table", await until(() => ev(() => window.__nswpTest.panels.info().some((p) => p.title === "Quest tests") && window.__forge.recipe().boundsMm[3] === 320000 && !!window.__forge.performance()), 60000));
  await page.waitForTimeout(2500); at = await state(); console.log("     sculpting:", JSON.stringify(at.panels), "menu open:", at.con.open); await pic("3-sculpting");
  const root = await ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length);
  // Over the map there is no line: before a stroke, during it, and when it crosses the panel with the trigger down.
  const aimed = [];
  await ev(() => { const r = window.__xr.controllers.right; r.position.set(.05, 1.35, -.35); r.quaternion.set(-.42, 0, 0, .907); });
  await page.waitForTimeout(500); aimed.push((await pointer()).shows);
  // One stroke across the table.
  await ev(() => { const r = window.__xr.controllers.right; r.position.set(.05, 1.35, -.35); r.quaternion.set(-.42, 0, 0, .907); r.updateButtonValue("trigger", 1); });
  for (let i = 0; i < 12; i++) { await ev((i) => window.__xr.controllers.right.position.set(.05 + i * .012, 1.35, -.35), i); await page.waitForTimeout(80); aimed.push((await pointer()).shows); }
  await aim(.5, .3); await page.waitForTimeout(400); const crossing = await pointer(); aimed.push(crossing.shows);
  await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 0)); await page.waitForTimeout(3000);
  await ev(() => window.__xr.controllers.right.quaternion.set(-.42, 0, 0, .907));
  check("no line over the map, nor on the panel while a stroke crosses it", aimed.every((shows) => !shows) && crossing.panel, JSON.stringify({ aimed, crossing }));
  check("the stroke changed the ground", root !== await ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length));
  // The headset's own keyboard in front, in a browser that goes on saying what the controllers do.
  const map = () => ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length), before = await map();
  const front = (on) => ev((on) => { if (on) Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" }); else delete window.__session.visibilityState; window.__session.dispatchEvent(new Event("visibilitychange")); }, on);
  const trigger = (v) => ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v);
  const sweep = async () => { for (let i = 0; i < 8; i++) { await ev((i) => window.__xr.controllers.right.position.set(.05 + i * .012, 1.35, -.35), i); await page.waitForTimeout(80); } };
  await front(true); await page.waitForTimeout(200);
  await trigger(1); await sweep(); await trigger(0); await page.waitForTimeout(200);
  await trigger(1); await page.waitForTimeout(200); await front(false); await sweep(); await trigger(0); await page.waitForTimeout(3000);
  check("typing on the headset's keyboard doesn't sculpt, nor does its last key as it closes", before === await map());
  await trigger(1); await sweep(); await trigger(0); await page.waitForTimeout(3000);
  check("the next pull of the trigger does", before !== await map());
  await board(.27, .85, "Done"); await pic("4-how");
  await board(.5, .85, "A beat behind"); await pic("5-done");
  // The speed test, from the list on the wrist: the second way in.
  await ev(() => window.__nswpTest.controls.signal?.("show:forge-quest-tests")); await wrist(); await page.waitForTimeout(1200);
  await ray("Speed test · 4 minutes");
  check("Bellwater's own page", await until(() => ev(() => location.search === "?example=stress640"), 30000));
  check("it is ready", await ready());
  let vr = await inVr(); if (!vr) { await ev(() => window.__nswpTest.controls.run("vr")); vr = await inVr(); console.log("     VR had to be pressed again"); }
  const rest = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.15, -.3); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.15, -.3); r.quaternion.set(0, 0, 0, 1); });
  await rest(); await page.waitForTimeout(4000); at = await state(); console.log("     on arrival:", JSON.stringify(at.panels), "menu open:", at.con.open); await pic("6-start");
  spot = await where(); check("Start is straight ahead", at.panels?.includes("Quest tests") && spot && Math.abs(spot.degrees) < 5, JSON.stringify(spot));
  await board(.27, .85, "Start");
  check("it measures, with the panel out of the picture", await until(() => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === "forge-route" && i.label === "Stop speed test") && !window.__nswpTest.panels.info().some((p) => p.title === "Quest tests")), 15000));
  await rest();
  check("the result comes up", await until(() => ev(() => window.__nswpTest.panels.info().some((p) => p.title === "Quest tests")), 150000));
  await page.waitForTimeout(2000); at = await state(); console.log("     at the end: menu open:", at.con.open); await pic("7-result");
  check("the wrist's result isn't across it", !at.con.open);
  await board(.5, .85, "What is sent"); await pic("8-what-is-sent");
  // The third test is a page of its own. From Forge's opening panel, one press, and VR comes along.
  await page.goto(WORLD + "/");
  await ready(); await page.waitForTimeout(2500);
  await ev(() => window.__xr.position.set(0, 1.6, 0));
  await ev(() => window.__nswpTest.controls.run("vr")); await inVr(); await page.waitForTimeout(3500);
  await board(.5, .869, "Empty room · 2 minutes");
  check("the empty room, in VR with no other press", await until(() => ev(() => location.pathname === "/empty-room/" && ["ready", "warm"].includes(window.__room?.now.phase)), 30000)); await pic("9-empty-room");
  check("nothing was sent", sends === 0, String(sends)); check("no page errors", !errors.length, errors.join(" ; "));
  console.log("     refused hosts:", [...refused].join(" ") || "none"); console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0;
} finally { await browser.close(); }
