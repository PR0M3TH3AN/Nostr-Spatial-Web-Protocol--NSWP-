// The Docent driven by a headset (docs/plans/docent-figure.md, phase 2), slice by slice. This is slice 1, the fit:
// a Docent drawn to a player's size by the artist's rule, set by hand here (the size is read from a headset in
// slice 2).
//
// trials/docent-entry.ts's page: five Docents side by side, facing the camera, each drawn to a size, with a red line
// at the eye height each is drawn to. A 1.40 m player (eye 1.31 m), the shortest legs alone can make (1.42), as
// built (no size), the tallest legs alone can make (1.73) and a 2.00 m player (eye 1.87 m). Each eye height is
// 0.936 of the player's height and each reach 0.33 of it (a person's proportions). What should happen: each stands
// upright on the floor, knees near straight, its eye at its line; its arms held out reach as far as its size; and
// the factors are the file's own (the legs, then the body by at most eight percent, then the arms).
//
// What is real: the kit's code and the artist's file, in a real Chrome (SwiftShader). Nothing is fetched from
// anywhere else.
//
//   npm run trial -- trials/docent-headset.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { ROOT as NSWP, SHOTS } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://docent-sizes.localhost";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
const shots = join(SHOTS, "docent-headset");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const work = mkdtempSync(join(tmpdir(), "docent-headset-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "docent-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "crowd.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/crowd.js"></script>');

// Players by height: eye 0.936 of it, reach (shoulder to wrist) 0.33 of it. Null: no size, the Docent as built.
const players = [
  { name: "a 1.40 m player", height: 1.4 },
  { name: "the shortest legs alone make", eye: 1.42, reach: 0.47 },
  { name: "as built", size: null },
  { name: "the tallest legs alone make", eye: 1.73, reach: 0.61 },
  { name: "a 2.00 m player", height: 2.0 },
].map((p) => ({ ...p, size: p.size === null ? null : p.height ? { eye: Math.round(p.height * 0.936 * 1000) / 1000, reach: Math.round(p.height * 0.33 * 1000) / 1000 } : { eye: p.eye, reach: p.reach } }));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== SITE) return route.abort();
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${SITE}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });

  const sizes = players.map((p) => p.size);
  check("five Docents drawn, four to a size", await page.evaluate((s) => window.docentTrial.setup(5, "sizes", [], s), sizes));
  await page.evaluate(() => window.docentTrial.measure(60));
  const stood = await page.evaluate(() => window.docentTrial.stances());
  results.stood = stood.map((s, i) => ({ player: players[i].name, asked: players[i].size, eye: s.eye, knees: s.knees, feetUp: s.feetUp, fit: s.fit && { thigh: +s.fit.legs.thigh.toFixed(3), shin: +s.fit.legs.shin.toFixed(3), upperArm: +s.fit.upperArm.toFixed(3), forearm: +s.fit.forearm.toFixed(3), body: +s.fit.body.toFixed(3), eye: +s.fit.eye.toFixed(3), reach: +s.fit.reach.toFixed(3) } }));
  check("each stands upright on the floor: knees near straight, feet on it", stood.every((s) => Math.max(...s.knees) < 15 && Math.abs(s.feetUp) < 0.03), results.stood);
  check("each one sized has its eye at its player's, within 3 cm", stood.every((s, i) => !players[i].size || Math.abs(s.eye - players[i].size.eye) < 0.03), results.stood);
  const [p140, short, , tall, p200] = stood.map((s) => s.fit);
  check("a 1.40 m player: the shortest legs, the body made smaller (no less than 0.92)", p140.legs.thigh === 0.78 && p140.legs.shin === 0.78 && p140.body >= 0.92 && p140.body < 1, p140);
  check("the shortest and tallest legs alone: no body scale", Math.abs(short.body - 1) < 0.01 && Math.abs(tall.body - 1) < 0.005, { short: short.body, tall: tall.body });
  check("a 2.00 m player: the longest legs, the body made larger (no more than 1.075)", p200.legs.thigh === 1.294 && p200.legs.shin === 1.22 && p200.body > 1 && p200.body <= 1.075, p200);
  check("the arms reach as far as each size asks", [p140, short, tall, p200].every((f, i) => Math.abs(f.reach - [players[0], players[1], players[3], players[4]][i].size.reach) < 0.005), [p140, short, tall, p200].map((f) => f.reach));
  await page.evaluate(() => window.docentTrial.look([0, 1.15, 8.4], [0, 1.0, 1.4]));
  await page.screenshot({ path: join(shots, "1-five-sizes-standing.png"), timeout: 120000 });
  await page.evaluate(() => window.docentTrial.armsOut(true));
  await page.evaluate(() => window.docentTrial.look([0, 1.15, 8.4], [0, 1.0, 1.4]));
  await page.screenshot({ path: join(shots, "2-five-sizes-arms-out.png"), timeout: 120000 });
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`docent-headset: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`docent-headset: ${Object.values(results).filter((r) => r === "ok").length} checks, all as expected`);
