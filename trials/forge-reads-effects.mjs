// A world with effects of its own (world format 48) opens in a finished Forge, also one without the particle editor: it is drawn, it
// is kept with every word when the world is changed and undone, and no panel for it stands open. A world of before says what it said.
//
//   node --import tsx trials/forge-reads-effects.mjs [dist] [out]
//
// The ground of this land is 4.14 m up in its middle. Nothing is published. Every host but the page itself is refused.
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { GRAPHICS, SEALED } from "./lib.mjs";
import { origin, serveForge } from "./forge-seat-page.mjs";
import { starters } from "../sites/forge/src/effect-starters.ts";
import { site } from "../sites/forge/src/fx-data.ts";
import { original } from "../sites/forge/src/catalog.ts";
import { newRecipe, normalize, recipeText } from "../sites/forge/src/voxel/recipe.ts";
import { studio } from "../sites/forge/src/voxel/studio.ts";

const dist = resolve(process.argv[2] ?? "sites/forge/dist"), out = resolve(process.argv[3] ?? ".shots/reads-effects");
mkdirSync(out, { recursive: true });
setTimeout(() => { console.error("forge-reads-effects: over 2 minutes"); process.exit(2); }, 120000).unref();
let bad = 0;
const shots = {};
const check = (name, ok, got) => { if (!ok) bad++; console.log((ok ? "ok    " : "FAIL  ") + name + (ok || got === undefined ? "" : "  " + JSON.stringify(got).slice(0, 600))); };

/** The same words and numbers, in whatever order they stand. */
const inOrder = (x) => Array.isArray(x) ? x.map(inOrder) : x && typeof x === "object" ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, inOrder(x[k])])) : x ?? null;
const alike = (a, b) => JSON.stringify(inOrder(a)) === JSON.stringify(inOrder(b));

const plain = normalize(newRecipe(7));
const portal = starters.find((s) => s.name === "Portal").recipe;
const own = [{ id: 2, name: "Blue portal", ...portal, tint: 0x3377ff, fade: 0x1122cc }];
const world = structuredClone(plain);
world.studio ??= studio();
world.studio.paint = { ...structuredClone(world.studio.paint ?? original), effects: { own } };
world.studio.effects = [{ ...site("Emitter"), own: 2, x: 0, y: 4150, z: 0 }];
const texts = { "/plain.json": recipeText(plain), "/own.json": recipeText(normalize(world)) };
check("the world asks for format 48", JSON.parse(texts["/own.json"]).format === 48, JSON.parse(texts["/own.json"]).format);

const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const inside = (page, f) => page.evaluate("(" + f + ")(window.__forge.theForge())");
try {
  await Promise.all(Object.keys(texts).map(async (path) => {
    const name = path.slice(1, -5), errors = [];
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 1280, height: 800 } });
    await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
    await serveForge(ctx, dist);
    await ctx.route((u) => u.pathname === path, (r) => r.fulfill({ contentType: "application/json", body: texts[path] }));
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 300)));
    page.on("console", (m) => { if (/THREE\.WebGLProgram|shader error|GL_INVALID|too many/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
    await page.goto(origin + "/?recipe=" + path);
    await page.waitForFunction(() => { const f = window.__forge?.theForge?.(); return window.__nswpTest?.state?.["forge-ready"] && f?.ready && !f.refining; }, undefined, { timeout: 60000 });
    const now = () => inside(page, (f) => ({ root: f.root, format: f.recipe().format ?? 0, own: f.blockout.state.paint?.effects?.own ?? null, placed: (f.blockout.state.effects ?? []).map((e) => e.own ?? 0) }));
    const first = await now(), want = JSON.parse(texts[path]);
    check(name + ": opens and says its format", first.format === (want.format ?? 0), [first.format, want.format]);
    check(name + ": the effects are all there", alike(first.own, want.studio?.paint?.effects?.own) && first.placed.length === (want.studio?.effects?.length ?? 0), first);
    await page.getByRole("button", { name: /^(Start creating|Continue on mobile)$/ }).click({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(3000);
    shots[name] = (await page.screenshot({ path: join(out, name + ".png") })).toString("base64");
    await page.getByRole("button", { name: "Raise", exact: true }).first().click();
    await page.mouse.move(760, 600);
    await page.mouse.down();
    for (let i = 1; i <= 12; i++) { await page.mouse.move(760 + i * 9, 600 + i * 3); await page.waitForTimeout(25); }
    await page.mouse.up();
    const changed = (root, same) => page.waitForFunction(([r, s]) => { const f = window.__forge.theForge(); return f.ready && !f.refining && (f.root === r) === s; }, [root, same], { timeout: 20000 });
    await changed(first.root, false);
    const drawn = await now();
    check(name + ": a stroke leaves the effects and the format alone", alike(drawn.own, first.own) && drawn.format === first.format, drawn);
    await page.getByRole("button", { name: /^Undo/ }).first().click();
    await changed(first.root, true);
    check(name + ": Undo is the same world again", true);
    if (process.env.PANEL !== "open") check(name + ": no particle editor stands open", !(await page.locator('aside[aria-label="Particle editor"]').isVisible()));
    check(name + ": no errors", !errors.length, errors);
    await ctx.close();
  }));
  // The same land with and without it: in the middle of the picture, more than a few points are bluer.
  const paper = await browser.newPage();
  const bluer = await paper.evaluate(async ([a, b]) => {
    const read = async (x) => { const i = await createImageBitmap(await (await fetch("data:image/png;base64," + x)).blob()), c = new OffscreenCanvas(i.width, i.height).getContext("2d"); c.drawImage(i, 0, 0); return c.getImageData(400, 200, 600, 460).data; };
    const [p, q] = [await read(a), await read(b)];
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (q[i + 2] - q[i] > p[i + 2] - p[i] + 25) n++;
    return n;
  }, [shots.plain, shots.own]);
  check("own: the effect is seen", bluer > 2000, bluer);
  console.log("      points bluer than without it: " + bluer);
} catch (e) { check("went to the end", false, e.message); }
finally { await browser.close(); }
console.log(bad ? "NOT GREEN" : "GREEN");
process.exit(bad ? 1 : 0);
