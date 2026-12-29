// The dev world (/dev/) in the Forge's own build, walked. After a build:
//   node --import tsx trials/forge-dev-world.mjs [desk|phone|headset]
// No server, and nothing leaves the browser: the Forge's address is answered from its build, with its own headers, and
// every other door's by a page that only says where it was asked to go. DIST selects the build, SHOTS where pictures go.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";
import { ENTRY, FIRST, fromHall, SPACING, turnOf } from "../sites/forge/src/dev-plan.ts";

const form = process.argv[2] ?? "desk", headset = form === "headset", phone = form === "phone";
const origin = "https://forge.bitblocks.network", dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), headers = siteRules(dist);
const shots = process.env.SHOTS ?? join(ROOT, "trials/.shots/dev-world");
mkdirSync(shots, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const MOST = { desk: 24, phone: 16, headset: 16 }[form];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } }) });
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") +
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => { window.__came = location.href; });
  const errors = [], went = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    if (url.origin !== origin) {
      if (!route.request().isNavigationRequest()) return route.abort();
      went.push(url.href);
      return fulfill(route, { contentType: "text/html", body: "<title>Elsewhere</title>" });
    }
    const file = resolve(dist, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(dist + sep) || !existsSync(file)) return route.abort();
    return fulfill(route, { headers: headers(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/net::ERR_FAILED|ERR_NAME_NOT_RESOLVED/.test(m.text())) errors.push(m.text()); });
  const ev = (fn, arg) => page.evaluate(fn, arg), wait = (fn, arg) => page.waitForFunction(fn, arg, { timeout: 60000 });
  const shot = (name) => page.screenshot({ path: join(shots, form + "-" + name + ".png") });
  const dev = async () => {
    await page.waitForURL((u) => u.pathname === "/dev/");
    await wait(() => window.__nswpTest?.state.ready && window.__nswpTest.state.dev?.settled);
    if (headset && await ev(() => window.__came.includes("#nswp="))) await wait(() => window.__nswpTest.state.xr === "presenting");
    await page.waitForTimeout(1500);
  };
  const forge = async (query) => {
    await page.waitForURL((u) => u.pathname + u.search === query);
    await wait(() => window.__nswpTest?.state["forge-ready"]);
    if (headset) assert.match(await ev(() => window.__came), /#nswp=/, "the session went along");
  };
  const settled = (active) => wait((active) => { const d = window.__nswpTest.state.dev; return d.active === active && d.settled; }, active);
  const run = async (id, text) => assert.ok(await ev(([id, text]) => window.__nswpTest.controls.run(id, text), [id, text]), id);
  const rows = (part) => ev((part) => window.__nswpTest.controls.view().sections.find((s) => s.id === "travel").items.filter((i) => i.id.startsWith(part)).map((i) => i.id), part);
  /** Forward, by the key, the stick or a finger's own way of it, until something is so. */
  const walk = async (until, ms = 9000) => {
    const go = (on) => headset ? ev((y) => window.__xr.controllers.left.updateAxes("thumbstick", 0, y), on ? -0.95 : 0) : page.keyboard[on ? "down" : "up"]("KeyW");
    await go(true);
    const end = Date.now() + ms;
    let done = false;
    while (!done && Date.now() < end) { done = await until(); if (!done) await page.waitForTimeout(60); }
    await go(false).catch(() => {});
    return done;
  };

  await page.goto(origin + "/dev/");
  await dev();
  assert.equal(await ev(() => document.querySelector('meta[name="robots"]').content), "noindex, nofollow");
  assert.match(headers("/dev/")["X-Robots-Tag"] ?? headers("/dev/")["x-robots-tag"] ?? "", /noindex/);
  const doors = await ev(() => window.__nswpTest.state["dev-doors"]);
  const halls = [...new Set(doors.map((d) => d.hall))], of = (hall) => doors.filter((d) => d.hall === hall);
  if (headset) { await run("vr"); await wait(() => window.__nswpTest.state.xr === "presenting"); await page.waitForTimeout(1500); }
  const seen = [];
  const count = async (name) => {
    const got = await ev(() => ({ ...window.__nswpTest.state.dev, ...window.__nswpTest.drawn() }));
    seen.push(name + ": " + got.gates + " doors, " + got.pictures + " full and " + got.softs + " soft pictures, " + got.calls + " draws, " + Math.round(got.triangles / 1000) + "k triangles");
    assert.ok(got.gates <= MOST, name + " stands " + got.gates + " doors");
    if (form !== "desk") assert.ok(got.pictures <= 4, name + " shows " + got.pictures + " pictures");
  };
  await count("entrance");
  await shot("entrance");

  // On foot from where they arrive into the middle hall.
  const start = await ev(() => window.__nswpTest.where());
  assert.ok(Math.hypot(start[0], start[1] - ENTRY) < 0.3, "they arrive at the entrance: " + start);
  assert.ok(await walk(async () => (await ev(() => window.__nswpTest.state.dev.active)) === 2, 15000), "walks into the middle hall");
  for (const [i, hall] of halls.entries()) {
    const [x, z] = fromHall(i, 0, 1.2);
    await ev(([x, z, yaw]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw); }, [x, z, (-turnOf(i) * 180) / Math.PI]);
    await settled(i);
    await page.waitForTimeout(2500);
    await count(hall);
    await shot("hall-" + hall);
    // Its last door, wherever the kit's limit has moved to.
    const [fx, fz] = fromHall(i, 0, -(FIRST + (Math.ceil(of(hall).length / 2) - 1) * SPACING) + 2.4);
    await ev(([x, z]) => window.__nswpTest.teleport(x, z), [fx, fz]);
    await page.waitForTimeout(2500);
    await count(hall + ", far end");
    if (i === 1) await shot("hall-" + hall + "-end");
    // Part of the way in, where the signs of the doors further on must not stand on one another.
    if (of(hall).length > 8) {
      await ev(([x, z]) => window.__nswpTest.teleport(x, z), fromHall(i, 0, -FIRST - SPACING * 1.4));
      await page.waitForTimeout(1200);
      await shot("hall-" + hall + "-inside");
    }
  }

  // The list: every door by hall, and by name.
  assert.equal((await rows("dev-door-")).length, doors.length);
  await run("dev-find", "palm");
  assert.deepEqual(await rows("dev-door-"), ["dev-door-palmbay640-2", "dev-door-speed-palmbay"]);
  await run("dev-find", "zzz");
  assert.deepEqual([await rows("dev-door-"), await rows("dev-none")], [[], ["dev-none"]]);
  await run("dev-all");
  assert.equal((await rows("dev-door-")).length, doors.length);
  await ev(() => { window.__nswpTest.teleport(0, 3); window.__nswpTest.face(0); });
  if (headset) await ev(() => {
    const left = window.__xr.controllers.left;
    left.position.set(.17, 1.24, -.43);
    left.quaternion.set(-.270598, -.653281, .270598, .653281);
  });
  await ev(() => window.__nswpTest.controls.signal("show:travel"));
  await page.waitForTimeout(1500);
  await shot("list");
  if (!phone && !headset) await page.keyboard.press("Escape");

  /** Up to a door from the middle of its hall and through it, as one walks: a door further in is walked to in the same hall. */
  const through = async (id) => {
    const door = doors.find((d) => d.id === id), i = halls.indexOf(door.hall), k = of(door.hall).indexOf(door), side = k % 2 ? 1 : -1;
    const [x, z] = fromHall(i, side * 0.4, -(FIRST + Math.floor(k / 2) * SPACING));
    const was = went.length;
    if (phone) return void run("dev-door-" + id);
    await ev(([x, z, yaw]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw); }, [x, z, (-turnOf(i) * 180) / Math.PI - side * 90]);
    await settled(i);
    await page.waitForTimeout(1200);
    const came = await ev(() => window.__came + performance.timeOrigin);
    assert.ok(await walk(async () => went.length > was || (await ev(() => window.__came + performance.timeOrigin).catch(() => "")) !== came || (await ev(() => window.__nswpTest.state.leaving).catch(() => true))), "walks through " + door.name);
  };
  const backAt = async (id) => {
    await dev();
    const [state, at, look] = await ev(() => [window.__nswpTest.state.dev, window.__nswpTest.where(), window.__nswpTest.headLook().yaw]);
    const door = doors.find((d) => d.id === id), i = halls.indexOf(door.hall), k = of(door.hall).indexOf(door);
    const [x, z] = fromHall(i, (k % 2 ? 1 : -1) * 2.2, -(FIRST + Math.floor(k / 2) * SPACING));
    assert.equal(state.back, id);
    assert.equal(state.active, i);
    assert.ok(Math.hypot(at[0] - x, at[1] - z) < 2, "beside " + id + ": " + at + " looking " + look);
  };
  /** Back by the page's address, as from a page with no way back of its own: a headset is put on again. */
  const anew = async () => {
    await page.goto(origin + "/dev/");
    if (!headset) return;
    await wait(() => window.__nswpTest?.state.ready);
    await run("vr");
    await wait(() => window.__nswpTest.state.xr === "presenting");
  };
  // One of each kind. A place of the Forge's, and back by its own row.
  await through("orchard");
  await forge("/?tour=orchard");
  await run("back-to-dev");
  await backAt("orchard");
  await shot("return");
  // A speed page, whose address has a query of its own.
  await through("speed-palmbay");
  await forge("/?example=palmbay640");
  if (headset) assert.equal(await ev(() => window.__nswpTest.state.xr), "presenting");
  await run("back-to-dev");
  await backAt("speed-palmbay");
  // The empty room, a page without the Forge.
  await through("empty-room");
  await page.waitForURL((u) => u.pathname === "/empty-room/");
  assert.equal(await page.locator('a[href="/dev/"]').count(), 1);
  await anew();
  await backAt("empty-room");
  // A world of ours with its listing, one with only an address, and the main place: all by the visitor's Airlock.
  for (const id of ["grove", "combatrig", "cyberspace", "preview-site"]) {
    const to = doors.find((d) => d.id === id).to;
    await through(id);
    await page.waitForURL((u) => u.origin !== origin);
    // The Airlock is told in the part of the address after #, which no server sees.
    const said = decodeURIComponent(page.url());
    assert.ok(said.includes(to.naddr ?? new URL(to.url).host), id + " went to " + said);
    if (id === "grove") assert.ok(said.includes(to.naddr));
    console.log(id + " → " + said.slice(0, 170));
    await anew();
    await backAt(id);
  }
  // A door from the list, in a hall that isn't lit just now.
  await run("dev-door-pump-together");
  await page.waitForURL((u) => u.search === "?example=pump-dusk");
  await wait(() => window.__nswpTest?.state.ready);
  await page.goto(origin + "/");
  await wait(() => window.__nswpTest?.state["forge-ready"]);

  // The one row in My Worlds, a drawing kept on the way, and "Back to Forge" to that drawing.
  const first = await ev(() => window.__nswpTest.state.forge.root);
  await run("fg-tab-lighting");
  await wait(() => window.__nswpTest.controls.run("fg-sky", "#102030"));
  await wait((root) => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.root !== root, first);
  const drawing = await ev(() => window.__nswpTest.state.forge.root);
  if (headset) {
    await run("vr");
    await wait(() => window.__nswpTest.state.xr === "presenting");
    await ev(() => {
      const left = window.__xr.controllers.left;
      left.position.set(.17, 1.24, -.43);
      left.quaternion.set(-.270598, -.653281, .270598, .653281);
    });
  }
  await ev(() => window.__nswpTest.controls.signal("show:my-worlds"));
  if (headset) await wait(() => window.__nswpTest.console.sheet.whereIs("Dev world"));
  await page.waitForTimeout(1200);
  await shot("my-worlds");
  if (headset) assert.ok(await ev(() => window.__nswpTest.console.pressLabelled("Dev world")));
  else if (!phone) await page.getByLabel("Forge worlds", { exact: true }).locator('[data-id="fg-dev"]').click();
  else await run("fg-dev");
  await dev();
  assert.equal(await ev(() => window.__nswpTest.state.dev.back), null, "from My Worlds they begin at the entrance");
  await run("back-to-forge");
  await page.waitForURL((u) => u.search === "?tour=return");
  await wait((root) => window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state.forge.root === root, drawing);
  assert.deepEqual(errors, []);
  console.log(seen.join("\n"));
  console.log("PASS · dev world, " + form + " · " + doors.length + " doors in " + halls.length + " halls, " + doors.filter((d) => d.picture).length + " with a picture");
} finally {
  await browser.close();
}
