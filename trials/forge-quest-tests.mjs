// The tests under My Worlds → Performance tests, in a made-up headset: one press each, no panel in the world, and the
// result sent by itself. Sealed: every host but Forge is refused, and what would have gone is read here instead.
// node --import tsx trials/forge-quest-tests.mjs      (after building Forge; DIST=<folder> for another build)
// With --order: only the drawing order test, from its row to its result. About three minutes.
// With --size: only the smaller-picture test, as in BitBrowser: one press, three pages, and the picture's size on each. About four minutes.
// With --costs: only "What costs what": one press, four pages, every step's switch, with a picture of each. The steps are cut to two seconds. About five minutes.
// With --shadows: only "Sun shadows": one press, two pages, the shadows on and off by themselves. The steps are cut to two seconds. About three minutes.
// With --nature: only "Trees, land and sea", from its row to what it would send. About three minutes. REPORT=<file> keeps the body.
// With --sculpt: only the sculpting test, both its maps, three small lines after its large ones, and two large lines quickly after each other. About six minutes.
// With none: sculpting, the speed test and its switch, and the empty room.
import { readFileSync, existsSync } from "node:fs";
import { join, normalize, extname } from "node:path";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, GRAPHICS, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
const minutes = process.argv.includes("--costs") ? 14 : 12;
setTimeout(() => { console.error("forge-quest-tests: over " + minutes + " minutes"); process.exit(2); }, minutes * 60000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
let bad = 0; const refused = new Set(); let sends = 0, body = null, bodies = [], to = "", takes = false;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, ok && typeof got !== "string" ? "" : got ?? ""); if (!ok) bad++; };
// The engine itself, for the station a visitor walks up to.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine was not found in app.js"); return out; };
// Two counted seconds a step in place of ten and six.
const seconds = /(\.includes\([\w$]+\)\?)6:10\b/; let hurriedOnce = false;
const hurried = (js) => js.replace(seconds, (_, start) => { hurriedOnce = true; return start + "2:2"; })
  // And of the shadow test.
  .replace(/(places:\["jungle"\]\}\],[\w$]+=)10\b/, (_, start) => { hurriedOnce = true; return start + "2"; });
try {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1200 }, serviceWorkers: "block" });
  // The smaller-picture test stands in BitBrowser's menu only. This one says it is BitBrowser, and that it can do nothing more.
  const costs = process.argv.includes("--costs"), shadows = process.argv.includes("--shadows"), size = process.argv.includes("--size") || costs || shadows; if (size) await ctx.addInitScript(() => { window.nswp = { can: () => false }; });
  // With --sculpt: every question to the page's helpers and every answer, from outside, so that it is the same for any build.
  if (process.argv.includes("--sculpt")) await ctx.addInitScript(() => {
    const said = (window.__asked = []), Real = window.Worker;
    let helpers = 0;
    window.Worker = class extends Real {
      constructor(url, o) {
        super(url, o);
        if (!String(url).includes("forge-worker")) return;
        const n = helpers++, jobs = new Map(), send = this.postMessage.bind(this);
        this.postMessage = (m, ...rest) => {
          if (m?.job !== undefined) {
            const what = m.prepare ? "prepare" : m.preview || m.tip ? "preview" : m.shores ? "shore" : m.places ? "places" : m.ahead ? "ahead" : m.repaint ? "paint" : m.patches ? "pieces" : "other";
            const one = { n, what, whole: !!m.recipe, asked: performance.now(), keys: m.keys?.length ?? 0, got: 0 };
            jobs.set(m.job, one); said.push(one); if (said.length > 4000) said.shift();
          }
          return send(m, ...rest);
        };
        this.addEventListener("message", (e) => {
          const one = jobs.get(e.data?.job); if (!one) return;
          const now = performance.now(), work = (e.data.fieldMs ?? 0) + (e.data.meshMs ?? 0);
          one.first ??= now; one.last = now; one.got++; one.work = (one.work ?? 0) + work; one.most = Math.max(one.most ?? 0, work);
          if (one.got >= one.keys) jobs.delete(e.data.job);
        });
      }
    };
  });
  await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });
    { const xr = navigator.xr, ask = xr.requestSession.bind(xr); xr.requestSession = async (...a) => (window.__session = await ask(...a)); }`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) { refused.add(url.origin); if (url.hostname === "collect.relay.bitblocks.network") { sends++; to = url.pathname; body = route.request().postData(); bodies.push(body); return route.fulfill({ status: takes ? 204 : 400, headers: { "access-control-allow-origin": WORLD } }); } return route.abort(); }
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: extname(on) !== ".js" ? readFileSync(on) : [url.pathname === "/app.js" && opened, (costs || shadows) && hurried].reduce((js, change) => change ? change(js) : js, readFileSync(on, "utf8")) });
  });
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // A browser asks "Leave site?" where a page is left while it is played. In a headset nobody may see that. Playwright says yes by
  // itself where nobody listens, so it is listened for, and answered the way a question nobody sees is: not at all, so the page stays.
  // Where the trial itself goes to another page, no press in the Forge does, the question is right and gets a yes.
  let moving = false;
  page.on("dialog", (d) => { if (moving) return void d.accept().catch(() => {}); errors.push("the browser asked: " + d.type()); void d.dismiss().catch(() => {}); });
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
      return spot;
    }, label), 6000);
  // The menu glides after the hand, and its rows move as a line is added: aimed at again until the button stands still.
  const aimStill = async (label) => {
    let was = await aim(label), still = 0;
    for (const end = Date.now() + 8000; was && still < 3; ) {
      if (Date.now() > end) return null;
      await page.waitForTimeout(120);
      const now = await aim(label);
      still = now && Math.hypot(...now.map((v, i) => v - was[i])) < .002 ? still + 1 : 0;
      was = now;
    }
    return was;
  };
  const ray = async (label) => {
    const at = await aimStill(label);
    if (at) {
      await page.waitForTimeout(150);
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
  const forge = async (which = "") => { moving = true; await page.goto(WORLD + "/" + which); moving = false; check("Forge is ready", await ready()); await page.waitForTimeout(2000); check("in VR", await enter()); await page.waitForTimeout(2500); };
  const shown = async (section) => { await ev((s) => window.__nswpTest.controls.signal("show:" + s), section); await wrist(); await page.waitForTimeout(1200); };
  // As a hand does it: the ray on the menu and the stick down, until this row stands there.
  const scroll = async (label, from) => {
    await aim(from); const stick = (y) => ev((y) => window.__xr.controllers.right.updateAxes("thumbstick", 0, y), y);
    await stick(.6); const there = await until(() => ev((l) => !!window.__nswpTest.console.sheet.whereIs(l), label), 8000); await page.waitForTimeout(250); await stick(0);
    check("scrolled to: " + label, !!there);
  };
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
    await page.waitForTimeout(6000); await pic("running-" + example);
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
  await forge(process.argv.includes("--order") ? "?tests=all" : "");
  check("nothing hangs in front of them as VR begins", !(await panels()).length, (await panels()).join()); await pic("1-opening");
  if (process.argv.includes("--order")) {
    await choose("Drawing order · BitBrowser only");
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
    check("a made-up headset has no graphics figures, so nothing is sent, and it says so", !told["share-send"] && !told["share-status"] && /^Nothing is sent/.test(told.disturbed ?? "") && sends === 0, String(sends));
    await close(); await browser.close(); process.exit();
  }
  if (costs) {
    const wrong = []; page.on("console", (m) => { if (/WebGLProgram|shader|GL_INVALID|glError/i.test(m.text()) && m.type() !== "log") wrong.push(m.text().slice(0, 600)); });
    check("what to do first stands right above it", (await items()).some(([id, label], i, all) => id === "fg-test-costs-first" && /Close BitBrowser completely/.test(label) && all[i + 1]?.[0] === "fg-test-costs"));
    await shown("my-worlds"); await scroll("What costs what · BitBrowser only", "Save as"); await page.waitForTimeout(500); await pic("costs-row"); await rest(); await choose("What costs what · BitBrowser only");
    const pages = [["stress640", 11], ["stress640", 1], ["stress640", 8], ["palmbay640", 15]], seen = new Set(), steps = [];
    for (const [i, [example, count]] of pages.entries()) {
      const part = i + 1;
      check("part " + part + ": its own page", await until(() => ev((e) => location.search === "?example=" + e && !window.__part, example), 90000)); await ev(() => { window.__part = true; });
      check("part " + part + ": it is ready", await ready());
      if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 8000)) { await enter(); console.log("     VR had to be pressed again"); }
      await rest(); const from = steps.length; let last = "", stopped = "";
      await until(async () => {
        for (const p of await panels()) seen.add(p);
        const now = await ev(() => window.__part ? window.__nswpTest.state["forge-cost"] ?? "" : "gone");
        if (now === "gone") return true;
        if (now && now !== last) { last = now; steps.push(now.replace(/^\d+\. /, "")); await page.waitForTimeout(1300); await pic("costs-" + part + "-" + String(steps.length - from).padStart(2, "0") + "-" + now.replace(/^\d+\. /, "").replace(", ", "-")); }
        stopped = await row("forge-route-stopped") ?? ""; return !!await row("forge-route-verdict") || / stopped/.test(stopped);
      }, 240000);
      check("part " + part + ": it runs its " + count + " steps", steps.length - from === count && !/ stopped/.test(stopped), steps.slice(from).join(" · ") + " " + stopped);
      if (/ stopped/.test(stopped)) { console.log(wrong.join("\n")); await close(); await browser.close(); process.exit(1); }
    }
    check("the steps were cut short", hurriedOnce);
    const told = await ends(seen, 60000); await pic("costs-result"); console.log("     it says:", JSON.stringify(told, null, 1));
    const file = page.waitForEvent("download", { timeout: 10000 }).catch(() => null); await ev(() => window.__nswpTest.controls.run("forge-route-save"));
    const got = await file, all = got && JSON.parse(readFileSync(await got.path(), "utf8"));
    if (all && process.env.REPORT) (await import("node:fs")).writeFileSync(process.env.REPORT, JSON.stringify(all));
    check("the file holds four pages and 35 steps", all?.parts?.length === 4 && all.parts.flatMap((p) => p.steps).length === 35);
    check("every switch was in place the whole time", !!all && all.parts.every((p) => p.steps.every((s) => !s.out)), JSON.stringify(all?.parts.flatMap((p) => p.steps.filter((s) => s.out).map((s) => s.place + " " + s.what))));
    check("no program failed", !wrong.length, wrong.join("\n"));
    check("a made-up headset has no graphics times, so nothing is sent, and it says so", /^Nothing is sent: /.test(told.disturbed ?? ""), told.disturbed);
    check("a line for each question, and nothing is sent", Array.from({ length: 11 }, (_, i) => told["order-" + i]).every(Boolean) && sends === 0, String(sends));
    check("nothing is left for another page", await ev(() => sessionStorage.getItem("forge:quest-test")) === null);
    await close(); await browser.close(); process.exit();
  }
  if (shadows) {
    // Somebody who chose them off for this device: the test shows them all the same, and their choice stands afterwards.
    const kept = () => ev(() => { const key = Object.keys(localStorage).find((k) => /shad/i.test(k)); return key ? key + "=" + localStorage.getItem(key) : ""; }), before = await kept();
    check("what to do first stands right above it", (await items()).some(([id, label], i, all) => id === "fg-test-shadows-first" && /Close BitBrowser completely/.test(label) && all[i + 1]?.[0] === "fg-test-shadows"));
    await shown("my-worlds"); await scroll("Sun shadows · BitBrowser only", "Save as"); await page.waitForTimeout(500); await pic("shadows-row"); await rest(); await choose("Sun shadows · BitBrowser only");
    const seen = new Set(), steps = [], wrongly = [];
    for (const [i, [example, count]] of [["stress640", 12], ["palmbay640", 6]].entries()) {
      const part = i + 1;
      check("part " + part + ": its own page", await until(() => ev((e) => location.search === "?example=" + e && !window.__part, example), 90000)); await ev(() => { window.__part = true; });
      check("part " + part + ": it is ready", await ready());
      if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 8000)) { await enter(); console.log("     VR had to be pressed again"); }
      await rest(); const from = steps.length; let last = "", stopped = "";
      await until(async () => {
        for (const p of await panels()) seen.add(p);
        const now = await ev(() => window.__part ? window.__nswpTest.state["forge-shadows"] ?? "" : "gone");
        if (now === "gone") return true;
        if (now && now !== last) {
          last = now; const name = now.replace(/^\d+\. /, ""); steps.push(name); await page.waitForTimeout(1300);
          if (await ev(() => window.__forge.it()?.blockout.atmosphere.shadowsDrawn()) !== !/off$/.test(name)) wrongly.push(name);
          if (steps.filter((s) => s === name).length === 1) await pic("shadows-" + name.replace(", ", "-"));
        }
        stopped = await row("forge-route-stopped") ?? ""; return !!await row("forge-route-verdict") || / stopped/.test(stopped);
      }, 240000);
      check("part " + part + ": it runs its " + count + " steps", steps.length - from === count && !/ stopped/.test(stopped), steps.slice(from).join(" · ") + " " + stopped);
      if (/ stopped/.test(stopped)) { await close(); await browser.close(); process.exit(1); }
    }
    check("the steps were cut short", hurriedOnce);
    check("the picture had shadows when it should, and none when it shouldn't", !wrongly.length, wrongly.join());
    const told = await ends(seen, 60000); await pic("shadows-result"); console.log("     it says:", JSON.stringify(told, null, 1));
    const file = page.waitForEvent("download", { timeout: 10000 }).catch(() => null); await ev(() => window.__nswpTest.controls.run("forge-route-save"));
    const got = await file, all = got && JSON.parse(readFileSync(await got.path(), "utf8"));
    check("the file holds two pages and 18 steps", all?.parts?.length === 2 && all.parts.flatMap((p) => p.steps).length === 18);
    check("the shadows were as asked in every step", !!all && all.parts.every((p) => p.steps.every((s) => !s.out)));
    check("a made-up headset has no graphics times, so nothing is sent, and it says so", /^Nothing is sent: /.test(told.disturbed ?? "") && sends === 0, told.disturbed);
    check("a line for each place", [0, 1, 2].every((n) => told["order-" + n]), JSON.stringify([0, 1, 2].map((n) => told["order-" + n])));
    check("their own choice stands as before", await kept() === before, await kept());
    check("nothing is left for another page", await ev(() => sessionStorage.getItem("forge:quest-test")) === null);
    await close(); await browser.close(); process.exit();
  }
  if (process.argv.includes("--size")) {
    // What each page asks of the headset: the picture's share of the full size, from the layer it makes.
    await ctx.addInitScript(() => {
      window.__sizes = [];
      const Layer = window.XRWebGLLayer;
      if (Layer) window.XRWebGLLayer = new Proxy(Layer, { construct(of, [session, gl, how]) { window.__sizes.push(how?.framebufferScaleFactor ?? 1); return new of(session, gl, how); } });
      const make = window.XRWebGLBinding?.prototype.createProjectionLayer;
      if (make) window.XRWebGLBinding.prototype.createProjectionLayer = function (how) { window.__sizes.push(how?.scaleFactor ?? 1); return make.call(this, how); };
    });
    const first = (await items()).map(([id, label]) => [id, label]), line = first.findIndex(([id]) => id === "fg-test-size-first");
    check("what to do first stands right above the test", first[line]?.[1].endsWith("Close BitBrowser completely and open it again first. Don't open Agents before the test.") && first[line + 1]?.[0] === "fg-test-size", JSON.stringify(first.slice(line, line + 2)));
    const three = first.filter(([id]) => /^fg-test-(?!goes|share|out|size-first|costs-first|shadows-first)/.test(id)).map(([, label]) => label);
    check("in BitBrowser it is the first of six, in the speed test's place", three.join() === "Smaller picture · BitBrowser only,Trees, land and sea · Palm Bay 640 m,Sun shadows · BitBrowser only,What costs what · BitBrowser only,Sculpting · Lantern Tarn and a crowded map,Watch a house go up · Bellwater", three.join());
    // The station by the entrance still starts the speed test, though its row is gone.
    await ev(() => { window.__forge.it().displays.comparison(); return window.__nswpTest.controls.run("fg-open-comparison"); });
    check("the station still opens the speed test", await until(() => ev(() => location.search === "?example=stress640"), 30000) && await ready() && /^(Press VR\. )?The speed test /.test(await until(() => row("forge-route-waits"), 5000) ?? await row("forge-route") ?? ""), JSON.stringify([await row("forge-route-waits"), await row("forge-route")]));
    await forge();
    await shown("my-worlds"); await scroll("Smaller picture · BitBrowser only", "Save as"); await page.waitForTimeout(500); await pic("size-row"); await rest();
    await choose("Smaller picture · BitBrowser only");
    const seen = new Set(), asked = [];
    for (let part = 1; part <= 3; part++) {
      check("part " + part + ": its own page", await until(() => ev(() => location.search === "?example=stress640" && !window.__part), 90000)); await ev(() => { window.__part = true; });
      check("part " + part + ": it is ready", await ready());
      if (!await until(() => ev(() => window.__nswpTest?.state?.xr === "presenting"), 8000)) { await enter(); console.log("     VR had to be pressed again"); }
      await rest(); asked.push(await ev(() => window.__sizes.at(-1)));
      const waits = await until(async () => { for (const p of await panels()) seen.add(p); return (await row("forge-route")) === "Stop smaller-picture test"; }, 60000);
      check("part " + part + ": it begins by itself", !!waits, String(await row("forge-route"))); await page.waitForTimeout(6000); await pic("size-" + part);
      if (part === 3) break;
      const on = await until(() => ev(() => !window.__part || window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === "forge-route-stopped" && / stopped/.test(i.label)) && "stopped"), 90000);
      check("part " + part + ": it ends and opens the next page", on === true, on === true ? "" : String(await row("forge-route-stopped")));
      if (on !== true) { await close(); await browser.close(); process.exit(1); }
    }
    const told = await ends(seen, 90000); await pic("size-result");
    console.log("     it says:", JSON.stringify(told, null, 1)); console.log("     sizes asked of the headset:", asked.join(" "));
    const ids = (await items()).map(([id]) => id);
    check("a word about Agents stands right above Run it again", /^Opened Agents since\?/.test(told.agents ?? "") && ids.indexOf("forge-route-agents") + 1 === ids.indexOf("forge-route-rerun"), told.agents);
    check("full, three quarters, full", asked.join(" ") === "1 0.75 1", asked.join(" "));
    check("a verdict, a line for each view and one for the pictures", !!told.verdict && ["Fires", "Falls", "Return"].every((name, i) => told["order-" + i]?.startsWith(name + ": ")) && told["order-3"]?.startsWith("Pictures: "), JSON.stringify(told));
    check("a made-up headset has no graphics times, so nothing is sent, and it says so", sends === 0 && !told["share-send"] && !told["share-status"] && /^Nothing is sent: /.test(told.disturbed ?? ""), String(sends));
    check("nothing is left for another page", await ev(() => sessionStorage.getItem("forge:quest-test")) === null);
    await close(); await browser.close(); process.exit();
  }
  if (process.argv.includes("--nature")) {
    const { writeFileSync } = await import("node:fs");
    await choose("Trees, land and sea · Palm Bay 640 m");
    const seen = await runs("palmbay640");
    const spare = await ev(() => window.__nswpTest.state["forge-arrival-fallback"] ?? null); check("they arrive on the beach, not at a spare place", !spare, JSON.stringify(spare));
    const says = await ends(seen, 240000); await pic("nature-result");
    // No tool on this page keeps a copy of the map.
    const kept = await ev(() => ({ tools: ["fg-save", "fg-as", "fg-download", "fg-explore", "fg-plant"].filter((id) => window.__nswpTest.controls.run(id)), stored: Object.keys(localStorage).filter((k) => /^forge:([0-9a-f]{64}|last|list)$/.test(k)) }));
    check("Palm Bay can't be kept as an own world", !kept.tools.length && !kept.stored.length, JSON.stringify(kept));
    const views = Array.from({ length: 12 }, (_, i) => says["view-" + i] ?? ""); console.log("     " + [says.verdict, ...views].join("\n     "));
    check("the button says how long this walk takes", says["rerun"] === "Run it again · 2 min", says["rerun"]);
    check("a line for each of the twelve views", ["beach", "surf", "reef", "palms", "jungle", "clearing", "ridge", "summit", "mouth", "river", "lake", "return"].every((name, i) => views[i].toLowerCase().includes(name)));
    const sent = JSON.parse(body ?? "null");
    check("one report, by itself: this map, twelve views, marked as ours", sends === 1 && to === "/v1/automatic" && sent?.v === 4 && sent.test === "views" && sent.map === "palmbay640-2" && sent.synthetic === true && sent.keep === false && sent.rows.length === 12, to + " " + JSON.stringify(sent)?.slice(0, 300));
    if (process.env.REPORT) writeFileSync(process.env.REPORT, body ?? "");
    // Not taken the first time: it stays here, and a press sends the very same.
    check("not taken: kept here, with Send again", says["share-status"] === "Done. Not sent yet. Kept here. BitPulse doesn't take this result yet." && says["share-send"] === "Send again", says["share-status"]);
    const first = body; body = null; takes = true; await ray("Send again"); await until(async () => /BitPulse has it/.test(await row("forge-route-share-status") ?? ""), 15000);
    check("pressed: the very same goes to the same address, and it says so", sends === 2 && to === "/v1/automatic" && body === first && await row("forge-route-share-status") === "Done and sent. BitPulse has it · " + sent?.nonce.slice(0, 10) && !await row("forge-route-share-send"), to + " " + await row("forge-route-share-status"));
    if (process.env.REPORT) writeFileSync(process.env.REPORT + ".pressed", body ?? "");
    await close(); await browser.close(); process.exit();
  }
  const rows = await items(), words = (id) => rows.find(([i]) => i === id)?.[1] ?? "";
  check("what goes, and where, stands beside the tests", /^One press starts a test\. When a test ends, its result goes to BitPulse by itself: .+ The switch turns it off\.$/.test(words("fg-test-goes")) && words("fg-test-share") === "Share test results", words("fg-test-goes"));
  const tests = rows.filter(([id]) => /^fg-test-(?!goes|share|out)/.test(id)).map(([, label]) => label);
  check("only the four tests that are asked for now", tests.join() === "Speed test · Bellwater 640 m,Trees, land and sea · Palm Bay 640 m,Sculpting · Lantern Tarn and a crowded map,Watch a house go up · Bellwater", tests.join());
  await shown("my-worlds"); await scroll("Sculpting · Lantern Tarn and a crowded map", "Save as"); await rest(); await wrist(); await page.waitForTimeout(700); await pic("2-my-worlds");
  // Sculpting: the map, Raise and the frame rates are set up, the steps stand in the menu, and the ground is free.
  await choose("Sculpting · Lantern Tarn and a crowded map");
  check("Lantern Tarn and the table, with the steps in the menu and no frame-rate board", await until(async () => await row("fg-sculpt-step") && await ev(() => window.__forge.recipe().boundsMm[3] === 320000 && !window.__forge.performance()), 60000));
  await page.waitForTimeout(2000); await pic("3-sculpting");
  check("still no panel", !(await panels()).length, (await panels()).join());
  // A closed menu, then one stroke across the table.
  check("the menu is closed, so the ground is free", !(await menu()).open); await rest(); await page.waitForTimeout(700);
  const map = () => ev(() => window.__nswpTest.state["forge-root"] ?? JSON.stringify(window.__forge.recipe()).length), before = await map();
  const trigger = (v) => ev((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v);
  const point = (i, tip) => ev(([i, tip]) => { const r = window.__xr.controllers.right; r.position.set(.05 + i * .012, 1.35, -.35); r.quaternion.set(tip, 0, 0, Math.sqrt(1 - tip * tip)); }, [i, tip]);
  // As a hand does it: it points at the map first and presses there. A press that a frame sees beside the map starts no line.
  const press = async (tip = -.42) => { await point(0, tip); await page.waitForTimeout(150); await trigger(1); };
  const sweep = async (n = 18, tip = -.42) => { for (let i = 0; i < n; i++) { await point(i, tip); await page.waitForTimeout(80); } };
  // The headset's own keyboard in front, in a browser that goes on saying what the controllers do.
  const front = (on) => ev((on) => { if (on) Object.defineProperty(window.__session, "visibilityState", { configurable: true, get: () => "visible-blurred" }); else delete window.__session.visibilityState; window.__session.dispatchEvent(new Event("visibilitychange")); }, on);
  await front(true); await page.waitForTimeout(200);
  await press(); await sweep(); await trigger(0); await page.waitForTimeout(200);
  await press(); await page.waitForTimeout(200); await front(false); await sweep(); await trigger(0); await page.waitForTimeout(3000);
  check("typing on the headset's keyboard doesn't sculpt, nor does its last key as it closes", before === await map());
  // What they see: the same table before and after, with the hand out of the way.
  const table = async (y = 700) => { await rest(); await page.waitForTimeout(900); return (await page.screenshot({ clip: { x: 0, y, width: 960, height: 1200 - y } })).toString("base64"); };
  const differs = (a, b) => ev(async ([a, b]) => { const px = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; }; const [p, q] = [await px(a), await px(b)]; let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])) > 24) n++; return n; }, [a, b]);
  // How a line stands out while it is lit: the brightness of its own dots against the same dots before, the middle one of them.
  const standsOut = (a, b) => ev(async ([a, b]) => {
    const px = async (s) => { const i = new Image(); i.src = "data:image/png;base64," + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(0, 0, i.width, i.height).data; };
    const [p, q] = [await px(a), await px(b)], lin = (v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, light = (d, i) => .2126 * lin(d[i]) + .7152 * lin(d[i + 1]) + .0722 * lin(d[i + 2]) + .05, all = [];
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 60) all.push(light(q, i) / light(p, i));
    all.sort((x, y) => x - y); return { dots: all.length, ratio: +(all[all.length >> 1] ?? 1).toFixed(2) };
  }, [a, b]);
  await page.waitForTimeout(5000); const flat = await table(), noise = await differs(flat, await table());
  await press(); await sweep(); await pic("3-drawing"); await trigger(0); await page.waitForTimeout(300); const nearLit = await standsOut(flat, await table()); await pic("3-lit"); await page.waitForTimeout(3000);
  check("a fresh line stands out close up", nearLit.dots > 1500 && nearLit.ratio >= 1.5, JSON.stringify(nearLit));
  check("a stroke changes the ground", before !== await map());
  await page.waitForTimeout(5000); const drawnOn = await differs(flat, await table());
  check("and one line can be seen on the table", drawnOn > noise + 1500, `${drawnOn} dots of the picture changed; with nothing drawn, ${noise}`); await pic("3-line");
  // It counts the lines by itself, asks for the wider brush, sees when it is wide enough, and comes to its question alone.
  const step = async (...want) => { await until(async () => { const now = await row("fg-sculpt-step"); return want.every((w) => now?.includes(w)); }, 8000); return await row("fg-sculpt-step") ?? "none"; };
  takes = true;
  check("the first line is counted", (await step("· 1 of 3")).endsWith("1 of 3"), await row("fg-sculpt-step"));
  // Each line beside the last, so that each has to show by itself.
  const draw = async (tip) => { await press(tip); await sweep(18, tip); await trigger(0); await page.waitForTimeout(4500); }; // Until the light on it is out.
  const second = await table(); await draw(-.36); const beside = await differs(second, await table()); await pic("3-two-lines");
  check("and so can the second, beside it", beside > noise + 1500, `${beside} dots`);
  await draw(-.3);
  check("after three, the whole map and a wider brush", (await until(async () => (await row("fg-sculpt-step"))?.startsWith("Step 2 of 2"), 15000), await row("fg-sculpt-step"))?.startsWith("Step 2 of 2"), await row("fg-sculpt-step"));
  await page.waitForTimeout(5000); const far = await table(), farNoise = await differs(far, await table());
  await press(); await sweep(); await pic("4-wide"); await trigger(0); await page.waitForTimeout(300); const farLit = await standsOut(far, await table()); await pic("4-lit"); await page.waitForTimeout(7000);
  check("and on the whole map", farLit.dots > 1500 && farLit.ratio >= 1.5, JSON.stringify(farLit));
  const farDrawn = await differs(far, await table()); await pic("4-line");
  check("a line can be seen on the whole map too", farDrawn > farNoise + 1500, `${farDrawn} dots of the picture changed; with nothing drawn, ${farNoise}`);
  const next = await table(); await draw(-.37); const nextDrawn = await differs(next, await table());
  check("the second can be seen on the whole map too", nextDrawn > farNoise + 1500, `${nextDrawn} dots`);
  await draw(-.32);
  const crowdStep = (n) => until(async () => (await row("fg-sculpt-step"))?.startsWith("Crowded map · Step " + n + " of 3") && (await row("fg-sculpt-step"))?.endsWith("0 of 3"), 60000);
  const mapNow = () => ev(() => { const r = window.__forge.recipe(); return [r.boundsMm[3], r.edits.length]; });
  check("a crowded map comes by itself, and no question yet", !!await crowdStep(1) && (await mapNow()).join() === "160000,457" && !await row("fg-sculpt-asks") && sends === 0, JSON.stringify([await row("fg-sculpt-step"), await mapNow(), sends]));
  check("one can stop there", await row("fg-sculpt-stop") === "Stop here", await row("fg-sculpt-stop"));
  for (const [n, what] of [[1, "the crowded hills, close up"], [2, "the wood with the river"], [3, "the same hills with the large brush"]]) {
    if (n > 1) check("then " + what, !!await crowdStep(n), await row("fg-sculpt-step"));
    // Until the trees and the shade stand still.
    await page.waitForTimeout(6000); const bare = await table(), still = await differs(bare, await table()), had = (await mapNow())[1]; await pic("4-crowd-" + n);
    // At the middle of the table, as the words ask. Each line waits until the one before is counted and finished.
    const next = async (tip, count) => { await draw(tip); if (count < 3) await until(async () => (await row("fg-sculpt-step"))?.endsWith(count + " of 3") && await ev(() => window.__nswpTest.state["forge-ready"]), 30000); };
    await next(-.27, 1); const seen = await differs(bare, await table()); await pic("4-crowd-" + n + "-line");
    check(what + ": a line changes the map and can be seen", (await mapNow())[1] === had + 1 && seen > still + 1500, `${seen} dots; with nothing drawn, ${still}; ${had} → ${(await mapNow())[1]} strokes`);
    await next(-.3, 2); await next(-.25, 3);
  }
  // Where the time goes between letting go and the finished ground, line by line, in ms after letting go.
  for (const [i, e] of (await ev(() => window.__forge.strokes().ends)).slice(-9).entries()) {
    const after = (v) => v === undefined ? "-" : Math.round(v - e.released);
    console.log(`     STEPS ${["heapSmall", "riverLarge", "heapLarge"][Math.floor(i / 3)]} ${i % 3 + 1}: started ${after(e.started)} prepared ${after(e.prepared)} meshed ${after(e.meshed)} drawn ${after(e.drawn)} shown ${after(e.shown)} · ${e.patches} pieces, helpers ${Math.round(e.workMs)}, slowest ${Math.round(e.slowestMs)}`);
  }
  // The same for each kind of question: what a helper still had to do as the hand let go, and what came until the ground was there.
  for (const text of await ev(() => window.__forge.strokes().ends.slice(-9).flatMap((e, i) => {
    const end = e.shown ?? performance.now(), at = (v) => (v === undefined ? "-" : Math.round(v - e.released)), kinds = new Map();
    for (const q of window.__asked) {
      if (q.asked > end || (q.last ?? Infinity) < e.released) continue;
      const kind = q.what + (q.asked < e.released ? " from before" : "");
      if (!kinds.has(kind)) kinds.set(kind, []); kinds.get(kind).push(q);
    }
    return [...kinds].map(([kind, all]) => `     HELPERS ${["heapSmall", "riverLarge", "heapLarge"][Math.floor(i / 3)]} ${i % 3 + 1}: ${kind}: ${all.map((q) => `h${q.n} ${q.keys}${q.whole ? "+map" : ""} asked ${at(q.asked)} answers ${at(q.first)}..${at(q.last)} work ${Math.round(q.work ?? 0)} most ${Math.round(q.most ?? 0)}`).join(" | ")}`);
  }))) console.log(text);
  check("the question comes by itself", !!await until(() => row("fg-sculpt-asks"), 30000), await row("fg-sculpt-step"));
  await wrist(); await page.waitForTimeout(1200); await pic("4-how");
  check("until they answer, the result waits, and the tab says so", sends === 0 && /^The result goes to BitPulse with your answer/.test(await row("fg-sculpt-status") ?? ""), await row("fg-sculpt-status"));
  await ray("A beat behind"); const felt = await row("fg-sculpt-felt"), stroke = await row("fg-sculpt-result-0"); await pic("5-done");
  check("what it measured and what they said stand together", /^Your answer: a beat behind\.$/.test(felt ?? "") && /^Close up: [3-9] lines · .*finished after letting go \d+ ms/.test(stroke ?? ""), JSON.stringify([felt, stroke]));
  await until(() => sends === 2, 8000); const [drawn, dense] = bodies.slice(-2).map((b) => JSON.parse(b ?? "null")).sort((a, b) => a.v - b.v);
  check("its result went with the answer: both brushes, nothing of the map, marked as ours", sends === 2 && to === "/v1/automatic" && drawn?.v === 7 && drawn.synthetic === true && drawn.felt === "behind" && drawn.small.strokes >= 3 && drawn.large.strokes === 3 && drawn.large.radius >= 250 && drawn.small.lowestRate > 0 && drawn.large.lowestRate > 0 && !("map" in drawn) && !("keep" in drawn), to + " " + JSON.stringify(drawn));
  check("and so did the crowded map's: three places, the same answer, no place and no height", dense?.v === 13 && dense.map === "crowded-1" && dense.synthetic === true && dense.felt === "behind" && dense.heapSmall.strokes === 3 && dense.heapSmall.radius === 45 && dense.heapLarge.strokes === 3 && dense.heapLarge.radius === 250 && dense.riverLarge.strokes === 3 && dense.riverLarge.radius === 250 && [dense.heapSmall, dense.heapLarge, dense.riverLarge].every((g) => g.finishMs && g.behindMs) && dense.nonce !== drawn.nonce && JSON.stringify(dense).length < 4096, JSON.stringify(dense));
  const compared = await row("fg-sculpt-result-5"); check("and the tab compares the two maps", /^Close up, crowded beside Lantern Tarn: behind your hand \d+\.\d times, finished after \d+\.\d times as long\. Up to 2 is fine\.$/.test(compared ?? ""), compared);
  check("and the tab says so", (await row("fg-sculpt-status"))?.startsWith("Done and sent. BitPulse has it · "), await row("fg-sculpt-status"));
  // What somebody does next: the small brush again, close up on the crowded hills, over the three large lines. The test is over,
  // so its figures stay as they are. The view and the brush are those of the test's own first step on this map.
  const had = (await mapNow())[1];
  await ev(() => { const f = window.__forge.it(); f.useShape(); f.profile.height = 2000; f.view.zoom(0, 14, 0, .012, [0, 5, 0]); });
  await rest(); await page.waitForTimeout(6000);
  await ev(() => { const f = window.__forge.it(); f.resize(4.5 - f.radiusM); });
  const brushNow = await ev(() => { const f = window.__forge.it(); return [f.radiusM, f.profile.height, f.mode, f.ready]; });
  check("the small brush again, on the hills with the large lines", brushNow.join() === "4.5,2000,add,true" && had === 466, JSON.stringify([brushNow, had]));
  await pic("6-after-large"); const lines = await ev(() => window.__forge.strokes().ends.length);
  for (const [i, tip] of [-.27, -.3, -.25].entries()) {
    await draw(tip);
    check("small line " + (i + 1) + " after the large ones is finished", !!await until(() => ev((n) => { const e = window.__forge.strokes().ends; return e.length === n && e.at(-1).shown !== undefined && window.__nswpTest.state["forge-ready"]; }, lines + i + 1), 30000) && (await mapNow())[1] === had + i + 1, (await mapNow())[1] + " strokes");
  }
  await pic("6-after-large-lines");
  // `unseen`: the drawing's last moments that weren't on the table yet as the hand let go. A hand at rest counts too, so it is the most it can be.
  for (const text of await ev(() => { const { ends, batches } = window.__forge.strokes(); return ends.slice(-12).map((e, i) => {
    const after = (v) => (v === undefined ? "-" : Math.round(v - e.released)), own = batches.filter((b) => b.drawn >= e.began && b.drawn <= e.released), behind = own.map((b) => (b.shown ?? b.drawn) - b.asked).sort((a, b) => a - b);
    const last = batches.find((b) => b.sent <= e.released && b.drawn > e.released && b.asked >= e.began && b.drawn < (e.drawn ?? Infinity));
    return `     LINES ${["heapSmall", "riverLarge", "heapLarge", "smallAfterLarge"][Math.floor(i / 3)]} ${i % 3 + 1}: finished ${after(e.shown)} · prepared ${after(e.prepared)} meshed ${after(e.meshed)} · ${e.patches} pieces, helpers ${Math.round(e.workMs)} · ${own.length} previews, behind ${Math.round(behind[behind.length >> 1] ?? 0)} at most ${Math.round(behind.at(-1) ?? 0)}, unseen ${own.length ? Math.round(e.released - Math.max(...own.map((b) => b.sent))) : "all"}${last ? `, another landed at ${after(last.shown)}, then unseen ${Math.round(e.released - last.sent)}` : ""}`;
  }); })) console.log(text);
  // A hill painted in short strokes: a second large line, let go of while the first is still being finished. In every picture the
  // height of the ground that is shown where the second line began says whether that line stands there. Told, not judged.
  await ev(() => { const f = window.__forge.it(); f.view.zoom(0, 14, 0, .0034, [0, 5, 0]); f.profile.height = 22000; f.resize(25 - f.radiusM); });
  await rest(); await page.waitForTimeout(6000);
  for (let round = 1; round <= 2; round++) {
    await ev(() => {
      const f = window.__forge.it(), first = window.__forge.strokes().ends.length, seen = (window.__second = { first, heights: [] });
      const look = () => {
        if (window.__second !== seen) return;
        if (!seen.at && f.stroke && window.__forge.strokes().ends.length === first + 1) { const [x, , z] = f.stroke.s.pointsMm[0]; seen.at = [x, z]; }
        if (seen.at) seen.heights.push([performance.now(), f.blockout.soil(...seen.at) / 1000]);
        window.__session.requestAnimationFrame(look);
      };
      window.__session.requestAnimationFrame(look);
    });
    for (const from of [0, 9]) { await point(from, -.27); await page.waitForTimeout(100); await trigger(1); for (let i = 0; i < 5; i++) { await point(from + i, -.27); await page.waitForTimeout(60); } await trigger(0); await page.waitForTimeout(60); }
    await until(() => ev(() => window.__forge.strokes().ends[window.__second.first]?.shown !== undefined), 30000); await pic("7-two-lines-" + round);
    const both = await until(() => ev(() => { const { ends } = window.__forge.strokes(), n = window.__second.first; return ends.length === n + 2 && ends[n + 1].shown !== undefined && window.__nswpTest.state["forge-ready"]; }), 30000);
    await page.waitForTimeout(500);
    console.log("     TWO LINES " + round + ": " + (!both ? "they weren't both finished" : await ev(() => {
      const { first, heights } = window.__second, [one, two] = window.__forge.strokes().ends.slice(first), after = (v) => Math.round(v - two.released);
      window.__second = undefined;
      if (one.shown < two.released) return `the first was finished ${-after(one.shown)} ms before the second was let go of: this says nothing`;
      const known = heights.filter(([, h]) => Number.isFinite(h)), bare = known[0]?.[1], whole = known.at(-1)?.[1], stands = (h) => h - bare > (whole - bare) / 2;
      if (!(whole - bare > 1)) return `its ground rose by only ${whole - bare} m: this says nothing`;
      const came = known.findIndex(([, h]) => stands(h)); let gone = 0, from;
      for (let i = came + 1; i < known.length; i++) if (!stands(known[i - 1][1])) { const ms = known[i][0] - known[i - 1][0]; gone += ms; from ??= known[i - 1][0]; }
      const told = `ground ${bare.toFixed(1)} → ${whole.toFixed(1)} m, first line finished ${after(one.shown)}, second ${after(two.shown)}, first seen ${after(known[came][0])}`;
      return (gone ? `the second line was GONE for ${Math.round(gone)} ms, from ${after(from)}` : known[came][0] >= two.shown - 20 ? "the second line was seen only with its finished ground" : "the second line stayed") + ` · ms after letting go of it: ${told}`;
    })));
  }
  if (process.env.REPORT) (await import("node:fs")).writeFileSync(process.env.REPORT, JSON.stringify([drawn, dense], null, 1));
  sends = 0; takes = false;
  if (process.argv.includes("--sculpt")) { await close(); await browser.close(); process.exit(); }
  // The speed test with sharing switched off: one press, and the result stays here.
  await ev(() => window.__nswpTest.controls.run("fg-test-share"));
  await choose("Speed test · Bellwater 640 m");
  const says = await ends(await runs("stress640"), 170000); await pic("6-result");
  check("switched off, the result stays here and says so", sends === 0 && says["share-status"] === "Done. Sharing test results is off, so nothing was sent. Kept here." && says["share-send"] === "Send this one", JSON.stringify([sends, says["share-status"], says["share-send"]]));
  // Sent by a press for this once, to a collector that doesn't take it. It stays here, and says so truthfully.
  await ray("Send this one"); await until(async () => /BitPulse doesn't take/.test(await row("forge-route-share-status") ?? ""), 15000);
  const first = body; await pic("6-not-sent");
  check("not taken: kept here, with Send again", sends === 1 && await row("forge-route-share-status") === "Done. Not sent yet. Kept here. BitPulse doesn't take this result yet." && await row("forge-route-share-send") === "Send again", await row("forge-route-share-status"));
  await ray("Back to Forge");
  check("Back to Forge goes back, in VR", await until(() => ev(() => location.pathname === "/" && !location.search), 20000) && await ready() && await inVr());
  await page.waitForTimeout(2500); await rest();
  check("the switch is as they left it, and nothing starts again", await ev(() => localStorage.getItem("forge:share-tests")) === "0" && !(await panels()).length);
  // Another page now, and the result is still there, with the build it was run on.
  const build = JSON.parse(first).build.slice(0, 8);
  await shown("my-worlds"); const still = await row("fg-test-out-kept-0"); await scroll("Send again", "Save as"); await pic("7-kept");
  check("after another page it stands beside the tests", still?.includes("Bellwater 640 m") && still.includes("build " + build) && still.endsWith("Not sent yet. Kept here. BitPulse doesn't take this result yet."), still);
  takes = true; await ray("Send again"); await until(async () => !await row("fg-test-out-kept-0"), 15000); takes = false;
  check("sent again, the very same, and gone from here", sends === 2 && body === first && !await row("fg-test-out-kept-0") && await row("fg-test-out-send") === undefined, String(sends));
  await forge("?tests=all");
  await choose("Empty room · two browsers compared, sends nothing");
  check("the empty room, in VR with no other press", await until(() => ev(() => location.pathname === "/empty-room/" && ["ready", "warm"].includes(window.__room?.now.phase)), 30000)); await pic("8-empty-room");
  check("nothing else was sent", sends === 2, String(sends));
  await close();
} finally { await browser.close(); }
