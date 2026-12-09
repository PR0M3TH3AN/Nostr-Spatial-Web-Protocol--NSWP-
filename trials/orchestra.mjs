// Where players go (NSWP-18, "A stage": `players`): a work's band as `nswp music add` reads it (Messiah No. 4, its
// strings, oboes and organ) on a stage laid out as the Cathedral's, the organ's console where the Cathedral gives it
// and every other player where the kit lays an orchestra out. What should hold:
//   A. Every player placed, each 1.2 m or more from every other, none nearer the choir than its clear line, and every
//      one but the organist facing the conductor's mark.
//   B. Strings from the audience's left: violins, violas, cellos, basses; the winds behind them, further from the mark.
//   C. Every one seated, as an orchestra's players are: on a chair, a stool for the bass, its hips on the seat's top,
//      its music stand's desk half a metre above it.
// Pictures from where the audience sits, to look at: mid-nave both sides, the front pew, and the front pew's view
// narrowed to the players.
//
// What is real: the kit's code and the artist's Docent file, a real Chrome drawing with SwiftShader. Nothing is played.
//
//   npm run build -w @nswp/core && npm run trial -- trials/orchestra.mjs <a work's folder holding performance.json>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
if (!FROM || !existsSync(join(FROM, "performance.json"))) throw new Error("Name a work's folder holding its performance.json (as nswp music add writes it).");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
const PAGE = "https://orchestra.test";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
// The Cathedral's console (its lines from NSWP 1292): on the audience's left, turned across and toward the choir.
const CONSOLE = { x: -5.8, z: 3.3, facing: (2 * Math.PI) / 3 };
const CONDUCTOR = { x: 0, z: 6.95 };
const organ = performance.parts.find((p) => p.kind === "instrument" && p.sound === "church-organ");
const players = organ ? { [organ.id]: CONSOLE } : {};
const shots = join(SHOTS, "orchestra");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("orchestra: over six minutes, stopped");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "orchestra-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "orchestra-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "orchestra.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/orchestra.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--host-resolver-rules=MAP * ~NOTFOUND"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) return route.abort();
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/404/.test(m.text())) errors.push(m.text().slice(0, 300));
  });
  await page.goto(`${PAGE}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });

  const set = await page.evaluate((o) => window.orchestra.setUp(o), { performance, players });
  results["the work's instrument parts"] = set.parts.map((p) => `${p.id} (${p.label}, ${p.sound})`);
  results["the organ's part, given the Cathedral's console"] = organ ? organ.id : "none";
  await sleep(1500);
  const places = await page.evaluate(() => window.orchestra.places());
  results.places = Object.fromEntries(places.map((p) => [p.id, { label: p.label, instrument: p.instrument, x: p.x, z: p.z, facingDeg: Math.round((p.facing * 180) / Math.PI), hips: p.hips, seat: p.seat }]));

  // A.
  const seated = places.filter((p) => p.instrument !== "church-organ");
  let nearest = Infinity;
  for (const a of places) for (const b of places) if (a !== b) nearest = Math.min(nearest, Math.hypot(a.x - b.x, a.z - b.z));
  results["A. nearest two players (m)"] = +nearest.toFixed(3);
  check("A. every instrument part has its player", places.length === set.parts.length && set.parts.every((p) => places.some((q) => q.id === p.id)), { parts: set.parts.length, places: places.length });
  // Places come back rounded to the millimetre, so two exactly 1.2 m apart may read up to 1.4 mm nearer.
  check("A. no two players within 1.2 m", nearest >= 1.2 - 0.0015, nearest);
  check("A. none nearer the choir than the clear line", seated.every((p) => p.z >= set.clear - 1e-6), { clear: set.clear, nearest: Math.min(...seated.map((p) => p.z)) });
  const off = seated.map((p) => {
    const want = Math.atan2(CONDUCTOR.x - p.x, CONDUCTOR.z - p.z);
    return Math.abs(Math.atan2(Math.sin(p.facing - want), Math.cos(p.facing - want)));
  });
  check("A. every player but the organist faces the conductor's mark, within 1°", off.every((d) => d < Math.PI / 180), off);

  // B.
  const order = ["violin", "viola", "cello", "contrabass"];
  const strings = seated.filter((p) => order.includes(p.instrument));
  const byX = [...strings].sort((a, b) => a.x - b.x).map((p) => order.indexOf(p.instrument));
  results["B. strings from the audience's left"] = [...strings].sort((a, b) => a.x - b.x).map((p) => p.label);
  check("B. strings from the audience's left: violins, violas, cellos, basses", byX.every((v, i) => i === 0 || v >= byX[i - 1]), results["B. strings from the audience's left"]);
  const winds = seated.filter((p) => !order.includes(p.instrument));
  const far = (p) => Math.hypot(p.x - CONDUCTOR.x, p.z - CONDUCTOR.z);
  check("B. the winds further from the mark than every string", !winds.length || Math.min(...winds.map(far)) > Math.max(...strings.map(far)) - 1e-6, { winds: winds.map(far), strings: strings.map(far) });
  check("B. the organ's console on the audience's left of everyone", !organ || places.find((p) => p.id === organ.id).x < Math.min(...seated.map((p) => p.x)), null);

  // C.
  check("C. every player sits, its seat drawn under it", places.every((p) => p.sitting && p.seatDrawn && p.seat !== null), places.filter((p) => !(p.sitting && p.seatDrawn)).map((p) => p.id));
  check("C. its hips on its seat's top, within 8 cm (a chair 0.485 m, a bass's stool 0.72 m)", places.every((p) => Math.abs(p.hips - p.seat) < 0.08), places.map((p) => [p.id, p.seat, p.hips]));
  check("C. its music stand's desk half a metre above its seat", seated.every((p) => Math.abs(p.deskY - p.seat - 0.5) < 1e-6), seated.map((p) => [p.id, p.deskY]));

  // Pictures from where the audience sits: eyes 1.25 m up on a pew, the nave from z 18.4 back.
  const views = [
    ["orchestra-1-mid-nave-left", [-3.5, 1.25, 29, 0, 1.2, 2]],
    ["orchestra-2-mid-nave-right", [3.5, 1.25, 29, 0, 1.2, 2]],
    ["orchestra-3-front-pew-middle", [0, 1.25, 18.4, 0, 1, 2]],
    ["orchestra-4-front-pew-left", [-3.5, 1.25, 18.4, -1, 1, 2]],
    ["orchestra-5-front-pew-narrowed", [0, 1.25, 18.4, -1, 0.8, 3, 28]],
    ["orchestra-6-mid-nave-narrowed", [0, 1.25, 29, -1, 0.8, 3, 18]],
  ];
  for (const [name, v] of views) {
    await page.evaluate((v) => window.orchestra.view(...v), v);
    await sleep(700);
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
results.pictures = shots;
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `orchestra: ${fail.length} failed: ${fail.join("; ")}` : "orchestra: every player placed clear of the others and the choir, facing the conductor, strings from the left, seated.");
process.exit(fail.length ? 1 : 0);
