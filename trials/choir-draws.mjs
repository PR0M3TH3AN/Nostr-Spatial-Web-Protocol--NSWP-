// How many draw calls a choir and its band take on the Cathedral's stage (NSWP 1403's budget: 50 for the whole view;
// the orchestrator, 2026-12-10, from Worlds' count of the hall: the Messiah's band was about 117 pieces). The kit's own
// choir on the hall's stage (the Messiah's No. 4: twelve singers, seven players), drawn from the nave on a desk's
// screen and a phone's, after a second of frames; the calls counted for the stage alone (no hall), and the meshes it
// draws by what they are. A picture of each, to set beside another checkout's.
//
//   A. The stage's still pieces (risers, stands, seats) are a few draws, however big the band (at most 4).
//   B. Every held instrument and bow, in every player's hands, is one draw together (`music-held-batch.ts`).
//
// Sealed: nothing but the page's own site is answered. A software-drawn Chrome (no graphics card needed for counts).
//
//   npm run build && npm run trial -- trials/choir-draws.mjs [a work's folder holding performance.json]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT as NSWP, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = "https://192.168.77.9";
const KIT = process.env.DOCENT_KIT ?? join(NSWP, "sites", "grove", "dist", "docent", "kit");
if (!existsSync(join(KIT, "docent.glb"))) throw new Error("Build the sites first: npm run build (or name DOCENT_KIT)");
const FROM = process.argv[2] ?? join(NSWP, "sites", "cathedral", "music", "handel-messiah-hwv56-04-and-the-glory-of-the-lord");
const performance = JSON.parse(readFileSync(join(FROM, "performance.json"), "utf8"));
const OUT = process.env.DRAWS_SHOTS ?? join(SHOTS, "choir-draws");
mkdirSync(OUT, { recursive: true });
// From the nave: the front pews, and halfway back (the stage's front edge at z 0, the audience toward +z).
const VIEWS = [
  { name: "desk-front", width: 1280, height: 720, at: [0, 1.6, 9] },
  { name: "desk-back", width: 1280, height: 720, at: [0, 1.6, 24] },
  { name: "phone-front", width: 390, height: 844, at: [0, 1.6, 9] },
];

const results = {};
let failed = 0;
const check = (what, ok, detail) => {
  results[what] = ok ? "ok" : { failed: detail };
  if (!ok) failed++;
};

const work = mkdtempSync(join(tmpdir(), "choir-draws-"));
try {
  execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "choir-draws-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "entry.js")}`], { stdio: "inherit" });
  const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  try {
    const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      if (url.origin !== SITE) return route.abort();
      if (url.pathname === "/blank") return fulfill(route, { status: 200, contentType: "text/html", body: '<!doctype html><title>draws</title><script type="module" src="/entry.js"></script>' });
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
    page.on("console", (m) => /shader|webgl/i.test(m.text()) && m.type() === "error" && errors.push(m.text()));
    await page.goto(`${SITE}/blank`);
    await page.waitForFunction(() => document.title === "ready");
    const seen = await page.evaluate((o) => window.go(o), { performance, views: VIEWS });
    for (const v of seen) {
      writeFileSync(join(OUT, `${v.name}.png`), Buffer.from(v.png.split(",")[1], "base64"));
      results[`${v.name}: drawn`] = { calls: v.calls, triangles: v.triangles, meshes: v.meshes };
    }
    const front = seen[0];
    check("A. the stage's still pieces are a few draws (at most 4)", front.meshes.stage <= 4, front.meshes);
    const players = performance.parts.filter((p) => p.kind === "instrument").length;
    // The batch is named held-batch, so it counts as held: one mesh in all, no bow drawn on its own.
    check("B. every held instrument and bow together is one draw", players > 0 && front.meshes.held === 1 && front.meshes.bow === 0, front.meshes);
    check("no page errors, and no shader or WebGL line", errors.length === 0, errors);
  } finally {
    await browser.close();
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 2));
console.log(failed ? `choir-draws: ${failed} failed` : "choir-draws: the stage and its band in a few draws.");
process.exit(failed ? 1 : 0);
