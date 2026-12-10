// How loud the Cathedral's band and choir are, as the kit plays them (NSWP-18, "Parts a world serves made": a choir's
// singers at the kit's level for their number, a player's part at the kit's level measured from it), and what that
// costs at the one limiter everything passes (sound.ts, `KIT_LIMITER`). The page (trials/band-level-entry.ts) mixes a
// work's served parts offline where a visitor sits: each through its own HRTF panner and the room's fall-off, the
// place's music at its usual level, the hall's echo, and the limiter, read every tenth of a second from 2 s in (its
// first readings are its own start). Each part as made, and at the kit's levels. What holds:
//   A. The work's parts, a player's among them, served and decoded.
//   B. At the kit's levels, the players are within 10 LU of the singers from mid-nave (as made, the carols' organ is 36
//      under).
//   C. At the kit's levels, the limiter pulls the mix under 3 dB at its median from mid-nave (as made, 5.7).
//   D. From mid-nave the choir comes out of the limiter at least as loud as the place's own music and a notice cue: not
//      lost under the place's own sounds.
// KEEP=<a folder> also writes 20 s from mid-nave to listen to, at the kit's levels and at NSWP 1308's (each part 6 dB
// more), as WAV, never into the repository.
//
// The singers' places are CATHEDRAL_STAGE's (sites/cathedral/src/choir.ts) and the hall's, kept in step here by hand as
// in trials/cathedral-organ-level.mjs; each player's is asked of the page, which seats them as the hall's choir does (the
// stage's own place, else the kit's orchestraLayout, for every player of the hall's cast). DIST names a build (left
// out, this checkout's). WORK names the work (left out, Of the Father's Love Begotten; a Messiah chorus for its band);
// SECONDS how much of it is mixed (left out, its first 40 s: a busy machine mixes about two seconds of sound a second,
// and there are some twenty mixes).
//
// Sealed: no name resolves; nothing but the build is answered.
//
//   npm run trial -- trials/cathedral-band-level.mjs
//   WORK=handel-messiah-hwv56-04-and-the-glory-of-the-lord npm run trial -- trials/cathedral-band-level.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = process.env.DIST || join(NSWP, "sites", "cathedral", "dist");
const WORK = process.env.WORK || "christmas-of-the-fathers-love-begotten";
const SECONDS = Number(process.env.SECONDS || 40);
const KEEP = process.env.KEEP || null;
if (KEEP && normalize(KEEP).startsWith(NSWP)) throw new Error("KEEP is for a folder outside the repository");
if (!existsSync(join(DIST, "music", WORK, "parts.json"))) throw new Error(`No served parts for ${WORK} in ${DIST}`);
const world = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8"));

// CATHEDRAL_STAGE in the hall: its front edge, the singers' rows (a Docent 0.23 m behind its row's line), each part's
// span across, the organ's console; a standing Docent's eyes are its voice.
const FRONT = -24.35;
const EYES = 1.6;
const ROWS = [
  { back: 1.42, up: 0.6 },
  { back: 2.52, up: 0.9 },
];
const SPANS = { S: [0, -4.4, -0.88], A: [0, 0.88, 4.4], T: [1, -3.52, -0.44], B: [1, 0.44, 3.52] };
const SEATS = { "front pew": [-1.83, 1.25, -6.6], "mid-nave": [-1.83, 1.25, 5], "back pew": [-1.83, 1.25, 15.6] };
// The hall's heardTo, 80 m, twice with the echo on (as the Cathedral starts its choir).
const HEARD_TO = 160;

const list = JSON.parse(readFileSync(join(DIST, "music", WORK, "parts.json"), "utf8"));
const seen = { S: 0, A: 0, T: 0, B: 0 };
// Each player's place, from the page (window.places): in the hall, at a standing Docent's eyes as the organist's were.
let PLAYERS = {};
const placed = () => list.parts.map((p) => {
  if ((p.kind ?? "singer") === "instrument") {
    const at = PLAYERS[p.singer];
    if (!at) throw new Error(`no place on the stage for ${p.singer}`);
    return { id: p.singer, at: [at.x, EYES, FRONT + at.z] };
  }
  const [row, from, to] = SPANS[p.section];
  const k = seen[p.section]++;
  return { id: p.singer, at: [from + ((to - from) * k) / 2, ROWS[row].up + EYES, FRONT - ROWS[row].back - 0.23] };
});

const results = {};
const fail = [];
const check = (name, ok, detail) => {
  results[name] = ok ? "ok" : { failed: detail ?? true };
  if (!ok) fail.push(name);
};
setTimeout(() => {
  console.error("cathedral-band-level: over nine minutes, stopped");
  process.exit(2);
}, 9 * 60 * 1000).unref();

const work = mkdtempSync(join(tmpdir(), "band-level-"));
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
const asked = new Set();
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "band-level-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    asked.add(url.origin === SITE ? url.pathname.replace(/\/parts\/[^/]+$/, "/parts/*") : url.origin);
    if (url.origin !== SITE) return route.abort();
    if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>band level</title><script type="module" src="/entry.js"></script>' });
    if (url.pathname === "/entry.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: readFileSync(join(work, "entry.js")) });
    const on = normalize(join(DIST, url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, body: "" });
    const type = { ".json": "application/json", ".ogg": "audio/ogg", ".mp3": "audio/mpeg" }[extname(on)] ?? "audio/webm";
    return fulfill(route, { status: 200, contentType: type, body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`${SITE}/blank`);
  await page.waitForFunction(() => typeof window.measure === "function", null, { timeout: 30000 });
  PLAYERS = await page.evaluate(() => window.places());
  results.players = Object.fromEntries(Object.entries(PLAYERS).map(([id, p]) => [id, { x: Math.round(p.x * 100) / 100, z: Math.round(p.z * 100) / 100 }]));
  const r = await page.evaluate((o) => window.measure(o), { work: WORK, placed: placed(), seats: SEATS, limiterAt: ["front pew", "mid-nave"], heardTo: HEARD_TO, reverb: world.acoustics?.reverb, seconds: SECONDS, against: { seat: "mid-nave", music: "/sounds/kit/music/default.ogg", cue: "/sounds/kit/cues/notice.ogg" }, ...(KEEP ? { keep: { seat: "mid-nave", seconds: 20, mixes: { "nswp-1308": 6, "kit-levels": 0 } } } : {}) });
  if (r.kept) {
    for (const [name, k] of Object.entries(r.kept)) {
      const file = join(KEEP, `${WORK}-mid-nave-${name}.wav`);
      writeFileSync(file, Buffer.from(k.wav, "base64"));
      delete k.wav;
      k.file = file;
    }
  }
  results[WORK] = r;
  const players = list.parts.filter((p) => p.kind === "instrument");
  check("A: the work's parts, a player's among them, served and decoded", players.length > 0 && Object.keys(r.parts).length === list.parts.length, Object.keys(r.parts));
  const mid = r.heard["mid-nave"];
  check("B: at the kit's levels, the players within 10 LU of the singers from mid-nave", mid["players less singers, at the kit's levels (LU)"] > -10, mid);
  check("C: at the kit's levels, the limiter under 3 dB at its median from mid-nave", mid["the limiter, at the kit's levels"]["typical, the median (dB)"] < 3, mid);
  const outs = Object.values(mid["out of the limiter (LUFS)"]);
  check("D: from mid-nave the choir at least as loud as the place's own music and a notice cue", outs.slice(1).every((x) => outs[0] >= x), mid["out of the limiter (LUFS)"]);
  check("no page errors", !errors.length, errors);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
results["asked for"] = [...asked];
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-band-level: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-band-level: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks`);
