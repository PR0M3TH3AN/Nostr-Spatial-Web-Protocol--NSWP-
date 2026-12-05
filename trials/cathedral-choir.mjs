// The Cathedral's choir, measured before it sings there (docs/plans/worlds-cathedral.md; nswp-agents D234): twelve of
// the kit's stand-in voices (nswp-sdk/music) singing a held chord from where the hall marks its twelve singers, through
// the kit's own room bus with the hall's own echo (its world.json), heard from the front pew and the back pew, seated,
// with the choir's `echo` setting off and on (on, its voices carry twice as far, as `Choir.start` does). For each: the
// voices alone, with the hall, the hall alone, and how the hall rings on after they stop. Rendered offline in a real
// Chrome's Web Audio; nothing is fetched (every host is refused) and nothing is heard.
//
// It checks only what must hold for a hall: the back pew hears the choir less than the front; with the echo setting
// on, the back hears it louder than with it off; and the hall rings on after the choir stops.
//
//   npm run trial -- trials/cathedral-choir.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const work = mkdtempSync(join(tmpdir(), "cathedral-choir-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "cathedral-choir-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "choir.js")}`], { stdio: "inherit" });
const js = readFileSync(join(work, "choir.js"), "utf8");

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
  await page.setContent(`<!doctype html><meta charset="utf-8"><title>cathedral choir</title><script type="module">${js.replace(/<\/script/g, "<\\/script")}</script>`);
  await page.waitForFunction(() => window.__cathedralChoir, null, { timeout: 300000 });
  const got = await page.evaluate(() => window.__cathedralChoir);
  console.log(JSON.stringify(got, null, 2));
  const f = (pew, on) => got[`${pew}, echo ${on ? "on" : "off"}`];
  for (const on of [false, true]) check(f("back pew", on).withTheHall < f("front pew", on).withTheHall, `echo ${on ? "on" : "off"}: the back pew hears the choir less than the front (${f("back pew", on).withTheHall} dB against ${f("front pew", on).withTheHall} dB)`);
  check(f("back pew", true).withTheHall > f("back pew", false).withTheHall, `with the echo setting on, the back pew hears the choir louder than with it off (${f("back pew", true).withTheHall} dB against ${f("back pew", false).withTheHall} dB)`);
  for (const pew of ["front pew", "back pew"]) check(f(pew, true).oneSecondAfter > -30, `${pew}: the hall still rings a second after the choir stops (${f(pew, true).oneSecondAfter} dB against while they sang)`);
} finally {
  await browser.close();
}
if (failures.length) {
  console.error(`\n${failures.length} failed:\n${failures.join("\n")}`);
  process.exit(1);
}
