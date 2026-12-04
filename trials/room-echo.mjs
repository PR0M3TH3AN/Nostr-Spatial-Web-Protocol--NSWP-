// The room's echo, measured (packages/sdk/src/room-echo.ts; core acoustics.ts): a single clap played through the
// kit's own room bus in a real Chrome's Web Audio, rendered offline, and measured as a room's echo is measured
// (Schroeder's backward integration, fitted from -5 to -35 dB). For a dry room, a hall (2 s) and a stone cathedral
// (4.5 s), each the truest way ("room": a made answer to a clap through a convolver) and the cheaper way ("network":
// four delays feeding each other). And what it costs to render, as a share of one processor on this machine (a
// headset's is slower: say the share, don't take it as the headset's): a minute of a cathedral each way, and a hall's
// real load, 12 and 60 voices at once each through its own panner (HRTF, as three.js's PositionalAudio), dry and each
// way, so what the echo adds is plain.
//
// What is real: the kit's room bus and core's made answer, a real Chrome. Nothing is fetched (every host is refused)
// and nothing is heard (it is rendered offline).
//
//   npm run trial -- trials/room-echo.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const work = mkdtempSync(join(tmpdir(), "room-echo-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "room-echo-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "echo.js")}`], { stdio: "inherit" });
const js = readFileSync(join(work, "echo.js"), "utf8");

// Sealed before anything runs: no host answers.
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
  await page.setContent(`<!doctype html><meta charset="utf-8"><title>room echo</title><script type="module">${js.replace(/<\/script/g, "<\\/script")}</script>`);
  const got = await page.evaluate(() => window.__roomEcho);
  console.log(JSON.stringify(got, null, 2));

  check(got.dry.tailEnergy < 1e-12 && got.dry.rt60 === null, "a dry room: the clap and nothing after it");
  for (const [name, decay, within] of [
    ["hall, room", 2, 0.15],
    ["cathedral, room", 4.5, 0.15],
    ["hall, network", 2, 0.3],
    ["cathedral, network", 4.5, 0.3],
  ]) {
    const r = got[name];
    check(r.rt60 !== null && Math.abs(r.rt60 - decay) <= decay * within, `${name}: falls 60 dB in ${r.rt60?.toFixed(2)} s, for ${decay} s (within ${within * 100}%)`);
    check(r.peak <= 1, `${name}: its loudest sample is ${r.peak.toFixed(3)}, at most 1`);
  }
  check(got["cathedral, echo off"].tailEnergy < 1e-6, `"Room echo" off: nothing after the clap (${got["cathedral, echo off"].tailEnergy.toExponential(1)})`);
  for (const way of ["room", "network"]) {
    const m = got[`a minute, ${way}`];
    check(m.share < 0.1, `a minute of a cathedral, ${way}: rendered in ${Math.round(m.renderMs)} ms, ${(m.share * 100).toFixed(2)}% of one processor here`);
  }
  // A hall's real load: many voices at once, each through its own panner. What the echo adds over a dry room is the
  // bus's own cost; the panners cost the same either way.
  for (const voices of [12, 60]) {
    const dry = got[`${voices} voices, dry`];
    for (const way of ["room", "network"]) {
      const r = got[`${voices} voices, ${way}`];
      // Its loudest is said, not held to 1: many voices together pass it here, and the page's one limiter is after this.
      check(r.share < 0.5, `${voices} voices, ${way}: ${(r.share * 100).toFixed(1)}% of one processor here (dry ${(dry.share * 100).toFixed(1)}%, the echo adds ${((r.share - dry.share) * 100).toFixed(1)} points); loudest before the limiter ${r.peak.toFixed(2)}`);
    }
  }
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("\nThe room's echo is as its numbers say.");
