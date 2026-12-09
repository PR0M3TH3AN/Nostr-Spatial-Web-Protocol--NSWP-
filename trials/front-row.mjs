// Does the seated band hide the choir's front row from the pews? (NSWP-18, "A stage": `players`.) Messiah No. 4's band
// as the archive lists it (two violins, a viola, the bassi on two cellos, two oboes) with an organ at the Cathedral's
// console, seated where the kit lays an orchestra out before the Cathedral's choir, the Doxology's twelve singers on
// its first two risers. From six places in the Cathedral's pews (the front, the middle and the back row, each at the
// aisle's seat and the wall's, both sides: twelve), how much of each front-row singer's head is seen past the band,
// while it waits and while it plays (its instruments up). What should hold:
//   A. Every front-row singer measured from every place, its head framed (enough of it drawn to count).
//   B. Every front-row singer's head is at least SEEN of it seen from every place, waiting and playing.
// Pictures from each row, narrowed to the front row, while it plays.
//
// The parts' notes are the Doxology's (the band's motion follows its notes; nothing is heard): which notes a player
// plays moves its arms, not where it sits. The archive's Messiah No. 4 isn't read: its band's parts are named here as
// `nswp music add` reads them (NSWP 1294's trial). The Cathedral's pews in the stage's frame: the stage's front edge is
// z -24.35 in the hall, so the pews' rows (hall z 16 to -6) are 40.35 to 18.35 m out; each side's bench runs 1.5 to
// 5.5 m from the middle, six seats; a seated visitor's eyes 1.25 m up.
//
//   Left as it is, the choir's rows and the organ's console are the Cathedral's own (CATHEDRAL_STAGE in
//   sites/cathedral/src/choir.ts). To try a fix instead: RISE=<m> a riser's height (0.3); UP=<n> the choir that many
//   risers above the first two (0); CONSOLE_X=<m> the console's place across (-5.8); RING=<m> the first ring's radius
//   and CLEAR=<m> the band's clear line from the choir (ORCHESTRA).
//
//   npm run build -w @nswp/core && npm run trial -- trials/front-row.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

/** The least share of a front-row singer's head seen from any pew: most of a face, never one hidden. */
const SEEN = 0.9;
const hymn = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "music", "hymns-doxology-old-hundredth", "performance.json"), "utf8"));
const line = (id) => hymn.parts.find((p) => p.id === id).performers[0].notes;
const breathed = (notes) => notes.map((n) => (n[1] >= 1.4 ? [n[0], +(n[1] - 0.4).toFixed(3), n[2]] : n));
const BAND = [
  ["violino1", "Violin I", "violin", line("S")],
  ["violino2", "Violin II", "violin", line("A")],
  ["viola", "Viola", "viola", line("T")],
  ["bassi", "Bassi", "cello", line("B")],
  ["bassi-divisi", "Bassi (divisi)", "cello", line("B")],
  ["oboe1", "Oboe I", "oboe", breathed(line("S"))],
  ["oboe2", "Oboe II", "oboe", breathed(line("A"))],
  ["organ", "Organ", "church-organ", line("B")],
];
const performance = { ...hymn, parts: [...BAND.map(([id, label, sound, notes]) => ({ id, label, kind: "instrument", sound, performers: [{ id, notes, syllables: [] }] })), ...hymn.parts] };
const num = (v) => (v === undefined ? undefined : Number(v));
// Nothing tried (no RISE, UP or CONSOLE_X): the Cathedral's own lines, its stage and console as sites/cathedral/src/choir.ts
// says them. Else the trial's: the console on the audience's left, turned across and toward the choir (NSWP 1292).
const cathedral = !process.env.RISE && !process.env.UP && !process.env.CONSOLE_X;
const consoleX = num(process.env.CONSOLE_X) ?? -5.8;
const players = cathedral ? {} : { organ: { x: consoleX, z: 3.3, facing: (2 * Math.PI) / 3 } };
const up = num(process.env.UP) ?? 0;
const rise = num(process.env.RISE) ?? 0.3;
const orchestra = Object.fromEntries(Object.entries({ firstRing: num(process.env.RING), clearOfChoir: num(process.env.CLEAR) }).filter(([, v]) => v !== undefined));
const tried = [process.env.RISE && `-rise${rise}`, process.env.UP && `-up${up}`, process.env.CONSOLE_X && `-console${consoleX}`, orchestra.firstRing && `-ring${orchestra.firstRing}`, orchestra.clearOfChoir && `-clear${orchestra.clearOfChoir}`].filter(Boolean).join("");
const EYE = 1.25;
const ROWS = [
  ["front", 18.35],
  ["middle", 29.35],
  ["back", 40.35],
];
const SEATS = [
  ["left wall", -5.17],
  ["left aisle", -1.83],
  ["right aisle", 1.83],
  ["right wall", 5.17],
];
const PLACES = ROWS.flatMap(([row, z]) => SEATS.map(([seat, x]) => ({ name: `${row} row, ${seat}`, eye: [x, EYE, z] })));
const PAGE = "https://front-row.test";
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
const shots = join(SHOTS, "front-row");
mkdirSync(shots, { recursive: true });

const results = { tried: cathedral ? { "the Cathedral's own lines": "sites/cathedral/src/choir.ts", ...orchestra } : { rise, up, console: players.organ, ...orchestra } };
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("front-row: over eight minutes, stopped");
  process.exit(2);
}, 8 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "front-row-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "front-row-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "front-row.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/front-row.js"></script>');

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
  const set = await page.evaluate((o) => window.frontRow.setUp(o), { performance, players, cathedral, rise, up, orchestra });
  results.players = Object.fromEntries(set.players.map((p) => [p.id, [p.x, p.z]]));
  results["the front row"] = set.front;

  // From each place: the main view stood there first, so each Docent is drawn as near or as far as it is from there.
  const measure = async () => {
    const out = {};
    for (const p of PLACES) {
      await page.evaluate((e) => window.frontRow.view(e[0], e[1], e[2], 0, 1.9, -0.5), p.eye);
      await sleep(700);
      out[p.name] = await page.evaluate((e) => window.frontRow.seen(e), p.eye);
    }
    return out;
  };
  await page.evaluate(() => window.frontRow.draw(false));
  const waiting = await measure();
  await page.evaluate(() => window.frontRow.start(2));
  await sleep(1500);
  const playing = await measure();
  await page.evaluate(() => window.frontRow.draw(true));

  // Pictures while it plays: each row, from its left aisle seat, narrowed to the front row.
  for (const [row, z] of ROWS) {
    const fov = row === "front" ? 30 : row === "middle" ? 20 : 15;
    await page.evaluate((v) => window.frontRow.view(...v), [-1.83, EYE, z, 0, 1.6, 0, fov]);
    await sleep(900);
    await page.screenshot({ path: join(shots, `front-row-${row}${tried}.png`) });
  }

  // The two least seen, each from where it is least seen, narrowed to the singer: what hides it.
  const worst = [...Object.entries(playing)].flatMap(([place, xs]) => xs.map((x) => ({ place, ...x }))).sort((a, b) => a.seen - b.seen);
  const pictured = [];
  for (const w of worst) {
    // The least seen of all, and the least seen from a seat away from the wall.
    if (pictured.length === 2 || w.seen >= SEEN || (pictured.length === 1 && (/wall/.test(w.place) || pictured[0].place === w.place))) continue;
    const eye = PLACES.find((p) => p.name === w.place).eye;
    const d = Math.hypot(w.head[0] - eye[0], w.head[1] - eye[1], w.head[2] - eye[2]);
    await page.evaluate((v) => window.frontRow.view(...v), [...eye, ...w.head, (2 * Math.atan(0.9 / d) * 180) / Math.PI]);
    await sleep(900);
    const name = `front-row-close-${pictured.length + 1}${tried}.png`;
    await page.screenshot({ path: join(shots, name) });
    pictured.push({ place: w.place, singer: w.id, seen: w.seen, head: w.head, picture: name });
  }
  results["the least seen, pictured close while it plays"] = pictured;
  if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify({ waiting, playing }, null, 1));

  const table = (m) => Object.fromEntries(Object.entries(m).map(([place, xs]) => [place, xs.map((x) => `${x.id} ${x.seen}`).join(", ")]));
  results["seen, waiting (each front-row singer, the audience's left first)"] = table(waiting);
  results["seen, playing"] = table(playing);
  const all = [...Object.values(waiting), ...Object.values(playing)].flat();
  const least = all.reduce((a, b) => (b.seen < a.seen ? b : a));
  const where = [...Object.entries(waiting).map(([p, xs]) => ["waiting", p, xs]), ...Object.entries(playing).map(([p, xs]) => ["playing", p, xs])].find(([, , xs]) => xs.includes(least));
  results["the least seen"] = { singer: least.id, seen: least.seen, when: where?.[0], from: where?.[1] };
  results["hidden more than a tenth, from how many places of twelve (waiting, playing)"] = [Object.values(waiting).filter((xs) => xs.some((x) => x.seen < SEEN)).length, Object.values(playing).filter((xs) => xs.some((x) => x.seen < SEEN)).length];

  // A.
  check("A. every front-row singer measured from every place, its head framed", set.front.length === 6 && all.length === 6 * PLACES.length * 2 && all.every((x) => x.pixels > 300), all.filter((x) => !(x.pixels > 300)).slice(0, 5));
  // B.
  check(`B. every front-row singer's head at least ${SEEN} seen from every place, waiting and playing`, all.every((x) => x.seen >= SEEN), results["the least seen"]);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
results.pictures = shots;
console.log(JSON.stringify(results, null, 2));
console.log(fail.length ? `front-row: ${fail.length} failed: ${fail.join("; ")}` : "front-row: every front-row singer's head seen past the band from every pew.");
process.exit(fail.length ? 1 : 0);
