// The names of far doors (packages/sdk/src/far-names.ts), where three halls of doors meet as in Cyberspace: on an upright
// phone, at a desk and in a made-up headset (iwer). From where a visitor arrives the nearest doors' names can be read; no
// name meets another, or hangs in front of a doorway; and on a walk up to a door its letters come down to the sign's own
// without a jump, with the address back in time.
//
// The page (trials/far-names/page.ts) is bundled here when the trial runs. What is real: the kit's hall, gates and label
// atlas, three.js, Chrome's WebGL (SwiftShader). Made up: the doors, the walk (its steps are the page's own, so nothing
// depends on how fast it draws) and the headset. Nothing is fetched from anywhere but this script.
//
//   npm run trial -- trials/far-names.mjs [phone|desk|headset]
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";

const PAGE = "https://names.test";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const VIEW = { phone: { width: 375, height: 812 }, desk: { width: 1280, height: 720 }, headset: { width: 1000, height: 1000 } };
const results = {}, figures = {}, fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`far-names: failed: ${name}: ${JSON.stringify(got ?? null).slice(0, 700)}`));
};
const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
/** Two labels that show, over each other in the view. */
const meet = (a, b) => apart(a.bearing, b.bearing) < a.half + b.half - 0.05 && a.low < b.high && b.low < a.high;

const work = mkdtempSync(join(tmpdir(), "far-names-"));
try {
  await build({ entryPoints: [join(NSWP, "trials", "far-names", "page.ts")], bundle: true, format: "esm", target: "es2022", outfile: join(work, "page.js"), logLevel: "warning", alias: { "@nswp/core": join(NSWP, "packages", "core", "src", "index.ts") } });
  const PAGE_JS = readFileSync(join(work, "page.js"));
  mkdirSync(SHOTS, { recursive: true });
  const asked = process.argv.slice(2).filter((a) => a in VIEW);
  for (const device of asked.length ? asked : Object.keys(VIEW)) {
    const n = (s) => `${device}: ${s}`;
    const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    try {
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: VIEW[device], ...(device === "phone" ? { deviceScaleFactor: 2 } : {}) });
      if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
      await ctx.route("**/*", (route) => {
        const url = new URL(route.request().url());
        if (url.origin !== PAGE) return route.abort();
        if (url.pathname === "/page.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: PAGE_JS });
        return fulfill(route, { status: 200, contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>far names</title><script type="module" src="/page.js"></script>` });
      });
      const open = async (more = "") => {
        const page = await ctx.newPage();
        const errors = [];
        page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
        page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 200)));
        await page.goto(`${PAGE}/?device=${device}${more}`, { timeout: 60_000 });
        await page.waitForFunction(() => window.__ready === true && window.__settled(), null, { timeout: 60_000 });
        if (device === "headset") {
          await page.getByRole("button", { name: "Enter VR" }).click();
          await page.waitForTimeout(800);
        }
        await page.waitForTimeout(1200);
        return { page, errors };
      };
      // ---- As it was, for the picture and the count of draws.
      const was = await open("&off=1");
      await was.page.evaluate((yaw) => window.__look(yaw), device === "phone" ? 22 : 0);
      await was.page.waitForTimeout(400);
      await was.page.screenshot({ path: join(SHOTS, `far-names-${device}-off.png`) });
      const before = await was.page.evaluate(() => window.__calls());
      await was.page.close();
      // ---- From where they arrive.
      const { page, errors } = await open();
      await page.evaluate((yaw) => window.__look(yaw), device === "phone" ? 22 : 0);
      await page.waitForTimeout(400);
      await page.screenshot({ path: join(SHOTS, `far-names-${device}-arrival.png`) });
      const there = await page.evaluate(() => window.__read());
      const alone = there.filter((d) => d.alone && d.shows === 1);
      figures[device] = { names: alone.map((d) => `${d.gate} ${d.metres.toFixed(1)} m, ${d.letter.toFixed(2)}°, ${d.pixels.toFixed(1)} px`), says: await page.evaluate(() => window.__names().map((x) => `${x.name}: ${x.shows === "name" ? x.lines.join(" / ") : "-"}`)), calls: [before, await page.evaluate(() => window.__calls())] };
      check(n("from where they arrive, two names or more can be read"), alone.filter((d) => d.letter >= 1.2).length >= 2, figures[device]);
      check(n("no draw more for it"), figures[device].calls[1] <= before, figures[device].calls);
      // ---- Walked to the crossing and down the hall on the right, every step read.
      const steps = await page.evaluate(() => window.__walk([[0, 1], [4, 0], [22, 0]]));
      let met = null, hangs = null, jump = { by: 0 }, late = null;
      for (const [i, step] of steps.entries()) {
        const shown = step.filter((d) => d.shows > 0.5);
        const names = shown.filter((d) => d.alone);
        for (const a of names) for (const b of shown) if (a !== b && !(a.gate === b.gate && a.arm === b.arm) && meet(a, b)) met ??= { step: i, a, b };
        // A name's foot over the top of every other doorway it could be in front of (2.1 m, its own crown and all 2.3).
        for (const a of names) for (const d of step) if (!d.alone && d.gate !== a.gate && apart(a.bearing, d.bearing) < a.half + 0.5 && a.low < (Math.atan2(2.1 - 1.6, d.metres) * 180) / Math.PI) hangs ??= { step: i, a, d };
        // The letters one reads over a door, from one step to the next: the larger part of what shows.
        if (i) for (const d of shown) {
          const p = steps[i - 1].filter((x) => x.gate === d.gate && x.arm === d.arm && x.shows >= 0.5)[0];
          if (p) { const by = Math.abs(d.letter / p.letter - 1); if (by > jump.by) jump = { by, step: i, gate: d.gate, from: p.letter, to: d.letter, metres: d.metres }; }
        }
        for (const d of step) if (!d.alone && d.metres < 4.5 && d.shows < 1) late ??= { step: i, d };
      }
      figures[device].walk = { steps: steps.length, jump };
      check(n("no name meets another name or sign on the way"), !met, met);
      check(n("no name hangs in front of a doorway"), !hangs, hangs);
      check(n("the letters over a door never jump: under 6% from one step to the next"), jump.by < 0.06, jump);
      check(n("four and a half metres off, every door has its whole sign with its address"), !late, late);
      await page.evaluate(() => { window.__stand(6, 0); window.__look(90); });
      await page.waitForTimeout(900);
      await page.screenshot({ path: join(SHOTS, `far-names-${device}-in-the-hall.png`) });
      check(n("no page errors"), errors.length === 0, errors);
    } finally {
      await browser.close();
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify({ results, figures }, null, 1));
if (fail.length) {
  console.error(`far-names: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`far-names: ${Object.keys(results).length} checks, all as expected`);
