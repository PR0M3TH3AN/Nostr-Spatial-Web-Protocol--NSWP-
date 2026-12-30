// Drawing a pond: at the desk with the mouse, then with a hand in a made-up headset. An open ring closes and fills, the water lies
// flat in colours of its own beside a rolling sea, and one Undo takes back the pond with its settings.
// node --import tsx trials/forge-draw-pond.mjs      (after building Forge; DIST=<folder> for another build, SHOTS=<folder> for pictures)
// About a minute and a half. Sealed: every host but Forge is refused.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { pressTool } from "./forge-tools.mjs";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network";
const { siteRules, GRAPHICS, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const { original } = await import(join(root, "sites/forge/src/catalog.ts")), { rollingSea } = await import(join(root, "sites/forge/src/environment.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
mkdirSync(SHOTS, { recursive: true });
setTimeout(() => { console.error("forge-draw-pond: over 5 minutes"); process.exit(2); }, 300000).unref();

// Land two metres above a rolling sea in Lagoon colours, a bay in the west, a hill in the east.
const SEA = 2000, stroke = (id, op, x, z, y, radiusMm, height) => ({ id, op, radiusMm, pointsMm: [[x, y, z]], profile: { curve: "round", core: op === "dig" ? 60 : 5, height, noise: 0, scale: 8000 } });
const bay = [-28000, -14000, 0, 14000, 28000].flatMap((z, i) => Array.from({ length: 5 }, (_, k) => stroke(1 + i * 5 + k, "dig", -26000, z, 4000 - k * 900, 16000, 900)));
const hill = Array.from({ length: 5 }, (_, k) => stroke(26 + k, "add", 20000, -14000, 4000 + k * 900, 15000, 900));
const made = (minutes) => recipes.normalize({ seed: 4, terrain: { heightMm: 0 }, edits: [...bay, ...hill], studio: { ...studio(), surface: "natural", ocean: true, sea: SEA, atmosphere: { minutes, clouds: 35, scale: 50, speed: 20, haze: 20, shadows: false }, paint: { ...original, water: "Lagoon", waterFX: rollingSea({}) } } });
const worlds = { "/day.json": recipes.recipeText(made(720)) };
const ring = (x, z, r, squash = 1) => Array.from({ length: 21 }, (_, i) => { const a = .4 + i * .27, w = r * (1 + .12 * Math.sin(3 * a)); return [x + w * Math.cos(a), z + squash * w * Math.sin(a)]; });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("engine not found in app.js"); return out; };
let bad = 0;
const check = (n, ok, got) => { console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
const errors = [], shaders = [];
async function open(headset) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, serviceWorkers: "block" });
  if (headset) await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: true }); window.__xr.installRuntime({ forceInstall: true });`);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== WORLD) return route.abort();
    if (worlds[url.pathname]) return route.fulfill({ status: 200, contentType: "application/json", body: worlds[url.pathname] });
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: url.pathname === "/app.js" ? opened(readFileSync(on, "utf8")) : readFileSync(on) });
  });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) shaders.push(m.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const ev = (f, a) => page.evaluate(f, a);
  const until = async (f, ms) => { for (const end = Date.now() + ms; ; await page.waitForTimeout(100)) { const g = await Promise.resolve().then(f).catch(() => null); if (g || Date.now() > end) return g; } };
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 20000);
  const load = async (name) => { await page.goto(WORLD + "/?recipe=" + name); check("ready: " + name, await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 60000)); await settled(); await page.waitForTimeout(1500); };
  const run = async (id, value) => { await ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]); await page.waitForTimeout(300); await settled(); };
  return { ctx, page, ev, until, settled, load, run,
    pic: (n) => page.screenshot({ path: join(SHOTS, "draw-pond-" + n + ".png") }),
    rows: () => ev(() => window.__nswpTest.controls.view().sections.flatMap((s) => s.items).filter((i) => /^fg-(water|land)-/.test(i.id)).map((i) => ({ id: i.id, label: i.label, on: i.on }))),
    draft: () => ev(() => { let m; window.__forge.it().group.traverse((o) => { if (o.name === "forge-pond-draft") m = o; }); return { shown: m.visible, triangles: m.geometry.drawRange.count / 3 }; }),
    text: () => ev(() => JSON.stringify(window.__forge.it().recipe())),
    now: () => ev(() => { const s = window.__forge.it().blockout.state; return { pond: s.marks?.at(-1), ponds: s.marks?.length ?? 0, waters: s.waters ?? [] }; }),
    ground: (x, z) => ev(([x, z]) => window.__forge.it().blockout.soil(x * 1000, z * 1000), [x, z].map((v) => Math.round(v * 1000) / 1000)),
    water: (x, z) => ev(([x, z]) => window.__forge.it().blockout.water.waterLevel(x * 1000, z * 1000), [x, z]) };
}
try {
  const d = await open(false), { page, ev } = d;
  await d.load("/day.json");
  // Where a place on the ground is in the picture.
  const spot = ([x, z]) => ev(([x, z]) => { const f = window.__forge.it(), V = f.camera.position.constructor, y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000, v = f.group.localToWorld(new V(x, y, z)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, [x, z]);
  const draw = async (line, during) => { await page.mouse.move(...await spot(line[0])); await page.mouse.down(); for (const p of line.slice(1)) { await page.mouse.move(...await spot(p), { steps: 3 }); await page.waitForTimeout(40); } await during?.(); await page.mouse.up(); await page.waitForTimeout(400); await d.settled(); await page.waitForTimeout(1500); };
  await pressTool(page.getByLabel("Forge workspace"), "Water"); await page.waitForTimeout(400);
  await page.getByLabel("Forge inspector", { exact: true }).locator('[data-id="fg-land-pond"]').first().click({ timeout: 8000 }); await d.settled();
  const rows = await d.rows(), row = (id) => rows.find((r) => r.id === id);
  check("the outline comes first and is chosen, the brush second", row("fg-water-outline")?.label === "Draw the outline" && row("fg-water-outline").on === true && row("fg-water-brush")?.label === "Brush" && row("fg-water-brush").on === false && rows.indexOf(row("fg-water-outline")) < rows.indexOf(row("fg-water-brush")), rows.slice(0, 12));
  check("one line says what to do", row("fg-water-pond-help")?.label === "Draw around it and let go.", row("fg-water-pond-help"));
  const top = await d.until(() => page.getByLabel("Forge inspector", { exact: true }).locator('[data-id="fg-water-outline"]').boundingBox(), 5000); // The panel may just be drawn again.
  check("and both stand at the top of the panel", top && top.y > 100 && top.y < 300, top);
  const stand = async (x, z, pitch) => { await ev(([x, z, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(0, pitch); }, [x, z, pitch]); await page.waitForTimeout(900); };
  await stand(2, 19, -20);
  const before = await d.text();
  await draw(ring(2, 4, 6), async () => { check("while drawing, the area is filled", (await d.draft()).shown && (await d.draft()).triangles > 8, await d.draft()); await d.pic("1-desk-drawing"); });
  let s = await d.now(); await d.pic("2-desk-pond");
  check("letting go closes and fills it", s.ponds === 1 && s.pond.enclosed && await d.water(2, 4) === s.pond.points[0][2] && !(await d.draft()).shown, [s.pond?.points.length, await d.water(2, 4)]);
  check("flat, with colours of its own", s.waters.length === 1 && s.waters[0].fx.still.height === 0 && s.waters[0].shallow !== undefined, s.waters);
  const heights = await ev(async () => { const w = window.__forge.it().blockout.water, out = [[], []]; for (let i = 0; i < 12; i++) { out[0].push(w.surfaceLevel(2000, 4000)); out[1].push(w.surfaceLevel(-27000, 4000)); await new Promise((r) => setTimeout(r, 200)); } return out.map((a) => Math.round(Math.max(...a) - Math.min(...a))); });
  check("the pond stands still, in mm, while the sea beside it rolls", heights[0] === 0 && heights[1] > 20, heights);
  await d.run("forge-undo");
  check("one Undo takes back the pond and its settings", await d.text() === before);
  await d.run("forge-redo");
  const slope = ring(12, -14, 5), under = await Promise.all(slope.map(([x, z]) => d.ground(x, z)));
  await stand(12, 0, -14);
  await draw(slope, () => d.pic("3-desk-slope-drawing"));
  s = await d.now(); await d.pic("4-desk-slope-pond");
  // On a steep side it lies on a bank of at most 1.5 m on its lower side, so less of the hill is dug away.
  check("on the hill's side the water lies at its lower side, on a low bank at most", s.ponds === 2 && s.pond.points[0][2] < Math.min(...under) + 1500 && s.pond.points[0][2] > Math.min(...under) - 500 && Math.max(...under) - Math.min(...under) > 800, [s.pond?.points[0][2], Math.min(...under), Math.max(...under)]);
  const kept = await d.text();
  await draw([[12, -5], [12.3, -5]]);
  check("too short a line says so and changes nothing", await d.text() === kept && /too short for a pond/.test(await ev(() => window.__forge.it().refused.why)), await ev(() => window.__forge.it().refused.why));
  // Beside the sea, by day and at dusk: the same place, seen from the land.
  const near = JSON.parse(kept); worlds["/seen-day.json"] = recipes.recipeText(near);
  near.studio.atmosphere.minutes = 1090; worlds["/seen-dusk.json"] = recipes.recipeText(near);
  await d.ctx.close();

  const v = await open(true);
  for (const time of ["day", "dusk"]) {
    await v.load("/seen-" + time + ".json"); await v.run("fg-explore"); await v.page.waitForTimeout(1200);
    await v.page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}" });
    for (const [name, x, y, z, yaw, pitch] of [["beside-the-sea", 14, 8, 6, 90, -20], ["close", 9.5, 4, 5, 80, -22]]) {
      await v.ev(([x, y, z, yaw, pitch]) => { const f = window.__forge.it(); f.groundOffset = y; window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); }, [x, y, z, yaw, pitch]); await v.page.waitForTimeout(1500); await v.pic("5-" + name + "-" + time);
    }
  }
  await v.load("/day.json");
  await v.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.19, 0, 0, .98); window.__nswpTest.controls.run("vr"); });
  check("in VR", await v.until(() => v.ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await v.page.waitForTimeout(1500);
  const wrist = (up) => v.ev((up) => { const l = window.__xr.controllers.left; if (up) { l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); } else { l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); } }, up);
  const press = async (label) => { const ok = await v.ev((l) => window.__nswpTest.console.pressLabelled(l), label); await v.page.waitForTimeout(500); await v.settled(); return ok; };
  await v.ev(() => { window.__nswpTest.teleport(2, 14); window.__nswpTest.face(0, 0); }); await wrist(true); await v.page.waitForTimeout(900);
  check("on the wrist: Water, then Pond", await press("Water") && await press("Pond")); await v.page.waitForTimeout(500); await v.pic("6-vr-wrist");
  const shown = (await v.ev(() => window.__nswpTest.console.describe()));
  check("the wrist shows both ways to make one, and the help", /Draw the outline/.test(JSON.stringify(shown)) && /Brush/.test(JSON.stringify(shown)) && /Draw around it and let go/.test(JSON.stringify(shown)), shown.buttons?.slice(0, 20));
  await wrist(false); await v.page.waitForTimeout(400);
  const aim = ([x, z]) => v.ev(([x, z]) => {
    const f = window.__forge.it(), y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000; let top = f.group, cam; while (top.parent) top = top.parent;
    top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && !o.parent.isCubeCamera) cam = o; });
    const V = cam.position.constructor, Q = cam.quaternion.constructor, r = window.__xr.controllers.right, from = new V(.2, 1.35, -.3), to = cam.parent.worldToLocal(f.group.localToWorld(new V(x, y, z)));
    const q = new Q().setFromUnitVectors(new V(0, 0, -1), to.sub(from).normalize()); r.position.set(from.x, from.y, from.z); r.quaternion.set(q.x, q.y, q.z, q.w);
  }, [x, z]).then(() => v.page.waitForTimeout(140));
  const trigger = (n) => v.ev((n) => window.__xr.controllers.right.updateButtonValue("trigger", n), n);
  const byHand = await v.text(), line = ring(2, 5, 5, .7);
  await aim(line[0]); await v.page.waitForTimeout(300); await trigger(1); await v.page.waitForTimeout(200);
  for (const p of line.slice(1)) await aim(p);
  check("drawn with a hand, the area is filled", (await v.draft()).shown && (await v.draft()).triangles > 8, await v.draft()); await v.pic("7-vr-drawing");
  await trigger(0); await v.page.waitForTimeout(400); await v.settled(); await v.page.waitForTimeout(1500);
  const h = await v.now(); await v.pic("8-vr-pond");
  check("and letting go makes the pond, flat and with its own colours", h.ponds === 1 && h.pond.enclosed && h.waters.length === 1 && await v.water(2, 5) === h.pond.points[0][2], [h.pond?.points.length, h.waters]);
  await v.run("forge-undo"); check("one Undo takes it back in VR", await v.text() === byHand);
  await v.ctx.close();
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
