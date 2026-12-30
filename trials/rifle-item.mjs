// The rifle as an item (scripts/rifle-model.mjs), walked in a scripted Chrome before anybody has signed it.
//
//   desk     The Forge's guard quarters (?tour=guard): it lies on the desk; pressed, it is in hand and the desk is empty;
//            fired, counted down, aimed, reloaded, emptied; put away, it lies there again.
//   looks    Pictures to judge by: the rifle, the dart blaster and the brass lantern in hand in the guard quarters; its marks on
//            each thing it can strike there, the laser's dot near; a tracer in flight by day (the Forge's own land) and by night
//            (the Grove), with the page's clock slowed for the picture, and the dot far off.
//   phone    The same on a phone: a tap on it, Fire and Reload there, and where it stands in the view.
//   headset  The same in a made-up Quest 3 (iwer): taken off the desk with the left hand's grip, held in that hand, moved to
//            the other by taking it, fired with the trigger, reloaded with B.
//   doors    In the Bag, out of the Grove through its door, by way of the Airlock, to the Gallery and on through the Gallery's own door to the next
//            world built here: in hand on the other side of each, and fired there.
//   others   Two visitors in the Grove's room: what one sees of the other holding it, from the side, aimed and mid-reload;
//            and a body of the world's own four metres off, struck by a shot, that fires one back.
//
// What is real: this checkout's Forge, Grove, Gallery and Workshop as built, their own content rules, the kit in them,
// and the rifle's model, sounds and script from sites/items. `desk`, `phone` and `headset` try the unsigned description on
// this machine (`__nswpTrial.trying`), as a maker would. That is never put in a bag or said to a room, so `doors` and `others`
// use the same description signed by a key made for this run, never the publisher's, with a made-up bag.
// Stand-ins: every relay (this script), the headset, and the sites' addresses: a door's real address is answered with
// a page that goes on to the same place under .localhost, where a trial's bag is allowed. Nothing leaves this machine.
//
// The Forge is built with the live one's switches: without them the guard quarters don't open.
//   node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --cost-changes --build-mode --library --library-destination --library-furniture --read-survey-van --cast; node scripts/build-sites.mjs grove gallery workshop airlock
//   npm run trial -- trials/rifle-item.mjs [desk phone headset doors others]
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, JOIN_ROOM, ROOT, SEALED, SHOTS, fulfill, siteRules } from "./lib.mjs";

setTimeout(() => { console.error("rifle-item: gave up after 14 minutes"); process.exit(2); }, 14 * 60_000).unref();
const PARTS = ["desk", "looks", "phone", "headset", "doors", "others"];
const parts = process.argv.slice(2).filter((a) => a === "cost" || PARTS.includes(a));
const asked = parts.length ? parts : PARTS;
const core = await import(`${ROOT}/packages/core/dist/index.js`);
const { SHOOTS } = await import(`${ROOT}/scripts/rifle-model.mjs`);
const ITEMS = join(ROOT, "sites", "items");
const item = ["drafts.json", "items.json"].flatMap((f) => JSON.parse(readFileSync(join(ITEMS, f), "utf8"))).find((i) => i.d === "rifle");
const TRIED = `37303:${"0".repeat(64)}:rifle`;
const RIFLE = core.finalizeEvent(core.buildItem({ ...item, now: Math.floor(Date.now() / 1000) }), new Uint8Array(createHash("sha256").update("rifle-item stand-in maker").digest()));
const COORD = `${RIFLE.kind}:${RIFLE.pubkey}:rifle`;
const FULL = `${SHOOTS.count} / ${SHOOTS.count}`;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".wasm": "application/wasm" };
const IWER = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
const AIRLOCK = join(ROOT, "sites", "airlock", "dist");
const shots = join(SHOTS, "rifle-item");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  console.log(`${ok ? "ok   " : "FAIL "}${name}${ok ? "" : `: ${JSON.stringify(got ?? null)}`}`);
  if (!ok) fail.push(name);
};
const said = (name, what) => { results[name] = what; console.log(`     ${name}: ${JSON.stringify(what)}`); };

const relay = [RIFLE];
const subs = new Set();
const matches = (f, e) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.authors || f.authors.includes(e.pubkey)) && (!f.since || e.created_at >= f.since) && Object.entries(f).every(([k, v]) => !k.startsWith("#") || e.tags.some((t) => t[0] === k.slice(1) && v.includes(t[1])));

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });

async function visit(url, { trial, headset = false, phone = false, quiet = false } = {}) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, serviceWorkers: "block", viewport: phone ? { width: 390, height: 844 } : { width: 1100, height: 700 }, ...(phone ? { hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : {}) });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.addInitScript((t) => {
    if (location.hostname.endsWith(".localhost")) window.__nswpTrial = t;
    if (!matchMedia("(pointer: coarse)").matches) { const media = window.matchMedia.bind(window); window.matchMedia = (q) => (/pointer:\s*fine/.test(q) ? media("all") : media(q)); }
  }, trial);
  // What goes out to the ears, as it leaves the page: its highest moment since it was last asked.
  // The page's own scenes, as three tells its developers' tools of them.
  await ctx.addInitScript(() => {
    window.__scenes = new Set();
    window.__THREE_DEVTOOLS__ = Object.assign(new EventTarget(), {});
    window.__THREE_DEVTOOLS__.addEventListener("observe", (e) => { if (e.detail?.isScene) window.__scenes.add(e.detail); });
  });
  await ctx.addInitScript(() => {
    const connect = AudioNode.prototype.connect, data = new Float32Array(32768);
    let ear = null, most = 0;
    AudioNode.prototype.connect = function (to, ...rest) {
      if (to instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        if (!ear) {
          ear = this.context.createAnalyser();
          ear.fftSize = 32768;
          setInterval(() => { ear.getFloatTimeDomainData(data); for (const x of data) most = Math.max(most, Math.abs(x)); }, 250);
        }
        if (ear.context === this.context) connect.call(this, ear);
      }
      return connect.call(this, to, ...rest);
    };
    window.__peak = () => { const was = most; most = 0; return { peak: Math.round(was * 1000) / 1000, db: Math.round(200 * Math.log10(was || 1e-6)) / 10, state: ear?.context.state ?? null }; };
  });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.onMessage((raw) => {
    let m;
    try { m = JSON.parse(String(raw)); } catch { return; }
    if (m[0] === "EVENT") {
      if (!(m[1].kind >= 20000 && m[1].kind < 30000)) relay.push(m[1]);
      ws.send(JSON.stringify(["OK", m[1].id, true, ""]));
      for (const s of subs) if (s.filters.some((f) => matches(f, m[1]))) try { s.ws.send(JSON.stringify(["EVENT", s.id, m[1]])); } catch { /* gone */ }
    } else if (m[0] === "REQ") {
      const filters = m.slice(2);
      for (const e of relay) if (filters.some((f) => matches(f, e))) ws.send(JSON.stringify(["EVENT", m[1], e]));
      ws.send(JSON.stringify(["EOSE", m[1]]));
      subs.add({ ws, id: m[1], filters });
    } else if (m[0] === "CLOSE") for (const s of subs) if (s.ws === ws && s.id === m[1]) subs.delete(s);
  }));
  await ctx.route("**/*", (route) => {
    const at = new URL(route.request().url());
    if (["data:", "blob:"].includes(at.protocol)) return route.continue();
    const [, site, end] = /^([a-z]+)\.(localhost|bitblocks\.network)$/.exec(at.hostname) ?? [];
    if (/^\/items\/[0-9a-f]{64}\.[a-z0-9]+$/.test(at.pathname)) {
      const file = join(ITEMS, "models", at.pathname.slice(7));
      return existsSync(file) ? fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: { "access-control-allow-origin": "*" }, body: readFileSync(file) }) : fulfill(route, { status: 404, body: "" });
    }
    // The Airlock every door of ours goes through, as built; and a place's own file, which it reads before it says where a door leads.
    if (at.origin === "https://portal.bitblocks.network" && at.pathname.startsWith("/go/")) {
      const on = normalize(join(AIRLOCK, at.pathname === "/go/" ? "index.html" : at.pathname.slice(4)));
      return on.startsWith(AIRLOCK) && existsSync(on) ? fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(AIRLOCK)(at.pathname), body: readFileSync(on) }) : fulfill(route, { status: 404, body: "" });
    }
    const wellKnown = site && end !== "localhost" && at.pathname.startsWith("/.well-known/") && join(ROOT, "sites", site, "dist", at.pathname);
    if (wellKnown && existsSync(wellKnown)) return fulfill(route, { status: 200, contentType: TYPES[".json"], headers: { "access-control-allow-origin": "*" }, body: readFileSync(wellKnown) });
    const dist = site && join(ROOT, "sites", site, "dist");
    if (!dist || !existsSync(dist)) return route.abort();
    if (end !== "localhost") return route.request().isNavigationRequest() ? fulfill(route, { status: 200, contentType: TYPES[".html"], body: `<!doctype html><script>location.replace("https://${site}.localhost" + location.pathname + location.search + location.hash)</script>` }) : route.abort();
    const on = normalize(join(dist, at.pathname.endsWith("/") ? `${at.pathname}index.html` : at.pathname));
    if (!on.startsWith(dist) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(dist)(at.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => { if (/Shader Error|program not valid|part of the world stopped|^(Type|Reference|Range)Error/.test(m.text()) || (m.type() === "error" && /items\/|Content Security/.test(m.text()))) errors.push(m.text().replace(/\s+/g, " ").slice(0, 300)); });
  const ev = (fn, arg) => page.evaluate(fn, arg);
  const until = async (ask, ms = 20000, every = 100) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(every); } };
  const v = {
    ctx, page, errors, ev, until,
    play: () => ev(() => window.__nswpTest.play()),
    words: () => ev(() => window.__nswpTest.play()?.words ?? null),
    shot: (name, clip) => page.screenshot({ path: join(shots, `${name}.png`), ...(clip ? { clip } : {}) }),
    ready: () => until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 120000),
    pressKey: async (side, id, ms = 120) => { await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 1), [side, id]); await page.waitForTimeout(ms); await ev(([s, b]) => window.__xr.controllers[s].updateButtonValue(b, 0), [side, id]); await page.waitForTimeout(150); },
    done: async (name) => { check(`${name}: no page errors`, errors.length === 0, errors); await ctx.close(); },
  };
  await page.goto(url, { waitUntil: "load", timeout: 120000 });
  if (!quiet) check(`${url} opens`, !!(await v.ready()), errors);
  return v;
}

/** One part of the trial. One that breaks off is said, and the next goes on. */
const part = async (name, walk) => { if (asked.includes(name)) try { await walk(); } catch (e) { check(`${name}: walked to its end`, false, String(e.message).split("\n")[0]); } };
const GUARD = "https://forge.localhost/?tour=guard";
const trying = { gate: true, trying: [item], itemsOffered: [TRIED] };
/** Whether the white dot in the middle of the view is shown: null where there is none, the mouse not looking round. */
const whiteDot = (v) => v.ev(() => { const d = [...document.querySelectorAll("div[aria-hidden]")].find((d) => /width: 6px; height: 6px/.test(d.style.cssText)); return d ? d.style.display !== "none" : null; });
/** What a look for the laser's dot goes through here: the world's shapes, and what three is asked of them in a second. */
const lookCosts = (v) => v.ev(async () => {
  const at = { shapes: 0, copies: 0, triangles: 0, own: 0 }, names = new Map(), protos = new Set();
  for (const s of window.__scenes ?? []) s.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.attributes.position) return;
    at.shapes++;
    at.copies += o.isInstancedMesh ? o.count : 0;
    at.triangles += ((o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
    if (Object.hasOwn(o, "raycast")) at.own++;
    for (let p = o; (p = Object.getPrototypeOf(p)); ) if (Object.hasOwn(p, "raycast")) { protos.add(p); break; }
  });
  // What of a beam shows here: the air, as the scene says it.
  at.air = [...(window.__scenes ?? [])].filter((s) => s.fog || s.userData.nswpBeams !== undefined).map((s) => ({ beams: s.userData.nswpBeams ?? null, density: s.fog?.density ?? null, near: s.fog?.near ?? null, far: s.fog?.far ?? null }));
  const kept = [...protos].map((p) => [p, p.raycast]);
  let within = false;
  for (const [p, was] of kept) p.raycast = function (...a) {
    if (within) return was.apply(this, a);
    within = true;
    const t = performance.now();
    try { return was.apply(this, a); } finally {
      within = false;
      const name = `${this.name || this.parent?.name || "?"}`.replace(/[0-9a-f]{40,}/, "#"), one = names.get(name) ?? [0, 0];
      names.set(name, [one[0] + performance.now() - t, one[1] + 1]);
    }
  };
  // The kit knows three's own way by its being the same function: patched after it has looked, both sides change together.
  await new Promise((r) => setTimeout(r, 1000));
  for (const [p, was] of kept) p.raycast = was;
  return { ...at, asked: [...names].sort((a, b) => b[1][0] - a[1][0]).slice(0, 12).map(([n, [ms, k]]) => `${n}: ${ms.toFixed(1)} ms, ${k}`), look: window.__nswpTest.play().lasersTake };
});
/** Whether this world makes the light of a flashlight held in it (`lightsLamps`): asked by turning it on for a moment. */
const lightsHere = (v) => v.ev(() => { const was = window.__nswpTest.lit().lamp, can = window.__nswpTest.lit("", { lamp: true }).lamp; window.__nswpTest.lit("", { lamp: was }); return can; });
const running = (v) => v.until(async () => (await v.play())?.script === "running", 20000);
const lies = (v) => v.ev(() => window.__nswpTest.thing("nswp-laid-rifle"));
/** In the guard quarters, a step from the desk, looking down at the rifle. */
const byTheDesk = async (v) => {
  await v.until(() => v.ev(() => window.__nswpTest.state["forge-ready"]), 90000);
  const there = await v.until(() => lies(v), 30000);
  check("the item lies on the desk", !!there, there);
  if (!there) return null;
  said("where it lies", there.world);
  const [x, , z] = there.world;
  await v.ev(([x, z]) => { window.__nswpTest.teleport(x + 0.15, z + 0.95); window.__nswpTest.face(8, -38); }, [x, z]);
  await v.page.waitForTimeout(1500);
  return there.world;
};
/** Pressed on it: once to be told it runs its maker's code, once more to hold it. (A first click at a desk may only take the mouse.) */
const onIt = async (v, press) => {
  for (let i = 0; i < 3 && (await lies(v)); i++) { await press(); await v.page.waitForTimeout(1200); }
};
const fireAt = async (v, how) => { const was = (await v.play()).sent; await how(); return v.until(async () => (await v.play()).sent > was, 3000, 30); };
/** Pictures at moments of its reload: the magazine down, away, the new one in, the bolt. */
const reloading = async (v, name, press, clip) => {
  await press();
  const from = Date.now();
  for (const at of [350, 800, 1250, 1800]) { await v.page.waitForTimeout(Math.max(0, at - (Date.now() - from))); await v.shot(`${name}-reload-${at}`, clip); }
  const took = await v.until(async () => ((await v.words())?.startsWith(FULL) ? Date.now() - from : null), 8000, 40);
  check(`${name}: reloaded in about ${SHOOTS.reload} s`, took >= SHOOTS.reload * 900 && took < SHOOTS.reload * 1000 + 1500, took);
};

await part("desk", async () => {
  const v = await visit(GUARD, { trial: trying });
  const at = await byTheDesk(v);
  if (at) {
    await v.shot("desk-1-lying");
    // Played as a game is: a first press gives the page the mouse, the mouse turns the view, and a click presses what the
    // dot in the middle is on. `look` is how far down it looks then, in degrees, by moving the mouse (0.0022 rad a pixel).
    const click = async () => { await v.page.mouse.down(); await v.page.mouse.up(); };
    let my = 350;
    const look = async (down) => { my = 350 + (down * Math.PI) / 180 / 0.0022; await v.page.mouse.move(550, my, { steps: 4 }); await v.page.waitForTimeout(300); };
    await v.page.mouse.move(550, my);
    await v.ev(() => window.__nswpTest.face(120, 0));
    await click();
    await v.page.waitForTimeout(800);
    check("desk: a first press gives the page the mouse", await v.ev(() => !!document.pointerLockElement), null);
    // On its body, by the grip: its base's own middle is bare desk, beside it.
    await v.ev(() => window.__nswpTest.face(18, -36));
    await v.page.waitForTimeout(300);
    said("desk: the item's base on the screen, the dot at 550, 350", await v.ev(() => window.__nswpTest.screenOf("nswp-laid-rifle")));
    await onIt(v, click);
    check("desk: pressed on the desk, it is in hand and its script runs", !!(await running(v)), await v.play());
    check("desk: and the desk is empty", (await lies(v)) === null, await lies(v));
    const lines = () => v.page.locator("[role=status], [role=log]").allInnerTexts().catch(() => []);
    said("desk: said after it was picked up", await lines());
    await v.shot("desk-2-desk-empty");
    await v.page.waitForTimeout(3500);
    said("desk: and four seconds on", await lines());
    await v.shot("desk-2b-four-seconds-on");
    await v.ev(() => window.__nswpTest.face(60, 0));
    await look(0);
    await v.page.waitForTimeout(800);
    await v.shot("desk-3-in-hand");
    said("desk: where it is in the view (px of 1100 x 700)", await v.ev(() => window.__nswpTest.heldOnView()));
    check("desk: thirty rounds", (await v.words()) === FULL, await v.words());
    const seen = [];
    await v.ev(() => window.__peak());
    for (let i = 0; i < 3; i++) { await click(); if (!i) await v.shot("desk-4-firing"); await v.page.waitForTimeout(220); seen.push(await v.words()); }
    const shown = await v.play();
    await v.page.waitForTimeout(500);
    const loud = await v.ev(() => window.__peak());
    said("desk: the loudest moment of three shots, as it leaves the page", loud);
    check("desk: at least 1 dB below full scale", loud.state !== "running" || loud.db <= -1, loud);
    said("desk: what the shots struck, and what was heard", { strikes: shown.strikes, heard: shown.heard });
    check("desk: heard: the shot, what it struck, its case", ["shot", "case"].every((x) => shown.heard.some((h) => h.startsWith(x))) && shown.heard.includes(shown.strikes?.last), shown.heard);
    check("desk: each press fires one, counted", JSON.stringify(seen) === JSON.stringify([1, 2, 3].map((n) => `${SHOOTS.count - n} / ${SHOOTS.count}`)), seen);
    check("desk: the white dot is there, the laser off", (await whiteDot(v)) === true, await whiteDot(v));
    await v.ev(() => window.__nswpTest.sight(true));
    await v.page.waitForTimeout(900);
    check("desk: aimed through its sight, no white dot", (await whiteDot(v)) === false, await whiteDot(v));
    await v.shot("desk-5-aimed");
    await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()));
    await v.shot("desk-6-aimed-firing");
    await v.ev(() => window.__nswpTest.sight(false));
    await v.page.waitForTimeout(700);
    // Its laser and its lamp, by their keys: the dot where the ring is, and over the last hit along the sights.
    await v.page.keyboard.press("t");
    await v.page.waitForTimeout(500);
    check("desk: T turns the laser on, with its dot on what is ahead", (await v.ev(() => window.__nswpTest.lit())).laser && (await v.play()).lasers[0]?.lands === true, (await v.play()).lasers);
    check("desk: the laser's dot is seen, and the white one gone", (await whiteDot(v)) === false, await whiteDot(v));
    await v.shot("desk-6b-laser");
    await v.ev(() => window.__nswpTest.sight(true));
    await v.page.waitForTimeout(900);
    await v.shot("desk-6c-laser-aimed");
    await v.ev(() => window.__nswpTest.sight(false));
    const lights = await lightsHere(v);
    await v.page.keyboard.press("f");
    await v.page.waitForTimeout(700);
    const both = await v.ev(() => window.__nswpTest.lit());
    check(lights ? "desk: F turns the flashlight on, and the laser stays" : "desk: no flashlight where nothing lights it, and the laser stays", both.lamp === lights && both.laser, both);
    await v.shot("desk-6d-both");
    said("desk: ms a picture to find where the laser ends", (await v.play()).lasersTake);
    await reloading(v, "desk", () => v.page.keyboard.press("r"));
    // As fast as anybody can press: what the shared limits let through, and that no round is lost to a refused press.
    const before = await v.play(), t0 = Date.now();
    while (Date.now() - t0 < 5000) { await v.ev(() => window.__nswpTest.itemUse()); await v.page.waitForTimeout(25); }
    const after = await v.play(), sent = after.sent - before.sent, left = parseInt(after.words);
    said("desk: the loudest moment of those", await v.ev(() => window.__peak()));
    said("desk: shots in 5 s of pressing as fast as this script can", { sent, words: after.words });
    check("desk: a press past the limit takes no round", /Reload/.test(after.words) || left === SHOOTS.count - sent, { sent, words: after.words });
    await v.until(async () => { if (/Reload/.test((await v.words()) ?? "")) return true; await v.ev(() => window.__nswpTest.itemUse()); return false; }, 30000, 60);
    check("desk: empty, it reloads by itself", /Reload/.test((await v.words()) ?? ""), await v.words());
    await v.ev(() => window.__nswpTest.hold(""));
    check("desk: put away, the white dot is back", !!(await v.until(() => whiteDot(v), 500, 30)), await whiteDot(v));
    check("desk: put away, its laser is gone", !!(await v.until(async () => (await v.play()).lasers.length === 0, 2000)), (await v.play()).lasers);
    check("desk: put away, it lies on the desk again", !!(await v.until(() => lies(v), 5000)), await v.play());
    await v.ev(() => window.__nswpTest.face(2, 0));
    await look(38);
    await v.page.waitForTimeout(700);
    await v.shot("desk-7-back");
  }
  await v.done("desk");
});

/** The clock the kit flies things by, a hundred times slower from now on, or as it was: a bullet is gone from a picture otherwise. */
const slowly = (v, on) => v.ev((on) => {
  window.__now ??= performance.now.bind(performance);
  const [real, at] = [window.__now, performance.now()], from = real();
  performance.now = () => at + (real() - from) * (on ? 0.004 : 1);
}, on);
const inFlight = async (v, name) => {
  // One that glows: of a full magazine every fourth, and the last three.
  for (let i = 0; i < 4; i++) {
    await v.page.waitForTimeout(260);
    if (i === 3) await slowly(v, true);
    await v.ev(() => window.__nswpTest.itemUse());
  }
  await v.page.waitForTimeout(1500);
  await v.shot(name);
  await v.page.waitForTimeout(3500);
  await v.shot(`${name}-later`);
  await slowly(v, false);
};

await part("looks", async () => {
  const more = JSON.parse(readFileSync(join(ITEMS, "items.json"), "utf8")).filter((i) => ["dart-blaster", "brass-lantern"].includes(i.d));
  const all = { gate: true, trying: [item, ...more], itemsOffered: [item, ...more].map((i) => TRIED.replace("rifle", i.d)) };
  const v = await visit(GUARD, { trial: all });
  const at = await byTheDesk(v);
  if (at) {
    for (const [d, yaw] of [["dart-blaster", 60], ["brass-lantern", 60], ["rifle", 60], ["rifle", 180]]) {
      const id = TRIED.replace("rifle", d);
      for (let i = 0; i < 2 && !(await v.ev((c) => window.__nswpTest.hold(c), id))?.ok; i++);
      await v.ev((yaw) => window.__nswpTest.face(yaw, -4), yaw);
      await v.page.waitForTimeout(4200);
      await v.shot(`looks-1-${d}-${yaw}`);
    }
    await running(v);
    // All round, high and low: what is struck, and where.
    const struck = new Map();
    for (const pitch of [-6, -28, 14]) for (let yaw = 0; yaw < 360; yaw += 24) {
      if (/Reload|^0/.test((await v.words()) ?? "")) await v.until(async () => (await v.words()) === FULL, 5000);
      await v.ev(([y, p]) => window.__nswpTest.face(y, p), [yaw, pitch]);
      await v.page.waitForTimeout(120);
      await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()));
      await v.page.waitForTimeout(150);
      const p = await v.play(), last = p.landings.at(-1);
      if (p.strikes && last) { const one = struck.get(p.strikes.last) ?? []; one.push({ yaw, pitch, at: last.at, object: last.object }); struck.set(p.strikes.last, one); }
    }
    said("looks: what was struck in the guard quarters", Object.fromEntries([...struck].map(([k, l]) => [k, [l.length, ...new Set(l.map((x) => x.object))]])));
    const [x0, z0] = await v.ev(() => window.__nswpTest.where());
    for (const [kind, list] of struck) {
      const one = list.find((x) => Math.hypot(x.at[0] - x0, x.at[2] - z0) > 1 && x.pitch > -20) ?? list[0];
      const [dx, dz] = [one.at[0] - x0, one.at[2] - z0], far = Math.hypot(dx, dz) || 1, near = Math.max(0, far - 1.6);
      await v.ev(([x, z, y, p]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(y, p); }, [x0 + (dx / far) * near, z0 + (dz / far) * near, (Math.atan2(-dx, -dz) * 180) / Math.PI, (Math.atan2(one.at[1] - 1.6, far - near) * 180) / Math.PI]);
      await v.page.waitForTimeout(300);
      await v.until(async () => (await v.words())?.includes("/"), 4000);
      await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()));
      await v.shot(`looks-2-${kind}-just-struck`);
      await v.page.waitForTimeout(900);
      // Looking a little aside, so that the dot in the middle doesn't cover it.
      await v.ev(([y, p]) => window.__nswpTest.face(y + 5, p + 3), [(Math.atan2(-dx, -dz) * 180) / Math.PI, (Math.atan2(one.at[1] - 1.6, far - near) * 180) / Math.PI]);
      await v.page.waitForTimeout(300);
      await v.shot(`looks-2-${kind}-mark`);
      // Where it is, whatever hides it: the marks drawn over everything for one picture.
      if (process.env.MARKS) {
        const last = (await v.play()).landings.at(-1);
        said(`looks: the mark on ${kind}`, { aimedAt: one.at, near: near.toFixed(2), last, was: one.object, marks: await v.ev(() => { let n = 0; for (const s of window.__scenes) s.traverse((o) => { if (o.isInstancedMesh && o.material?.customProgramCacheKey?.() === "nswp-mark") { n++; o.material.depthTest = false; o.renderOrder = 999; o.material.needsUpdate = true; } }); return n; }) });
        await v.page.waitForTimeout(600);
        await v.shot(`looks-2-${kind}-mark-over-all`);
        await v.ev(() => { for (const s of window.__scenes) s.traverse((o) => { if (o.isInstancedMesh && o.material?.customProgramCacheKey?.() === "nswp-mark") { o.material.depthTest = true; o.renderOrder = 0; o.material.needsUpdate = true; } }); });
      }
    }
    await v.ev(() => window.__nswpTest.lit("", { laser: true }));
    await v.page.waitForTimeout(500);
    said("looks: the dot near", (await v.play()).lasers);
    said("looks: what a look goes through in the guard quarters", await lookCosts(v));
    await v.shot("looks-3-dot-near");
  }
  await v.done("looks: the guard quarters");
  for (const [url, name, face] of [["https://forge.localhost/?example=highlands", "day", [0, 2]], ["https://grove.localhost/", "night", [0, 5]]]) {
    const w = await visit(url, { trial: all });
    await w.until(() => w.ev(() => window.__nswpTest.state["forge-ready"] ?? !location.hostname.startsWith("forge")), 90000);
    for (let i = 0; i < 2 && !(await w.ev((c) => window.__nswpTest.hold(c), TRIED))?.ok; i++);
    check(`looks: held by ${name}`, !!(await running(w)), await w.play());
    await w.ev(([y, p]) => window.__nswpTest.face(y, p), face);
    await w.page.waitForTimeout(3500);
    await inFlight(w, `looks-4-tracer-${name}`);
    await w.ev(([y]) => { window.__nswpTest.face(y, -1.5); window.__nswpTest.lit("", { laser: true }); }, face);
    await w.page.waitForTimeout(900);
    said(`looks: what a look goes through, by ${name}`, await lookCosts(w));
    said(`looks: the dot far, by ${name}`, { lasers: (await w.play()).lasers, ms: (await w.play()).lasersTake });
    await w.shot(`looks-5-dot-far-${name}`);
    await w.ev(([y]) => window.__nswpTest.face(y, 70), face);
    const up = Date.now();
    await w.until(async () => (await w.play()).lasers[0]?.lands === false, 3000);
    said(`looks: ms until the dot has left the air, by ${name}`, Date.now() - up);
    check(`looks: the laser at the sky by ${name}, the white dot is back`, (await w.play()).lasers[0]?.lands === false && (await whiteDot(w)) !== false, { lasers: (await w.play()).lasers, dot: await whiteDot(w) });
    await w.ev(([y]) => window.__nswpTest.face(y, -1.5), face);
    await w.ev(() => window.__nswpTest.sight(true));
    await w.page.waitForTimeout(900);
    await w.shot(`looks-5-dot-far-${name}-aimed`);
    await w.done(`looks: ${name}`);
  }
});

// Only when asked for by its name, of a page built with NSWP_MINIFY=0: which functions the looks for a laser's dot spend their time in.
await part("cost", async () => {
  for (const url of [GUARD, "https://forge.localhost/?example=highlands", "https://grove.localhost/"]) {
    const v = await visit(url, { trial: trying });
    await v.until(() => v.ev(() => window.__nswpTest.state["forge-ready"] ?? !location.hostname.startsWith("forge")), 90000);
    for (let i = 0; i < 2 && !(await v.ev((c) => window.__nswpTest.hold(c), TRIED))?.ok; i++);
    await running(v);
    await v.ev(() => { window.__nswpTest.face(0, -1.5); window.__nswpTest.lit("", { laser: true }); });
    // The highlands go on making their land for a while.
    await v.page.waitForTimeout(16000);
    // How long finding it takes in each picture, standing still and turning a quarter round in a second; and how far the
    // dot is from the middle of the view meanwhile, in degrees, where it has something to lie on.
    const still = (await v.play()).lasersTake;
    const trail = await v.ev(() => new Promise((done) => {
      let camera = null;
      for (const s of window.__scenes ?? []) s.traverse((n) => { if (n.isPerspectiveCamera && !camera) camera = n; });
      const from = performance.now(), off = [];
      let last = from, longest = 0;
      const next = () => {
        const t = (performance.now() - from) / 1000;
        longest = Math.max(longest, performance.now() - last), last = performance.now();
        const dot = window.__nswpTest.play().lasers[0];
        if (dot?.lands && camera && t > 0.3) {
          const e = camera.matrixWorld.elements, to = dot.at.map((x, i) => x - e[12 + i]), long = Math.hypot(...to);
          off.push((Math.acos(Math.min(1, -(to[0] * e[8] + to[1] * e[9] + to[2] * e[10]) / long)) * 180) / Math.PI);
        }
        window.__nswpTest.face(t * 90, -1.5);
        if (t < 4) requestAnimationFrame(next);
        else done({ pictures: off.length, usual: off.sort((a, b) => a - b)[off.length >> 1] ?? null, most: off.at(-1) ?? null, "ms between pictures, at the most": Math.round(longest) });
      };
      requestAnimationFrame(next);
    }));
    // One and the same sum, once a picture: how much slower than itself a page is here, by what else the machine does.
    const sum = await v.ev(async () => {
      const took = [];
      for (let i = 0; i < 80; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const t = performance.now();
        for (let k = 0, x = 0; k < 3e4; k++) x = Math.sin(x + k);
        took.push(performance.now() - t);
      }
      took.sort((a, b) => a - b);
      return { least: took[0], usual: took[40], "9 in 10": took[72], most: took[79] };
    });
    said(`cost: ms a picture at ${url}`, { "the same sum": sum, still, turning: (await v.play()).lasersTake, "degrees off, turning 90 a second": trail });
    await v.ev(() => window.__nswpTest.face(0, -1.5));
    const tool = await v.ctx.newCDPSession(v.page);
    await tool.send("Profiler.enable");
    await tool.send("Profiler.setSamplingInterval", { interval: 200 });
    await tool.send("Profiler.start");
    const pictures = await v.ev(() => new Promise((done) => { const from = performance.now(); let n = 0; const next = () => (n++, performance.now() - from < 4000 ? requestAnimationFrame(next) : done(n)); requestAnimationFrame(next); }));
    const { profile } = await tool.send("Profiler.stop");
    const byId = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map(), spent = new Map();
    profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0) / 1000));
    const walk = (n, path) => {
      const here = n.callFrame.functionName || `(${n.callFrame.lineNumber}:${n.callFrame.columnNumber})`, on = path || here === "drawLasers" ? [...(path ?? []), here] : null;
      if (on) spent.set(on.slice(-3).join(" < "), (spent.get(on.slice(-3).join(" < ")) ?? 0) + (self.get(n.id) ?? 0));
      for (const id of n.children ?? []) walk(byId.get(id), on);
    };
    walk(profile.nodes[0], null);
    said(`cost: ms in 4 s under drawLasers at ${url}`, { all: Math.round([...spent.values()].reduce((a, b) => a + b, 0)), pictures, "ms a picture": Math.round(([...spent.values()].reduce((a, b) => a + b, 0) / pictures) * 100) / 100, look: (await v.play()).lasersTake, by: [...spent].sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, ms]) => `${k}: ${ms.toFixed(1)}`) });
    await v.done("cost");
  }
});

await part("phone", async () => {
  const v = await visit(GUARD, { trial: trying, phone: true });
  if (await byTheDesk(v)) {
    await v.shot("phone-1-lying");
    // On its body: the middle of its base is bare desk, to the right of it.
    const [x, y] = await v.ev(() => window.__nswpTest.screenOf("nswp-laid-rifle"));
    await onIt(v, () => v.page.touchscreen.tap(x - 75, y - 15));
    check("phone: tapped on the desk, it is in hand and its script runs", !!(await running(v)), await v.play());
    await v.ev(() => window.__nswpTest.face(60, 0));
    await v.page.waitForTimeout(1200);
    await v.shot("phone-2-in-hand");
    const box = await v.ev(() => window.__nswpTest.heldOnView());
    said("phone: where it is in the view (px of 390 x 844)", box);
    check("phone: it stands clear of the dot in the middle", box && (box.x > 199 || box.y > 426), box);
    const fire = v.page.getByRole("button", { name: "Fire", exact: true }).first(), reload = v.page.getByRole("button", { name: "Reload", exact: true }).first();
    check("phone: Fire and Reload are there", (await v.until(() => fire.isVisible(), 5000)) && (await reload.isVisible()), null);
    await fire.tap();
    await v.page.waitForTimeout(300);
    check("phone: a tap fires one", (await v.words()) === `${SHOOTS.count - 1} / ${SHOOTS.count}`, await v.words());
    const lamps = v.page.getByRole("button", { name: /^(Light|Laser|Both): (on|off)$/ }).first();
    check("phone: one button for its lamp and laser", !!(await v.until(() => lamps.isVisible(), 3000)), null);
    await lamps.tap();
    await v.page.waitForTimeout(400);
    const lit = await v.ev(() => window.__nswpTest.lit());
    const first = (await lightsHere(v)) ? "lamp" : "laser";
    check(`phone: a tap on it turns the ${first} on first`, lit[first] && !lit[first === "lamp" ? "laser" : "lamp"], lit);
    await v.shot("phone-2b-lamp");
    await reload.tap();
    await v.page.waitForTimeout(800);
    await v.shot("phone-3-reloading");
    check("phone: reloaded", !!(await v.until(async () => (await v.words()) === FULL, 8000)), await v.words());
    await v.page.setViewportSize({ width: 844, height: 390 });
    await v.page.waitForTimeout(1500);
    await v.shot("phone-4-on-its-side");
  }
  await v.done("phone");
});

/** Her hands before her as somebody holds a rifle: the one that holds it at the right (or left) of the chest, the other ahead of it. */
const handsUp = (v, main) => v.ev((main) => {
  const d = window.__xr, s = main === "right" ? 1 : -1, other = main === "right" ? "left" : "right";
  d.controllers[main].position.set(0.1 * s, 1.36, -0.3);
  d.controllers[main].quaternion.set(-0.087, 0, 0, 0.996);
  d.controllers[other].position.set(0.02 * s, 1.35, -0.62);
  d.controllers[other].quaternion.set(-0.087, 0, 0, 0.996);
}, main);
const intoHeadset = async (v) => {
  await v.ev(() => window.__nswpTest.controls.run("vr"));
  return v.until(() => v.ev(() => window.__nswpTest.state.xr === "presenting"), 30000);
};

await part("headset", async () => {
  const v = await visit(GUARD, { trial: trying, headset: true });
  const at = await byTheDesk(v);
  if (at) {
    check("headset: in the made-up headset", !!(await intoHeadset(v)), null);
    await v.ev(() => window.__xr.position.set(0, 1.6, 0));
    await v.ev(([x, z]) => { window.__nswpTest.teleport(x, z + 0.55); window.__nswpTest.face(0, 0); }, [at[0], at[2]]);
    await v.page.waitForTimeout(1200);
    await v.shot("headset-1-before-the-desk");
    // The left hand goes to it, as the kit says where it is from where she stands.
    const reach = async () => {
      const local = (await lies(v))?.local;
      if (!local) return false;
      await v.ev((p) => { window.__xr.controllers.left.position.set(p[0], p[1] + 0.03, p[2]); window.__xr.controllers.left.quaternion.set(-0.38, 0, 0, 0.925); window.__xr.controllers.right.position.set(0.3, 0.9, 0.05); }, local);
      await v.page.waitForTimeout(500);
      await v.pressKey("left", "squeeze", 250);
      await v.page.waitForTimeout(700);
      return !(await lies(v));
    };
    for (let i = 0; i < 2 && !(await reach()); i++);
    check("headset: taken off the desk by hand, its script runs", !!(await running(v)), await v.play());
    check("headset: and the desk is empty", (await lies(v)) === null, await lies(v));
    const side = () => v.ev(() => window.__nswpTest.ownHeld?.()?.hand ?? null);
    said("headset: how it is held", await v.ev(() => window.__nswpTest.ownHeld?.() ?? null));
    await v.ev(() => window.__nswpTest.face(60, 0));
    await handsUp(v, "left");
    await v.page.waitForTimeout(1500);
    await v.shot("headset-2-in-the-left-hand");
    said("headset: in the hand that took it", await side());
    await handsUp(v, "right");
    // The other hand takes it: at its grip.
    await v.ev(() => { const d = window.__xr; d.controllers.right.position.copy ? d.controllers.right.position.copy(d.controllers.left.position) : d.controllers.right.position.set(-0.02, 1.35, -0.62); });
    await v.page.waitForTimeout(400);
    await v.pressKey("right", "squeeze", 250);
    await handsUp(v, "right");
    await v.page.waitForTimeout(1500);
    said("headset: after the other hand took it", await v.ev(() => window.__nswpTest.ownHeld?.() ?? null));
    await v.shot("headset-3-in-the-right-hand");
    check("headset: the trigger fires one", !!(await fireAt(v, () => v.pressKey("right", "trigger"))), await v.play());
    await v.shot("headset-4-fired");
    // The free hand on its front grip: each press of that hand's trigger goes one round further.
    const front = await v.ev(() => { const g = window.__nswpTest.thing("laser")?.local; if (g) window.__xr.controllers.left.position.set(g[0] - 0.03, g[1] - 0.05, g[2] + 0.19); return g; });
    await v.page.waitForTimeout(500);
    const round = [], sentWas = (await v.play()).sent;
    for (let i = 0; i < 4; i++) { await v.pressKey("left", "trigger"); await v.page.waitForTimeout(250); const l = await v.ev(() => window.__nswpTest.lit()); round.push([l.lamp, l.laser].map(Number).join("")); if (i === (l.lamp ? 1 : 0) || (i === 1 && l.laser)) await v.shot("headset-4b-laser"); }
    check("headset: the front hand's trigger goes round what is lit here and off, and fires nothing", round.join() === ((await lightsHere(v)) ? "10,01,11,00" : "01,00,01,00") && (await v.play()).sent === sentWas, { round, front });
    // Up to the eye, once its tag has gone: the eye on the sights' line, a hand's width ahead of the stock's end, and the free
    // hand under the fore-end. The rifle is where the hand's ray says; its body's origin is read, and the hand moved by the rest.
    await v.until(async () => (await v.ev(() => window.__nswpTest.heldTag()?.k ?? 0)) === 0, 30000);
    await v.ev(() => { const d = window.__xr; d.controllers.right.position.set(0, 1.45, -0.35); d.controllers.right.quaternion.set(0, 0, 0, 1); d.controllers.left.quaternion.set(0, 0, 0.3827, 0.9239); });
    await v.page.waitForTimeout(700);
    const body = (await v.ev(() => window.__nswpTest.thing("gun")))?.local;
    if (body) await v.ev(([x, y, z]) => {
      const d = window.__xr, eye = [-0.0315, 1.6, 0], p = d.controllers.right.position;
      // The body turns about the shoulder: 6.9 cm under the line of sight, and 9.5 cm behind the eye.
      const by = [eye[0] - x, eye[1] - 0.069 - y, eye[2] + 0.095 - z];
      p.set(p.x + by[0], p.y + by[1], p.z + by[2]);
      d.controllers.left.position.set(eye[0] - 0.03, eye[1] - 0.15, eye[2] - 0.46);
    }, body);
    said("headset: its body's origin before it came up to the eye", body);
    await v.page.waitForTimeout(900);
    await v.shot("headset-5-up-to-the-eye");
    await handsUp(v, "right");
    await v.page.waitForTimeout(400);
    await reloading(v, "headset", () => v.pressKey("right", "b-button"));
  }
  await v.done("headset");
});

const bagged = { gate: true, has: [COORD] };
const takeUp = async (v) => {
  for (let i = 0; i < 2 && !(await v.ev((c) => window.__nswpTest.hold(c), COORD))?.ok; i++);
  return running(v);
};

await part("doors", async () => {
  const v = await visit("https://grove.localhost/", { trial: bagged });
  check("doors: held in the Grove, from the Bag", !!(await takeUp(v)), await v.play());
  check("doors: fired in the Grove", !!(await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()))), await v.play());
  await v.page.waitForTimeout(700);
  await v.shot("doors-1-grove");
  let was = "grove";
  for (let i = 2; i < 4; i++) {
    const doors = await v.ev(() => window.__nswpTest.doors().map((d) => d.to));
    const n = doors.findIndex((to) => to !== was && to !== "grove" && existsSync(join(ROOT, "sites", to, "dist")));
    check(`doors: a door on from ${was}`, n >= 0, doors);
    if (n < 0) break;
    const from = new URL(v.page.url()).hostname;
    void v.ev((n) => void window.__nswpTest.goThrough(n), n).catch(() => {});
    // The Airlock asks at the door, as on a first visit: Continue.
    await v.until(async () => { if (new URL(v.page.url()).pathname !== "/go/") return new URL(v.page.url()).hostname !== from; const go = v.page.locator("#continue"); if (await go.isVisible()) { if (i === 2) await v.shot("doors-airlock"); await go.click(); return true; } return false; }, 40000);
    const there = await v.until(() => { const h = new URL(v.page.url()).hostname; return h !== from && h.endsWith(".localhost") ? h : null; }, 40000);
    await v.ready();
    was = there?.split(".")[0];
    check(`doors: through the door to ${doors[n]}`, was === doors[n], { there, doors, at: v.page.url().slice(0, 90) });
    check(`doors: in hand in ${was}, its script running, unasked`, !!(await running(v)), await v.play());
    await v.page.waitForTimeout(1200);
    check(`doors: fired in ${was}`, !!(await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()))), await v.play());
    said(`doors: its count in ${was}`, await v.words());
    await v.page.waitForTimeout(600);
    await v.shot(`doors-${i}-${was}`);
    if (i === 3) {
      check(`doors: put away in ${was}`, (await v.ev(() => window.__nswpTest.hold(""))) && (await v.until(async () => !(await v.play())?.item, 5000)) !== null, await v.play());
      check(`doors: and taken out of the Bag again, fired`, !!(await takeUp(v)) && !!(await fireAt(v, () => v.ev(() => window.__nswpTest.itemUse()))), await v.play());
    }
  }
  await v.done("doors");
});

await part("others", async () => {
  const ada = await visit("https://grove.localhost/", { trial: bagged });
  const ben = await visit("https://grove.localhost/", { trial: { gate: true } });
  for (const v of [ada, ben]) await v.ev(JOIN_ROOM);
  const me = await ada.until(() => ada.ev(() => window.__nswpTest.selfKey()), 30000);
  check("others: both in the room", !!(await ben.until(async () => (await ben.ev(() => window.__nswpTest.roomInfo())).length === 1, 40000)), await ben.ev(() => window.__nswpTest.roomInfo()));
  check("others: Ada holds it", !!(await takeUp(ada)), await ada.play());
  const [sx, sz] = await ada.ev(() => window.__nswpTest.where());
  await ada.ev(([x, z]) => { window.__nswpTest.teleport(x, z + 3.5); window.__nswpTest.face(0, 0); }, [sx, sz]);
  await ada.page.waitForTimeout(500);
  const [ax, az] = await ada.ev(() => window.__nswpTest.where());
  const seen = await ben.until(() => ben.ev((k) => { const p = window.__nswpTest.roomInfo().find((p) => p.pubkey === k); return p?.holding || p?.held ? p : null; }, me), 40000);
  said("others: Ada as Ben's page has her", seen && { holding: seen.holding, held: seen.held });
  await ada.ev(() => window.__nswpTest.lit("", { laser: true, lamp: true }));
  const other = await ben.until(() => ben.ev((k) => { const l = window.__nswpTest.lit(k); const seen = window.__nswpTest.play().lasers; return l.laser && seen.length ? seen : null; }, me), 8000);
  check("others: Ben sees her laser on", other?.length === 1, other);
  const look = async (dx, dz, yaw, pitch, name) => { await ben.ev(([x, z, a, p]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(a, p); }, [ax + dx, az + dz, yaw, pitch]); await ben.page.waitForTimeout(1500); await ben.shot(name); };
  await look(1.7, -0.2, 90, -10, "others-1-from-the-right");
  await look(-1.7, -0.2, 270, -10, "others-2-from-the-left");
  await look(-0.9, -1.7, 208, -10, "others-3-from-the-front");
  await ben.ev(([x, z]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(90, -10); }, [ax + 1.7, az - 0.2]);
  await ada.ev(() => window.__nswpTest.itemUse());
  await ben.page.waitForTimeout(700);
  await ada.ev(() => window.__nswpTest.controls.run("item-second"));
  await ben.page.waitForTimeout(900);
  await ben.shot("others-4-reloading");
  await ben.done("others: Ben");
  // A body of the world's own, four metres ahead: it holds the same rifle.
  const [bx, bz] = [ax + 0.5, az - 4];
  const stood = await ada.ev(([c, x, z]) => window.__nswpTest.body("guard-1", [x, z], 180, c), [COORD, bx, bz]);
  check("others: a body of the world's stands with it", stood?.ok === true, stood);
  await ada.page.waitForTimeout(2500);
  await ada.until(async () => (await ada.words())?.startsWith(FULL), 6000);
  const middle = () => ada.ev(([a, p]) => window.__nswpTest.face(a, p), [(Math.atan2(-(bx - ax), 4) * 180) / Math.PI, (Math.atan2(1.15 - 1.6, 4) * 180) / Math.PI]);
  await middle();
  await ada.ev(() => window.__nswpTest.lit("guard-1", { laser: true }));
  await ada.page.waitForTimeout(500);
  said("others: the lasers Ada sees, hers and the body's", (await ada.play()).lasers);
  await ada.shot("others-5-a-body-with-it");
  const struck = async () => (await ada.play()).landings.filter((l) => l.on === "guard-1");
  await ada.ev(() => window.__nswpTest.sight(true));
  await ada.page.waitForTimeout(900);
  await ada.ev(() => window.__nswpTest.itemUse());
  check("others: her shot, aimed along the sights, strikes the body", !!(await ada.until(async () => (await struck()).length > 0, 4000, 30)), (await ada.play()).landings);
  await ada.shot("others-6-struck");
  await ada.ev(() => window.__nswpTest.sight(false));
  await ada.page.waitForTimeout(600);
  const health = (await ada.play()).health?.value;
  await ada.ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 1.1, z]), [ax, az]);
  await ada.page.waitForTimeout(30);
  await ada.shot("others-7-it-fires-back");
  const down = await ada.until(async () => { const h = (await ada.play()).health?.value; return h < health ? health - h : null; }, 5000, 30);
  check("others: it fires back, and one shot takes one health, as a dart does", down === SHOOTS.take, { health, down });
  // How fast a world's own body may go: the rifle's own rate, not the limit for people.
  const t0 = Date.now();
  let sent = 0;
  while (Date.now() - t0 < 1500) { if (await ada.ev(([x, z]) => window.__nswpTest.sendFor("guard-1", [x, 0, z]), [bx, bz + 9])) sent++; await ada.page.waitForTimeout(5); }
  said("others: shots in 1.5 s from the world's own body", sent);
  await ada.done("others: Ada");
});
await browser.close();
console.log(`pictures: ${shots}`);
if (fail.length) { console.error(`rifle-item: ${fail.length} failed: ${fail.join("; ")}`); process.exit(1); }
console.log("rifle-item: as expected");
