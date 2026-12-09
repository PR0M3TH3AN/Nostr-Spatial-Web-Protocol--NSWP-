// Strings and an oboe that look played (NSWP-18, "An instrument": `held`): a band made from the Doxology's own four
// lines (two violins, a viola, a cello and a double bass, and an oboe on the tune), seated where the kit lays an
// orchestra out on a stage laid out as the Cathedral's, before its choir. What should hold:
//   A. Each player holds its instrument, a bow for each string.
//   B. Seated, every player's feet are on the floor, not through it.
//   C. Playing, the left hand reaches the neck where the note is stopped (a wind's both hands its keys), and each bow is
//      in its player's right hand and on its string: drawn from the palm through where it crosses the string, as far
//      as the arm got (the kit's Docent's arms are half a metre: a cello's or a bass's frog is not always where it
//      was sent).
//   D. A string's bow is drawn one way through a note and back through the next, across the string its pitch picks: a
//      violin's crosses more than one string through the tune, and its left hand moves along the neck with the notes.
//   E. The oboe's reed is at its lips while it plays, and it breathes before each phrase.
//   F. Waiting, before the work, each rests its instrument: a violin's and viola's down on the knee, the oboe's too.
// Pictures from where the audience sits: mid-nave and the back pew, each narrowed to the players.
//
// The oboe's part is the tune with each phrase's long last note cut 0.4 s short, as a wind player breathes there (the
// hymn's lines run on without a rest). Nothing is heard: no part is made, and a player's motion follows its notes.
//
//   npm run build -w @nswp/core && npm run trial -- trials/played.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const hymn = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "music", "hymns-doxology-old-hundredth", "performance.json"), "utf8"));
const line = (id) => hymn.parts.find((p) => p.id === id).performers[0].notes;
const breathed = line("S").map((n) => (n[1] >= 1.4 ? [n[0], +(n[1] - 0.4).toFixed(3), n[2]] : n));
const BAND = [
  ["vn1", "Violin I", "violin", line("S")],
  ["vn2", "Violin II", "violin", line("A")],
  ["va", "Viola", "viola", line("T")],
  ["vc", "Cello", "cello", line("B")],
  ["cb", "Contrabass", "contrabass", line("B")],
  ["ob", "Oboe", "oboe", breathed],
];
const performance = { ...hymn, parts: [...BAND.map(([id, label, sound, notes]) => ({ id, label, kind: "instrument", sound, performers: [{ id, notes, syllables: [] }] })), ...hymn.parts] };
const OPEN = { violin: [55, 62, 69, 76], viola: [48, 55, 62, 69], cello: [36, 43, 50, 57], contrabass: [28, 33, 38, 43] };
const PAGE = "https://played.test";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
const shots = join(SHOTS, "played");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("played: over eight minutes, stopped");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "played-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "played-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "played.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/played.js"></script>');

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? +s[Math.floor(s.length / 2)].toFixed(3) : NaN;
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required", "--host-resolver-rules=MAP * ~NOTFOUND"] });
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
  await page.evaluate((o) => window.orchestra.setUp(o), { performance, players: {} });
  await page.evaluate(() => window.orchestra.view(0, 1.25, 18.4, -1, 0.8, 3, 28));
  await sleep(3000);
  await page.screenshot({ path: join(shots, "played-0-waiting-front-pew.png") });

  // A.
  const drawn = await page.evaluate(() => window.orchestra.drawn());
  results["A. drawn"] = drawn;
  check("A. each player holds its instrument, a bow for each string", BAND.every(([id, , sound]) => drawn[id]?.instrument && drawn[id].bow === sound in OPEN), drawn);

  // Waiting: sampled while it waits (the page samples only while a work plays, so this is read from a short start
  // before the work's first note, below).
  // Sampled from the conductor's mark, the players nearest it: the kit draws the nearest Docents in full and sets a far
  // one's limbs five times a second (DOCENT_LIMITS), which read here as a hand lagging up to 20 cm. The pictures are
  // from the pews.
  await page.evaluate(() => window.orchestra.view(0, 1.6, 6.95, 0, 1, 3));
  // Not drawn while sampled: drawn in software, a frame takes most of a second, and a breath or a bow's turn falls
  // between two samples.
  await page.evaluate(() => window.orchestra.draw(false));
  await page.evaluate(() => window.orchestra.start(-3));
  await sleep(1800);
  const waiting = await page.evaluate(() => window.orchestra.samples());
  await sleep(14000);
  const all = await page.evaluate(() => window.orchestra.samples());
  await page.evaluate(() => window.orchestra.draw(true));
  // Pictures while it plays, from where the audience sits.
  const views = [
    ["played-1-mid-nave", [0, 1.25, 29, 0, 1.1, 2.5]],
    ["played-2-mid-nave-narrowed", [0, 1.25, 29, -0.5, 0.9, 4.5, 16]],
    ["played-3-back-pew", [0, 1.25, 40, 0, 1.1, 2.5]],
    ["played-4-back-pew-narrowed", [0, 1.25, 40, -0.5, 0.9, 4.5, 12]],
    ["played-5-front-pew-left-narrowed", [-3.5, 1.25, 18.4, -0.8, 0.9, 4.5, 26]],
    ["played-6-front-pew-right-narrowed", [3.5, 1.25, 18.4, 0.8, 0.9, 4.5, 26]],
    // Close, from the conductor's mark: how each holds its instrument.
    ["played-7-close-violin-i", [-0.2, 1.4, 6.95, -2, 0.95, 5.82, 30]],
    ["played-8-close-viola-oboe", [0, 1.4, 6.95, -0.2, 0.95, 4.2, 30]],
    ["played-9-close-cello-bass", [0, 1.4, 6.95, 1.6, 1, 5.3, 36]],
  ];
  for (const [name, v] of views) {
    await page.evaluate((v) => window.orchestra.view(...v), v);
    await sleep(900);
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }
  // DUMP=<file>: every sample, to look at.
  if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify({ samples: all, bodies: await page.evaluate(() => window.orchestra.bodies()) }));
  const playing = all.filter((s) => s.t > 1.5);
  results["samples while playing"] = playing.length;

  // B.
  const feet = all.flatMap((s) => s.feet);
  results["B. feet's heights (m)"] = { least: Math.min(...feet), most: Math.max(...feet) };
  check("B. every seated player's feet on the floor: ankles from 0 to 0.2 m up, never through it", feet.length > 0 && Math.min(...feet) > -0.02 && Math.max(...feet) < 0.2, results["B. feet's heights (m)"]);

  // C.
  const reach = {};
  const bows = {};
  for (const [id, , sound] of BAND) {
    const mine = playing.filter((s) => s.part === id && s.doing === "playing");
    reach[id] = { left: median(mine.map((s) => dist(s.hand.left, s.aim.left))), right: median(mine.map((s) => dist(s.hand.right, s.aim.right))), samples: mine.length };
    if (sound in OPEN) bows[id] = { frogFromPalm: median(mine.filter((s) => s.frog).map((s) => dist(s.frog, s.hand.right))), hairFromString: median(mine.filter((s) => s.offString !== null).map((s) => s.offString)), samples: mine.filter((s) => s.offString !== null).length };
  }
  results["C. how far each hand is from where it is going, the median while playing (m)"] = reach;
  results["C. each bow: its frog from the right palm, its hair from where it crosses the string, the median while playing (m)"] = bows;
  check("C. playing, each left hand within 8 cm of where it is going (the median), and the oboe's right on its keys", Object.values(reach).every((r) => r.samples > 10 && r.left < 0.08) && reach.ob.right < 0.08, reach);
  check("C. each bow in its player's right hand (its frog within 3 cm of the palm) and on its string (its hair within 2 cm)", Object.values(bows).every((b) => b.samples > 10 && b.frogFromPalm < 0.03 && b.hairFromString < 0.02), bows);

  // D.
  const bowing = {};
  for (const [id, , sound, notes] of BAND) {
    if (!(sound in OPEN)) continue;
    const mine = playing.filter((s) => s.part === id && s.frog);
    const from = mine[0]?.t ?? 0;
    const to = mine.at(-1)?.t ?? 0;
    const started = notes.filter((n) => n[0] > from && n[0] < to).length;
    // The frog's way along the bow's line: its main direction of travel over the window.
    const xs = mine.map((s) => s.frog);
    const mean = xs.reduce((a, b) => a.map((v, i) => v + b[i] / xs.length), [0, 0, 0]);
    let axis = [1, 0, 0];
    let most = 0;
    for (const s of xs) {
      const d = s.map((v, i) => v - mean[i]);
      const l = Math.hypot(...d);
      if (l > most) [most, axis] = [l, d.map((v) => v / l)];
    }
    const along = xs.map((s) => s.reduce((a, v, i) => a + (v - mean[i]) * axis[i], 0));
    let turns = 0;
    let way = 0;
    for (let i = 1; i < along.length; i++) {
      const d = along[i] - along[i - 1];
      if (Math.abs(d) < 0.004) continue;
      if (way && Math.sign(d) !== way) turns++;
      way = Math.sign(d);
    }
    const strings = [...new Set(mine.filter((s) => s.string !== null).map((s) => s.string))].sort();
    const expected = [...new Set(notes.filter((n) => n[0] > from && n[0] < to).map((n) => OPEN[sound].reduce((k, o, i) => (o <= n[2] ? i : k), 0)))].sort();
    const lefts = mine.map((s) => s.hand.left);
    const leftSpan = Math.max(...[0, 1, 2].map((i) => Math.max(...lefts.map((p) => p[i])) - Math.min(...lefts.map((p) => p[i]))));
    bowing[id] = { travel: +(Math.max(...along) - Math.min(...along)).toFixed(3), turns, notes: started, strings, expected, leftSpan: +leftSpan.toFixed(3) };
  }
  results["D. each string's bow and left hand over the window"] = bowing;
  check("D. each bow drawn back and forth, at least once for every two notes begun, over 15 cm or more", Object.values(bowing).every((b) => b.turns >= b.notes / 2 && b.travel > 0.15), bowing);
  check("D. each bow across the strings its notes' pitches pick", Object.values(bowing).every((b) => JSON.stringify(b.strings) === JSON.stringify(b.expected)), bowing);
  check("D. Violin I crosses more than one string through the tune, and its left hand moves along the neck with the notes", bowing.vn1?.strings.length > 1 && bowing.vn1.leftSpan > 0.02, bowing.vn1);

  // E.
  const ob = playing.filter((s) => s.part === "ob");
  const lips = ob.filter((s) => s.doing === "playing").map((s) => dist(s.origin, s.eye));
  const notes = BAND.find(([id]) => id === "ob")[3];
  const phrases = notes.filter((n, i) => i > 0 && n[0] - (notes[i - 1][0] + notes[i - 1][1]) >= 0.25).map((n) => n[0]);
  const window = { from: ob[0]?.t ?? 0, to: ob.at(-1)?.t ?? 0 };
  const breaths = phrases.filter((p) => p > window.from + 0.6 && p < window.to).map((p) => Math.max(0, ...ob.filter((s) => s.t > p - 0.6 && s.t <= p).map((s) => s.breath)));
  results["E. the oboe's reed from its eyes while playing, the median (m)"] = median(lips);
  results["E. the oboe's breath before each phrase in the window"] = breaths;
  check("E. the oboe's reed at its lips while it plays: within 15 cm of its eyes", lips.length > 10 && median(lips) < 0.15, median(lips));
  check("E. the oboe breathes before each phrase", breaths.length > 0 && breaths.every((b) => b > 0.5), breaths);

  // F.
  const rest = waiting.filter((s) => s.t < -0.9);
  // A string's end (its origin) comes down to the knee; the oboe's reed (its origin) away from the lips.
  const down = (id) => rest.filter((s) => s.part === id).every((s) => s.doing === "resting" && (id === "ob" ? dist(s.origin, s.eye) > 0.3 : s.origin[1] < s.head[1] - 0.45));
  results["F. samples waiting"] = rest.length;
  check("F. waiting, the violins, the viola and the oboe rest their instruments on the knee", rest.length > 5 && ["vn1", "vn2", "va", "ob"].every(down), rest.slice(0, 6));
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
results.pictures = shots;
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `played: ${fail.length} failed: ${fail.join("; ")}` : "played: each player holds its instrument and plays it by its notes, its feet on the floor.");
process.exit(fail.length ? 1 : 0);
