// Pictures of a house in a world file, from where somebody would stand: 6 m in front of its door at eye height, from the other three
// sides, and from above with all of it. It takes the largest building in the file, wherever that stands. The file is a Forge recipe as JSON (`JSON.stringify(page.recipe())`), or a downloaded world. The built Forge
// is opened offline: nothing is sent, saved or published. After building Forge:
//   node trials/forge-spot-pictures.mjs <world.json> <folder> [metres=6] [--vulkan]
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { chromium } from "playwright-core";
import { buildingIn } from "./building-in-recipe.mjs";
import { fulfill, GRAPHICS, ROOT, SEALED, siteRules } from "./lib.mjs";

const [file, folder, metres = "6"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!file || !folder || !(+metres > 0)) { console.error("forge-spot-pictures: <world.json> <folder> [metres]"); process.exit(2); }
const world = JSON.parse(readFileSync(file, "utf8")), recipe = world.recipe ?? world;
const dist = resolve(process.env.DIST ?? join(ROOT, "sites/forge/dist")), origin = "https://forge.bitblocks.network";
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".wasm": "application/wasm", ".webp": "image/webp", ".svg": "image/svg+xml" };
mkdirSync(folder, { recursive: true });
setTimeout(() => { console.error("forge-spot-pictures: over 4 minutes"); process.exit(2); }, 240000).unref();

const at = buildingIn(recipe);
if (!at) { console.error("forge-spot-pictures: nothing is built in " + file); process.exit(1); }
console.log("looking at:", JSON.stringify(at));
// The door's side first, then on round the house.
const [ox, oz] = at.out, sides = [["1-door", ox, oz], ["side-left-of-the-door", oz, -ox], ["side-behind", -ox, -oz], ["side-right-of-the-door", -oz, ox]];

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED("forge.bitblocks.network"), ...GRAPHICS] });
let bad = 0;
try {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1600, height: 1000 } });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (["blob:", "data:"].includes(u.protocol)) return route.continue();
    if (u.origin !== origin) return route.abort();
    const on = normalize(join(dist, u.pathname.endsWith("/") ? u.pathname + "index.html" : u.pathname));
    if (!on.startsWith(dist + "/") || !existsSync(on)) return route.abort();
    let body = readFileSync(on);
    if (u.pathname === "/app.js") {
      const js = body.toString("utf8"), out = js.replace(/groundHere:\(\)=>([\w$]+)\?\./, "theForge:()=>$1,$&");
      if (out === js) throw Error("the engine wasn't found in app.js");
      body = out;
    }
    return fulfill(route, { status: 200, headers: siteRules(dist)(u.pathname), contentType: types[extname(on)] ?? "application/octet-stream", body });
  });
  const page = await ctx.newPage(), errors = [], ev = (f, a) => page.evaluate(f, a);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/");
  await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"], null, { timeout: 90000 });
  await ev((r) => { const f = window.__forge.theForge(); return f.load(r, f.prefix); }, recipe);
  await page.waitForFunction((n) => { const f = window.__forge.theForge(); return f.ready && (f.recipe().studio?.blocks.length ?? 0) === n; }, recipe.studio?.blocks.length ?? 0, { timeout: 60000 });
  await ev(() => window.__nswpTest.controls.run("fg-explore"));
  await page.waitForTimeout(2500);
  await page.addStyleTag({ content: "body *:not(canvas){visibility:hidden!important} canvas{visibility:visible!important}" });
  // The camera is held where the picture is taken from, whatever the walk would do there.
  await ev(() => {
    const c = window.__forge.theForge().camera, was = c.updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      was.call(this, force);
      const e = window.__eye;
      if (!e) return;
      const m = this.matrixWorld, up = [0, 1, 0];
      const V = this.position.constructor, eye = new V(...e.from), look = new V(...e.to);
      m.lookAt(eye, look, new V(...up)); m.setPosition(eye);
      this.matrixWorldInverse.copy(m).invert();
    };
  });
  const picture = async (name) => { await page.waitForTimeout(1500); await page.screenshot({ path: join(folder, name + ".png") }); console.log("picture:", join(folder, name + ".png")); };
  let ground = 0;
  for (const [name, dx, dz] of sides) {
    // Straight before the door; from the other sides as far from the house, before its middle.
    const to = name === "1-door" ? at.front : { x: at.x, z: at.z }, away = name === "1-door" ? +metres : (Math.abs(dx) * at.w + Math.abs(dz) * at.d) / 2 + +metres;
    const sx = to.x + dx * away, sz = to.z + dz * away;
    await ev(([x, z]) => { window.__eye = undefined; window.__nswpTest.teleport(x, z); }, [sx, sz]);
    await page.waitForTimeout(1200);
    const y = await ev(() => { const { camera } = window.__forge.theForge(); return camera.getWorldPosition(camera.position.clone()).y; });
    ground = Math.max(ground, y - 1.6);
    await ev((e) => { window.__eye = e; }, { from: [sx, y, sz], to: [to.x, y - 0.1, to.z] });
    await picture(name);
  }
  const up = Math.max(at.w, at.d, 6) * 1.6 + at.h;
  // A little towards the door: from straight above a roof can be as grey as the ground.
  await ev((e) => { window.__eye = e; }, { from: [at.x + ox * up * 0.4, ground + up, at.z + oz * up * 0.4], to: [at.x, ground + at.h / 2, at.z] });
  await picture("2-above");
  await ev((e) => { window.__eye = e; }, { from: [at.x + up * 0.55, ground + up * 0.75, at.z + up * 0.55], to: [at.x, ground + at.h / 2, at.z] });
  await picture("3-from-a-hill");
  if (errors.length) { console.error("the page said:", errors.slice(0, 3)); bad++; }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
