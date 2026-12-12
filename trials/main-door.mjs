// The door to the visitor's main place (docs/plans/the-cyberspace-door.md; the owner, 2026-12-08: "a cyber art-deco
// hyperspace door", "with the warm neon"), beside a standard door, on the kit's own page (trials/main-door/page.ts):
//   - the kit finds the door to the main place by its address alone, and draws it 1.25 times as tall, in its own warm
//     light whatever the world's colour; the door beside it stays a standard door;
//   - pictures at a desk, on an upright phone and in a made-up headset (iwer, a Quest 3), straight on, at an angle and
//     close in, to SHOTS/main-door/: for the report, never committed;
//   - the tunnel turns with the angle: the opening's middle, seen from two places, is not the same picture;
//   - what it costs: draw calls and triangles against the standard door; and, in a Quest-sized view (1832 x 1920, one
//     eye of a Quest 3S), the time to draw the view with the main place's door filling it against a standard door
//     filling it, each draw waited on to its end, ten of each. In software drawing (SwiftShader), so the numbers compare the two doors and
//     say nothing of a real headset's frame rate;
//   - no page errors.
// What is real: the kit's door, environment and arrival, bundled from this checkout. Stand-ins: the page, and every host
// (refused). No name resolves.
//
//   npm run trial -- trials/main-door.mjs [desk|phone|headset|budget]
import { mkdtempSync, readFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const PAGE = "https://door.test";
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
const shots = join(SHOTS, "main-door");
mkdirSync(shots, { recursive: true });
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`main-door: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
setTimeout(() => {
  console.error("main-door: over nine minutes, stopped: something waited with no end");
  process.exit(2);
}, 9 * 60_000).unref();

const work = mkdtempSync(join(tmpdir(), "main-door-"));
const pictures = [];
const costs = {};
try {
  await build({ entryPoints: [join(NSWP, "trials", "main-door", "page.ts")], bundle: true, format: "esm", target: "es2022", outfile: join(work, "page.js"), logLevel: "warning", alias: { "@nswp/core": join(NSWP, "packages", "core", "src", "index.ts") } });
  const PAGE_JS = readFileSync(join(work, "page.js"));
  const asked = process.argv.slice(2).filter((a) => ["desk", "phone", "headset", "budget"].includes(a));
  for (const device of asked.length ? asked : ["desk", "phone", "headset", "budget"]) {
    const n = (s) => `${device}: ${s}`;
    const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
    try {
      const viewport = device === "phone" ? { width: 390, height: 844 } : device === "budget" ? { width: 1832, height: 1920 } : { width: 1100, height: 760 };
      const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...(device === "phone" ? { hasTouch: true, isMobile: true } : {}) });
      if (device === "headset") await ctx.addInitScript(`${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });`);
      await ctx.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
        if (url.origin !== PAGE) return route.abort();
        if (url.pathname === "/page.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: PAGE_JS });
        return fulfill(route, { status: 200, contentType: "text/html", body: `<!doctype html><meta charset="utf-8"><title>the main place's door</title><script type="module" src="/page.js"></script>` });
      });
      const errors = [];
      const open = async (show) => {
        const page = await ctx.newPage();
        page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
        page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
        await page.goto(`${PAGE}/?show=${show}`, { timeout: 60000 });
        const end = Date.now() + 60000;
        while (!(await page.evaluate(() => window.__ready === true).catch(() => false)) && Date.now() < end) await page.waitForTimeout(100);
        if (!(await page.evaluate(() => window.__ready === true).catch(() => false))) throw new Error(`the page never came up: ${JSON.stringify(errors)}`);
        return page;
      };
      const ev = (page, fn, a) => page.evaluate(fn, a);
      if (device === "budget") {
        // One eye of a Quest 3S, the door filling it from 2.4 m: each door over the same frames.
        for (const show of ["plain", "main"]) {
          const page = await open(show);
          await ev(page, () => window.__stand(0, 2.4, 0, 1.45));
          await page.waitForTimeout(1500);
          // Each draw timed to its end, the first two (shaders being made) left out.
          const gaps = (await ev(page, () => window.__timeDraws(12))).slice(2).sort((a, b) => a - b);
          const drawn = await ev(page, () => window.__drawn());
          costs[show] = { draws: gaps.length, medianMs: Math.round(gaps[Math.floor(gaps.length / 2)] * 10) / 10, p95Ms: Math.round(gaps[Math.floor(gaps.length * 0.95)] * 10) / 10, ...drawn };
          await page.screenshot({ path: join(shots, `budget-${show}.png`) });
          pictures.push(join(shots, `budget-${show}.png`));
          await page.close();
        }
        check(n("the main place's door costs one draw more than a standard door, at most"), costs.main.calls <= costs.plain.calls + 1, costs);
        check(n("its frame in a Quest-sized view is within 1.6 times a standard door's (software drawing)"), costs.main.medianMs <= costs.plain.medianMs * 1.6, costs);
        continue;
      }
      const page = await open("both");
      if (device === "headset") {
        await page.getByRole("button", { name: "Enter VR" }).click();
        const end = Date.now() + 10000;
        while (!(await ev(page, () => window.__presenting())) && Date.now() < end) await page.waitForTimeout(100);
        check(n("a headset session, entered with a real press"), await ev(page, () => window.__presenting()), null);
      }
      const gates = await ev(page, () => window.__gates());
      const main = gates.find((g) => g.main);
      const plain = gates.find((g) => !g.main);
      check(n("the kit found the door to the main place by its address, and only that one"), !!main && !!plain && gates.filter((g) => g.main).length === 1, gates);
      check(n("it is 1.25 times as tall as the standard door"), !!main && !!plain && Math.abs(main.height / plain.height - 1.25) < 0.01, gates);
      check(n("its light is its own warm neon, not the world's colour"), main?.glow === "#ffb45c" && plain?.glow === "#4cc9f0", gates);
      const views = device === "phone"
        ? { straight: [0.9, 6.8, 0.9, 1.8], angle: [3.6, 5.2, 0.9, 1.7], close: [0.9, 2.6, 0.9, 1.5] }
        : { straight: [-0.5, 5.2, -0.5, 1.6], angle: [3.6, 3.6, 0.4, 1.6], close: [0.9, 2.0, 0.9, 1.5] };
      for (const [name, at] of Object.entries(views)) {
        await ev(page, (at) => window.__stand(...at), at);
        await page.waitForTimeout(device === "headset" ? 1200 : 700);
        const file = join(shots, `${device}-${name}.png`);
        await page.screenshot({ path: file });
        pictures.push(file);
      }
      // The tunnel turns with the angle: its middle, from straight on and from the side, close in, is not one picture.
      if (device === "desk") {
        const middle = async (at) => {
          await ev(page, (at) => window.__stand(...at), at);
          await ev(page, () => window.__restart());
          await page.waitForTimeout(500);
          return page.screenshot({ clip: { x: 500, y: 300, width: 100, height: 100 } });
        };
        const a = await middle([0.9, 2.6, 0.9, 1.5]);
        const b = await middle([2.4, 2.2, 0.9, 1.5]);
        check(n("the tunnel looks different from another place"), !a.equals(b), null);
        costs.desk = await ev(page, () => window.__drawn());
      }
      check(n("no page errors"), errors.length === 0, errors);
      await page.close();
    } finally {
      await browser.close();
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify({ results, costs, pictures }, null, 1));
console.log(fail.length ? `main-door: ${fail.length} failed` : "main-door: all passed");
process.exit(fail.length ? 1 : 0);
