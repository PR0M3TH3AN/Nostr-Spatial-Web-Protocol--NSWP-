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
    // The person, 1.75 m: drawn over the picture where they would stand, always nearer than the tree.
    await page.evaluate(() => {
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 60 175"); svg.style.cssText = "position:fixed;z-index:99999;visibility:visible;overflow:visible";
      svg.innerHTML = '<g fill="#c8563a"><circle cx="30" cy="12" r="12"/><rect x="12" y="27" width="36" height="62" rx="9"/><rect x="2" y="29" width="9" height="60" rx="4"/><rect x="49" y="29" width="9" height="60" rx="4"/><rect x="13" y="86" width="15" height="89" rx="4"/><rect x="32" y="86" width="15" height="89" rx="4"/></g>';
      window.__person = document.body.appendChild(svg);
    });
    for (const [far, x, z, aim, px, pz] of [[2, 1.2, 2.6, Math.min(2.4, metres * .28), 1.5, .7], [10, 0, 10, metres * .36, 2.6, 3.5], [40, 0, 40, metres * .45, 4, 8]]) {
      await page.evaluate(([x, z, aim]) => {
        const f = window.__forge.theForge(), t = window.__nswpTest, y = f.groundBelow(f.recipe(), x, z, 60);
        f.groundOffset = y; t.teleport(x, z);
        const d = Math.hypot(x, z);
        t.face(Math.atan2(x, z) * 180 / Math.PI, Math.atan2(aim - 1.6, d) * 180 / Math.PI);
        f.camera.position.y = 1.6;
      }, [x, z, aim]);
      await page.waitForTimeout(700);
      await ready();
      await page.waitForTimeout(500);
      const seen = await page.evaluate(([px, pz]) => {
        const f = window.__forge.theForge(), c = f.camera, V = c.position.constructor, plants = [...f.blockout.planting.batches.values()][0].parent;
        const eye = new V().setFromMatrixPosition(c.matrixWorld), at = plants.localToWorld(new V(px, 0, pz));
        const on = (y) => { const p = new V(at.x, eye.y - 1.6 + y, at.z).project(c); return [(p.x + 1) / 2 * innerWidth, (1 - p.y) / 2 * innerHeight]; };
        const [x, foot] = on(0), [, head] = on(1.75), tall = foot - head, s = window.__person.style;
        s.height = tall + "px"; s.width = tall * 60 / 175 + "px"; s.left = x - tall * 30 / 175 + "px"; s.top = head + "px";
        return [Math.round(x), Math.round(head), Math.round(tall)];
      }, [px, pz]);
      if (!(seen[2] > 5) || seen[0] < 0 || seen[0] > 1440 || seen[1] > 900) errors.push(`${file} ${far} m: the person isn't in the picture ${seen}`);
      await page.screenshot({ path: join(out, `${file}-${far}m.png`) });
    }
    console.log(file, JSON.stringify(await page.evaluate(() => { const p = window.__forge.theForge().blockout.planting; return [...p.batches.values()].filter((m) => m.count).map((m) => [m.name, m.userData.detail, m.geometry.index.count / 3]); })));
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(errors.length ? "Errors:\n" + [...new Set(errors)].join("\n") : "No errors.");
process.exitCode = errors.length ? 1 : 0;
