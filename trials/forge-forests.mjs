// The ready forests of "My forests" as somebody finds them who has painted one: from its edge, on a path within it, and under its trees.
// node --import tsx trials/forge-forests.mjs <dist> <out> [forest …]. LIGHT=day,dusk. No server, no login.
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, GRAPHICS, SEALED, fulfill } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { person, stand } from "./forge-person.mjs";

const [build, output, ...only] = process.argv.slice(2);
if (!build || !output) throw Error("Expected <dist> <out> [forest …]");
const dist = resolve(build), out = resolve(output), lights = (process.env.LIGHT ?? "day,dusk").split(",");
mkdirSync(out, { recursive: true });
const forests = JSON.parse(readFileSync(join(ROOT, "sites/forge/examples/forest-recipes.json"), "utf8"));
const { original } = await import(join(ROOT, "sites/forge/src/catalog.ts"));
const { normalize, newRecipe } = await import(join(ROOT, "sites/forge/src/voxel/recipe.ts"));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] }), errors = [];
try {
  for (const [name, wood] of Object.entries(forests)) {
    const file = name.toLowerCase().replaceAll(" ", "-");
    if (only.length && !only.includes(file)) continue;
    const base = newRecipe(73, 320), at = (...p) => p.map(([x, z]) => [x * 1000, z * 1000, 0]);
    const recipe = normalize({ ...base, terrain: { ...base.terrain, heightMm: 0 }, studio: { blocks: [], lights: [], sky: 0x9fb4c4, fill: 115, sun: 195, azimuth: 145, elevation: 42, surface: "natural", plants: [],
      marks: [{ kind: "grass", radius: 24000, points: at([-40, -45], [40, -45], [40, 0], [-40, 0]) },
        { kind: "forest", radius: 24000, scale: 100, fringe: 40, sow: wood.sow, points: at([-30, -45], [30, -45]) },
        { kind: "clear", radius: 1800, points: at([0, 0], [2, -30], [-3, -62]) }],
      paint: { ...original, garden: wood.designs } } });
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1440, height: 900 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route(origin + "/forest.json", (r) => fulfill(r, { status: 200, contentType: "application/json", body: JSON.stringify(recipe) }));
    const page = await ctx.newPage();
    page.setDefaultTimeout(90000);
    page.on("pageerror", (e) => errors.push(file + ": " + e.message));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|could not grow|Plant worker/i.test(m.text())) errors.push(file + ": " + m.text().slice(0, 900)); });
    await page.goto(origin + "/?recipe=/forest.json");
    await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"]);
    await page.evaluate(() => {
      const f = window.__forge.theForge();
      if (!f.playing) f.explore(true);
      window.__forge.freezeBudget?.(true);
      const wind = f.blockout.wind, advance = wind.advance.bind(wind);
      wind.advance = (...a) => { advance(...a); wind.clock.value = 3; };
      for (const e of document.querySelectorAll("body *")) if (!e.querySelector("canvas") && e.tagName !== "CANVAS") e.style.visibility = "hidden";
    });
    const ready = async () => {
      await page.waitForFunction(() => { const f = window.__forge.theForge(), p = f.blockout.planting; return f.ready && !f.refining && !p.generated.taking && !p.cards.taking && !p.grass.pending && p.generated.ready.size > 0; });
      await page.waitForTimeout(700);
    };
    await ready();
    await person(page);
    console.log(name, await page.evaluate(() => window.__forge.theForge().blockout.visiblePlants.length), "plants");
    for (const light of lights) {
      await page.evaluate((m) => {
        const b = window.__forge.theForge().blockout, s = structuredClone(b.state);
        if (!s.atmosphere && m === 720) return;
        s.atmosphere = { minutes: 720, clouds: 48, scale: 65, speed: 35, haze: 30, shadows: true, ...s.atmosphere, minutes: m };
        b.apply(s);
      }, light === "dusk" ? 1050 : 720);
      for (const [view, x, z, tx, tz, up, px, pz] of [["edge", 0, 14, 0, -30, 4.5, 1.6, 8], ["path", .6, -20, 1.4, -42, 3, 2.2, -26], ["under", 9, -40, -6, -52, 2.5, 6.6, -43.6]]) {
        await page.evaluate(([x, z, tx, tz, up]) => {
          const f = window.__forge.theForge(), t = window.__nswpTest, y = f.groundBelow(f.recipe(), x, z, 60);
          f.groundOffset = y; t.teleport(x, z);
          t.face(Math.atan2(x - tx, z - tz) * 180 / Math.PI, Math.atan2(up - 1.6, Math.hypot(tx - x, tz - z)) * 180 / Math.PI);
          f.camera.position.y = 1.6;
        }, [x, z, tx, tz, up]);
        await page.waitForTimeout(600);
        await ready();
        await stand(page, px, pz);
        await page.screenshot({ path: join(out, `${file}-${view}-${light}.png`) });
      }
    }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(errors.length ? errors.join("\n") : "No errors.");
if (errors.length) process.exitCode = 1;
