// A Docent far off (its level 2) is drawn in one call, and looks as it did (the orchestrator, 2026-12-10, from Worlds'
// count of the Cathedral: a Docent was three draws at every distance, its body, eye and chest). Three Docents (a
// person, one showing a face of the set, an agent whose chest says what it is) at the distance the levels switch
// (12 m), looked at closely, drawn at the middle level and at the far one; then a crowd far off, its draws counted and
// its frames timed on this machine's graphics card. Pictures of each level, to set beside another checkout's.
//
//   A. Far off, each Docent is one draw.
//   B. The far level looks as it did: its picture beside another checkout's (FAR_BEFORE, that checkout's level-2.png)
//      differs in few of the figures' pixels. (The middle level is finer, and wears the hat: the two levels differ
//      anyway, by as much on any checkout, printed.)
//
// Sealed: nothing but the page's own site is answered. SOFTWARE=1 draws without the graphics card.
//
//   npm run build && npm run trial -- trials/docent-far.mjs
//   LENS=1 ...  also: the middle and far levels as a visitor's own lens sees them (fov 70; a desk 1100 by 700, a phone
//               390 by 844 at 2 pixels to each; a Quest 3's eye, roughly), at each of LENS_AT metres (default 6,8,10,12): how many of the
//               figures' pixels differ between the two levels, beside how many differ at today's switch (12 m).
//               Printed, not judged; pictures to OUT (lens-<device>-<metres>m-level-<n>.png).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const KIT = process.env.DOCENT_KIT ?? join(NSWP, "sites", "grove", "dist", "docent", "kit");
if (!existsSync(join(KIT, "docent.glb"))) throw new Error("Build the sites first: npm run build (or name DOCENT_KIT)");
const OUT = process.env.FAR_SHOTS ?? join(SHOTS, "docent-far");
mkdirSync(OUT, { recursive: true });
const CROWD = Number(process.env.CROWD ?? 200);
const SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const CARD = ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"];

const results = {};
let failed = 0;
const check = (what, ok, detail) => {
  results[what] = ok ? "ok" : { failed: detail };
  if (!ok) failed++;
};
const q = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(2);
};

const work = mkdtempSync(join(tmpdir(), "docent-far-"));
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "docent-far-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", ...(process.env.SOFTWARE ? SOFT : CARD)] });
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== SITE) return route.abort();
      if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>far</title><script type="module" src="/entry.js"></script>' });
      if (url.pathname === "/entry.js") return fulfill(route, { status: 200, contentType: "text/javascript", body: readFileSync(join(work, "entry.js")) });
      if (url.pathname.startsWith("/docent/kit/")) {
        const f = join(KIT, url.pathname.slice("/docent/kit/".length));
        if (existsSync(f)) return fulfill(route, { status: 200, contentType: f.endsWith(".json") ? "application/json" : f.endsWith(".png") ? "image/png" : "application/octet-stream", body: readFileSync(f) });
      }
      return fulfill(route, { status: 404, body: "" });
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto(`${SITE}/blank`);
    await page.waitForFunction(() => document.title === "ready");
    results.renderer = await page.evaluate(() => {
      const gl = document.createElement("canvas").getContext("webgl2");
      const x = gl?.getExtension("WEBGL_debug_renderer_info");
      return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : null;
    });
    const seen = await page.evaluate((o) => window.go(o), { crowd: CROWD, seconds: 4 });
    for (const l of seen.levels) {
      writeFileSync(join(OUT, `level-${l.level}.png`), Buffer.from(l.png.split(",")[1], "base64"));
      results[`level ${l.level}: draws for three Docents`] = { calls: l.calls, perFigure: +l.perFigure.toFixed(2) };
    }
    // How far the two levels' pictures differ: the share of pixels off by more than 24 of 255 in any channel.
    const diff = async ([a, b]) => {
      const load = (src) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; });
      const [ia, ib] = await Promise.all([load(a), load(b)]);
      const c = document.createElement("canvas");
      c.width = ia.width;
      c.height = ia.height;
      const g = c.getContext("2d");
      g.drawImage(ia, 0, 0);
      const da = g.getImageData(0, 0, c.width, c.height).data;
      g.drawImage(ib, 0, 0);
      const db = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0, figure = 0;
      for (let i = 0; i < da.length; i += 4) {
        const bg = Math.abs(da[i] - 26) + Math.abs(da[i + 1] - 34) + Math.abs(da[i + 2] - 48) < 6;
        if (!bg) figure++;
        if (Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])) > 24) n++;
      }
      return { pixelsOff: n, figurePixels: figure, share: +(n / Math.max(1, figure)).toFixed(4) };
    };
    const off = await page.evaluate(diff, [seen.levels[0].png, seen.levels[1].png]);
    if (process.env.LENS) {
      const at = (process.env.LENS_AT ?? "6,8,10,12").split(",").map(Number);
      // A Quest 3's eye, roughly: 2064 by 2208 pixels over about 96 degrees up and down.
      for (const [device, size] of [["desk", { width: 1100, height: 700, ratio: 1, fov: 70 }], ["phone", { width: 390, height: 844, ratio: 2, fov: 70 }], ["headset-eye", { width: 1032, height: 1104, ratio: 2, fov: 96 }]]) {
        const views = await page.evaluate((o) => window.lens(o), { ...size, distances: at });
        for (const v of views) {
          for (const level of [1, 2]) writeFileSync(join(OUT, `lens-${device}-${v.distance}m-level-${level}.png`), Buffer.from(v.png[level].split(",")[1], "base64"));
          results[`lens, ${device}, ${v.distance} m: a figure ${v.figurePx} px tall; the middle and far levels differ in (not judged)`] = await page.evaluate(diff, [v.png[1], v.png[2]]);
        }
      }
    }
    results["the middle and far levels' pictures, at the switch (not judged)"] = off;
    const before = process.env.FAR_BEFORE && existsSync(process.env.FAR_BEFORE) ? `data:image/png;base64,${readFileSync(process.env.FAR_BEFORE).toString("base64")}` : null;
    const offBefore = before ? await page.evaluate(diff, [before, seen.levels[1].png]) : null;
    results["the far level's picture beside the other checkout's"] = offBefore ?? "no FAR_BEFORE given";
    results[`a crowd of ${seen.crowd.figures} far off`] = { calls: seen.crowd.calls, frameMsMedian: q(seen.crowd.frameMs, 0.5), frameMs90: q(seen.crowd.frameMs, 0.9), frames: seen.crowd.frameMs.length };
    const far = seen.levels.find((l) => l.level === 2);
    check("A. far off, each Docent is one draw", far.perFigure <= 1.01, results["level 2: draws for three Docents"]);
    if (offBefore) check("B. the far level looks as it did (under 2% of the figures' pixels differ from the other checkout's)", offBefore.share < 0.02, offBefore);
    check("no page errors", errors.length === 0, errors);
  } finally {
    await browser.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
console.log(failed ? `docent-far: ${failed} failed` : "docent-far: a far Docent in one draw, looking as it did.");
process.exit(failed ? 1 : 0);
