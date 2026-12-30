// Water drawn into other water and high up a mountain, at the desk with the mouse and with a hand in a made-up headset, and swimming
// in and out of it. A pond brushed out over the sea lies at the sea's level, a river that stops at the shore reaches the water, and
// a pond on a high hillside either lies at the ground there or is refused without digging anything.
// node --import tsx trials/forge-waters-together.mjs   (after building Forge; DIST=<folder> for another build, SHOTS=<folder>)
// CLOSED=1 for the release that reads format 49 and does not write it yet. BEFORE=1 only takes the pictures, from an older build.
// PART=<name>[,<name>] runs only these, each within about a minute; without it all of them run, in about five minutes:
//   pond-to-sea river-to-sea deep-sea hillside mountain mountain-lake rivers-meet bed-line swim bed-line-phone headset
// Sealed: every host but Forge is refused.
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, normalize, extname } from "node:path";
import { pressTool } from "./forge-tools.mjs";
const root = process.cwd(), pw = await import(join(root, "node_modules/playwright-core/index.mjs"));
const DIST = process.env.DIST ?? join(root, "sites/forge/dist"), WORLD = "https://forge.bitblocks.network", OPEN = !process.env.CLOSED, BEFORE = !!process.env.BEFORE;
const { siteRules, GRAPHICS, SEALED, SHOTS } = await import(join(root, "trials/lib.mjs"));
const recipes = await import(join(root, "sites/forge/src/voxel/recipe.ts")), { studio } = await import(join(root, "sites/forge/src/voxel/studio.ts"));
const { original } = await import(join(root, "sites/forge/src/catalog.ts"));
const IWER = readFileSync(join(root, "node_modules/iwer/build/iwer.min.js"), "utf8");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png" };
mkdirSync(SHOTS, { recursive: true });
const PARTS = ["pond-to-sea", "river-to-sea", "deep-sea", "hillside", "mountain", "mountain-lake", "rivers-meet", "bed-line", "swim", "bed-line-phone", "headset"], only = process.env.PART?.split(",").filter(Boolean) ?? PARTS;
for (const name of only) if (!PARTS.includes(name)) { console.error("no part called " + name + ". There are: " + PARTS.join(" ")); process.exit(2); }

const SEA = 2000, look = { surface: "natural", atmosphere: { minutes: 720, clouds: 35, scale: 50, speed: 20, haze: 20, shadows: false }, paint: { ...original, water: "Lagoon" } };
// Land six metres high, and a seabed west of x = 0.
const coast = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, op: "dig", radiusMm: 16000, pointsMm: [[-16000, 6000 - i * 1500, -30000], [-16000, 6000 - i * 1500, 30000]], profile: { curve: "round", core: 40, height: 1500, noise: 0, scale: 8000 } }));
const T = 160000, high = (base, slope, marks) => recipes.normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: base, heightMm: 0 }, studio: { ...studio(), ...look, ...(marks ? { marks } : {}) },
  edits: [{ id: 1, op: "add", radiusMm: 64000, pointsMm: [[48000, base, 0]], profile: { curve: "linear", core: 0, height: Math.round(64000 * slope), noise: 0, scale: 8000, pitchMm: 1000 } }] });
const lake = [{ kind: "pond", natural: true, after: 1, radius: 9000, depth: 2600, points: [[-20000, 0, 59935]] }];
// A tall map whose seabed goes down to -12 m within seven metres of the shore.
const deep = recipes.normalize({ seed: 4, boundsMm: [-T, -128000, -T, T, 384000, T], terrain: { baseMm: 3000, heightMm: 0 }, studio: { ...studio(), ...look, sea: 0 },
  edits: [{ id: 1, op: "dig", radiusMm: 48000, pointsMm: [[-48000, 3000, -60000], [-48000, 3000, 60000]], profile: { curve: "linear", core: 85, height: 15000, noise: 0, scale: 8000, pitchMm: 1000 } }] });
const worlds = {
  "/deep-sea.json": recipes.recipeText(deep),
  "/coast.json": recipes.recipeText(recipes.normalize({ seed: 4, terrain: { baseMm: 6000, heightMm: 0 }, edits: coast, studio: { ...studio(), ...look, sea: SEA } })),
  "/hill.json": recipes.recipeText(high(40000, .5)), "/rivers.json": recipes.recipeText(high(60000, .15)),
  "/slope.json": recipes.recipeText(high(4000, .5)), "/mountain.json": recipes.recipeText(high(60000, .5)),
  ...(BEFORE ? {} : { "/high-lake.json": recipes.recipeText(high(60000, .15, lake)) }),
};
const ring = (x, z, r) => Array.from({ length: 21 }, (_, i) => { const a = .4 + i * .27; return [x + r * Math.cos(a), z + r * Math.sin(a)]; });
const line = (a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => a.map((v, k) => v + (b[k] - v) * i / n));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const opened = (js) => { const out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "it:()=>$1,$&"); if (out === js) throw Error("engine not found in app.js"); return out; };
const BED = "You're editing, so you walk on the bed. Choose Explore to swim.";
// Standing in deep water in Edit: the line shows once, and what it names is there to press.
async function bedLine(v, where, pic) {
  const begin = v.page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ });
  if (await begin.isVisible()) {
    await v.stand(-20, 0, 0, 90, -5); await v.page.waitForTimeout(4500);
    check("it isn't said behind the welcome " + where, !await v.ev(() => localStorage.getItem("forge-bed-told")));
    await v.stand(12, 0, 0, 90, -5); await begin.click();
  }
  // Where the world is kept is told once too, at the same place. Both can be read.
  const told = v.page.locator(".told");
  check("where the world is kept is told " + where, await v.until(() => told.isVisible(), 12000)); await v.stand(-20, 0, 0, 90, -5);
  const line = v.page.getByText(BED, { exact: true }).first();
  check("in deep water in Edit, the line shows " + where, await v.until(() => line.isVisible(), 8000)); await v.page.waitForTimeout(400); await v.pic(pic);
  const [a, b] = [await line.boundingBox(), await told.boundingBox()];
  check("it stands over the words about where the world is kept, and covers none of them " + where, !!a && !!b && a.y + a.height <= b.y, [a, b]);
  const button = v.page.getByRole("button", { name: "Explore", exact: true }).first();
  // Not only on the page: its middle is what a finger or the mouse would press there.
  check("and a button called Explore is in sight " + where, await v.until(() => button.evaluate((e) => { const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return x > 0 && y > 0 && x < innerWidth && y < innerHeight && !!e.getRootNode().elementFromPoint(x, y)?.closest("button")?.isSameNode(e); }), 5000)); await v.pic(pic + "-explore");
  check("one walks on the bed", !await v.swimming());
  check("it counts as said once it stood there " + where, await v.until(() => v.ev(() => localStorage.getItem("forge-bed-told") === "1"), 6000));
}
let bad = 0;
const check = (n, ok, got) => { if (BEFORE) return console.log("     ", n, ok ? "yes" : "no", got === undefined ? "" : JSON.stringify(got).slice(0, 300)); console.log(ok ? "ok  " : "FAIL", n, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); if (!ok) bad++; };
const errors = [], shaders = [];
async function open(headset, phone) {
  const ctx = await browser.newContext({ ...(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1600, height: 1000 } }), serviceWorkers: "block" });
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
  const settled = () => until(() => ev(() => { const f = window.__forge.it(); return f.ready && !f.switching && !f.refining && !f.pending; }), 30000);
  const load = async (name) => { await page.goto(WORLD + "/?recipe=" + name); check("ready: " + name, await until(() => ev(() => window.__nswpTest?.state?.["forge-ready"] === true), 90000)); await settled(); await page.waitForTimeout(1500); };
  // The ground's height goes with the place, as when Forge itself moves them: a visitor put inside a hill is taken back to where they
  // last stood, and one put over lower ground falls. They land first. Raised in the same moment, they would ease back down to the ground.
  const stand = async (x, z, up, yaw, pitch) => {
    await ev(([x, z, yaw, pitch]) => { window.__nswpTest.teleport(x, z); window.__nswpTest.face(yaw, pitch); const f = window.__forge.it(); f.kit.plantBody?.(); f.walkingTarget = f.settle = f.lastFoot = null; f.groundOffset = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000; }, [x, z, yaw, pitch]); await page.waitForTimeout(1500);
    const y = await ev(([x, z, up]) => { const f = window.__forge.it(); f.walkingTarget = f.settle = null; return f.groundOffset = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000 + up; }, [x, z, up]); await page.waitForTimeout(700);
    const [now, ...at] = await ev(() => [window.__forge.offset(), ...window.__nswpTest.where()]); if (Math.abs(now - y) > .2 || Math.hypot(at[0] - x, at[1] - z) > .3) check("the visitor stands where the trial puts them", false, { is: [at[0], now, at[1]], meant: [x, y, z] });
  };
  return { ctx, page, ev, until, settled, load, stand,
    run: async (id, value) => { await ev(([id, value]) => window.__nswpTest.controls.run(id, value), [id, value]); await page.waitForTimeout(300); await settled(); },
    pic: (n) => page.screenshot({ path: join(SHOTS, "waters-" + n + ".png") }),
    text: () => ev(() => JSON.stringify(window.__forge.it().recipe())), refused: () => ev(() => window.__forge.it().refused?.why ?? ""),
    marks: () => ev(() => window.__forge.it().blockout.state.marks ?? []),
    ground: (x, z) => ev(([x, z]) => window.__forge.it().blockout.soil(x * 1000, z * 1000), [x, z]),
    water: (x, z) => ev(([x, z]) => window.__forge.it().blockout.water.waterLevel(x * 1000, z * 1000), [x, z]),
    feet: () => ev(() => window.__forge.offset()), swimming: () => ev(() => window.__forge.it().customMotion) };
}
/** From straight above and from the bank, without the panels. */
async function pictures(d, name, [x, z], far, bank) {
  await d.page.mouse.move(800, 5); // The brush isn't in them either.
  const style = await d.page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}" });
  await d.stand(x, z + far * .35, far, 0, -70); await d.pic(name + "-above");
  await d.stand(...bank); await d.pic(name + "-bank");
  await style.evaluate((e) => e.remove());
}
// Each part has two minutes, and says how long it took. One that hangs is named.
async function part(name, run) {
  if (!only.includes(name)) return;
  const begun = Date.now(), late = setTimeout(() => { console.error("forge-waters-together: " + name + " takes over two minutes"); process.exit(2); }, 120000);
  console.log("--", name); await run(); clearTimeout(late); console.log("--", name, Math.round((Date.now() - begun) / 1000) + " s");
}
try {
  const d = await open(false), { page, ev } = d;
  const spot = ([x, z]) => ev(([x, z]) => { const f = window.__forge.it(), V = f.camera.position.constructor, y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000, v = f.group.localToWorld(new V(x, y, z)).project(f.camera), c = document.querySelector("canvas").getBoundingClientRect(); return [c.left + (v.x + 1) / 2 * c.width, c.top + (1 - v.y) / 2 * c.height]; }, [x, z]);
  const draw = async (path) => { await page.mouse.move(...await spot(path[0])); await page.mouse.down(); for (const p of path.slice(1)) { await page.mouse.move(...await spot(p), { steps: 3 }); await page.waitForTimeout(40); } await page.mouse.up(); await page.waitForTimeout(400); await d.settled(); await page.waitForTimeout(1500); };
  const tool = async (kind, way) => { await pressTool(page.getByLabel("Forge workspace"), "Water"); await page.waitForTimeout(300); const row = (id) => page.getByLabel("Forge inspector", { exact: true }).locator(`[data-id="${id}"]`).first(); await row("fg-land-" + kind).click({ timeout: 8000 }); await d.settled(); if (way) { await row("fg-water-" + way).click({ timeout: 8000 }); await d.settled(); } };

  let m;
  await part("pond-to-sea", async () => {
  await d.load("/coast.json"); await tool("pond", "brush"); await d.stand(-2, 14, 10, 0, -38);
  const bed = await d.ground(-12, 0);
  await draw(line([4, 0], [-9, 0]));
  m = (await d.marks()).at(-1);
  check("a pond brushed out over the sea lies at the sea's level", m?.kind === "pond" && m.points.every((p) => p[2] === (OPEN ? SEA : SEA - 260)), m?.points[0]);
  const wall = await ev(() => { let top = -1e9; for (let x = -16; x <= -6; x += .5) for (let z = -8; z <= 8; z += .5) top = Math.max(top, window.__forge.it().blockout.soil(x * 1000, z * 1000)); return top; });
  check("and no wall stands over the sea around it", wall < SEA, { wall, bed });
  await pictures(d, "1-pond-into-sea", [-4, 0], 26, [6, 12, 2, 40, -14]);
  });

  await part("river-to-sea", async () => {
  await d.load("/coast.json"); await tool("river"); await d.stand(4, 14, 10, 0, -38);
  await draw(line([14, 0], [-2, 0]));
  m = (await d.marks()).at(-1);
  check("a river that stops just short of the sea runs on into it", m?.kind === "river" && m.points.at(-1)[2] < SEA && m.points.at(-1)[0] < -500, m?.points.at(-1));
  await pictures(d, "2-river-to-sea", [0, 0], 26, [6, 12, 2, 40, -14]);
  });

  await part("deep-sea", async () => {
  await d.load("/deep-sea.json"); await tool("river"); await d.stand(4, 14, 10, 0, -38);
  await draw(line([14, 0], [1, 0]));
  m = (await d.marks()).at(-1);
  check("a river reaches a sea that is twelve metres deep, and isn't refused", m?.kind === "river" && m.points.at(-1)[2] < -5000 && await d.water(-3, 0) === 0 && await d.ground(-3, 0) < 0, [m?.points.at(-1), await d.refused()]);
  check("its bed is written no lower than this build may", !!m && Math.min(...m.points.map((p) => p[2])) >= (OPEN ? -12100 : -8000));
  await pictures(d, "9-river-to-deep-sea", [0, 0], 26, [6, 12, 2, 40, -14]);
  // Close to its mouth, with the eye half a metre above the sea. The brush is out of the picture.
  const bare = await page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}" });
  await page.mouse.move(800, 5);
  for (const [name, x, z, yaw] of [["mouth-from-the-side", -5, 5, -42], ["mouth-from-the-front", -8, .5, -90]]) {
    await d.stand(x, z, 0, yaw, 6);
    const eye = await ev(() => { const f = window.__forge.it(); f.walkingTarget = f.settle = null; f.groundOffset = .5 - f.lastHead.y; return f.lastHead.y; }); await page.waitForTimeout(700);
    check("the eye is half a metre above the sea", Math.abs(await d.feet() + eye - .5) < .1, [await d.feet(), eye]); await d.pic("9-" + name);
  }
  await bare.evaluate((e) => e.remove());
  });

  await part("hillside", async () => {
  await d.load("/slope.json"); await tool("pond", "outline"); await d.stand(0, 17, 10, 0, -34);
  await draw(ring(0, 0, 6));
  await pictures(d, "3-hillside", [0, 0], 30, [-12, 10, 3, -50, -8]);
  check("a pond on a steep hillside is made", (await d.marks()).length === 1, [(await d.marks())[0]?.points[0], await d.refused()]);
  if (OPEN && !BEFORE) {
    // Out of it uphill, by the slope behind it.
    const level = (await d.marks())[0].points[0][2] / 1000;
    await d.stand(0, 0, 0, -90, 0); await d.run("fg-explore"); await page.waitForTimeout(1200); await ev(() => { document.activeElement?.blur(); window.__nswpTest.face(-90, 0); });
    await page.keyboard.down("w"); const out = await d.until(async () => await d.feet() > level + 5, 20000); await page.keyboard.up("w");
    check("one walks out of it up the slope into the hill", out, [level, await d.feet()]);
  }
  });

  await part("mountain", async () => {
  await d.load("/mountain.json"); await tool("pond", "outline"); await d.stand(0, 17, 10, 0, -34);
  const before = await d.text(), here = await d.ground(0, 0);
  await draw(ring(0, 0, 6));
  if (OPEN) check("a pond high on a mountain lies at the ground there", Math.abs((await d.marks())[0]?.points[0][2] - here) < 5000, [(await d.marks())[0]?.points[0], here]);
  else { check("a pond high on a mountain is refused and nothing is dug", await d.text() === before && await d.ground(0, 0) === here, here); check("in plain words", /too high here\. For now, ponds and rivers work up to 24 m\./.test(await d.refused()), await d.refused()); }
  await pictures(d, "4-mountain", [0, 0], 30, [-12, 10, 3, -50, -8]);
  });

  if (OPEN && !BEFORE) {
    await part("mountain-lake", async () => {
    await d.load("/hill.json"); await tool("pond", "outline"); await d.stand(24, 17, 10, 0, -34);
    const at = await d.ground(24, 0); await draw(ring(24, 0, 6)); m = (await d.marks()).at(-1);
    check("a lake halfway up a mountain, at sixty metres", m?.kind === "pond" && Math.abs(m.points[0][2] - at) < 5000, [m?.points[0], at]);
    await pictures(d, "12-mountain-lake", [24, 0], 30, [24, 8, 0, 20, -14]);
    const bare = await page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}" });
    await d.stand(-10, 6, 0, -80, 18); await d.pic("12-mountain-lake-from-below"); await bare.evaluate((e) => e.remove());
    });

    await part("rivers-meet", async () => {
    await d.load("/rivers.json"); await tool("river"); await d.stand(0, 14, 24, 0, -62);
    await draw(line([9, 5], [-10, 5])); await d.stand(0, 14, 24, 0, -62); await draw(line([8, -7], [-4, 4.4]));
    const two = await d.marks(), end = two.at(-1)?.points.at(-1);
    check("two rivers are drawn, high up", two.length === 2 && two.every((p) => p.kind === "river" && p.points[0][2] > 50000), [await d.refused(), end]);
    // From inside the one to inside the other, every place on the way is under water.
    const way = await ev(() => { const f = window.__forge.it(), at = []; for (let i = 0; i <= 14; i++) { const x = -2 - 2 * i / 14, z = 2.7 + 2.3 * i / 14; at.push(Math.round(f.blockout.water.waterLevel(x * 1000, z * 1000) - f.blockout.soil(x * 1000, z * 1000))); } return at; });
    check("no bank is left standing where they meet", way.every((deep) => deep > 0), way);
    await pictures(d, "13-rivers-meet", [-3, 4], 22, [-9, 9, 1.2, -55, -14]);
    });
  }

  if (!BEFORE) {
    if (OPEN) await part("bed-line", async () => { const t = await open(false); await t.load("/high-lake.json"); await bedLine(t, "at the desk", "10-bed-line-desk"); await t.ctx.close(); });
    await part("swim", async () => {
    await d.load("/high-lake.json");
    check("a saved lake at 60 m is read and drawn where it lies", await d.water(-20, 0) === 59935 && await d.ground(-20, 0) < 57600, [await d.water(-20, 0), await d.ground(-20, 0)]);
    await pictures(d, "5-high-lake", [-20, 0], 34, [-6, 12, 2, 55, -10]);
    await d.stand(-6, 0, 0, 90, -5); await d.run("fg-explore"); await page.waitForTimeout(1200); await ev(() => { document.activeElement?.blur(); window.__nswpTest.face(90, -5); });
    const shore = await d.feet();
    await page.keyboard.down("w");
    check("walking into it, one swims", await d.until(d.swimming, 15000), await d.feet());
    await page.waitForTimeout(1500); await page.keyboard.up("w"); await page.waitForTimeout(1500);
    const floats = await d.feet();
    check("with the head over the water", Math.abs(floats - (59.935 - 1.2)) < .25, floats); await d.pic("6-swimming-desk");
    await page.keyboard.down("q"); await page.waitForTimeout(700); await page.keyboard.up("q");
    check("Q goes down", await d.feet() < floats - .3, await d.feet());
    await ev(() => window.__nswpTest.face(-90, -5)); await page.keyboard.down("w");
    check("and one walks out again over the shore", await d.until(async () => !await d.swimming() && Math.abs(await d.feet() - shore) < .4, 25000), await d.feet());
    await page.keyboard.up("w");
    });
  }
  await d.ctx.close();

  if (!BEFORE) {
    if (OPEN) await part("bed-line-phone", async () => { const t = await open(false, true); await t.load("/high-lake.json"); await bedLine(t, "on a phone", "11-bed-line-phone"); await t.ctx.close(); });
    await part("headset", async () => {
    const v = await open(true);
    await v.load("/coast.json");
    await v.ev(() => { window.__xr.position.set(0, 1.6, 0); window.__xr.quaternion.set(-.19, 0, 0, .98); window.__nswpTest.controls.run("vr"); });
    check("in VR", await v.until(() => v.ev(() => window.__nswpTest?.state?.xr === "presenting"), 30000)); await v.page.waitForTimeout(1500);
    const wrist = (up) => v.ev((up) => { const l = window.__xr.controllers.left; if (up) { l.position.set(.17, 1.24, -.43); l.quaternion.set(-.270598, -.653281, .270598, .653281); } else { l.position.set(-.25, 1.05, -.2); l.quaternion.set(0, 0, 0, 1); } }, up);
    const press = async (label) => { const ok = await v.ev((l) => window.__nswpTest.console.pressLabelled(l), label); await v.page.waitForTimeout(500); await v.settled(); return ok; };
    await v.ev(() => { window.__nswpTest.teleport(-1, 9); window.__nswpTest.face(0, 0); }); await wrist(true); await v.page.waitForTimeout(900);
    check("on the wrist: Water, Pond, Brush", await press("Water") && await press("Pond") && await press("Brush")); await wrist(false); await v.page.waitForTimeout(500);
    const aim = ([x, z]) => v.ev(([x, z]) => {
      const f = window.__forge.it(), y = f.blockout.soil(Math.round(x * 1000), Math.round(z * 1000)) / 1000; let top = f.group, cam; while (top.parent) top = top.parent;
      top.traverse((o) => { if (!cam && o.isPerspectiveCamera && o.parent && o.parent !== top && !o.parent.isCubeCamera) cam = o; });
      const V = cam.position.constructor, Q = cam.quaternion.constructor, r = window.__xr.controllers.right, from = new V(.2, 1.35, -.3), to = cam.parent.worldToLocal(f.group.localToWorld(new V(x, y, z)));
      const q = new Q().setFromUnitVectors(new V(0, 0, -1), to.sub(from).normalize()); r.position.set(from.x, from.y, from.z); r.quaternion.set(q.x, q.y, q.z, q.w);
    }, [x, z]).then(() => v.page.waitForTimeout(140));
    const trigger = (n) => v.ev((n) => window.__xr.controllers.right.updateButtonValue("trigger", n), n);
    const path = line([4, 0], [-7, 0]);
    await aim(path[0]); await v.page.waitForTimeout(300); await trigger(1); await v.page.waitForTimeout(200); for (const p of path.slice(1)) await aim(p); await trigger(0);
    await v.page.waitForTimeout(400); await v.settled(); await v.page.waitForTimeout(1500);
    const p = (await v.marks()).at(-1);
    check("drawn with a hand, it lies at the sea's level too", p?.kind === "pond" && p.points.every((q) => q[2] === (OPEN ? SEA : SEA - 260)), p?.points[0]); await v.pic("7-vr-pond");
    if (OPEN) {
      const deep = await v.ev(() => { const f = window.__forge.it(); for (let x = -8; x > -28; x--) if (f.blockout.water.waterLevel(x * 1000, 0) - f.blockout.soil(x * 1000, 0) > 1600) return x; return null; });
      await v.ev((x) => window.__nswpTest.teleport(x, 0), deep); await v.page.waitForTimeout(2600); await v.pic("12-bed-line-headset");
      check("in deep water in Edit, the line counts as said in a headset", deep !== null && await v.until(() => v.ev(() => localStorage.getItem("forge-bed-told") === "1"), 8000), [deep, await v.feet()]);
    }
    await wrist(true); await v.page.waitForTimeout(900);
    check("on the wrist: Explore", await press("Explore") && await v.until(() => v.ev(() => window.__nswpTest.state.forge.exploring), 5000)); await wrist(false); await v.page.waitForTimeout(1200);
    await v.ev(() => { window.__nswpTest.teleport(6, 0); window.__nswpTest.face(90, 0); }); await v.page.waitForTimeout(800);
    const stick = (y) => v.ev((y) => window.__xr.controllers.left.updateAxes("thumbstick", 0, y), y);
    await stick(-1);
    check("with the stick into the sea, one swims in a headset", await v.until(v.swimming, 20000), await v.feet());
    await v.page.waitForTimeout(1500); await stick(0); await v.page.waitForTimeout(1500);
    check("and floats at the still water's level", Math.abs(await v.feet() - (SEA / 1000 - 1.2)) < .1, await v.feet()); await v.pic("8-vr-swimming");
    await v.ctx.close();
    });
  }
  check("no shader failed", !shaders.length, shaders); check("no page errors", !errors.length, errors);
} catch (e) { bad++; console.log("STOPPED", String(e.stack ?? e).slice(0, 900)); } finally { await browser.close(); }
console.log(bad ? "bad " + bad : "all good"); process.exit(bad ? 1 : 0);
