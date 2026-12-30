// How somebody's clothes and the dog's fur look at 1, 3 and 10 m, by day and by a lamp, as they were beside as they are. Made-up lights, no
// world and no server: the characters' own drawing on a plain floor.
//   node trials/forge-cast-look.mjs <out> [quick|time]
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { GRAPHICS, ROOT, SEALED } from "./lib.mjs";

const out = resolve(process.argv[2] ?? ""), mode = process.argv[3] ?? "";
if (!process.argv[2]) throw Error("Give a folder for the pictures.");
mkdirSync(out, { recursive: true });
const { outputFiles } = await build({ entryPoints: [join(ROOT, "trials/forge-cast-look-page.ts")], bundle: true, write: false, format: "esm", target: "es2022", logLevel: "error" });
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const stop = setTimeout(() => { console.error("Time limit"); process.exit(2); }, 170000), errors = [], report = { shots: [] };
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /THREE\.WebGLProgram|shader error|GL_INVALID/i.test(m.text())) errors.push(m.text().slice(0, 900)); });
  await page.route("**/*", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>Look</title>" }));
  await page.goto("https://look.test/");
  await page.addScriptTag({ type: "module", content: outputFiles[0].text });
  await page.waitForFunction(() => !!window.made || false, null, { timeout: 30000 });
  report.card = await page.evaluate(() => window.card());
  report.made = await page.evaluate(() => window.made);
  // Both pictures of a pair, side by side. From 10 m a cut-out, each point three times as wide.
  const pair = async (name, o, cut, sides = [false, 6]) => {
    const url = await page.evaluate(async ({ o, cut, sides }) => {
      const c = document.createElement("canvas"), k = c.getContext("2d"), info = [];
      c.width = 1800; c.height = 900;
      k.imageSmoothingEnabled = false;
      for (const after of sides) {
        const s = window.shoot({ ...o, after }), i = new Image();
        i.src = s.url;
        await i.decode();
        const w = 900 / cut;
        k.drawImage(i, (900 - w) / 2, (900 - w) / 2, w, w, info.length ? 900 : 0, 0, 900, 900);
        info.push([s.draws, s.triangles]);
      }
      return { url: c.toDataURL("image/png"), info };
    }, { o, cut, sides });
    const path = join(out, name + ".png");
    writeFileSync(path, Buffer.from(url.url.split(",")[1], "base64"));
    report.shots.push({ path, left: [sides[0], ...url.info[0]], right: [sides[1], ...url.info[1]] });
  };
  const views = {
    dog: { 1: { at: [0, 0.44, 0.05], turn: 1.0, high: 0.85 }, 3: { at: [0, 0.42, -0.1], turn: 1.0, high: 1.3 }, 10: { at: [0, 0.42, -0.1], turn: 1.0, high: 1.6 } },
    villager: { 1: { at: [0, 0.98, 0], turn: 0.45, high: 1.25 }, 3: { at: [0, 0.9, 0], turn: 0.45, high: 1.55 }, 10: { at: [0, 0.9, 0], turn: 0.45, high: 1.6 } },
  };
  if (mode !== "time") for (const who of ["dog", "villager"]) for (const metres of mode === "quick" ? [1, 3] : [1, 3, 10]) for (const light of mode === "quick" && metres > 1 ? ["day"] : ["day", "room"])
    await pair(`${who}-${metres}m-${light}`, { who, metres, light, ...views[who][metres] }, metres === 10 ? 4 : 1);
  if (mode !== "time") await pair("dog-neck-halfm-day", { who: "dog", metres: 0.55, light: "day", at: [0.08, 0.45, 0.2], turn: 0.9, high: 0.62 }, 1);
  if (mode !== "time") await pair("dog-behind-1m-day", { who: "dog", metres: 1, light: "day", at: [0, 0.38, -0.3], turn: 2.3, high: 0.7 }, 1);
  if (mode === "") await pair("villager-legs-1m-day", { who: "villager", metres: 1, light: "day", at: [0, 0.55, 0], turn: 0.7, high: 0.9 }, 1);
  // Three layers at the left, six at the right.
  if (mode !== "time") {
    await pair("dog-three-or-six-1m-day", { who: "dog", metres: 1, light: "day", ...views.dog[1] }, 1, [3, 6]);
    await pair("dog-three-or-six-2m-day", { who: "dog", metres: 2, light: "day", ...views.dog[3] }, 1, [3, 6]);
    await pair("dog-three-or-six-behind-day", { who: "dog", metres: 1, light: "day", at: [0, 0.38, -0.3], turn: 2.3, high: 0.7 }, 1, [3, 6]);
  }
  if (mode !== "quick") report.time = await page.evaluate(async () => [await window.time("dog", 1, 1, 3), await window.time("dog", 3, 1, 3), await window.time("dog", 10, 1, 3), await window.time("villager", 1, 1, 3), await window.time("dog", 3, 10, 2)]);
} finally { clearTimeout(stop); await browser.close(); }
report.errors = errors;
writeFileSync(join(out, "look" + (mode ? "-" + mode : "") + ".json"), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report, (k, v) => (k === "all" ? undefined : v), 1));
process.exit(errors.length ? 1 : 0);
