// Everything stands at any height the ground has: a model, a lamp, a decal, an effect and the entrance, each put down by a press on a
// mountain 200 m high, seen from near, from the mountain's foot and in the overview, with Undo, Redo and a reload. And a model in a valley.
// node --import tsx sites/forge/build.mjs --tree-gen --quest-tour --library --library-destination --any-height
// node --import tsx trials/forge-any-height.mjs <dist> <out> desk|headset [shut]
// With "shut", on a build without --any-height: each press (but a lamp's, which always could) says how high such a thing can stand for now, and nothing stands there.
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, releaseRead } from "./lib.mjs";
import { headset, origin, serveForge } from "./forge-seat-page.mjs";
import { seat } from "../sites/forge/src/agent-camp.ts";
import { noon } from "../sites/forge/src/environment.ts";
import { fieldReader } from "../sites/forge/src/voxel/field.ts";
import { normalize } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const [dist, out, device, part] = process.argv.slice(2);
assert.ok(dist && out && ["desk", "headset"].includes(device), "Expected <dist> <out> desk|headset");
mkdirSync(out, { recursive: true });
const xr = device === "headset", shut = part === "shut", H = 160000, start = Date.now();
const brush = (id, op, radiusMm, at, core, height, noise) => ({ id, op, radiusMm, pointsMm: [at], profile: { curve: "round", core, height, noise, scale: 8000, pitchMm: 2000 } });
const mountain = normalize({ seed: 4, boundsMm: [-H, -128000, -H, H, 384000, H], terrain: { baseMm: 46000, heightMm: 1500 },
  edits: [brush(1, "add", 90000, [-40000, 46000, -40000], 15, 320000, 4), brush(3, "add", 64000, [-40000, 150000, -40000], 30, 116000, 0), brush(4, "dig", 108000, [90000, 46000, 90000], 20, 240000, 0)],
  studio: { ...studio(), surface: "natural", atmosphere: { ...noon, minutes: 960 }, entities: [{ id: "main-entrance", kind: "spawn", x: -40000, z: -36000, yaw: 0 }],
    blocks: [{ type: "floor", x: -45000, y: 200600, z: -50000, w: 10000, h: 300, d: 8000, thickness: 300, finish: "gray" },
      { type: "floor", x: 84000, y: -62400, z: 91000, w: 8000, h: 300, d: 5000, thickness: 300, finish: "gray" }] } });
const field = fieldReader(mountain), top = (x, z) => field.top(Math.round(x * 1000), Math.round(z * 1000)) / 1000;
const result = { device, part, summit: top(-40, -38), valley: top(90, 90), errors: [], pictures: [], put: {} };
const file = (name) => join(out, "any-height-" + device + "-" + (part ? part + "-" : "") + name);
const record = () => writeFileSync(file("results.json"), JSON.stringify({ ...result, ms: Date.now() - start }, null, 2));
const deadline = setTimeout(() => { result.errors.push("Over 115 seconds"); record(); process.exit(2); }, 115000);
let browser;
try {
  browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  if (xr) await headset(ctx);
  await serveForge(ctx, resolve(dist));
  await ctx.route(origin + "/mountain.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(mountain) }));
  const page = await ctx.newPage(), ev = (f, arg) => page.evaluate(f, arg);
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => result.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) result.errors.push(m.text().slice(0, 500)); });
  const settle = async () => {
    await page.waitForTimeout(200);
    await page.waitForFunction(() => { const f = window.__forge?.theForge(); return window.__nswpTest?.state["forge-ready"] && f?.ready && !f.pending && !f.transitioning && !f.refining && !f.switching; }, null, { timeout: 40000 });
  };
  const shot = async (name) => { await page.waitForTimeout(500); await page.screenshot({ path: file(name + ".png") }); result.pictures.push(file(name + ".png")); };
  const things = () => ev(() => {
    const f = window.__forge.theForge(), s = f.blockout.state;
    return { format: f.recipe().format ?? 0, model: (s.models ?? []).flatMap((a) => a.poses), lamp: s.lights, decal: s.decals ?? [], effect: s.effects ?? [], sign: s.signs ?? [], entrance: s.entities ?? [], feet: f.feet };
  });
  const look = (yaw, pitch) => xr ? ev(([yaw, pitch]) => {
    const a = yaw * Math.PI / 360, b = pitch * Math.PI / 360;
    window.__xr.quaternion.set(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.cos(b), -Math.sin(a) * Math.sin(b), Math.cos(a) * Math.cos(b));
  }, [yaw, pitch]) : ev((v) => window.__nswpTest.face(...v), [yaw, pitch]);
  const enter = async (query) => {
    await page.goto(origin + "/?" + query, { timeout: 45000 });
    await settle();
    if (xr) {
      await ev(() => window.__xr.position.set(0, 1.6, 0));
      if (!await ev(() => window.__nswpTest.state.xr === "presenting")) await page.getByLabel("Forge workspace", { exact: true }).locator('[data-tool="VR"]').click();
      await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
      await ev(() => window.__nswpTest.controls.signal("hide:forge"));
    }
    await ev(() => { const f = window.__forge.theForge(); if (f.view.active) return f.toggleView(false); });
    await settle();
  };
  /** Two pictures of the same view: how many points differ clearly, and how many of those are darker in the second. */
  const differ = (a, b, box) => ev(async ([box, ...two]) => {
    const [a, b] = await Promise.all(two.map(async (s) => {
      const i = await createImageBitmap(new Blob([Uint8Array.from(atob(s), (c) => c.charCodeAt(0))])), c = new OffscreenCanvas(i.width, i.height).getContext("2d");
      c.drawImage(i, 0, 0); return c.getImageData(...(box ?? [0, 0, i.width, i.height])).data;
    }));
    let changed = 0, darker = 0;
    for (let k = 0; k < a.length; k += 4) { const d = b[k] + b[k + 1] + b[k + 2] - a[k] - a[k + 1] - a[k + 2]; if (Math.abs(d) > 45) { changed++; if (d < 0) darker++; } }
    return { changed, darker };
  }, [box, a.toString("base64"), b.toString("base64")]);
  /** The sun's shadows in this view: the same picture without them and with them. */
  const shadows = async (name, x, z) => {
    // By the ground itself: does it stand between this place and the sun, within the 90 m the shadow reaches that way?
    const sun = await ev(() => window.__forge.theForge().blockout.atmosphere.reading().light), y = top(x, z) + .3;
    let shaded = false;
    for (let s = 1; s < 85 && !shaded; s += .5) shaded = top(x + sun[0] * s, z + sun[2] * s) > y + sun[1] * s;
    const two = [];
    for (const on of [false, true]) { await ev((on) => { window.__forge.theForge().blockout.atmosphere.shadowsHere = on; }, on); await page.waitForTimeout(900); two.push(await page.screenshot(on ? { path: file("shadow-" + name + ".png") } : {})); }
    result.pictures.push(file("shadow-" + name + ".png"));
    result.shadows = { ...result.shadows, [name]: { sun, shaded, ...await differ(...two) } };
  };
  /** A press in the level itself, on what is seen there. */
  const press = async (point) => {
    if (xr) {
      await ev((p) => {
        const group = window.__forge.theForge().group; let up = group, cam = null; while (up.parent) up = up.parent;
        up.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== up) cam = o; });
        const rig = cam.parent; rig.updateMatrixWorld(true);
        const eyes = cam.getWorldPosition(cam.position.clone()), from = eyes.clone().set(eyes.x + .25, eyes.y - .25, eyes.z), a = rig.worldToLocal(from);
        const d = rig.worldToLocal(group.localToWorld(eyes.clone().set(...p))).sub(a).normalize(), w = 1 - d.z, n = Math.hypot(d.y, d.x, w) || 1, r = window.__xr.controllers.right;
        r.position.set(a.x, a.y, a.z); r.quaternion.set(d.y / n, -d.x / n, 0, w / n);
      }, point);
      await page.waitForTimeout(400);
      await ev(() => window.__xr.controllers.right.updateButtonValue("trigger", 1));
      await releaseRead(page, "right");
    } else {
      const xy = await ev((p) => { const f = window.__forge.theForge(), r = f.renderer.domElement.getBoundingClientRect(), v = f.group.localToWorld(f.camera.position.clone().set(...p)).project(f.camera);
        return [r.left + (v.x + 1) * r.width / 2, r.top + (1 - v.y) * r.height / 2]; }, point);
      assert.match(await ev(([x, y]) => document.elementFromPoint(x, y)?.tagName ?? "nothing", xy), /^CANVAS/, "the level is covered at " + xy);
      await page.mouse.move(...xy); await page.waitForTimeout(250); await page.mouse.click(...xy);
    }
    await settle();
  };
  const refused = () => ev(() => { const f = window.__forge.theForge(); return [f.refused.n, f.refused.why]; });
  /** With `name` in hand at (x, z): what stands there after one press. */
  const put = async (name, x, z, y = top(x, z)) => {
    // Arriving is trying the world out. Back to building, on foot.
    if (await ev(() => { const f = window.__forge.theForge(); if (f.exploring) { f.explore(false); return true; } })) { await settle(); await ev(() => { const f = window.__forge.theForge(); if (f.view.active) return f.toggleView(false); }); await settle(); }
    if (xr) await ev(() => window.__nswpTest.controls.signal("hide:forge"));
    const before = await things(), [n] = await refused();
    await ev(([name, model]) => {
      const f = window.__forge.theForge();
      if (name === "model") { f.setMode("off"); f.placeModel(model, 30, 200, false, true); }
      else f.setMode("off", { entrance: "spawn", lamp: "light" }[name] ?? name);
      if (name === "effect") Object.assign(f.fx.draft, { kind: "Emitter", burst: "Fire" });
      if (name === "decal") Object.assign(f.stickers, { kind: "Hazard", size: 1500 });
    }, [name, seat]);
    await press([x, y, z]);
    const after = await things(), [m, why] = await refused();
    await ev(() => window.__forge.theForge().setMode("off", null));
    if (shut) {
      assert.ok(m > n, name + " is refused"); result.put[name] = why;
      assert.match(why, /(up to 24 m high|no lower than -8 m) for now\.$/); assert.deepEqual({ ...after, feet: 0 }, { ...before, feet: 0 });
      return;
    }
    assert.equal(m, n, name + " was refused: " + why);
    const made = after[name].at(-1);
    assert.ok(name === "entrance" ? made.floor !== undefined : after[name].length === before[name].length + 1, name + " stands there");
    const at = (name === "entrance" ? made.floor : made.y) / 1000;
    result.put[name] = [...(result.put[name] ?? []), { x: made.x / 1000, z: made.z / 1000, y: at, ground: y }];
    assert.ok(at > y - .4 && at < y + (name === "lamp" ? 4 : .6), name + " stands at " + at + " on ground at " + y);
  };
  await enter("recipe=/mountain.json");
  const arrive = async () => { await ev(() => window.__forge.theForge().testEntrance()); await page.waitForTimeout(800); await settle(); };
  await arrive();
  const first = await things();
  assert.ok(Math.abs(first.feet - top(-40, -36)) < .5, "people arrive on the mountain, at " + first.feet);
  await look(0, -20);
  await shot("arrived");
  const all = [["model", -41.2, -39.2], ["decal", -39.4, -40], ["effect", -38.2, -40.4], ["lamp", -41.9, -40.6], ["entrance", -40, -44, 200.9]];
  // A lamp could always stand up there.
  for (const one of all.filter(([name]) => !shut || name !== "lamp")) { await put(...one); if (one === all[0] && !shut) await shadows("mountain", -41.2, -39.2); }
  if (!shut) {
    await look(0, -14);
    await shot("near");
    const made = await things();
    assert.equal(made.format, 51);
    // What is drawn stands where it was put: the model's own place in the scene, and the flames' first pictures.
    result.drawn = await ev(() => { const f = window.__forge.theForge(), a = f.blockout.state.models[0], m = f.objects.placement(a.hash, 0); return m.elements.slice(12, 15); });
    assert.ok(Math.abs(result.drawn[1] - result.summit) < .6);
    // Back to nothing with one Undo each, and there again with Redo.
    const same = (t) => ({ ...t, feet: 0 });
    for (let i = 0; i < all.length; i++) { await ev(() => window.__forge.theForge().undo()); await settle(); }
    assert.deepEqual(same(await things()), same(first)); await shot("undone");
    for (let i = 0; i < all.length; i++) { await ev(() => window.__forge.theForge().redo()); await settle(); }
    assert.deepEqual(same(await things()), same(made));
    // Arriving is on the slab now.
    await arrive();
    result.lands = (await things()).feet; assert.ok(Math.abs(result.lands - 200.9) < .1, "the entrance is on the floor, at " + result.lands);
    await look(180, -20); await shot("from-the-entrance");
    // From lower down the slope, and from the valley.
    const go = async (x, z) => { await ev(([x, y, z]) => { const f = window.__forge.theForge(); f.groundOffset = y; window.__nswpTest.teleport(x, z); }, [x, top(x, z) + .1, z]); await page.waitForTimeout(1500); await settle(); };
    // A bench four times its size on the slope, from far off and lower: it is in the picture where it belongs, and gone with Undo.
    const high = [-40, top(-40, 0) + 1, 0];
    await go(-40, 40); await look(8, 180 / Math.PI * Math.atan2(high[1] - top(-40, 40), 40) - 12);
    await page.waitForTimeout(1500);
    const without = await page.screenshot();
    await ev(async ([pose]) => { const f = window.__forge.theForge(), s = f.blockout.state; await f.change({ ...s, models: s.models.map((a, i) => i ? a : { ...a, poses: [...a.poses, pose] }) }); },
      [{ x: -40000, y: Math.round(top(-40, 0) * 1000), z: 0, yaw: 0, scale: 400 }]);
    await settle(); await page.waitForTimeout(700);
    // Only around the place it stands in the picture: clouds go on moving. The headset's two eyes: the left one.
    const box = await ev((p) => {
      const f = window.__forge.theForge(), r = f.renderer.domElement.getBoundingClientRect(), eye = f.renderer.xr.isPresenting ? f.renderer.xr.getCamera().cameras[0] : f.camera, wide = f.renderer.xr.isPresenting ? r.width / 2 : r.width;
      const v = f.group.localToWorld(f.camera.position.clone().set(...p)).project(eye);
      return [Math.round(r.left + (v.x + 1) * wide / 2) - 30, Math.round(r.top + (1 - v.y) * r.height / 2) - 30, 60, 60];
    }, high);
    result.far = { away: Math.hypot(40, high[1] - top(-40, 40)), box, ...await differ(without, await page.screenshot(), box) }; await shot("from-the-slope");
    await ev(() => window.__forge.theForge().undo()); await settle();
    await go(88, 86); await look(180, -20);
    await put("model", 88.4, 89); await shadows("valley", 88.4, 89); await put("effect", 86.6, 89.4); await shot("valley");
    await ev(() => window.__forge.theForge().toggleView(true)); await settle();
    await shot("overview");
    const kept = await things();
    await page.waitForTimeout(1500);
    await enter("resume=1");
    assert.deepEqual(same(await things()), same(kept), "all of it is there after the reload");
    await arrive(); await look(180, -20); await shot("reloaded");
    // And the entrance on a floor down in the valley.
    await go(88, 86); await look(180, -20);
    await put("entrance", 88, 92.5, -62.1); await arrive();
    result.landsLow = (await things()).feet; assert.ok(Math.abs(result.landsLow + 62.1) < .1, "the entrance is on the valley's floor, at " + result.landsLow);
    await look(0, -20); await shot("valley-entrance");
  }
  if (!shut) {
    for (const [where, { darker, shaded }] of Object.entries(result.shadows)) {
      assert.ok(darker > 1500, "no shadow in the " + where + ": " + darker);
      assert.equal(darker > 300000, shaded, "the ground's own shade in the " + where + ": " + darker);
    }
    assert.ok(result.far.changed > 40, "the bench far up is not in the picture: " + result.far.changed);
  }
  assert.deepEqual(result.errors, []);
  result.passed = true;
} catch (e) { result.failure = e.stack ?? String(e); process.exitCode = 1; }
finally { clearTimeout(deadline); record(); console.log(JSON.stringify(result, null, 1)); await browser?.close(); }
