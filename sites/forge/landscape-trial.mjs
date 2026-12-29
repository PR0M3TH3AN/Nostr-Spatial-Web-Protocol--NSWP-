import { normalize, stateRoot } from "./src/voxel/recipe.js";
import { woodland } from "./woodland.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, siteRules } from "../../trials/lib.mjs";
import { join, extname } from "node:path";
import { readFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { reveal } from "../../trials/forge-tools.mjs";

const dir = fileURLToPath(new URL(".", import.meta.url)),
  dist = join(dir, "dist"),
  rules = siteRules(dist);
const screens = join(dir, "../../.shots/landscape");
mkdirSync(screens, { recursive: true });
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...GRAPHICS],
});
const recipe = normalize(woodland());
try {
  // Render the actual procedural voices into a private offline graph. No
  // microphone, device output, fetches or permanent sound files.
  const { outputFiles } = await build({
    entryPoints: [join(dir, "src/wind-audio.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "windTrial",
  });
  const audioPage = await browser.newPage();
  await audioPage.addScriptTag({ content: outputFiles[0].text });
  const audio = await audioPage.evaluate(async () => {
    async function render(air, rustle, creak, trees = 1, brush = 1) {
      const context = new OfflineAudioContext(1, 24000 * 2, 24000);
      const effects = context.createGain();
      effects.connect(context.destination);
      const audio = new window.windTrial.WindAudio();
      audio.update({ context, effects }, { air, rustle, creak }, 0.81, trees, brush);
      const data = (await context.startRendering()).getChannelData(0);
      return Math.sqrt(data.reduce((v, x) => v + x * x, 0) / data.length);
    }
    return Promise.all([
      render("Breeze", "Off", "Off"),
      render("Off", "Leaves", "Off"),
      render("Off", "Off", "Timber"),
      render("Whistle", "Needles", "Bamboo"),
      render("Off", "Leaves", "Timber", 0, 0),
      render("Off", "Off", "Off"),
    ]);
  });
  await audioPage.close();
  if (!audio.slice(0, 4).every((n) => n > 0.0001 && n < 0.2) || audio[4] !== 0 || audio[5] !== 0) throw Error("Wind levels " + audio);
  console.log("Wind audio RMS", audio);
  const doc = { recipe, info: { root: await stateRoot(recipe) } };
  const slug = "woodland";
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.text().includes("Shader Error")) errors.push(m.text());
  });
  await page.routeWebSocket(/^wss?:/, (ws) => ws.close());
  await page.route("**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.origin !== "https://forge.test") return route.abort();
    const path = u.pathname === "/" ? "/index.html" : u.pathname;

    const types = {
      ".js": "text/javascript",
      ".html": "text/html",
      ".json": "application/json",
      ".glb": "model/gltf-binary",
      ".png": "image/png",
      ".ogg": "audio/ogg",
    };
    try {
      return route.fulfill({
        body: readFileSync(join(dist, path)),
        contentType: types[extname(path)] ?? "application/octet-stream",
        headers: rules(u.pathname),
      });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });

  await page.goto("https://forge.test/?recipe=/woodland.json");
  await page
    .waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] && window.__nswpTest.state.ready, null, { timeout: 75000 })
    .catch((e) => {
      throw Error(e + " " + errors.join());
    });
  if (doc.recipe.studio.backdrop)
    await page.waitForFunction(() => window.__nswpTest.state.forge.skyTriangles > 0, null, { timeout: 30000 });
  const data = await page.evaluate(() => ({
    root: window.__nswpTest.state.forge.root,
    eye: window.__forge.eyeClear(),
    at: window.__nswpTest.where(),
    count: window.__nswpTest.drawn(),
  }));
  console.log(slug, data, errors);
  if (errors.length) console.error(errors);
  if (errors.length || data.root !== doc.info.root || !data.eye) throw Error("arrival failed " + doc.info.root);
  await page.waitForTimeout(600);
  const frames = () =>
    page.evaluate(async () => {
      for (let i = 0; i < 7; i++) await new Promise(requestAnimationFrame);
    });
  const shot = async (name) => {
    await frames();
    await page.screenshot({ path: join(screens, name + ".png") });
  };
  const run = async (id) => {
    if (!(await page.evaluate((k) => window.__nswpTest.controls.run(k), id))) throw Error("action " + id);
    await frames();
  };
  await page.evaluate(() => {
    const t = window.__nswpTest;
    t.teleport(1.8, 5.25);
    t.face(5, 1);
  });
  await run("fg-explore");
  await shot("above");
  await page.evaluate(() => {
    const t = window.__nswpTest;
    t.teleport(-2.3, -6.4);
    t.face(-40, -3);
  });
  await shot("rapids");
  await page.evaluate(() => {
    const t = window.__nswpTest;
    t.teleport(-4.3, 6.8);
    t.face(16, -23);
  });
  await shot("ferns");
  await page.evaluate(() => {
    const t = window.__nswpTest;
    t.teleport(1.8, 5.25);
    t.face(5, 1);
  });
  await run("fg-explore");
  const button = (name) => page.getByLabel("Forge workspace").getByRole("button", { name, exact: true });
  await reveal(page.getByLabel("Forge workspace"), "Nature");
  await button("Nature").click();
  await shot("tools");
  await page
    .locator("nswp-hud")
    .getByRole("button", { name: /Wind · 50%/ })
    .first()
    .click({ timeout: 5000 });
  await shot("wind");
  await page.locator("nswp-hud").getByRole("button", { name: "Close", exact: true }).first().click({ timeout: 5000 });
  for (const item of ["power", "heading", "gust", "air", "rustle", "creak"]) await run("fg-wind-" + item);
  await page.waitForFunction(
    () => {
      const w = window.__forge.wind(),
        s = window.__forge.recipe().studio.sounds;
      return (
        w.strength === 75 && w.heading === 135 && w.gust === 100 && s.air === "Whistle" && s.rustle === "Off" && s.creak === "Bamboo"
      );
    },
    null,
    { timeout: 5000 },
  );
  const clock = await page.evaluate(() => window.__forge.wind().clock);
  await frames();
  if (!(await page.evaluate((t) => window.__forge.wind().clock > t, clock))) throw Error("Wind never advanced");
  for (let i = 0; i < 6; i++) await run("forge-undo");
  await page.waitForFunction((root) => window.__nswpTest.state.forge.root === root, doc.info.root, { timeout: 5000 });
  await run("fg-wind");
  await run("fg-tab-kits");
  await run("fg-kit-2");
  await run("fg-kit-sounds");
  await page.waitForFunction(() => window.__forge.recipe().studio.sounds.air === "Whistle" && window.__forge.wind().heading === 90);
  await run("forge-undo");
  await page.waitForFunction((root) => window.__nswpTest.state.forge.root === root, doc.info.root, { timeout: 5000 });
  await run("fg-tab-nature");
  await run("fg-water-style");
  await shot("glacier");
  await run("fg-sea");
  for (let n = 0; n < 9; n++) await run("fg-water-up");
  await page.waitForFunction(() => window.__nswpTest.state["forge-submerged"] === true, null, { timeout: 6000 });
  await shot("below");
  await run("forge-view");
  await page.waitForFunction(() => window.__nswpTest.state.forge.overview && !window.__nswpTest.state["forge-submerged"]);
  await run("forge-view");
  await page.waitForFunction(() => !window.__nswpTest.state.forge.overview && window.__nswpTest.state["forge-submerged"]);
  await run("fg-water-down");
  await run("fg-sea");
  await page.waitForFunction(() => window.__nswpTest.state["forge-submerged"] === false, null, { timeout: 6000 });
  await run("forge-view");
  await page.waitForFunction(() => window.__nswpTest.state.forge.overview);
  await shot("overview");
  for (const name of ["river", "forest", "rock", "grow", "drain"]) {
    await run("fg-land-" + name);
    const before = await page.evaluate(() => window.__forge.recipe().studio.marks.length);
    await page.mouse.move(550, 335);
    await page.mouse.down();
    await page.mouse.move(623, 424, { steps: 10 });
    await page.mouse.up();
    await page.waitForFunction((n) => window.__forge.recipe().studio.marks.length === n + 1, before, { timeout: 7000 });
  }
  await button("Clear").or(button("Pan")).first().click();
  await button("Smooth").click();
  await page.mouse.move(550, 335);
  await page.mouse.down();
  await page.mouse.move(625, 418, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(() => window.__forge.recipe().edits.at(-1)?.op === "smooth", null, { timeout: 12000 });
  await frames();
  const hash = await page.evaluate(() => window.__nswpTest.state.forge.root);
  await page.goto("https://forge.test/?root=" + hash);
  await page.waitForFunction((hash) => window.__nswpTest?.state?.forge?.root === hash, hash, { timeout: 25000 });
  if (errors.length) throw Error(errors.join());
  console.log("Landscape edits, submersion, resurfacing and reload passed", hash);
} finally {
  await browser.close();
}
