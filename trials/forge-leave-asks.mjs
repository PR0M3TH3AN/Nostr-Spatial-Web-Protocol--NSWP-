// Something in the Forge isn't kept yet: every way out the kit offers asks first, where the visitor stands, "Something here isn't saved yet. Go anyway?".
// The menu's doors, Home, the main place, a link to a world, and a door walked into while exploring, which leaves them in front of it. "Stay", Escape and
// the panel's cross stay. "Go" goes, and the browser's own "Leave site?" doesn't come as well. It is asked at the press: with everything kept, they simply go.
//
// The Forge as built, under its own rules, as a guest their client brought (its Airlock and its main place are answered here: the browser reaches nothing outside); real presses of a
// mouse, of keys and of a made-up headset's trigger and stick. The doors are a trial's hall. What isn't kept is said by hand (`unkept`).
//   npm run trial -- trials/forge-leave-asks.mjs [desk|intense|headset]      (after building the Forge; DIST=<folder>, SHOTS=<folder>)
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import * as core from "../packages/core/dist/index.js";
import { ROOT, SEALED, GRAPHICS, siteRules, fulfill, releaseRead } from "./lib.mjs";

const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network", CLIENT = "https://portal.bitblocks.network";
if (!existsSync(join(dist, "app.js"))) throw new Error("Build the Forge first: node sites/forge/build.mjs");
setTimeout(() => { console.error("forge-leave-asks: over 5 minutes"); process.exit(2); }, 300000).unref();
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml", ".png": "image/png", ".css": "text/css" };
const WHY = "Something here isn't saved yet.";
let bad = 0;
const check = (name, ok, got) => { console.log(ok ? "ok  " : "FAIL", name, ok || got === undefined ? "" : JSON.stringify(got)); if (!ok) bad++; };
// The page's own engine, for this trial only.
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("the engine wasn't found in app.js"); return out; };
const doors = Array.from({ length: 6 }, (_, i) => ({ destination: { url: `https://world-${i}.example/` }, label: `World ${i}`, why: "Here for the trial" }));
const arrival = core.encodeArrival({ airlock: `${CLIENT}/go/`, main: { title: "Cyberspace", url: `${CLIENT}/walk/cyberspace/` } });
const chosen = process.argv.slice(2).filter((a) => ["desk", "intense", "headset"].includes(a));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });

/** The Forge, fresh, with a hall of doors where they stand, and ways to answer. */
const open = async (device) => {
  const errors = [], browserAsked = [], ctx = await browser.newContext({ viewport: { width: 1000, height: 760 }, serviceWorkers: "block" });
  await ctx.addInitScript((fps) => {
    if (window !== top) return;
    try { localStorage.setItem("kit:seen", "1"); localStorage.setItem("nswp:fps", fps); } catch {}
  }, device === "intense" ? "1" : "0");
  if (device === "headset") await ctx.addInitScript(`if (window === top) { ${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true }); }`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.protocol === "blob:" || u.protocol === "data:") return route.continue();
    // Where every way out leads first: the client that brought them. A page of its own, so that somebody who goes arrives.
    if (u.origin === CLIENT && route.request().isNavigationRequest() && !route.request().frame().parentFrame()) return route.fulfill({ status: 200, contentType: "text/html", body: "<title>Gone</title>" });
    if (u.origin !== origin) return route.abort();
    const file = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!file.startsWith(dist + "/") || !existsSync(file)) return route.abort();
    const body = readFileSync(file);
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: u.pathname === "/app.js" ? opened(body.toString("utf8")) : body });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => { browserAsked.push(d.type()); void d.accept().catch(() => {}); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (what, ms = 20000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await Promise.resolve(what()).catch(() => false)) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.pending; }));
  await page.goto(`${origin}/#nswp=${arrival}`);
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 45000 });
  await settled();
  if (device === "headset") {
    await ev(() => window.__nswpTest.hud.setOpen(true, "look"));
    const enter = page.locator("nswp-hud").getByRole("button", { name: /Enter VR/ }).first();
    await until(() => enter.isVisible(), 10000);
    const box = await enter.boundingBox();
    if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await until(() => ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
    await settled();
    await ev(() => window.__xr.controllers.left.quaternion.set(-Math.SQRT1_2, 0, 0, Math.SQRT1_2));
  }
  if (await ev(() => window.__forge.it().view.active)) { await ev(() => window.__forge.it().toggleView(false)); await settled(); }
  await until(() => ev(() => window.__nswpTest.crossing() === "none"));
  await ev((pages) => window.__nswpTest.standHall({ at: window.__nswpTest.where(), heading: 0, pages }), [{ doors, next: null }]);
  await until(() => ev(() => window.__nswpTest.hall().standing.some((d) => d.label === "World 0")));
  const vr = device === "headset", keep = (on) => ev((v) => { window.__forge.it().unkept = !v; }, on);
  /** What is asked now: the reason and its last line, however it is drawn. */
  const asked = () => ev((worn) => {
    const q = window.__nswpTest.leaveAsks();
    const d = document.querySelector("dialog[open]");
    return q && { why: q.why, words: worn ? null : d?.innerText.replace(/\s+/g, " ").trim(), first: worn ? null : document.activeElement?.textContent, stay: q.stay, go: q.go };
  }, vr);
  const point = async (at) => {
    await ev(([at, w, yaw]) => {
      const a = (-yaw * Math.PI) / 180, hand = [0.05, 1.25, -0.25], [x, z] = [at[0] - w[0], at[2] - w[1]];
      const d = [x * Math.cos(a) + z * Math.sin(a) - hand[0], at[1] - hand[1], -x * Math.sin(a) + z * Math.cos(a) - hand[2]];
      const h = Math.atan2(-d[0], -d[2]) / 2, p = Math.atan2(d[1], Math.hypot(d[0], d[2])) / 2, c = window.__xr.controllers.right;
      c.position.set(...hand);
      c.quaternion.set(Math.sin(p) * Math.cos(h), Math.sin(h) * Math.cos(p), -Math.sin(p) * Math.sin(h), Math.cos(p) * Math.cos(h));
    }, [at, await ev(() => window.__nswpTest.where()), await ev(() => window.__nswpTest.heading())]);
    await page.waitForTimeout(500);
  };
  /** Press "Stay" or "Go", as this visitor does. */
  const answer = async (id) => {
    await page.waitForTimeout(500);
    if (!vr) return page.locator("dialog[open]").getByRole("button", { name: id === "go" ? "Go" : "Stay", exact: true }).click();
    await point((await asked())[id]);
    await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1)); await page.waitForTimeout(250); await releaseRead(page, "right");
  };
  const run = (id) => ev((i) => window.__nswpTest.controls.run(i), id);
  /** The ways out that are a press. Each is the row a visitor presses, or the call behind it. */
  const ways = {
    "the menu's door": () => ev((label) => {
      const c = window.__nswpTest.controls, items = () => c.view().sections.flatMap((s) => s.items);
      if (!items().some((i) => i.id === "door-travel")) c.run(items().find((i) => i.id.startsWith("door-detail:") && i.label === label)?.id);
      return new Promise((ok) => setTimeout(() => (c.run("door-travel"), ok()), 300));
    }, "World 0"),
    "Home": () => run("home"),
    "the main place": () => run("main"),
    "a link to a world": () => ev(() => window.__forge.it().kit.visitWorld("https://world-1.example/", "World 1")),
  };
  const here = () => page.url().startsWith(origin);
  const state = () => ev(() => ({ leaving: window.__nswpTest.state.leaving ?? false, crossing: window.__nswpTest.crossing(), exploring: window.__forge.it().playing, menu: window.__nswpTest.hud.open, at: window.__nswpTest.where() })).catch(() => null);
  const shot = (name) => process.env.SHOTS && (mkdirSync(process.env.SHOTS, { recursive: true }), page.screenshot({ path: join(process.env.SHOTS, `forge-leave-asks-${device}-${name}.png`) }));
  const gone = (ms = 15000) => until(() => page.url().startsWith(CLIENT), ms);
  return { page, ctx, ev, until, settled, errors, browserAsked, keep, asked, answer, ways, here, state, shot, gone, vr };
};

try {
  for (const device of chosen.length ? chosen : ["desk", "intense", "headset"]) {
    const n = (s) => `${device}: ${s}`, errors = [], browserAsked = [];
    let f = await open(device);
    const next = async () => { errors.push(...f.errors); browserAsked.push(...f.browserAsked); await f.ctx.close(); f = await open(device); };
    try {
      if (device !== "intense") {
        // Every way asks, and Stay stays.
        await f.keep(false);
        for (const [name, go] of Object.entries(f.ways)) {
          await go();
          const up = await f.until(async () => !!(await f.asked()), 4000), q = await f.asked().catch(() => null);
          check(n(`${name}: it asks`), up && q.why === WHY && (f.vr ? !!q.stay && !!q.go : q.words === `${WHY} Go anyway? Stay Go` && q.first === "Stay"), { q, url: f.page.url() });
          if (name === "Home") { await f.page.waitForTimeout(600); await f.shot("asks"); }
          await f.answer("stay");
          await f.page.waitForTimeout(700);
          const s = await f.state();
          check(n(`${name}: "Stay" stays, and nothing is left behind`), f.here() && !(await f.asked()) && s && !s.leaving && s.crossing === "none", s);
        }
        // A world's own sentence stands in the kit's place.
        await f.ev(() => { const it = window.__forge.it(); it.__was = it.leavingCosts; it.leavingCosts = () => "Your save is still on its way."; });
        await f.ways.Home();
        check(n("a sentence of the world's own is the reason"), await f.until(async () => (await f.asked())?.why === "Your save is still on its way.", 4000), await f.asked());
        if (!f.vr) { await f.page.keyboard.press("Escape"); check(n("Escape stays"), await f.until(async () => !(await f.asked()), 2000) && f.here() && !(await f.state()).menu, await f.state()); }
        else { await f.answer("stay"); await f.until(async () => !(await f.asked()), 2000); }
        await f.ev(() => { const it = window.__forge.it(); it.leavingCosts = it.__was; });
        // Kept by the time they answer: "Go" simply goes.
        await f.ways["the menu's door"]();
        await f.until(async () => !!(await f.asked()), 4000);
        await f.keep(true);
        await f.page.waitForTimeout(1000);
        check(n("kept meanwhile: nothing goes without a press"), f.here() && !!(await f.asked()), await f.state());
        await f.answer("go");
        check(n("and \"Go\" goes"), await f.gone(), f.page.url());
        await next();
        // Not kept, and gone with anyway.
        await f.keep(false);
        await f.ways.Home();
        await f.until(async () => !!(await f.asked()), 4000);
        await f.answer("go");
        check(n("Home with something not kept: \"Go\" goes"), await f.gone(), f.page.url());
        await next();
        // Everything kept: no question.
        await f.keep(true);
        await f.ways["the menu's door"]();
        check(n("with everything kept, the menu's door just goes"), await f.gone(), { url: f.page.url(), q: await f.asked().catch(() => null) });
        await next();
      }
      // On foot, while trying out the map: the middle of the door, from a metre and a half before it.
      await f.ev(() => window.__forge.it().explore(true)); await f.settled();
      await f.keep(false);
      const door = await f.ev(() => window.__nswpTest.hall().standing.find((d) => d.label === "World 0").at), mid = await f.ev(() => { const s = window.__nswpTest.hall().standing; return s.reduce((a, g) => a + g.at[0], 0) / s.length; });
      const side = Math.sign(mid - door[0]);
      await f.ev(([x, z]) => window.__nswpTest.teleport(x, z), [door[0] + side * 1.5, door[2]]);
      await f.ev((a) => window.__nswpTest.face(a, 0), side * 90);
      await f.page.waitForTimeout(400);
      if (device === "intense") { await f.page.mouse.move(500, 700); await f.page.mouse.down(); await f.page.mouse.up(); await f.until(() => f.ev(() => !!document.pointerLockElement), 4000); await f.ev((a) => window.__nswpTest.face(a, 0), side * 90); }
      const locked = await f.ev(() => !!document.pointerLockElement);
      const walk = (on) => f.vr ? f.ev((v) => window.__xr.controllers.left.updateAxes("thumbstick", 0, v), on ? -1 : 0) : on ? f.page.keyboard.down("KeyW") : f.page.keyboard.up("KeyW");
      await walk(true);
      const met = await f.until(async () => !!(await f.asked()), 8000);
      await f.page.waitForTimeout(1200);
      const held = await f.state(), q = await f.asked().catch(() => null);
      await f.shot("on-foot");
      await walk(false);
      const front = held && (held.at[0] - door[0]) * side;
      check(n("walked into a door: it asks"), met && q?.why === WHY, { met, q, url: f.page.url() });
      check(n("they stand in front of it, the walk held, and nothing covers them"), front > 1.1 && front < 1.6 && held.crossing === "none" && !held.leaving, { front, held });
      // In a headset it hangs between them and the door, never behind it.
      if (f.vr) check(n("the question hangs in front of the door"), (q.stay[0] - door[0]) * side > 0.1 && (q.go[0] - door[0]) * side > 0.1, { q, door });
      check(n("still exploring, with no menu over it"), held?.exploring && !held.menu, held);
      if (device === "intense") check(n("the mouse was the world's, and is theirs to answer with"), locked && !(await f.ev(() => !!document.pointerLockElement)), { locked });
      await f.answer("stay");
      await f.page.waitForTimeout(800);
      const stayed = await f.state();
      check(n("\"Stay\": there still, and not taken through"), f.here() && !(await f.asked()) && !stayed.leaving && stayed.crossing === "none" && (stayed.at[0] - door[0]) * side > 0.3, stayed);
      // The keys are given back: walked in again, it asks again.
      if (device === "intense") { await f.page.mouse.down(); await f.page.mouse.up(); await f.page.waitForTimeout(400); await f.ev((a) => window.__nswpTest.face(a, 0), side * 90); }
      await walk(true);
      const again = await f.until(async () => !!(await f.asked()), 8000);
      await walk(false);
      check(n("walked in again, it asks again"), again, await f.state());
      await f.answer("go");
      check(n("\"Go\" takes them through"), await f.gone(), { url: f.page.url(), s: await f.state() });
      errors.push(...f.errors); browserAsked.push(...f.browserAsked);
      check(n("the browser's own question never came as well"), !browserAsked.length, browserAsked);
      check(n("no page errors"), !errors.length, errors);
    } catch (e) { bad++; console.log("STOPPED", device, String(e.stack ?? e).slice(0, 700)); } finally { await f.ctx.close(); }
  }
} finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
