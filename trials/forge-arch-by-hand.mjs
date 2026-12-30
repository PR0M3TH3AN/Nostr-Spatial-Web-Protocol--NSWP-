// A real arch drawn on a wall by hand, in one drag: the picture Arch, a press where one foot stands, and up to the other side.
// Then its material, a walk through it, and an alley with an arch at each end.
// After node --import tsx sites/forge/build.mjs --build-mode --library --shapes: node --import tsx trials/forge-arch-by-hand.mjs [desk|phone|headset] [more|rooms|shapes]
// more: a circle, a slanted and a bent outline, an arch in steps made a real one with its own material, and the tops of a door and a window.
// rooms: trim, a floor above and a cellar for a room, Curve beside Wall, and a wall as thick as it goes.
// shapes: with --free-shapes in the build. Block, Wedge, Cylinder and Arch by hand, leaning, Cut, Copy, and a bridge to walk over.
// DIST selects the build. SHOTS selects the picture directory. No account or relay. The test harness only stands and looks.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED, SHOTS } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { goTo, pressTool, roomPage } from "./forge-tools.mjs";
import { normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { layout, studio } from "../sites/forge/src/voxel/studio.ts";

const device = ["phone", "headset"].find((d) => process.argv.includes(d)) ?? "desk", phone = device === "phone", vr = device === "headset", more = process.argv.includes("more"), rooms = process.argv.includes("rooms"), free = process.argv.includes("shapes");
const flat = { ...studio(), surface: "natural", azimuth: 20, atmosphere: { minutes: 840, clouds: 5, scale: 65, speed: 0, haze: 8, shadows: true } };
const world = (block) => normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout({ ...flat, blocks: [{ type: "room", y: 100, thickness: 300, finish: "gray", ...block }] }) });
const stone = (on) => ({ on, side: "in", finish: "cobble", cladding: "stone" });
const worlds = {
  "/wall.json": world({ x: -4500, z: -1500, w: 9000, d: 6000, h: 3000, door: "+Z" }),
  "/alley.json": world({ x: -1800, z: -6000, w: 3600, d: 12000, h: 4200, door: "+X", skins: ["-Z", "+Z", "-X", "+X"].map(stone) }),
};
worlds["/plain.json"] = normalize({ seed: 17, terrain: { baseMm: 0, heightMm: 0 }, studio: layout({ ...flat, blocks: [] }) });
// An arch as it came out while lines only went straight up and across, and a wall with the entrance and a window.
const step = [[0, 0], [0, 1500], [250, 1500], [250, 1750], [500, 1750], [500, 2000], [750, 2000], [750, 2250], [1500, 2250], [1500, 2000], [1750, 2000], [1750, 1750], [2000, 1750], [2000, 1500], [2250, 1500], [2250, 0]];
worlds["/steps.json"] = world({ x: -4500, z: -1500, w: 9000, d: 6000, h: 3000, door: "+Z", openings: [{ wall: "+Z", offset: -2100, width: 1400, sill: 900, height: 1400 }],
  cuts: [{ on: "-Z", points: step.map(([x, y]) => [x + 3400, y]), depth: -300 }] });
const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist"));
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const errors = [];
let page;
const wait = (ms) => page.waitForTimeout(ms);
const shot = async (name) => { await wait(200); await page.screenshot({ path: join(SHOTS, "arch-" + device + "-" + name + ".png") }); };
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", ...(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: vr ? 1600 : 1280, height: 800 } }) });
  if (vr) await headset(ctx);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await serveForge(ctx, dist);
  for (const [path, r] of Object.entries(worlds)) await ctx.route((u) => u.pathname === path, (route) => route.fulfill({ contentType: "application/json", body: recipeText(r) }));
  page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 600)); });
  const dock = page.getByLabel("Forge workspace", { exact: true }), panel = page.getByLabel("Forge inspector", { exact: true });
  const settle = async () => {
    await wait(140);
    await page.waitForFunction(() => { const f = window.__forge.theForge(); return f.ready && !f.switching && !f.refining && !f.pending && !f.transitioning; }, null, { timeout: 60000 });
  };
  const open = async (path) => {
    await page.goto(origin + "/?recipe=" + path, { timeout: 60000 });
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] || window.__nswpTest?.state?.["forge-open"]?.refused, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__nswpTest.state["forge-open"]?.refused ?? null), null);
    await settle();
    if (phone) { const on = page.getByRole("button", { name: "Continue on mobile" }); if (await on.waitFor({ timeout: 4000 }).then(() => true, () => false)) await on.tap(); await settle(); }
    if (vr) {
      await page.evaluate(() => window.__xr.position.set(0, 1.6, 0));
      if (!await page.evaluate(() => window.__nswpTest.state.xr === "presenting")) await pressTool(dock, "VR");
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting", null, { timeout: 30000 });
      await wait(1500);
    }
  };
  const stand = async (x, z, yaw, pitch = 0) => {
    await page.evaluate(([x, z, yaw, pitch]) => { window.__forge.theForge().groundOffset = .2; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, z, yaw, pitch]);
    await wait(500);
  };
  const cuts = () => page.evaluate(() => window.__forge.theForge().blockout.state.blocks[0].cuts ?? []);
  // ---- the hand: a mouse, a finger, or a controller
  const pixel = async (p) => {
    const at = await page.evaluate((p) => {
      const f = window.__forge.theForge(), r = f.renderer.domElement.getBoundingClientRect(), v = f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
      return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2];
    }, p);
    const over = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e === window.__forge.theForge().renderer.domElement ? null : e?.outerHTML.slice(0, 160) ?? "off the page"; }, at);
    assert.equal(over, null, "Something lies over " + p + " at " + at);
    return at;
  };
  const wrist = async (up) => {
    await page.evaluate((up) => {
      const l = window.__xr.controllers.left;
      if (up) { l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); }
      else { l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); }
    }, up);
    await wait(1100);
    if (up) for (let i = 0; i < 3 && !await page.evaluate(() => window.__nswpTest.console.describe().open); i++) {
      await page.evaluate(() => window.__nswpTest.console.pressLabelled("Forge")); await wait(1000);
    }
  };
  const stick = async (d) => { for (const v of [d, 0]) { await page.evaluate((v) => window.__xr.controllers.right.updateAxes("thumbstick", 0, v), v); await wait(250); } };
  const point = async (target) => {
    // A row further down the page is scrolled to first, with the stick.
    const seen = () => page.evaluate((t) => Array.isArray(t) || !!window.__nswpTest.console.sheet.whereIs(t), target);
    for (let i = 0; i < 16 && !await seen(); i++) { await stick(i < 8 ? .6 : -.6); }
    // The page glides on for a moment.
    const lies = () => page.evaluate((t) => Array.isArray(t) ? null : JSON.stringify([...window.__nswpTest.console.sheet.whereIs(t) ?? []].map((v) => Math.round(v * 500))), target);
    for (let i = 0, was; i < 12 && was !== (was = await lies()); i++) await wait(200);
    const aimed = await page.evaluate((target) => {
      const f = window.__forge.theForge(), con = window.__nswpTest.console;
      let top = con.group; while (top.parent) top = top.parent;
      let camera; top.traverse((o) => { if (!camera && o.isPerspectiveCamera && o.parent && o.parent !== top) camera = o; });
      const rig = camera.parent; rig.updateMatrixWorld(true);
      const eyes = camera.getWorldPosition(camera.position.clone());
      const at = Array.isArray(target) ? f.group.localToWorld(eyes.clone().set(...target)).toArray() : con.sheet.whereIs(target);
      if (!at) return false;
      const from = rig.worldToLocal(eyes.clone().set(eyes.x + .2, eyes.y - .2, eyes.z - .1)), way = rig.worldToLocal(eyes.clone().set(...at)).sub(from).normalize();
      const q = camera.quaternion.clone().setFromUnitVectors(eyes.clone().set(0, 0, -1), way), r = window.__xr.controllers.right;
      r.position.set(from.x, from.y, from.z); r.quaternion.set(q.x, q.y, q.z, q.w);
      return true;
    }, target);
    assert.ok(aimed, "Nothing to point at for " + target);
    await wait(380);
  };
  const trigger = async (v) => { await page.evaluate((v) => window.__xr.controllers.right.updateButtonValue("trigger", v), v); await wait(v ? 250 : 600); };
  const finger = phone ? await ctx.newCDPSession(page) : null;
  const touch = (type, at) => finger.send("Input.dispatchTouchEvent", { type, touchPoints: at ? [{ x: at[0], y: at[1], id: 1 }] : [] });
  /** One press, a way along, one release. The picture is taken just before the hand lets go. */
  const drag = async (from, to, picture) => {
    const between = (i) => from.map((v, j) => v + (to[j] - v) * i / 8);
    if (vr) { await point(from); await trigger(1); for (let i = 2; i <= 8; i += 2) await point(between(i)); }
    else {
      const a = await pixel(from), b = await pixel(to), way = (i) => a.map((v, j) => v + (b[j] - v) * i / 8);
      if (phone) await touch("touchStart", a); else { await page.mouse.move(...a); await page.mouse.down(); }
      for (let i = 1; i <= 8; i++) { if (phone) await touch("touchMove", way(i)); else await page.mouse.move(...way(i)); await wait(30); }
    }
    if (picture) await shot(picture);
    if (vr) await trigger(0); else if (phone) await touch("touchEnd"); else await page.mouse.up();
    await settle();
  };
  const choose = async (p) => { if (vr) { await point(p); await trigger(1); await trigger(0); } else if (phone) await page.touchscreen.tap(...await pixel(p)); else await page.mouse.click(...await pixel(p)); await settle(); };
  const press = async (label, id) => {
    if (vr) { await point(label); await trigger(1); await trigger(0); }
    else await panel.locator('[data-id="' + id + '"]')[phone ? "tap" : "click"]();
    await settle();
  };
  /** A phone has no room for a panel and the wall. */
  const shut = async () => { if (await panel.isVisible()) await panel.getByRole("button", { name: /^(Close|Done)$/ }).tap(); await settle(); };
  const tool = async (name) => { if (vr) { await wrist(true); await point(name); await trigger(1); await trigger(0); } else if (phone) { await shut(); await dock.locator(".drawer-toggle").tap(); await dock.locator('.bm.rack [data-build="' + name + '"]').tap(); } else await pressTool(dock, name); await settle(); };
  const walk = async (ms) => {
    const at = () => page.evaluate(() => { const f = window.__forge.theForge(), v = f.camera.getWorldPosition(f.camera.position.clone()); f.group.worldToLocal(v); return v.z; });
    const from = await at(); await page.keyboard.down("w"); await wait(ms); await page.keyboard.up("w"); await wait(200);
    return [from, await at()];
  };
  const build = async () => {
    if (vr) { await wrist(true); await press("World ▾"); await press("Build"); }
    else if (phone) { await shut(); await dock.locator(".mode-pick").tap(); await dock.locator('.bm.menu [data-build="Build"]').tap(); }
    else await goTo(page, "Build");
    await settle();
  };
  /** The wall is pressed, Draw & pull opened, and Arch taken. */
  const arch = async (wall) => {
    if (vr) { await tool("Select"); await wrist(false); await choose(wall); await wrist(true); await press("Draw & pull"); await shot("1-the-pictures"); await press("Arch"); await wrist(false); return; }
    await tool("Select"); await choose(wall);
    if (await dock.locator('[data-build="Draw & pull"]:visible').count()) await tool("Draw & pull"); else await roomPage(panel, "Draw & pull", phone);
    await settle(); await shot("1-the-pictures"); await press("Arch", "fg-skin-draw-Arch");
    if (phone) await shut();
    await clear();
  };
  // The line about the account comes once, and lies over the foot of the wall for 20 seconds.
  const clear = async () => {
    const line = dock.locator(".told");
    if (await line.waitFor({ timeout: 8000 }).then(() => true, () => false)) await line.waitFor({ state: "hidden", timeout: 30000 });
  };

  const shape = async (name) => { await tool("Draw & pull"); await press(name, "fg-skin-draw-" + name); if (phone) await shut(); };
  /** Presses a row of the panel, wherever it stands in it, and leaves the wall free again on a phone. */
  const row = async (id) => { const b = panel.locator('[data-id="' + id + '"]'); await b.scrollIntoViewIfNeeded(); await press("", id); };
  const undo = async () => { if (phone) await dock.locator("nav [data-tool=Undo]").tap(); else await page.keyboard.press("Control+z"); await settle(); };
  async function rest() {
    const wall = -1.2, at = (x, y) => [x, y, wall];
    await open("/wall.json"); await stand(0, phone ? 3.6 : 2.4, 0); await build();
    await tool("Select"); await choose(at(.4, 1.7)); await shape("Circle"); await clear();
    await drag(at(-.8, .7), at(.8, 2.3)); await shot("circle");
    assert.equal((await cuts())[0]?.kind, "circle"); console.log("circle: " + JSON.stringify(await cuts()));
    await undo(); assert.equal((await cuts()).length, 0);
    await shape("Outline");
    for (const p of [[-1, .4], [1, .4], [1, 1.5], [-1, 2.4]]) await choose(at(...p));
    await shot("outline-open");
    await choose(at(-1, .4)); await settle(); assert.ok(await panel.isVisible(), "it asks how deep");
    await row("fg-skin-draw-way-through"); if (phone) await shut(); await shot("outline-slanted");
    assert.equal((await cuts())[0]?.points?.length, 4); console.log("outline: " + JSON.stringify(await cuts()));
    await drag(at(0, 1.95), at(.3, 2.45)); await shot("outline-bent");
    assert.equal((await cuts())[0]?.bends?.length, 1); console.log("bent: " + JSON.stringify(await cuts()));

    await open("/steps.json"); await stand(0, phone ? 3.6 : 2.4, 0); await build();
    await tool("Draw & pull"); if (phone) await shut();
    await clear(); await choose(at(0, 1)); await shot("steps");
    assert.ok(await panel.getByText("That looks like an arch.").isVisible());
    const [real, way, pull] = await Promise.all(["real", "way-in", "pull"].map((id) => panel.locator('[data-id="fg-skin-draw-' + id + '"]').boundingBox()));
    assert.ok(Math.abs(way.y - real.y - real.height - (pull.y - way.y - way.height)) < 1, "one gap between the rows: " + JSON.stringify([real, way, pull]));
    await row("fg-skin-draw-real"); await page.getByText("Now it's a real arch.").first().waitFor({ state: "attached" }); assert.equal(await page.getByText("That looks like an arch").count(), 0); assert.equal((await cuts())[0].kind, "arch"); await shot("made-real");
    await row("fg-skin-look-brick"); assert.ok((await cuts())[0].skins?.length); console.log("its own material: " + JSON.stringify(await cuts()));
    if (phone) await shut();
    await stand(-.9, .6, -25, 5); await shot("inner-material");
    assert.equal(await page.locator("[data-tool=Turn]:visible").count(), 0);

    await stand(-1, phone ? .2 : .6, 180); await tool("Doors & windows"); if (phone) await shut();
    await choose([-1.05, 2.8, 4.2]); if (phone) await tool("Doors & windows");
    await shot("door-page");
    await row("fg-room-wall-door-top-round"); await row("fg-room-wall-existing-0"); await row("fg-room-wall-top-round");
    if (phone) await shut();
    await shot("door-and-window");
    const has = await page.evaluate(() => { const b = window.__forge.theForge().blockout.state.blocks[0]; return { door: b.doorTop, window: b.openings[0].top }; });
    assert.deepEqual(has, { door: "round", window: "round" });
    if (phone) await tool("Doors & windows");
    await row("fg-room-wall-top-circle"); if (phone) await shut(); await shot("round-window");
  }
  /** The same with a hand and the menu on the other arm: the shape stays in hand between the wall and the page. */
  async function restInHand() {
    const at = (x, y) => [x, y, -1.2], page_ = async (...labels) => { await wrist(true); for (const l of labels) await press(l); };
    await open("/wall.json"); await stand(0, 2.4, 0); await build();
    await page_("Select"); await wrist(false); await choose(at(.4, 1.7)); await page_("Draw & pull", "Outline"); await wrist(false);
    for (const p of [[-1, .4], [1, .4], [1, 1.5], [-1, 2.4], [-1, .4]]) await choose(at(...p));
    await shot("1-closed");
    await wrist(true); await shot("2-how-deep"); await press("Through"); await wrist(false); await shot("3-through");
    assert.equal((await cuts())[0]?.points?.length, 4); console.log("outline: " + JSON.stringify(await cuts()));

    await open("/steps.json"); await stand(0, 2.4, 0); await build();
    await page_("Draw & pull"); await wrist(false); await choose(at(0, 1)); assert.match(await page.evaluate(() => window.__nswpTest.console.saying), /looks like an arch/); await shot("4-steps");
    await page_("Make it a real arch"); await shot("5-made-real"); assert.equal((await cuts())[0].kind, "arch");
    await stick(.6); await point("Brick"); await shot("6-brick"); await press("Brick"); await wrist(false);
    assert.ok((await cuts())[0].skins?.length); console.log("its own material: " + JSON.stringify(await cuts()));
    await stand(-.9, .6, -25, 5); await shot("7-inner-material");

    await stand(-1, .6, 180); await page_("Doors & windows"); await wrist(false); await choose([-1.05, 2.8, 4.2]);
    await page_("Window 1"); await stick(.6); await press("Circle"); await shot("8-window-page"); await wrist(false); await shot("9-round-window");
    assert.equal(await page.evaluate(() => window.__forge.theForge().blockout.state.blocks[0].openings[0].top), "circle");
  }
  /** What a room takes besides its walls, and the thickness of a wall that is still to be drawn. */
  async function parts() {
    const room = () => page.evaluate(() => { const { fittings, floors } = window.__forge.theForge().blockout.state.blocks[0]; return { fittings, floors }; });
    const thick = () => page.evaluate(() => { const b = window.__forge.theForge().blockout; return [b.tool, b.tracing, b.thickness]; });
    await open("/wall.json"); await stand(0, phone ? 3.6 : 2.4, 0); await build();
    if (vr) {
      await wrist(true); await press("Select"); await wrist(false); await choose([.4, 1.7, -1.2]);
      await wrist(true); await shot("rooms-1-chosen"); await press("Pieces"); await press("Skirting"); await shot("rooms-2-trim");
      await press("Build"); await press("Room"); await press("Add a floor above"); await shot("rooms-3-floors"); await press("Add a cellar"); await shot("rooms-4-cellar");
    } else {
      await tool("Select"); await choose([.4, 1.7, -1.2]); await shot("rooms-1-chosen");
      if (phone) { assert.equal(await panel.isVisible(), false, "a phone keeps the wall in sight"); await dock.locator(".drawer-toggle").tap(); await shot("rooms-1-tools"); await dock.locator('.bm.rack [data-build="Properties"]').tap(); await settle(); }
      await roomPage(panel, "Pieces", phone); await settle(); await row("fg-fitting-skirting"); await row("fg-fitting-cornice"); await shot("rooms-2-trim");
      await roomPage(panel, "Room", phone); await settle(); await row("fg-room-floor-above"); await shot("rooms-3-floors"); await row("fg-room-floor-below"); await shot("rooms-4-cellar");
    }
    const has = await room(); console.log("room: " + JSON.stringify(has));
    assert.ok(has.fittings.includes("skirting")); assert.ok(has.floors.above && has.floors.below);
    if (phone) await shut();
    await stand(-3, 3.2, -35, 0); if (vr) await wrist(false); await shot("rooms-5-inside");
    await stand(-1, 9.5, 12, 4); await shot("rooms-6-outside");
    await tool("Curve"); assert.deepEqual((await thick()).slice(0, 2), ["wall", true]);
    await tool("Wall"); assert.deepEqual((await thick()).slice(0, 2), ["wall", false]);
    if (!vr && !phone) {
      const field = panel.locator('[data-id="thickness"]'); await field.fill("9"); await field.press("Enter"); await settle();
      assert.equal((await thick())[2], 3000); assert.ok(await panel.getByText("the most").isVisible());
    }
    await shot("rooms-7-thickness");
  }
  /** Pieces that stand by themselves. */
  async function standing() {
    const blocks = () => page.evaluate(() => window.__forge.theForge().blockout.state.blocks), names = { block: "Block", wedge: "Wedge", cylinder: "Cylinder", arch: "Arch" };
    const free_ = async (fn) => { if (vr) { await wrist(true); await fn(); await wrist(false); } else { await fn(); if (phone) await shut(); } };
    const rows = (label, id) => (vr ? press(label) : row(id)), kind = (k) => free_(() => rows(names[k], "fg-shape-kind-" + k));
    // A phone shows its panel on asking once a piece is chosen.
    const page_ = async () => { if (phone && !await panel.isVisible()) { await dock.locator(".drawer-toggle").tap(); await dock.locator('.bm.rack [data-build="Properties"]').tap(); await settle(); } };
    await open("/plain.json"); await stand(0, phone ? 10 : 7, 0, -14); await build(); await tool("Shapes"); await shot("free-1-page");
    if (phone) await shut(); if (vr) await wrist(false);
    if (!vr) await clear();
    for (const [i, k] of Object.keys(names).entries()) {
      if (!vr && phone) await tool("Shapes");
      await kind(k);
      const x = (phone ? 1.2 : 2.2) * (i - 1.5);
      await drag([x - (phone ? .5 : .9), 0, 0], [x + (phone ? .5 : .9), 0, 1.2], k === "arch" ? "free-2-in-the-hand" : undefined);
    }
    await shot("free-3-four");
    const four = await blocks(); console.log("four: " + JSON.stringify(four));
    assert.deepEqual(four.map((b) => b.shape?.kind), Object.keys(names));
    await tool("Select"); if (vr) await wrist(false); await choose([four[0].x / 1000 + four[0].w / 2000, .6, four[0].z / 1000 + four[0].d / 1000]);
    assert.equal(await page.evaluate(() => window.__forge.theForge().blockout.pick?.index), 0);
    await shot("free-4-chosen");
    if (!vr && !phone) {
      await page.keyboard.press("r"); await settle(); await shot("free-5-rings"); await page.keyboard.press("m");
      const lean = panel.locator('[data-id="fg-shape-lean-z"]'); await lean.scrollIntoViewIfNeeded(); await lean.fill("20"); await lean.press("Enter"); await settle();
      assert.deepEqual((await blocks())[0].shape.lean, [0, 2000]); await shot("free-6-leans"); await undo();
    }
    if (vr) { // No rings: Rotate, the trigger on the piece, and the wrist.
      await wrist(true); await press("Rotate"); await wrist(false);
      const spot = [(four[0].x + four[0].w / 2) / 1000, 1, (four[0].z + four[0].d) / 1000];
      await point(spot); await shot("free-5-rotate"); await trigger(1);
      await page.evaluate(() => { const r = window.__xr.controllers.right, [x, y, z, w] = [r.quaternion.x, r.quaternion.y, r.quaternion.z, r.quaternion.w], s = Math.sin(Math.PI / 12), c = Math.cos(Math.PI / 12);
        // 30 degrees about Z, in front of how the hand is held.
        r.quaternion.set(c * x - s * y, c * y + s * x, c * z + s * w, c * w - s * z); });
      await wait(400); await shot("free-6-in-the-hand"); await trigger(0); await settle();
      const turned = (await blocks())[0]; console.log("with the wrist: " + JSON.stringify(turned)); assert.deepEqual(turned.shape.lean, [0, 3000]);
      await wrist(true); await press("Undo"); await press("Rotate"); await wrist(false);
      assert.deepEqual((await blocks())[0], four[0]);
    }
    await page_(); await free_(() => rows("Cut", "fg-shape-cut"));
    const b = four[0], z = (b.z + b.d) / 1000, mid = (b.x + b.w / 2) / 1000;
    await drag([mid + .1, 1.9, z], [mid + b.w / 2200, .8, z], "free-7-cutting"); await shot("free-8-cut");
    assert.equal((await blocks())[0].shape.cuts?.length, 1);
    await page_(); await free_(async () => { await rows("Brick", "fg-shape-look-brick"); }); await shot("free-9-brick");
    assert.ok((await blocks())[0].shape.skins?.length);
    await page_(); await free_(() => rows("Copy", "fg-shape-copy")); assert.equal((await blocks()).length, 5); await shot("free-a-copy");
    console.log("cut, brick and a copy: " + JSON.stringify((await blocks()).filter((_, i) => i % 4 === 0)));
    if (vr || phone) return;
    // A bridge: an arch as wide as a way, a ramp at each end, and a walk over it.
    await open("/plain.json"); await stand(0, 9, 0, -16); await build(); await tool("Shapes"); await clear();
    await kind("arch"); await drag([-3, 0, 0], [3, 0, 2]); await kind("wedge"); await drag([-7, 0, 0], [-3, 0, 2]); await kind("wedge"); await drag([7, 0, 0], [3, 0, 2]);
    const bridge = await blocks(); console.log("bridge: " + JSON.stringify(bridge)); await shot("free-b-bridge");
    await page.keyboard.press("Escape"); await page.keyboard.press("Escape"); await page.getByRole("button", { name: "Explore", exact: true }).first().click(); await settle();
    await stand(-8, 1, -90);
    const eye = () => page.evaluate(() => { const f = window.__forge.theForge(), v = f.camera.getWorldPosition(f.camera.position.clone()); f.group.worldToLocal(v); return [v.x, v.y, v.z]; });
    const heights = [], from = await eye(); await page.keyboard.down("w");
    for (let i = 0; i < 40; i++) { await wait(200); const at = await eye(); heights.push(at); if (at[0] > 7.6) break; if (i === 18) await shot("free-c-on-it"); }
    await page.keyboard.up("w");
    console.log("over it: " + heights.map((v) => v.map((n) => n.toFixed(1)).join(",")).join(" "));
    assert.ok(Math.max(...heights.map((v) => v[1])) > from[1] + 1.7, "It never got up the ramp"); assert.ok(heights.at(-1)[0] > 7, "It didn't get over the bridge");
    await stand(0, 4.5, 0); await shot("free-d-under"); await page.keyboard.down("w"); await wait(3000); await page.keyboard.up("w");
    assert.ok((await eye())[2] < -.5, "It didn't get through under the bridge");
  }
  if (free) await standing(); else if (rooms) await parts(); else if (more) await (vr ? restInHand : rest)(); else {
    await open("/wall.json");
    await stand(phone ? 0 : -.4, phone ? 3.6 : 2.2, 0, 0);
    await shot("0-the-wall");
    await build();
    await arch([.4, 1.7, -1.2]);
    await drag([-1, .15, -1.2], [.9, 2.5, -1.2], "2-in-the-hand");
    await shot("3-one-drag");
    const made = await cuts();
    console.log("one drag: " + JSON.stringify(made));
    assert.equal(made.length, 1);
    assert.equal(made[0].kind, "arch"); assert.equal(made[0].top, "round"); assert.equal(made[0].depth, -300);
    if (!vr) { // One press takes it back. On a phone too, Undo stands in the bar without scrolling it.
      if (phone) {
        const undo = dock.locator("nav [data-tool=Undo]"), [bar, b] = await Promise.all([dock.locator("nav").boundingBox(), undo.boundingBox()]);
        assert.ok(b && b.x >= bar.x && b.x + b.width <= bar.x + bar.width + 1, "Undo isn't in sight: " + JSON.stringify([bar, b]));
        await undo.tap();
      } else await page.keyboard.press("Control+z");
      await settle();
      assert.equal((await cuts()).length, 0);
      await drag([-1, .15, -1.2], [.9, 2.5, -1.2]);
      assert.deepEqual(await cuts(), made);
    }
    await stand(-1.6, .3, -35, 10); await shot("4-the-inner-face");
    await stand(-.05, .9, 0);
    if (!vr) {
      if (!phone) await page.keyboard.press("Escape");
      await page.getByRole("button", { name: "Explore", exact: true }).first()[phone ? "tap" : "click"](); await settle();
      if (!phone) {
        await stand(-.05, .9, 0);
        const [from, to] = await walk(1500); console.log("walked from " + from.toFixed(2) + " to " + to.toFixed(2)); assert.ok(to < -2, "It didn't get through the arch");
        await stand(-.05, -4.5, 180); await shot("5-from-outside");
      }
    }
    await open("/alley.json");
    await stand(0, phone ? 0 : -2.4, 0, 0);
    await build();
    await arch([phone ? 0 : 1.2, 3.2, -5.7]);
    await drag([-1, .15, -5.7], [1, 3, -5.7]);
    await stand(0, phone ? 0 : 2.4, 180, 0);
    await drag([1, .15, 5.7], [-1, 3, 5.7]);
    const two = await cuts();
    console.log("the alley: " + JSON.stringify(two));
    assert.deepEqual(two.map((c) => c.on + " " + c.kind), ["-Z arch", "+Z arch"]);
    await stand(.7, 4.6, 8, 3); await shot("6-the-alley");
  }
  assert.deepEqual(errors, []);
  console.log("forge-arch-by-hand " + device + " ok");
} catch (e) {
  if (page) { await shot("stopped"); console.log(await page.evaluate(() => JSON.stringify({ told: document.querySelector(".told")?.textContent, open: window.__nswpTest?.state?.["forge-open"] })).catch(() => "")); }
  console.log(errors.join("\n")); throw e;
} finally {
  await browser.close();
}
