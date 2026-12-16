// A world's draw budget at its arrival, for a world maker (trials/lib/draw-budget.mjs; docs/controls-kit.md, "The draw
// budget"): one built site served from here under its own content rules (or a live site, read only), every other host
// refused and every relay answered here with nothing, in a made-up Quest 3 entered by a real press of Enter VR. Standing
// where the world puts a visitor (or where --at says), facing four ways for --seconds each after 0.7 s still, it counts
// every WebGL draw and triangle a frame, and an eye, against 50 draws and 100,000 triangles an eye. Over, it names the
// ten biggest costs by draws. It also fails on a console line `settleScenery: … moved after merging`, and on a merge
// step longer than --step-ms (16).
//
//   npm run budget -- --site=cathedral                       this checkout's build (npm run build, or build-sites first)
//   npm run budget -- --dist=<a build folder> --path=/walk/   another build, with its own vercel.json
//   npm run budget -- --live=https://<a world's address>      the live site, read only and sealed
//   npm run budget -- --site=cathedral --at=0,-14 --yaw=0     standing at x 0, z -14, facing 0° (north, to the stage)
//   --then=<file>   a script run in the drawing frame once standing there, awaited, before the settle
//   --seconds=3 --settle=0.7 --draws=50 --tris=100000 --step-ms=16 --top=10
//   --costs         names the biggest costs even when within;  --out=file.json  keeps the whole result
//   --software      draws with Chrome's software renderer (the counts are the same; the frames slower)
//
// Exit 0 within the budget, 1 over it (or a failing line), 2 when nothing could be measured, 3 on a shader or WebGL line in the console. Draw calls and triangles
// carry across machines; this machine's frame times do not, and none is judged here.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { SEALED, ROOT as NSWP, fulfill } from "./lib.mjs";
import { TYPES, contentRules, flag } from "./lib/measure.mjs";
import { measureDrawBudget, prepareDrawBudget } from "./lib/draw-budget.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const SITE = flag("site");
const LIVE = flag("live") ? new URL(flag("live")).origin : null;
const PATH = flag("path", LIVE && new URL(flag("live")).pathname !== "/" ? new URL(flag("live")).pathname : "/");
const DIST = LIVE ? null : flag("dist") ?? (SITE ? join(NSWP, "sites", SITE, "dist") : null);
if (!LIVE && (!DIST || (!existsSync(join(DIST, "index.html")) && !existsSync(join(DIST, PATH.replace(/^\//, ""), "index.html"))))) {
  console.error(`Nothing built to serve at ${DIST}: npm run build (or node scripts/build-sites.mjs <site>), or --dist=<a build folder>, or --live=<a site>`);
  process.exit(2);
}
const ORIGIN = LIVE ?? flag("origin", `https://${SITE ?? "site"}.test`);
const number = (name, dflt) => {
  const n = Number(flag(name, dflt));
  if (!Number.isFinite(n)) {
    console.error(`--${name} takes a number`);
    process.exit(2);
  }
  return n;
};
const AT = flag("at")?.split(",").map(Number);
if (AT && (AT.length !== 2 || AT.some(Number.isNaN))) {
  console.error("--at takes two numbers: x,z in metres (the kit's teleport). For example: --at=0,-14 --yaw=0");
  process.exit(2);
}
const YAW = flag("yaw") != null ? number("yaw") : null;
if (YAW != null && !AT) {
  console.error("--yaw turns the visitor where --at stands them: give --at=x,z too");
  process.exit(2);
}
const THEN = flag("then") ? readFileSync(flag("then"), "utf8") : null;
const OUT = flag("out");
const rulesFor = contentRules(DIST, LIVE);

const ARGS = [...(flag("software") ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--use-angle=gl", "--enable-gpu"]), "--ignore-gpu-blocklist"];
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(...(LIVE ? [new URL(LIVE).hostname] : []), "127.0.0.1", "localhost"), ...ARGS] });
const watchdog = setTimeout(() => {
  console.error("draw budget: over the time allowed (5 minutes), stopped");
  process.exit(2);
}, 300000);
watchdog.unref();

let code = 2;
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await prepareDrawBudget(ctx);
  // Relays: each REQ ended at once, each EVENT taken and nothing sent on.
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) =>
    ws.onMessage((raw) => {
      let m;
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (m[0] === "EVENT") ws.send(JSON.stringify(["OK", m[1]?.id, true, ""]));
      else if (m[0] === "REQ") ws.send(JSON.stringify(["EOSE", m[1]]));
    }),
  );
  const refused = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== ORIGIN) {
      refused.add(url.origin);
      return route.abort();
    }
    if (LIVE) {
      // Read only: anything but GET and HEAD is refused.
      const method = route.request().method();
      if (method !== "GET" && method !== "HEAD") {
        refused.add(`${method} ${url.pathname}`);
        return route.abort();
      }
      return route.continue();
    }
    const path = rulesFor.rewrite ? rulesFor.rewrite(url.pathname) : url.pathname;
    const on = normalize(join(DIST, path.endsWith("/") ? `${path}index.html` : path));
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rulesFor(url.pathname), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  // A shader three couldn't make, or a WebGL fault: the count is of a page that isn't drawing what it means to, so the
  // run fails on it (exit 3) whatever its draws (trials serve the content rules, and fail on shader lines).
  const shaderLines = [];
  page.on("console", (m) => {
    const t = m.text();
    if (/THREE\.WebGLProgram|Shader Error|GL_INVALID|WebGL: |shader/i.test(t) && (m.type() === "error" || m.type() === "warning")) shaderLines.push(t.slice(0, 300));
  });
  console.log(`draw budget: ${LIVE ? "live" : DIST} at ${ORIGIN}${PATH}`);
  await page.goto(`${ORIGIN}${PATH}`, { timeout: 180000, waitUntil: "commit" });
  // Ready: the world's own word (a kit world's, or BitPortal's), and no crossing under way; a page with no test hook (a
  // live site may have none) is taken as ready ten seconds after its first frame.
  const end = Date.now() + 180000;
  let ready = false;
  while (!ready && Date.now() < end) {
    for (const fr of page.frames()) {
      ready = await fr
        .evaluate(() => {
          const t = window.__nswpTest;
          if (t?.state?.ready === true) return typeof t.crossing !== "function" || t.crossing() === "none";
          if (window.__bitportalTest?.state?.ready === true) return true;
          const P = window.__perf;
          return !t && P?.firstDraw != null && performance.now() - P.firstDraw > 10000;
        })
        .catch(() => false);
      if (ready) break;
    }
    if (!ready) await page.waitForTimeout(250);
  }
  if (!ready) {
    console.error("draw budget: the world never said it was ready (3 minutes)");
  } else {
    const r = await measureDrawBudget(page, {
      at: AT ? { x: AT[0], z: AT[1], yaw: YAW } : "arrival",
      then: THEN,
      seconds: number("seconds", 3),
      settle: number("settle", 0.7),
      draws: number("draws", 50),
      tris: number("tris", 100000),
      stepMs: number("step-ms", 16),
      top: number("top", 10),
      costs: !!flag("costs"),
    });
    console.log(`\n${r.text}`);
    if (r.thenSaid !== undefined) console.log(`--then said: ${JSON.stringify(r.thenSaid)}`);
    if (errors.length) console.log(`\npage errors (not judged here): ${errors.join(" | ")}`);
    if (shaderLines.length) console.log(`\nshader or WebGL lines in the console (judged: exit 3):\n  ${shaderLines.join("\n  ")}`);
    if (refused.size) console.log(`refused, off this site: ${[...refused].join(", ")}`);
    if (OUT) writeFileSync(OUT, JSON.stringify({ origin: ORIGIN, path: PATH, dist: DIST, live: LIVE, ...r, errors, shaderLines, refused: [...refused] }, null, 1));
    code = shaderLines.length ? 3 : r.facings.some((f) => f.frames) ? (r.ok ? 0 : 1) : 2;
  }
} finally {
  await browser.close();
}
process.exit(code);
