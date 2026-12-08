// How loud the Cathedral's organ is against its choir, heard from the pews (sites/cathedral/src/choir.ts; the kit's organ,
// NSWP 1292): each part as the hall serves it made (music/<work>/parts/, `nswp music make`), decoded by the browser's
// own Web Audio, its loudness measured (RMS over the whole work, and the loud seconds: the 90th percentile of each
// second's RMS), then heard from a seat as the kit hears it: each performer through its own panner, the kit's inverse
// fall-off for the hall's room with the echo on (`levelAt`, music-acoustics.ts: NEAR 2 m, −12 dB at twice heardTo 80 m),
// the voice at a standing Docent's eyes over its place. The parts' sums are powers (the parts are not in step).
// Measured, not a pass or fail: the kit has no level of a player's own to set, so a world's organ is as its part is made.
// What holds:
//   A. Every work with an organ: its part and twelve singers' served and decoded.
// Each work's organ, less its choir, in dB: from the front pew, mid-nave and the back pew, on the aisle.
//
// The places are CATHEDRAL_STAGE's (sites/cathedral/src/choir.ts) and the hall's (the stage's front edge at z −24.35,
// pews from z −6 to 16): kept in step with it here by hand.
//
// Sealed: no name resolves; nothing but the hall's build is answered.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-organ-level.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const DIST = join(NSWP, "sites", "cathedral", "dist");
if (!existsSync(join(DIST, "index.html"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
const WORKS = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8")).music.filter((w) => {
  const perf = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "music", w, "performance.json"), "utf8"));
  return perf.parts.some((p) => p.kind === "instrument" && p.sound === "church-organ");
});

// The hall's places (CATHEDRAL_STAGE): its front edge, the singers' rows (back, up; a Docent 0.23 m behind its row's
// line), each part's span across, the organ's console. A standing Docent's eyes are its voice.
const FRONT = -24.35;
const EYES = 1.6;
const ROWS = [
  { back: 1.42, up: 0.6 },
  { back: 2.52, up: 0.9 },
];
const SPANS = { S: [0, -4.4, -0.88], A: [0, 0.88, 4.4], T: [1, -3.52, -0.44], B: [1, 0.44, 3.52] };
const ORGAN = [-6.5, EYES, FRONT + 3.3];
const singerAt = (section, k) => {
  const [row, from, to] = SPANS[section];
  return [from + ((to - from) * k) / 2, ROWS[row].up + EYES, FRONT - ROWS[row].back - 0.23];
};
const SEATS = { "front pew": [-1.83, 1.25, -6.6], "mid-nave": [-1.83, 1.25, 5], "back pew": [-1.83, 1.25, 15.6] };
// The kit's fall-off (music-acoustics.ts) with the echo on: heardTo twice the hall's 80 m.
const NEAR = 2;
const k = (NEAR * (1 / 10 ** (-12 / 20) - 1)) / (160 - NEAR);
const levelAt = (d) => NEAR / (NEAR + k * (Math.max(NEAR, d) - NEAR));
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dB = (x) => Math.round(10 * Math.log10(x) * 10) / 10;

const results = {};
const fail = [];
setTimeout(() => {
  console.error("cathedral-organ-level: over six minutes, stopped");
  process.exit(2);
}, 6 * 60 * 1000).unref();

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== SITE) return route.abort();
    if (url.pathname === "/blank") return route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>measure</title>" });
    const on = normalize(join(DIST, url.pathname));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, contentType: extname(on) === ".json" ? "application/json" : "audio/webm", body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/blank`);
  for (const work of WORKS) {
    // Each part's loudness, in the page: decoded as a visitor's browser decodes it.
    const parts = await page.evaluate(async (w) => {
      const list = await (await fetch(`/music/${w}/parts.json`)).json();
      const out = [];
      for (const p of list.parts) {
        const bytes = await (await fetch(`/music/${w}/${p.file}`)).arrayBuffer();
        const audio = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(bytes);
        const x = audio.getChannelData(0);
        let all = 0;
        const seconds = [];
        for (let i = 0; i < x.length; i += audio.sampleRate) {
          let s = 0;
          const end = Math.min(x.length, i + audio.sampleRate);
          for (let j = i; j < end; j++) s += x[j] * x[j];
          all += s;
          seconds.push(s / (end - i));
        }
        seconds.sort((a, b) => a - b);
        out.push({ id: p.singer, section: p.section, kind: p.kind ?? "singer", power: all / x.length, loud: seconds[Math.floor(seconds.length * 0.9)] ?? 0 });
      }
      return out;
    }, work);
    const organ = parts.find((p) => p.kind === "instrument");
    const singers = parts.filter((p) => p.kind !== "instrument");
    if (!organ || singers.length !== 12) {
      fail.push(`A: ${work}`);
      results[`A: ${work}`] = { failed: parts.map((p) => p.id) };
      continue;
    }
    // Each section's three singers, the audience's left first, as the kit spreads them.
    const seen = { S: 0, A: 0, T: 0, B: 0 };
    const placed = singers.map((s) => ({ ...s, at: singerAt(s.section, seen[s.section]++) }));
    const heard = {};
    for (const [seat, ear] of Object.entries(SEATS)) {
      const g = (at) => levelAt(dist(at, ear)) ** 2;
      const choir = placed.reduce((sum, s) => sum + s.power * g(s.at), 0);
      const choirLoud = placed.reduce((sum, s) => sum + s.loud * g(s.at), 0);
      heard[seat] = { "organ less choir, whole work (dB)": dB((organ.power * g(ORGAN)) / choir), "organ less choir, loud seconds (dB)": dB((organ.loud * g(ORGAN)) / choirLoud) };
    }
    results[work] = { organ: { "RMS (dBFS)": dB(organ.power), "loud seconds (dBFS)": dB(organ.loud) }, "the twelve singers together": { "RMS (dBFS)": dB(singers.reduce((s, x) => s + x.power, 0)) }, heard };
    results[`A: ${work}`] = "ok";
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-organ-level: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-organ-level: measured, ${WORKS.length} works with an organ`);
