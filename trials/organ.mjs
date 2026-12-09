// An organ beside the choir (NSWP-18, "Instruments"): a made-up carol-shaped work, the Doxology's four parts as
// `nswp music add` writes them with an organ part doubling every note they sing (or the work's own organ part, found by
// its sound, `church-organ`, whatever the work names it; its other instruments left out), on a stage laid out as the Cathedral's,
// the organ's console on the audience's left of the orchestra's ground, turned toward the nave. What should hold:
//   A. Its parts served made (parts.json beside the singers', the organ's marked "instrument"): the kit's one call,
//      `makeParts`, hands every part once and never asks for the library that would make one; the organ's file is
//      asked for only once each part of the singers' first round (one of every section at once) has been handed on,
//      so the first chord never waits on it (NSWP 1308). A singer of the second round may be asked for before it: a
//      fetch freed by a first-round part moves on at once. (Made on the device, a player's part is made before any
//      singer's; this trial serves every part, so that isn't seen here.)
//   B. The organist sits, as an orchestra's players do: on a kit bench, its hips on the bench's top.
//   C. Playing, its hands are at the keys' height and move along them with the notes.
//   D. From the middle of the nave the organ is heard from where it sits: more in the left ear than the right.
// Pictures from the nave, both sides, the front pew, and close, to look at.
//
// What is real: the kit's code and the artist's Docent file, a real Chrome drawing with SwiftShader, the browser's own
// Opus encoder and decoder. The parts are plain tones of each part's notes, not the engine's: nothing is downloaded.
//
//   npm run build -w @nswp/core && npm run trial -- trials/organ.mjs <a work's folder holding performance.json>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
if (!FROM || !existsSync(join(FROM, "performance.json"))) throw new Error("Name a work's folder holding its performance.json (as nswp music add writes it).");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
const PAGE = "https://organ.test";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
// The console's place in the stage's frame (+z toward the nave): on the audience's left of the orchestra's ground,
// outside its three arcs, facing across the stage and turned 30° from that toward the choir: its keys and hands open to
// the nave over its right shoulder, the console beyond them, never between. FACING=<degrees> to try another.
const CONSOLE = { x: -5.8, z: 3.3, facing: ((process.env.FACING ? Number(process.env.FACING) : 120) * Math.PI) / 180 };
const shots = join(SHOTS, "organ");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("organ: over eight minutes, stopped");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "organ-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "organ-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "organ.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/organ.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP * ~NOTFOUND"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 640 } });
  const asked = [];
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    asked.push(url.pathname);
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

  // A.
  const set = await page.evaluate((o) => window.organ.setUp(o), { performance, console: CONSOLE });
  const library = [...set.asked, ...asked].filter((p) => p.startsWith("/music/kit/"));
  results["A. the order makeParts handed the parts in"] = set.order.join(" ");
  results["A. the parts asked for and handed on, in order"] = set.timeline.join(", ");
  // The organ found by its sound, whatever the work names its part.
  results["A. the organ's part"] = set.organ;
  const n = set.organists.length + set.singers.length;
  check("A. the players makeParts is given: the organ", JSON.stringify(set.players) === JSON.stringify(set.organists), { players: set.players, organ: set.organists });
  // The singers' first round: the first of their files asked for, as many as fetched at once.
  const firstRound = set.timeline.filter((e) => e.startsWith("ask ") && !set.organists.includes(e.slice(4))).slice(0, set.round).map((e) => e.slice(4));
  const organAsked = Math.min(...set.organists.map((id) => set.timeline.indexOf(`ask ${id}`)));
  check(
    "A. every part handed once; the organ asked for only once each of the singers' first round was handed on",
    set.order.length === n && new Set(set.order).size === n && !set.failed && firstRound.length === set.round && organAsked >= 0 && firstRound.every((id) => { const got = set.timeline.indexOf(`got ${id}`); return got >= 0 && got < organAsked; }),
    { firstRound, timeline: set.timeline, failed: set.failed },
  );
  check("A. every part served: the library that makes one here never asked for", library.length === 0, library);
  check("A. its progress counts the organ apart from the singers", set.progress?.players?.made === set.organists.length && set.progress.players.total === set.organists.length && set.progress.made === set.singers.length && set.progress.fromWorld === set.singers.length, set.progress);

  // B.
  await page.evaluate(() => window.organ.view(-3, 1.5, 7, -5.8, 0.8, 3.3));
  await sleep(1500);
  const seated = await page.evaluate(() => window.organ.seated());
  results["B. seated"] = seated;
  check("B. the organist is drawn sitting, on a kit bench under it", seated.sitting && seated.bench && seated.seat === 0.485, seated);
  check("B. its hips on the bench's top (0.485 m), within 8 cm", Math.abs(seated.hips - 0.485) < 0.08, seated.hips);
  await page.screenshot({ path: join(shots, "organ-1-waiting-close.png") });

  // C.
  await page.evaluate(() => window.organ.play(6));
  await sleep(9000);
  await page.screenshot({ path: join(shots, "organ-2-playing-close.png") });
  // From a second in: before the downbeat its hands are in its lap, and come up to the keys over a few frames (this
  // page draws about five a second).
  const hands = (await page.evaluate(() => window.organ.hands())).filter((h) => h.t > 7);
  const ys = hands.flatMap((h) => [h.left[1], h.right[1]]);
  // Along the keyboard: the player's right, as it faces (+z turned by its facing).
  const along = (p) => -Math.cos(CONSOLE.facing) * p[0] + Math.sin(CONSOLE.facing) * p[2];
  const span = (k) => Math.max(...hands.map((h) => along(h[k]))) - Math.min(...hands.map((h) => along(h[k])));
  results["C. hands' heights while playing (m)"] = { least: Math.min(...ys), most: Math.max(...ys), samples: hands.length };
  results["C. how far along the keys each hand moved (m)"] = { left: +span("left").toFixed(3), right: +span("right").toFixed(3) };
  check("C. playing, both hands at the keys' height (0.78 m) and just above, never below the console's top", hands.length > 20 && Math.min(...ys) > 0.72 && Math.max(...ys) < 0.98, results["C. hands' heights while playing (m)"]);
  check("C. its hands move along the keys with the notes", span("left") > 0.03 && span("right") > 0.03, results["C. how far along the keys each hand moved (m)"]);

  // Pictures from where they're seen: the nave at a visitor's seated eyes, both sides; the front pew; close.
  const views = [
    ["organ-3-mid-nave-left", [-3.5, 1.25, 29, 0, 1.5, 0]],
    ["organ-4-mid-nave-right", [3.5, 1.25, 29, 0, 1.5, 0]],
    ["organ-5-front-pew-right", [3.5, 1.25, 18.4, -2, 1.2, 1.5]],
    ["organ-6-front-pew-left", [-3.5, 1.25, 18.4, -4, 1, 2]],
    ["organ-7-side-close", [-2.6, 1.6, 6.5, -5.8, 0.85, 3.3]],
    // As a visitor at mid-nave sees the console when they look closely (a narrower view, the same place and eyes).
    ["organ-8-mid-nave-left-zoomed", [-3.5, 1.25, 29, -5.8, 0.9, 3.3, 12]],
    ["organ-9-mid-nave-right-zoomed", [3.5, 1.25, 29, -5.8, 0.9, 3.3, 12]],
  ];
  for (const [name, v] of views) {
    await page.evaluate((v) => window.organ.view(...v), v);
    await sleep(700);
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }

  // D.
  // The level is of the trial's plain tones, not an organ's: only where it is heard from is read here.
  const heard = await page.evaluate(() => window.organ.heard([0, 1.25, 29], 10));
  const front = await page.evaluate(() => window.organ.heard([0, 1.25, 18.4], 10));
  results["D. heard at mid-nave, in the middle (dB, left and right)"] = heard;
  results["D. heard at the front pew, in the middle (dB, left and right)"] = front;
  // An organ's notes are low: the two ears hear them at nearly the same level, and place them by which hears first.
  // The console at 11° left of straight ahead from mid-nave, 21° from the front pew: about 0.1 and 0.2 ms.
  check("D. the organ reaches the left ear first, from its console on the audience's left, mid-nave and nearer; the choir, before them, about together", heard.organ.leftSoonerMs > 0.04 && front.organ.leftSoonerMs > heard.organ.leftSoonerMs && Math.abs(heard.choir.leftSoonerMs) < 0.05, { mid: heard, front });
  check("D. the organ heard, not silent", heard.organ.left > -60, heard.organ);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
results.pictures = shots;
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `organ: ${fail.length} failed: ${fail.join("; ")}` : "organ: its parts served, the organ's after the singers' first round, the organist seated at its keys, heard from where it sits.");
process.exit(fail.length ? 1 : 0);
