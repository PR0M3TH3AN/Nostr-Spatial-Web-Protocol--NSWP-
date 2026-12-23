// The tests under My Worlds → Performance tests, in a made-up headset: one press each, no panel in the world, and the
// result sent by itself. Sealed: every host but Forge is refused, and what would have gone is read here instead.
// node --import tsx trials/forge-quest-tests.mjs      (after building Forge; DIST=<folder> for another build)
// With --order: only the drawing order test, from its row to its result. About three minutes.
// With --nature: only "Trees, land and sea", from its row to what it would send. About two and a half minutes. REPORT=<file> keeps the body.
// With neither: sculpting, the speed test and its switch, and the empty room.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
setTimeout(() => { console.error("forge-quest-tests: over 8 minutes"); process.exit(2); }, 480000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist", "--mute-audio"] });
let bad = 0; const refused = new Set(); let sends = 0, body = null, to = "";
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => (window.__session = await ask(...a)); }`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (url.hostname === "collect.relay.bitblocks.network") { sends++; to = url.pathname; body = route.request().postData(); if (process.env.TAKES) return route.fulfill({ status: 204, headers: { "access-control-allow-origin": WORLD } }); } return route.abort(); }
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
  const ready = () => until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000);
  const inVr = () => until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000);
  const enter = async () => { await ev(() => window.__xr.position.set(0, 1.6, 0)); if (!await ev(() => window.__nswpTest?.state?.xr === "presenting")) await ev(() => window.__nswpTest.controls.run("vr")); return inVr(); };
  const wrist = () => ev(() => { const l = window.__xr.controllers.left; l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); });
  const rest = () => ev(() => { const { left: l, right: r } = window.__xr.controllers; l.position.set(-.25, 1.15, -.3); l.quaternion.set(0, 0, 0, 1); r.position.set(.25, 1.15, -.3); r.quaternion.set(0, 0, 0, 1); });
  const items = () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).map((i) => [i.id, i.label]));
  const row = async (id) => (await items()).find(([i]) => i === id)?.[1];
  const panels = () => ev(() => window.__nswpTest.panels?.info().map((p) => p.title) ?? []);
  const menu = () => ev(() => window.__nswpTest.console.describe());
  const forge = async () => { await page.goto(WORLD + "/"); check("Forge is ready", await ready()); await page.waitForTimeout(2000); check("in VR", await enter()); await page.waitForTimeout(2500); };
  const shown = async (section) => { await ev((s) => window.__nswpTest.controls.signal("show:" + s), section); await wrist(); await page.waitForTimeout(1200); };
  // A row in My Worlds, by its words, as a hand presses it: scrolled to where it is.
  const choose = async (label) => { await shown("my-worlds"); const { buttons } = await menu(); check("on the wrist, under My Worlds: " + label, await ev((l) => window.__nswpTest.console.pressLabelled(l), label), JSON.stringify(buttons).slice(0, 600)); };
  // From the row to a running test, with no other press.
  const runs = async (example) => {
    check("its own page", await until(() => ev((e) => location.search === "?example=" + e, example), 30000));
    check("it is ready", await ready());
    if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 8000)) { await enter(); console.log("     VR had to be pressed again"); }
    await rest();
    const seen = new Set(); let began = null;
    await until(async () => { for (const p of await panels()) seen.add(p); began = await row("forge-route"); return /^Stop /.test(began ?? ""); }, 45000);
    check("it begins by itself, with nothing to press", /^Stop /.test(began ?? ""), String(began));
    return seen;
  };
  const ends = async (seen, ms) => {
    await until(async () => { for (const p of await panels()) seen.add(p); return !!(await row("forge-route-verdict") ?? await row("forge-route-stopped")); }, ms);
    await page.waitForTimeout(1500); check("nothing opens in front of them at the end", !(await menu()).open);
    // The hand comes up, and the Forge's own tile opens on the result.
    await wrist(); await page.waitForTimeout(1200); await ev(() => window.__nswpTest.console.pressLabelled("Forge")); await page.waitForTimeout(900);
    const says = Object.fromEntries((await items()).filter(([id]) => id.startsWith("forge-route-")).map(([id, label]) => [id.slice(12), label]));
    const now = await menu();
    check("no panel hung in the world at any time", !seen.size, [...seen].join());
    check("the result stands in the menu", !!says.verdict && now.open && now.lines?.includes(says.verdict), JSON.stringify([says.verdict ?? says.stopped, now.open, now.section]));
    return says;
  };
  const close = async () => { console.log("     refused hosts:", [...refused].join(" ") || "none"); check("no page errors", !errors.length, errors.join(" ; ")); console.log(bad ? "bad " + bad : "all good"); process.exitCode = bad ? 1 : 0; };
  await forge();
  check("nothing hangs in front of them as VR begins", !(await panels()).length, (await panels()).join()); await pic("1-opening");
  if (process.argv.includes("--order")) {
    await choose("Drawing order · BitBrowser only, sends nothing");
    const seen = await runs("stress640");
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
    const told = await ends(seen, 240000), orders = await ev(() => window.__orders); await pic("order-result");
    console.log("     it says:", JSON.stringify(told, null, 1)); console.log("     orders drawn:", orders.join(" "));
    check("both places in all three orders, there and back", orders.join(" ") === "00 10 12 10 00 10 12 10 00", orders.join(" "));
    check("a verdict, a line for each place and one for the clock", !!told.verdict && /^Fires: today \d/.test(told["order-0"]) && /^Ridge: today \d/.test(told["order-1"]) && !!told["order-2"], JSON.stringify(told));
    check("nothing to send, and nothing was sent", !told["share-send"] && !told["share-status"] && sends === 0, String(sends));
    await close(); await browser.close(); process.exit();
  }
  if (process.argv.includes("--nature")) {
    const { writeFileSync } = await import("node:fs");
    process.env.TAKES = "1";
    await choose("Trees, land and sea · Palm Bay 640 m");
    const seen = await runs("palmbay640");
    const spare = await ev(() => window.__nswpTest.state["forge-arrival-fallback"] ?? null); check("they arrive on the beach, not at a spare place", !spare, JSON.stringify(spare));
    const says = await ends(seen, 200000); await pic("nature-result");
    // No tool on this page keeps a copy of the map.
    const kept = await ev(() => ({ tools: ["fg-save", "fg-as", "fg-download", "fg-explore", "fg-plant"].filter((id) => window.__nswpTest.controls.run(id)), stored: Object.keys(localStorage).filter((k) => /^forge:([0-9a-f]{64}|last|list)$/.test(k)) }));
    check("Palm Bay can't be kept as an own world", !kept.tools.length && !kept.stored.length, JSON.stringify(kept));
    const views = Array.from({ length: 9 }, (_, i) => says["view-" + i] ?? ""); console.log("     " + [says.verdict, ...views].join("\n     "));
    check("a line for each of the nine views", ["beach", "surf", "reef", "palms", "jungle", "clearing", "ridge", "summit", "return"].every((name, i) => views[i].toLowerCase().includes(name)));
    const sent = JSON.parse(body ?? "null");
    check("one report, by itself: this map, nine views, marked as ours", sends === 1 && to === "/v1/automatic" && sent?.v === 4 && sent.test === "views" && sent.map === "palmbay640" && sent.synthetic === true && sent.keep === false && sent.rows.length === 9, to + " " + JSON.stringify(sent)?.slice(0, 300));
    check("and it says so, with nothing to press for it", says["share-status"] === "Sent. BitPulse has it · " + sent?.nonce.slice(0, 10) && !says["share-send"], says["share-status"]);
    if (process.env.REPORT) writeFileSync(process.env.REPORT, body ?? "");
    await close(); await browser.close(); process.exit();
  }
  const rows = await items(), words = (id) => rows.find(([i]) => i === id)?.[1] ?? "";
  check("what goes, and where, stands beside the tests", /^One press starts a test\. When a test ends, its result goes to BitBlocks/.test(words("fg-test-goes")) && words("fg-test-share") === "Share test results", words("fg-test-goes"));
  await shown("my-worlds"); await pic("2-my-worlds");
  // Sculpting: the map, Raise and the frame rates are set up, the steps stand in the menu, and the ground is free.
  await choose("Sculpting · Lantern Tarn, sends nothing");
  check("Lantern Tarn, Raise and the table, with the steps in the menu", await until(async () => await row("fg-sculpt-done") && await ev(() => window.__forge.recipe().boundsMm[3] === 320000 && !!window.__forge.performance()), 60000));
  await page.waitForTimeout(2000); await pic("3-sculpting");
  check("still no panel", !(await panels()).length, (await panels()).join());
  // A closed menu, then one stroke across the table.
  check("the menu is closed, so the ground is free", !(await menu()).open); await rest(); await page.waitForTimeout(700);
  const map = () => ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length), before = await map();
  const trigger = (v) => ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v);
  const sweep = async () => { for (let i = 0; i < 12; i++) { await ev((i) => { const r = window.__xr.controllers.right; r.position.set(.05 + i * .012, 1.35, -.35); r.quaternion.set(-.42, 0, 0, .907); }, i); await page.waitForTimeout(80); } };
  // The headset's own keyboard in front, in a browser that goes on saying what the controllers do.
  const front = (on) => ev((on) => { if (on) Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" }); else delete window.__session.visibilityState; window.__session.dispatchEvent(new Event("visibilitychange")); }, on);
  await front(true); await page.waitForTimeout(200);
  await trigger(1); await sweep(); await trigger(0); await page.waitForTimeout(200);
  await trigger(1); await page.waitForTimeout(200); await front(false); await sweep(); await trigger(0); await page.waitForTimeout(3000);
  check("typing on the headset's keyboard doesn't sculpt, nor does its last key as it closes", before === await map());
  await trigger(1); await sweep(); await trigger(0); await page.waitForTimeout(3000);
  check("a stroke changes the ground", before !== await map());
  await shown("forge-sculpt-test"); await ray("Done"); await pic("4-how");
  await ray("A beat behind"); const felt = await row("fg-sculpt-felt"), stroke = await row("fg-sculpt-result-0"); await pic("5-done");
  check("what it measured and what they said stand together", /^Done · a beat behind\./.test(felt ?? "") && /^[1-9]\d* strokes? · lowest \d+ frames/.test(stroke ?? ""), JSON.stringify([felt, stroke]));
  // The speed test with sharing switched off: one press, and the result stays here.
  await ev(() => window.__nswpTest.controls.run("fg-test-share"));
  await choose("Speed test · Bellwater 640 m");
  const says = await ends(await runs("stress640"), 170000); await pic("6-result");
  check("switched off, the result stays here and says so", sends === 0 && says["share-stays"] === "Sharing test results is off, so this result stays here." && !says["share-send"], JSON.stringify([sends, says["share-stays"]]));
  await ray("Back to Forge");
  check("Back to Forge goes back, in VR", await until(() => ev(() => location.pathname === "/" && !location.search), 20000) && await ready() && await inVr());
  await page.waitForTimeout(2500); await rest();
  check("the switch is as they left it, and nothing starts again", await ev(() => localStorage.getItem("forge:share-tests")) === "0" && !(await panels()).length);
  await choose("Empty room · two browsers compared, sends nothing");
  check("the empty room, in VR with no other press", await until(() => ev(() => location.pathname === "/empty-room/" && ["ready", "warm"].includes(window.__room?.now.phase)), 30000)); await pic("7-empty-room");
  check("nothing was sent", sends === 0, String(sends));
  await close();
} finally { await browser.close(); }
