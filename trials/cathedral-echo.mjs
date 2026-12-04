// What the Cathedral sounds like, measured (sites/cathedral/world.json's `acoustics`, the nave; and the front, from
// sites/cathedral/src/acoustics.ts): a clap through the kit's own room bus in a real Chrome's Web Audio, rendered
// offline, for each of the hall's two rooms and each way of making the echo ("room": a made answer through a
// convolver; "network": four delays). Measured as a room's echo is (core `measuredDecay`): how long it takes to fall
// 60 dB, and how loud the whole echo is beside the clap. And what the hall's own load costs here: twelve and sixty
// performers sounding at once from where the stage marks them, each through its own panner, heard from a pew, dry
// and each way, as a share of one processor on this machine (a phone's or a headset's is slower: the share is said,
// never taken as theirs). Modelled on trials/room-echo.mjs.
//
// Nothing is fetched (every host is refused) and nothing is heard (it is rendered offline).
//
//   npm run trial -- trials/cathedral-echo.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const work = mkdtempSync(join(tmpdir(), "cathedral-echo-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "cathedral-echo-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "echo.js")}`], { stdio: "inherit" });
const js = readFileSync(join(work, "echo.js"), "utf8");

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND"] });
const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};
try {
  const page = await browser.newPage();
  page.on("websocket", (ws) => failures.push(`a websocket was opened: ${ws.url()}`));
  page.on("console", (m) => m.type() === "error" && failures.push(`console: ${m.text()}`));
  page.on("pageerror", (e) => failures.push(`page: ${String(e).slice(0, 200)}`));
  await page.setContent(`<!doctype html><meta charset="utf-8"><title>cathedral echo</title><script type="module">${js.replace(/<\/script/g, "<\\/script")}</script>`);
  await page.waitForFunction(() => window.__cathedralEcho, null, { timeout: 300000 });
  const got = await page.evaluate(() => window.__cathedralEcho);
  console.log(JSON.stringify(got, null, 2));
  for (const [name, room] of Object.entries(got.declared)) for (const [way, within] of [["room", 0.15], ["network", 0.3]]) {
    const r = got[`${name}, ${way}`];
    check(r.rt60 !== null && Math.abs(r.rt60 - room.decay) <= room.decay * within, `${name}, ${way}: falls 60 dB in ${r.rt60?.toFixed(2)} s, for ${room.decay} s declared (within ${within * 100}%); the echo is ${r.echoDb.toFixed(1)} dB beside the clap`);
  }
  for (const voices of [12, 60]) {
    const dry = got[`${voices} voices, dry`];
    for (const way of ["room", "network"]) {
      const r = got[`${voices} voices, ${way}`];
      check(r.share < 0.5, `${voices} performers, ${way}: ${(r.share * 100).toFixed(1)}% of one processor here (dry ${(dry.share * 100).toFixed(1)}%; the echo adds ${((r.share - dry.share) * 100).toFixed(1)}%)`);
    }
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
