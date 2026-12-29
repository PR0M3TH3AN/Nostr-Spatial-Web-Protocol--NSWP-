// Trees of every kind beside a person 1.75 m tall, from 2, 10 and 40 m: is a leaf as large as it is outside, on a small tree and on a tall one?
// node --import tsx trials/forge-leaf-size.mjs <dist> <out> [tree …]. No server, no login. Two builds make a pair: nothing here depends on the build.
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";

const [build, output, ...only] = process.argv.slice(2);
if (!build || !output) throw Error("Expected <dist> <out> [tree …]");
const dist = resolve(build), out = resolve(output);
mkdirSync(out, { recursive: true });
const rows = JSON.parse(readFileSync(join(ROOT, "sites/forge/src/tree-library.json"), "utf8")).rows;
/** Name of the picture, kind, height in metres. */
const all = [["banyan-10m", "Indian Banyan", 10], ["banyan-20m", "Indian Banyan", 20], ["oak", "English Oak", 10], ["oak-20m", "English Oak", 20], ["birch", "Silver Birch", 14],
  ["sugar-maple", "Sugar Maple", 18], ["spruce", "Norway Spruce", 18], ["willow", "Weeping Willow", 11]];
const trees = only.length ? all.filter(([n]) => only.includes(n)) : all;
const { original } = await import(join(ROOT, "sites/forge/src/catalog.ts"));
const { normalize, newRecipe } = await import(join(ROOT, "sites/forge/src/voxel/recipe.ts"));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] }), errors = [];
try {
  for (const [file, name, metres] of trees) {
    const height = Math.min(180, metres * 10), base = newRecipe(73, 320);
    const recipe = normalize({ ...base, terrain: { ...base.terrain, heightMm: 0 }, studio: { blocks: [], lights: [], sky: 0x637184, fill: 115, sun: 195, azimuth: 45, elevation: 50, surface: "natural",
      plants: [{ kind: "treeA", x: 0, z: 0, ...(metres * 10 > height ? { scale: Math.round(metres * 1000 / height) } : {}) }],
      paint: { ...original, garden: { treeA: { model: rows.findIndex((r) => r[0] === name), height, spread: height } } } } });
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1440, height: 900 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route(origin + "/leaves.json", (r) => fulfill(r, { status: 200, contentType: "application/json", body: JSON.stringify(recipe) }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(60000);
    page.on("pageerror", (e) => errors.push(file + ": " + e.message));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|could not grow|Plant worker/i.test(m.text())) errors.push(file + ": " + m.text().slice(0, 900)); });
    await page.goto(origin + "/?recipe=/leaves.json");
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"]);
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      if (!f.playing) f.explore(true);
      window.__forge.freezeBudget?.(true);
      const wind = f.blockout.wind, advance = wind.advance.bind(wind);
      wind.advance = (...a) => { advance(...a); wind.clock.value = 3; };
      for (const e of document.querySelectorAll("body *")) if (!e.querySelector("canvas") && e.tagName !== "CANVAS") e.style.visibility = "hidden";
    });
    const ready = () => page.waitForFunction(() => { const p = window.__forge.theForge().blockout.planting; return window.__forge.theForge().ready && !p.generated.taking && !p.cards.taking && p.generated.ready.size > 0; });
    await ready();
    // The person: legs, body and head, 1.75 m, of the page's own classes.
    await page.evaluate(() => {
      const f = window.__forge.theForge(), plant = [...f.blockout.planting.batches.values()][0], G = plant.geometry.constructor;
      const Attribute = plant.geometry.getAttribute("position").constructor;
      const box = (x, y, z, w, h, d) => { const p = [], n = []; for (const [a, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const b = (a + 1) % 3, c = (a + 2) % 3, q = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]; if (s < 0) q.reverse(); for (const [u, v] of q) { const e = [0, 0, 0], m = [0, 0, 0]; e[a] = s; e[b] = u; e[c] = v; m[a] = s; p.push(x + e[0] * w / 2, y + e[1] * h / 2, z + e[2] * d / 2); n.push(...m); } } return [p, n]; };
      const parts = [box(-.1, .42, 0, .15, .84, .18), box(.1, .42, 0, .15, .84, .18), box(0, 1.14, 0, .4, .6, .22), box(-.26, 1.1, 0, .1, .62, .13), box(.26, 1.1, 0, .1, .62, .13), box(0, 1.6, 0, .19, .29, .21)];
      const g = new G(); g.setAttribute("position", new Attribute(new Float32Array(parts.flatMap((v) => v[0])), 3)); g.setAttribute("normal", new Attribute(new Float32Array(parts.flatMap((v) => v[1])), 3));
      let Mesh = Object.getPrototypeOf(plant.constructor); while (Object.getPrototypeOf(Mesh).name && Mesh.prototype.isInstancedMesh) Mesh = Object.getPrototypeOf(Mesh);
      const material = f.blockout.planting.generated.base.clone(); material.onBeforeCompile = () => {}; material.customProgramCacheKey = () => "figure"; material.vertexColors = false; material.color.setHex(0xc8563a); material.map = null;
      const person = window.__person = new Mesh(g, material);
      plant.parent.add(person);
    });
    for (const [far, x, z, aim, px, pz] of [[2, 1.2, 2.6, metres * .28, .1, .75], [10, 0, 10, metres * .42, 1.7, 1.4], [40, 0, 40, metres * .45, 2.2, 1.4]]) {
      await page.evaluate(([x, z, aim, px, pz, far]) => {
        const f = window.__forge.theForge(), t = window.__nswpTest, y = f.groundBelow(f.recipe(), x, z, 60);
        f.groundOffset = y; t.teleport(x, z);
        const d = Math.hypot(x, z);
        t.face(Math.atan2(x, z) * 180 / Math.PI, Math.atan2(aim - 1.6, d) * 180 / Math.PI);
        f.camera.position.y = 1.6;
        window.__person.position.set(px, f.groundBelow(f.recipe(), px, pz, 60), pz);
      }, [x, z, aim, px, pz, far]);
      await page.waitForTimeout(700);
      await ready();
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(out, `${file}-${far}m.png`) });
    }
    console.log(file, JSON.stringify(await page.evaluate(() => { const p = window.__forge.theForge().blockout.planting; return [...p.batches.values()].filter((m) => m.count).map((m) => [m.name, m.userData.detail, m.geometry.index.count / 3]); })));
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(errors.length ? "Errors:\n" + [...new Set(errors)].join("\n") : "No errors.");
process.exitCode = errors.length ? 1 : 0;
