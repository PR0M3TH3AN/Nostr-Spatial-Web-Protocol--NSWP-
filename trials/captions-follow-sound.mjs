// The words of what is sung follow the sound (the owner, 2026-12-07: "lets make sure the lyrics that play along with
// the music are visible anywhere the music is heard and fade out with the sound ... It seems like the lyrics are only
// seen up close and fade out really fast but the music can still be heard in the back"; NSWP-18, "The words on screen").
//
// A listener is walked back from a choir's stage, in the Cathedral's hall (its echo on: the voices carry 160 m) and in
// open air (the playground: 25 m). At each place the trial reads how loud the choir is there (the same two seconds of
// the work rendered with the listener there) and how strongly its words show, on the screen and in a headset, and
// holds them to each other: words full wherever the voices are heard well, still seen wherever they are heard at all,
// fading only as the sound fades, and gone only where it is 30 dB and more below its level by the stage.
//
//   npm run build && npm run trial -- trials/captions-follow-sound.mjs <a work's folder holding performance.json>
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
if (!FROM || !existsSync(join(FROM, "performance.json"))) throw new Error("Name a work's folder holding its performance.json (as nswp music add writes it).");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
const HALLS = [
  { name: "the Cathedral, its echo on", acoustics: { reverbSeconds: 5, wet: 0.33, heardTo: 80 }, echo: true, places: [3, 8, 15, 25, 40, 60, 80, 120, 160, 240] },
  { name: "open air", acoustics: { reverbSeconds: 0, wet: 0, heardTo: 25 }, echo: false, places: [3, 8, 15, 25, 40, 60, 90, 140, 200, 300, 450, 700] },
];
// The words as they were before (10 m full, gone at 24 m): where they would have been gone though the voices are heard.
const OLD_GONE = 24;

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const page = mkdtempSync(join(tmpdir(), "captions-follow-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "captions-follow-sound-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(page, "walk.js")}`], { stdio: "inherit" });
writeFileSync(join(page, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/walk.js"></script>');
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
try {
  const tab = await browser.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await tab.route("https://walk.test/**", (r) => {
    const p = new URL(r.request().url()).pathname;
    const f = join(page, p === "/" ? "index.html" : p);
    return existsSync(f) ? fulfill(r, { status: 200, body: readFileSync(f), contentType: p.endsWith(".js") ? "text/javascript" : "text/html" }) : fulfill(r, { status: 404, body: "" });
  });
  await tab.goto("https://walk.test/");
  await tab.waitForFunction(() => document.title === "ready");
  for (const hall of HALLS) {
    // Ten seconds in: the choir singing its first line.
    const walk = await tab.evaluate((o) => window.walk(o), { performance, acoustics: hall.acoustics, echo: hall.echo, from: 10, places: hall.places });
    const front = walk[0].db;
    const rows = walk.map((w) => ({ m: w.d, "sound dB (from the front)": +(w.db - front).toFixed(1), "words, screen": +w.page.toFixed(2), "words, headset": +w.headset.toFixed(2) }));
    console.log(`\n${hall.name}:`);
    console.table(rows);
    results[hall.name] = rows;
    const heardWell = walk.filter((w) => w.db - front >= -12);
    const heard = walk.filter((w) => w.db - front > -30);
    check(`${hall.name}: words full wherever the voices are within 12 dB of the front`, heardWell.every((w) => w.page > 0.95 && w.headset > 0.95), rows);
    check(`${hall.name}: words seen wherever the voices are heard (within 30 dB of the front)`, heard.every((w) => w.page > 0.05 && w.headset > 0.05), rows);
    check(`${hall.name}: as the sound falls the words never grow, and screen and headset agree`, walk.every((w, i) => (i === 0 || w.page <= walk[i - 1].page + 0.02) && Math.abs(w.page - w.headset) < 0.05), rows);
    check(`${hall.name}: where the old rule hid the words (${OLD_GONE} m on), the voices are heard and the words show`, walk.filter((w) => w.d >= OLD_GONE && w.db - front > -12).every((w) => w.page > 0.95), rows);
  }
  const open = results["open air"];
  check("in open air, far enough, the words fade out with the sound, and are gone only where it is 30 dB down or more", open.some((r) => r["words, screen"] < 0.05) && open.filter((r) => r["words, screen"] < 0.05).every((r) => r["sound dB (from the front)"] <= -30), open);
  check("no page errors", errors.length === 0, errors);
} finally {
  await browser.close();
  rmSync(page, { recursive: true, force: true });
}
console.log(fail.length ? `captions-follow-sound: ${fail.length} failed: ${fail.join("; ")}` : "captions-follow-sound: the words follow the sound, on the screen and in a headset.");
process.exit(fail.length ? 1 : 0);
