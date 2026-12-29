// node --import tsx sites/forge/build.mjs --characters
// node trials/forge-characters.mjs sites/forge/dist .shots/characters desk|headset
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { extname, resolve, sep, join } from "node:path";
import { chromium } from "playwright-core";
import { ROOT, SEALED, GRAPHICS, fulfill, siteRules } from "./lib.mjs";

const [dir, out, mode] = process.argv.slice(2);
if (!dir || !out || !["desk", "headset"].includes(mode)) throw Error("Give <dist> <out> desk|headset.");
const dist = resolve(dir),
  world = "https://forge.bitblocks.network",
  headers = siteRules(dist);
const folder = resolve(out, mode);
mkdirSync(folder, { recursive: true });
const timeout = setTimeout(() => {
  console.error("Character trial exceeded 58 seconds.");
  process.exit(2);
}, 58000);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: [...SEALED(), ...GRAPHICS, "--mute-audio"],
});
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ogg": "audio/ogg",
};
const errors = [],
  report = { mode, emulated: mode === "headset", cost: [], steps: [], errors };
function save(name, url) {
  if (!url.startsWith("data:image/png;base64,") || url.length < 1200) throw Error("Missing picture " + name);
  writeFileSync(join(folder, name + ".png"), Buffer.from(url.split(",")[1], "base64"));
}
try {
  const ctx = await browser.newContext({ viewport: { width: 1120, height: 720 }, serviceWorkers: "block" });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (["data:", "blob:"].includes(url.protocol)) return route.continue();
    if (url.origin !== world) return route.abort();
    const file = resolve(dist, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
    if (!file.startsWith(dist + sep) || !statSync(file, { throwIfNoEntry: false })?.isFile())
      return fulfill(route, { status: 404 });
    return fulfill(route, {
      path: file,
      headers: headers(url.pathname),
      contentType: types[extname(file)] ?? "application/octet-stream",
    });
  });
  if (report.emulated) {
    const iwer = readFileSync(join(ROOT, "node_modules/iwer/build/iwer.min.js"), "utf8");
    await ctx.addInitScript(
      iwer +
        "; window.__xr=new IWER.XRDevice(IWER.metaQuest3,{stereoEnabled:true}); window.__xr.installRuntime({forceInstall:true});",
    );
  }
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 240)));
  page.setDefaultTimeout(12000);
  await page.goto(world + "/?example=characters", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.__chrTrial && window.__nswpTest?.controls && window.__nswpTest.drawn));
  if (report.emulated) {
    await page.evaluate(() => {
      window.__xr.position.set(0, 1.6, 0);
      window.__nswpTest.controls.run("vr");
    });
    await page.waitForFunction(() => window.__nswpTest.state.xr === "presenting");
  }
  await page.waitForTimeout(1200);
  for (const on of [false, true]) {
    await page.evaluate((v) => window.__chrTrial.visible(v), on);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(folder, on ? "course-on.png" : "course-off.png") });
  }
  report.live = await page.evaluate(() => window.__nswpTest.drawn?.());
  for (const count of [1, 8, 24]) report.cost.push(await page.evaluate((n) => window.__chrTrial.cost(n), count));
  const { svg, ...gait } = await page.evaluate(() => window.__chrTrial.cycle());
  writeFileSync(join(folder, "character-knee.svg"), svg);
  report.gait = gait;
  report.skin = await page.evaluate(() => window.__chrTrial.skin());
  if (report.skin.draws !== 3) errors.push("Expected three shared skin draws.");
  const names = await page.evaluate(() => window.__chrTrial.names);
  if (names.length !== 6) throw Error("Expected the six Studio characters.");
  for (const name of names) {
    for (const [terrain, z] of [
      ["flat", -10.6],
      ["slope", -7.5],
      ["stairs", -1.35],
    ]) {
      for (const off of [true, false]) {
        const { pictures, ...metrics } = await page.evaluate((args) => window.__chrTrial.stride(...args), [name, z, off]);
        pictures.forEach((p, i) => save(name + "-" + terrain + "-" + (off ? "off" : "on-" + i), p));
        if (!off) {
          report.steps.push({ name, terrain, ...metrics });
          if (
            metrics.phases.some((phase, i) => Math.abs(phase - i / 4) > 0.05) ||
            pictures.length !== 4 ||
            new Set(pictures).size !== 4
          )
            errors.push(name + " " + terrain + " pictures missing or identical");
        }
      }
    }
  }
  save("lever", await page.evaluate(() => window.__chrTrial.lever()));
  await page.evaluate(() => window.__chrTrial.open());
  await page.waitForTimeout(650);
  await page.screenshot({ path: join(folder, "characters-panel.png") });
  if (!report.emulated) {
    const file = page.locator('aside[aria-label="Characters"] [data-id="chr-file"]');
    const bounds = await file.boundingBox();
    const bar = await page.evaluate(() => window.__nswpTest.controls.cover().bottom);
    report.fileClearancePx = bounds ? 720 - Math.max(112, bar) - bounds.y - bounds.height : -1;
    if (report.fileClearancePx < 0) errors.push("File button meets the bottom bar");
  }
  const run = async (id) => {
    const ok = await page.evaluate((id) => window.__nswpTest.controls.run(id), id);
    if (!ok) throw Error("Missing character action " + id);
  };
  await run("chr-put-dog");
  await page.waitForFunction(() => window.__chrTrial.state().length === 7);
  for (const mode of ["roam", "follow", "stay"]) {
    await run("chr-mode-" + mode);
    if (mode === "roam") await run("chr-only");
    await page.waitForFunction((mode) => window.__chrTrial.state()[6].mode === mode, mode);
  }
  await page.screenshot({ path: join(folder, "characters-choices.png") });
  await run("chr-joints");
  await page.waitForTimeout(160);
  await page.screenshot({ path: join(folder, "characters-joints.png") });
  await run("chr-joint-y1");
  await page.waitForTimeout(140);
  await page.screenshot({ path: join(folder, "characters-joints-raised.png") });
  await run("chr-undo");
  await run("chr-movement");
  await run("chr-walk-2");
  await run("chr-dial-limp1");
  await page.waitForTimeout(570);
  await page.screenshot({ path: join(folder, "characters-movement.png") });
  await run("chr-gesture-wag");
  await run("chr-when-press");
  await run("chr-play");
  if (!report.emulated) await page.locator('aside[aria-label="Characters"] [data-id="chr-play"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(370);
  await page.screenshot({ path: join(folder, "characters-when.png") });
  report.maxSlipMm = Math.max(...report.steps.map((s) => s.slipMm));
  report.maxHeightMm = Math.max(...report.steps.map((s) => s.heightMm));
  report.reachMm = report.steps.find((s) => s.name === "villager").reachMm;
  if (!(report.maxSlipMm <= 1 && report.maxHeightMm <= 1 && report.reachMm !== null && report.reachMm <= 30))
    errors.push("Contact outside tolerance");
  console.log(JSON.stringify({ ...report, steps: report.steps.length }, null, 2));
  if (errors.length) process.exitCode = 1;
} catch (e) {
  errors.push(String(e).slice(0, 400));
  throw e;
} finally {
  writeFileSync(join(folder, "report.json"), JSON.stringify(report, null, 2));
  await browser.close();
  clearTimeout(timeout);
}
