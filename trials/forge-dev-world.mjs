// The dev world (/dev/) in the Forge's own build, walked. After a build:
//   node --import tsx trials/forge-dev-world.mjs [desk|phone|headset] [halls|ways|away|menu|level|broken|works]
// Seven parts, each well under 200 seconds; without a name all run. `halls`: the entrance, each hall and the list.
// `ways`: through a door to a place of the Forge's, a test and the empty room, and back beside it. `away`: to worlds
// elsewhere. `menu`: the "Dev Worlds" page of My Worlds, and back to the drawing. `level`: the same with a streamed level.
// `works`: to what isn't released yet, on the Forge's preview site, and back beside the door; only with NEXT, that site's build.
// `broken`: a test's page whose map doesn't come still has both ways out; and the door to what the guard room costs.
// No server, and nothing leaves the browser: the Forge's address is answered from its build, with its own headers, and
// every other door's by a page that only says where it was asked to go. DIST selects the build, SHOTS where pictures go.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill, siteRules } from "./lib.mjs";
import { buildArrivalUrl } from "../packages/core/dist/index.js";
import { ENTRY, FIRST, fromHall, SPACING, turnOf } from "../sites/forge/src/dev-plan.ts";

const form = process.argv[2] ?? "desk", headset = form === "headset", phone = form === "phone";
const parts = ["halls", "ways", "away", "menu", "level", "broken", "works"], part = process.argv[3];
assert.ok(!part || parts.includes(part), "no part called " + part);
const preview = "https://nswp-forge-preview.vercel.app", next = process.env.NEXT ? resolve(process.env.NEXT) : null;
assert.ok(part !== "works" || next, "works needs NEXT, the build of the preview site");
const does = (name) => (!part || part === name) && (name !== "works" || !!next);
const origin = "https://forge.bitblocks.network", dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), headers = siteRules(dist);
const sites = new Map([[origin, { dist, headers }], ...(next ? [[preview, { dist: next, headers: siteRules(next) }]] : [])]);
const shots = process.env.SHOTS ?? join(ROOT, "trials/.shots/dev-world");
mkdirSync(shots, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".webp": "image/webp", ".png": "image/png",
  ".jpg": "image/jpeg", ".ogg": "audio/ogg", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".wasm": "application/wasm" };
const MOST = { desk: 24, phone: 16, headset: 16 }[form];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
/** Every page this one went to, in order, and what is told of a failure anywhere in here: where the page is by then. */
const gone = [], begun = Date.now();
let told = async () => "no page yet";
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } }) });
  if (headset) await ctx.addInitScript(readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8") +
    "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});");
  await ctx.addInitScript(() => {
    window.__came = location.href;
    // What the page heard of the walking key, for a walk that goes nowhere.
    window.__keys = [];
    for (const kind of ["keydown", "keyup"]) addEventListener(kind, (e) => window.__keys.push(kind + " " + e.code + (e.repeat ? " again" : "") + " " + Math.round(performance.now())), true);
  });
  const errors = [], went = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["blob:", "data:"].includes(url.protocol)) return route.continue();
    const site = sites.get(url.origin);
    if (!site) {
      if (!route.request().isNavigationRequest()) return route.abort();
      went.push(url.href);
      return fulfill(route, { contentType: "text/html", body: "<title>Elsewhere</title>" });
    }
    const file = resolve(site.dist, "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""));
    if (!file.startsWith(site.dist + sep) || !existsSync(file)) return route.abort();
    return fulfill(route, { headers: site.headers(url.pathname), contentType: types[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60000);
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) gone.push(((Date.now() - begun) / 1000).toFixed(1) + " s  " + decodeURIComponent(f.url()).slice(0, 240)); });
  told = async () => {
    await page.screenshot({ path: join(shots, form + "-failed.png"), timeout: 10000 }).catch(() => {});
    return "the page is at " + page.url().slice(0, 240) + "\npages gone to:\n  " + gone.join("\n  ") + "\npages elsewhere asked for: " + (went.map((u) => u.slice(0, 120)).join(", ") || "none") + "\nerrors: " + (errors.join(" | ") || "none");
  };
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
  if (does("halls")) {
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
    if (i === 1 || hall === "works") await shot("hall-" + hall + "-end");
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
  assert.deepEqual(await rows("dev-door-"), ["dev-door-palmbay640-2", "dev-door-speed-palmbay", "dev-door-next-bay"]);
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
  }

  /** Up to a door from the middle of its hall and through it, as one walks: a door further in is walked to in the same hall. */
  const through = async (id) => {
    const door = doors.find((d) => d.id === id), i = halls.indexOf(door.hall), k = of(door.hall).indexOf(door), side = k % 2 ? 1 : -1;
    const [x, z] = fromHall(i, side * 0.4, -(FIRST + Math.floor(k / 2) * SPACING));
    const was = went.length;
    if (phone) return void run("dev-door-" + id);
    await ev(([x, z, yaw]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw); }, [x, z, (-turnOf(i) * 180) / Math.PI - side * 90]);
    await settled(i);
    await page.waitForTimeout(1200);
    assert.ok(went.length === was && new URL(page.url()).pathname === "/dev/", "put before " + door.name + ", they are still in the dev world");
    const came = await ev(() => window.__came + performance.timeOrigin);
    const walked = await walk(async () => went.length > was || (await ev(() => window.__came + performance.timeOrigin).catch(() => "")) !== came || (await ev(() => window.__nswpTest.state.leaving).catch(() => true)));
    if (!walked) await shot("stuck-" + id);
    assert.ok(walked, "walks through " + door.name + (walked ? "" : ": from " + [x, z].map((n) => n.toFixed(2)) + ", " + await ev(() => JSON.stringify({
      at: window.__nswpTest.where(), yaw: window.__nswpTest.headLook().yaw, dev: window.__nswpTest.state.dev, xr: window.__nswpTest.state.xr, focus: document.hasFocus() + " " + document.activeElement?.tagName, keys: window.__keys.slice(-8) }))));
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
  if (does("ways")) {
  if (headset) {
    // Recentered 1.8 m behind where they stood, on the far side of a doorway before them: they are put there, and go nowhere.
    const door = doors.find((d) => d.id === "grove"), i = halls.indexOf(door.hall), k = of(door.hall).indexOf(door), side = k % 2 ? 1 : -1;
    const at = fromHall(i, side * 0.4, -(FIRST + Math.floor(k / 2) * SPACING)), was = went.length;
    await ev(() => { window.__xr.position.set(0, 1.6, 3); });
    await page.waitForTimeout(300);
    await ev(([x, z, yaw]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw); }, [...at, (-turnOf(i) * 180) / Math.PI - side * 90]);
    await page.waitForTimeout(300);
    await ev(([x, z]) => { const [a, b] = window.__nswpTest.where(); window.__nswpTest.teleport(2 * x - a, 2 * z - b); }, at);
    await settled(i);
    await page.waitForTimeout(1200);
    const from = await ev(() => window.__nswpTest.where());
    await ev(() => window.__xr.recenter());
    await page.waitForTimeout(2000);
    assert.ok(went.length === was && new URL(page.url()).pathname === "/dev/", "a recentered headset takes nobody through a door");
    const to = await ev(() => window.__nswpTest.where());
    assert.ok(Math.hypot(from[0] - to[0], from[1] - to[1]) > 1.5, "recentering moved them: " + from + " to " + to);
    await anew();
  }
  // From the entrance straight before a door they stood behind: it is walked through as any other. A jump across a door's
  // plane once left that door dead, and one through a doorway went through it (2026-12-28).
  await through("empty-room");
  await page.waitForURL((u) => u.pathname === "/empty-room/");
  await anew();
  await backAt("empty-room");
  // One of each kind. A place of the Forge's, and back by its own row.
  await through("orchard");
  await forge("/?tour=orchard");
  await run("back-to-dev");
  await backAt("orchard");
  await shot("return");
  // A test's door: its map opens with the test ready to begin.
  await through("speed-palmbay");
  await forge("/?example=palmbay640");
  await wait(() => window.__nswpTest.controls.view().sections.some((s) => s.items.some((i) => /trees, land and sea test|^Stop /.test(i.label))));
  if (headset) assert.equal(await ev(() => window.__nswpTest.state.xr), "presenting");
  await run("back-to-dev");
  await backAt("speed-palmbay");
  // The empty room, a page without the Forge.
  await through("empty-room");
  await page.waitForURL((u) => u.pathname === "/empty-room/");
  assert.equal(await page.locator('a[href="/dev/"]').count(), 1);
  await anew();
  await backAt("empty-room");
  // On from there on foot, into another hall and out of our pages.
  await through("grove");
  await page.waitForURL((u) => u.origin !== origin);
  }
  if (does("away")) {
  // A world of ours with its listing, ones with only an address, another maker's page and the main place: all by the
  // visitor's Airlock.
  for (const id of ["grove", "combatrig", "cyberspace", "roller-coaster", "next-valley"]) {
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
  }

  /** The Forge itself, in VR where this is a headset, with the left hand up. */
  const editor = async () => {
    await page.goto(origin + "/");
    await wait(() => window.__nswpTest?.state["forge-ready"]);
    // An empty map greets a phone with where building is best. Nothing else is in sight until that is pressed.
    if (phone) await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).tap();
  };
  const enter = async () => {
    if (!headset) return;
    await run("vr");
    await wait(() => window.__nswpTest.state.xr === "presenting");
    await ev(() => {
      const left = window.__xr.controllers.left;
      left.position.set(.17, 1.24, -.43);
      left.quaternion.set(-.270598, -.653281, .270598, .653281);
    });
  };
  const mine = () => ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.map((i) => ({ id: i.id, label: i.label, detail: i.detail })));
  /** A row of My Worlds, as one presses it there. */
  const press = async (id) => {
    if (phone) return run(id);
    if (!headset) return page.getByLabel("Forge worlds", { exact: true }).locator('[data-id="' + id + '"]').click();
    const label = (await mine()).find((i) => i.id === id)?.label;
    await wait((label) => window.__nswpTest.console.sheet.whereIs(label), label);
    assert.ok(await ev((label) => window.__nswpTest.console.pressLabelled(label), label), id);
  };
  /** `walking`: in a level that is only looked at, where a screen has the plain menu and no toolbar. */
  const openMenu = async (walking = false) => {
    await ev(() => window.__nswpTest.controls.signal("show:my-worlds"));
    await wait(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "my-worlds").items.some((i) => i.id === "fg-dev"));
    await page.waitForTimeout(1200);
    if (headset || phone) return;
    // On a screen My Worlds shows in two places: the menu, where "Dev Worlds" is in sight without scrolling, and the
    // Forge's own panel, by "Worlds" in its toolbar.
    const box = await page.locator("nswp-hud").getByText("Dev Worlds", { exact: true }).first().boundingBox();
    await shot("my-worlds-menu");
    assert.ok(box && box.y > 0 && box.y + box.height < 800, "Dev Worlds is in sight in the menu: " + JSON.stringify(box));
    if (walking) return;
    await page.keyboard.press("Escape");
    await page.getByLabel("Forge workspace").getByRole("button", { name: "Worlds", exact: true }).click();
    await page.getByLabel("Forge worlds", { exact: true }).locator('[data-id="fg-dev"]').waitFor();
    await page.waitForTimeout(600);
  };

  /** What they left is open again: it is marked as back, and nothing of it is offered any more. */
  const settledLeft = () => wait(() => Object.keys(localStorage).filter((key) => /^forge:(user:\w+:)?left:\w+$/.test(key)).every((key) => JSON.parse(localStorage.getItem(key)).back) && !window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id.startsWith("fg-again")));
  if (does("menu")) {
  await editor();
  const first = await ev(() => window.__nswpTest.state.forge.root);
  await run("fg-tab-lighting");
  await wait(() => window.__nswpTest.controls.run("fg-sky", "#102030"));
  await wait((root) => window.__nswpTest.state.forge.ready && window.__nswpTest.state.forge.root !== root, first);
  const drawing = await ev(() => window.__nswpTest.state.forge.root);
  await enter();
  await openMenu();
  await shot("my-worlds");
  // One row, and no test beside it.
  const before = (await mine()).map((i) => i.id);
  assert.deepEqual(before.filter((id) => /^(fg-test|fg-tour|dev-)/.test(id)), []);
  assert.ok(!(await ev(() => window.__nswpTest.controls.view().sections.find((s) => s.id === "view")?.items.map((i) => i.id) ?? [])).some((id) => /^forge-(pulse|route|steps)/.test(id)), "no test in View");
  await press("fg-dev");
  await page.waitForTimeout(800);
  await shot("menu");
  const shown = await mine();
  assert.deepEqual(shown.slice(0, 2).map((i) => i.label), ["Walk through the halls", "Back to My Worlds"]);
  assert.deepEqual(shown.filter((i) => i.id.startsWith("dev-door-")).map((i) => [i.id, i.label, i.detail]), doors.map((d) => ["dev-door-" + d.id, d.name, d.line]));
  // Down at the tests, with their switch at the foot.
  if (!headset && !phone) {
    await page.getByLabel("Forge worlds", { exact: true }).locator('[data-id="dev-test-share"]').scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await shot("menu-tests");
    // No card is too small for its words, in any hall.
    const over = await page.getByLabel("Forge worlds", { exact: true }).locator("main > button[data-id^=dev-door-]").evaluateAll((cards) => cards.filter((card) => {
      const words = document.createRange(), box = card.getBoundingClientRect();
      words.selectNodeContents(card);
      return [...words.getClientRects()].some((r) => r.bottom > box.bottom || r.top < box.top || r.right > box.right || r.left < box.left);
    }).map((card) => card.dataset.id));
    assert.deepEqual(over, [], "words that leave their card");
    // By its role: one field of that name at a time for whoever hears the page. The menu's own is put away with it.
    await page.getByRole("textbox", { name: "Find a door", exact: true }).fill("falls");
    await page.keyboard.press("Enter");
  } else {
    await run("dev-find", "test");
    await page.waitForTimeout(600);
    await shot("menu-find");
    await run("dev-find", "falls");
  }
  await page.waitForTimeout(500);
  const falls = (await mine()).filter((i) => i.id.startsWith("dev-door-")).map((i) => i.id);
  assert.ok(falls.includes("dev-door-fern-falls") && falls.length < 8, falls.join());
  // Through a door of the list: "Back to Dev Worlds" stands beside it, and "Back to Forge" has the drawing.
  await press("dev-door-fern-falls");
  await forge("/?tour=fern-falls");
  await run("back-to-dev");
  await backAt("fern-falls");
  await run("back-to-forge");
  await page.waitForURL((u) => u.search === "?tour=return");
  await wait((root) => window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state.forge.root === root, drawing);
  await settledLeft();
  // And the halls themselves, from their entrance.
  await openMenu();
  await press("fg-dev");
  await press("fg-dev-halls");
  await dev();
  assert.equal(await ev(() => window.__nswpTest.state.dev.back), null, "from My Worlds they begin at the entrance");
  }

  if (does("level")) {
  // A large streamed level is open again after "Back to Forge", as it was opened.
  await editor();
  const streamed = () => wait(() => window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state.forge.ready && !!window.__forge.adaptive()?.stream);
  await run("fg-region640");
  await streamed();
  const level = await ev(() => window.__nswpTest.state.forge.root);
  await enter();
  await openMenu(true);
  if (headset || phone) await press("fg-dev");
  else await page.locator("nswp-hud").getByRole("button", { name: "Dev Worlds", exact: true }).click();
  await run("dev-door-ravine");
  await forge("/?tour=ravine");
  await run("back-to-forge");
  await page.waitForURL((u) => u.search === "?tour=return");
  await streamed();
  assert.equal(await ev(() => window.__nswpTest.state.forge.root), level);
  await settledLeft();
  }

  if (does("works")) {
  const works = of("works").filter((d) => d.to.url?.startsWith(preview + "/?tour="));
  assert.ok(works.length > 0, "doors to what is in the works");
  const { airlock, signer } = JSON.parse(readFileSync(join(ROOT, "sites/sites.json"), "utf8"));
  const visit = { airlock, signer, main: { title: "Cyberspace", url: new URL("/cyberspace", airlock).href } };
  // The first and the last of them, a room, and one that is the editor itself.
  for (const id of new Set([works[0].id, "next-lamps", "next-build", works.at(-1).id])) {
    const { url } = works.find((d) => d.id === id).to;
    await through(id);
    await page.waitForURL((u) => ![origin, preview].includes(u.origin));
    assert.ok(decodeURIComponent(decodeURIComponent(page.url())).includes(url), id + " went to " + page.url());
    // The Airlock isn't here to send them on: this goes where it was told to, as it would, with what an Airlock says.
    await page.goto(headset ? buildArrivalUrl(url, { ...visit, immersive: true }) : url);
    await wait(() => window.__nswpTest?.state["forge-ready"]);
    if (headset) await wait(() => window.__nswpTest.state.xr === "presenting");
    assert.equal(await ev(() => window.__nswpTest.state["forge-tour"]), id);
    await page.waitForTimeout(1500);
    await shot("works-" + id);
    await run("back-to-forge");
    await backAt(id);
    // In VR an arrival says all a visit has: what it leaves out, the tab forgets. The way to the main place and the signer are kept.
    if (headset) assert.deepEqual(await ev(() => [sessionStorage["nswp:return-airlock"], JSON.parse(sessionStorage["nswp:main-place"] ?? "null"), sessionStorage["nswp:signer"]]), [visit.airlock, visit.main, visit.signer], "the visit after " + id);
    await shot("works-" + id + "-back");
  }
  }

  if (does("broken")) {
  // Through the test's door, as one walks: opened by its address, a page has no headset session to take along.
  await page.route("**/bellwater640/**", (route) => route.abort());
  await through("speed-bellwater");
  await page.waitForURL((u) => u.search === "?example=stress640");
  await wait(() => window.__nswpTest?.state["forge-error"]);
  const inVR = async (where) => {
    if (!headset) return;
    assert.match(await ev(() => window.__came), /#nswp=/, "the session went along to " + where);
    await wait(() => window.__nswpTest.state.xr === "presenting");
  };
  await inVR("the map that didn't come");
  await shot("broken");
  const out = await rows("back-to-");
  assert.deepEqual(out, ["back-to-dev", "back-to-forge"]);
  await run("back-to-dev");
  await backAt("speed-bellwater");
  await inVR("the halls");
  // The page said why it couldn't, as it should.
  errors.length = 0;
  // The guard room's costs: the door leads to the room with its Start on the bar.
  await run("dev-door-room-costs");
  await forge("/?tour=guard&costs=1");
  await wait(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).some((i) => i.id === "fg-costs-now"));
  }
  assert.deepEqual(errors, []);
  console.log(seen.join("\n"));
  console.log("PASS · dev world, " + form + (part ? ", " + part : "") + " · " + doors.length + " doors in " + halls.length + " halls, " + doors.filter((d) => d.picture).length + " with a picture");
} catch (error) {
  console.error("FAILED · dev world, " + form + (part ? ", " + part : "") + " · " + (await told().catch((e) => "nothing more to tell: " + e.message)));
  throw error;
} finally {
  await browser.close();
}
