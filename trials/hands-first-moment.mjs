// What somebody holding a Quest's controllers sees in their hands as they arrive in a world inside a headset (input.ts,
// held-hands.ts), with the files of the kit's hands coming late, and not at all. Three visits, each a session carried
// from the site before, as in trials/arrive-immersive.mjs:
//   - in time: each file takes 0.3 s. The hands are there with no plain controller first, their files asked for before
//     the controllers were told of;
//   - late: each file comes 3 s after the controllers were told of. Nothing in the hand for a second at most, then the kit's plain controller, then the hand;
//   - failing: the plain controller, at once.
// Never both on one hand, and in every visit the world stands: when it does, and when its first picture was drawn, is
// printed for each. Compare two builds in turn for that (old, new, old, new).
//
// Sealed: no host resolves, every request answered here from the world's build, no relay answered. Real: the world as
// built, the kit, its hands. Made up: the headset (iwer's Quest 3), the browser's grant, and the slow files.
//
//   node scripts/build-sites.mjs grove && npm run trial -- trials/hands-first-moment.mjs
//   WORLD_DIST=<another build's grove> MEASURE=1 LABEL=before npm run trial -- trials/hands-first-moment.mjs
//
// MEASURE=1 judges nothing. LABEL names the pictures, which are taken one after the other over the first two seconds:
// SHOTS/<label>-<visit>-<ms since the controllers were told of>.png. GPU=1 draws with the machine's own graphics.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { GRAPHICS, ROOT as NSWP, SEALED, SHOTS, siteRules, fulfill } from "./lib.mjs";
setTimeout(() => {
  console.error("hands-first-moment: gave up after 8 minutes");
  process.exit(2);
}, 8 * 60_000).unref();
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = "https://grove.test";
const DIST = process.env.WORLD_DIST ?? join(NSWP, "sites", "grove", "dist");
const LABEL = process.env.LABEL ?? "now";
const MEASURE = !!process.env.MEASURE;
/** The longest anybody may hold nothing, in ms (input.ts and warm.ts together). */
const EMPTY_MS = 1000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".webp": "image/webp", ".wasm": "application/wasm" };
if (!existsSync(join(DIST, "hands", "kit", "hand-right.glb"))) throw new Error(`no build with hands at ${DIST}`);
const IWER = readFileSync(join(NSWP, "node_modules", "iwer", "build", "iwer.min.js"), "utf8");
mkdirSync(SHOTS, { recursive: true });

const INIT = `${IWER}; window.__xr = new IWER.XRDevice(IWER.metaQuest3, { stereoEnabled: false }); window.__xr.installRuntime({ forceInstall: true });
window.__xr.controllers.left.position.set(-0.16, 1.45, -0.4);
window.__xr.controllers.right.position.set(0.16, 1.45, -0.4);
// What is drawn on each hand's grip, frame by frame: only the changes are kept.
window.__told = null;
window.__seen = { left: [], right: [] };
window.__longest = 0;
let spaces = null, last = null;
const sides = new Map();
const look = () => {
  requestAnimationFrame(look);
  const now = performance.now();
  if (!spaces && typeof window.__nswpTest?.xrSpaces === "function") {
    spaces = window.__nswpTest.xrSpaces();
    // Each hand's ray, then its grip.
    spaces.forEach((o, i) => i % 2 === 0 && o.addEventListener("connected", (e) => {
      if (!e.data?.handedness || !e.data.gamepad) return;
      window.__told ??= performance.now();
      sides.set(e.data.handedness, spaces[i + 1]);
    }));
  }
  if (window.__told === null) return;
  if (last !== null && now - window.__told < 4000) window.__longest = Math.max(window.__longest, now - last);
  last = now;
  for (const [side, grip] of sides) {
    const hand = grip.children.some((c) => c.name === "nswp-held-hand" && c.visible);
    const plain = grip.children.find((c) => c.type === "Group" && c.name !== "nswp-held-hand")?.visible === true;
    const what = hand && plain ? "both" : hand ? "hand" : plain ? "plain" : "nothing";
    const kept = window.__seen[side];
    if (kept.at(-1)?.[1] !== what) kept.push([Math.round(now - window.__told), what]);
  }
};
requestAnimationFrame(look);
window.__stands = null;
const stands = () => { if (window.__nswpTest?.state?.ready) window.__stands = Math.round(performance.now()); else requestAnimationFrame(stands); };
requestAnimationFrame(stands);
document.addEventListener("DOMContentLoaded", () => navigator.xr.dispatchEvent(new Event("sessiongranted")));`;

const fail = [];
const results = {};
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok && !MEASURE) fail.push(name);
  console.log(`${ok ? "ok" : MEASURE ? "not so" : "FAILED"}: ${name}${ok ? "" : ` ${JSON.stringify(got)}`}`);
};
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU ? GRAPHICS : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])] });

/** One arrival, each of the hands' files answered after `ms`, or `afterTold` ms after the controllers were told of, or refused. */
async function visit(name, { ms: lateMs = 0, afterTold = 0, refuse = false }) {
  let toldHere = null;
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(INIT);
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const asked = [];
  await ctx.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const on = normalize(join(DIST, url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname));
    if (url.pathname.startsWith("/hands/")) {
      asked.push({ file: url.pathname, at: Date.now() });
      if (refuse) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
      await new Promise((ok) => setTimeout(ok, lateMs));
      while (afterTold && (toldHere === null || Date.now() < toldHere + afterTold)) await new Promise((ok) => setTimeout(ok, 20));
    }
    if (!on.startsWith(DIST) || !existsSync(on)) return fulfill(route, { status: 404, contentType: "text/plain", body: "not here" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(on) }).catch(() => {});
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  const until = async (ask, ms) => { const end = Date.now() + ms; for (;;) { const got = await Promise.resolve().then(ask).catch(() => null); if (got || Date.now() > end) return got; await page.waitForTimeout(20); } };
  await page.goto(`${WORLD}/`, { timeout: 90_000, waitUntil: "commit" });
  const told = await until(() => page.evaluate(() => window.__told !== null && performance.timeOrigin + window.__told), 120_000);
  toldHere = told || Date.now();
  check(`${name}: the controllers were told of`, !!told, await page.evaluate(() => window.__nswpTest?.state?.xr ?? null));
  for (let n = 0; told && n < 12; n++) {
    const ms = Math.round(await page.evaluate(() => performance.now() - window.__told));
    if (ms > 2300) break;
    await page.screenshot({ path: join(SHOTS, `${LABEL}-${name.replace(/ /g, "-")}-${String(ms).padStart(4, "0")}.png`) }).catch(() => {});
  }
  const settled = refuse ? "plain" : "hand";
  await until(() => page.evaluate((what) => ["left", "right"].every((s) => window.__seen[s].at(-1)?.[1] === what), settled), afterTold + 20_000);
  await until(() => page.evaluate(() => window.__stands), 60_000);
  const got = await page.evaluate(() => ({ seen: window.__seen, stands: window.__stands, longest: Math.round(window.__longest) }));
  const before = asked.filter((a) => told && a.at < told).length;
  console.log(JSON.stringify({ visit: name, ...got, toldAtMs: told ? Math.round(told - (await page.evaluate(() => performance.timeOrigin))) : null, filesAskedBeforeTold: before, filesAsked: asked.length }));
  for (const side of ["left", "right"]) {
    const seen = got.seen[side];
    const kinds = seen.map((x) => x[1]);
    check(`${name}: ${side}, never both`, !kinds.includes("both"), seen);
    check(`${name}: ${side}, ends with the ${settled === "hand" ? "hand" : "plain controller"}`, kinds.at(-1) === settled, seen);
    // The frame it was due in may be a slow one: the longest of these moments, twice, is the measure's own play.
    const held = seen.find((x) => x[1] !== "nothing")?.[0] ?? Infinity;
    check(`${name}: ${side}, nothing in it for a second at most`, held <= (refuse ? EMPTY_MS / 2 : EMPTY_MS) + 2 * got.longest, { held, longest: got.longest, seen });
    if (!refuse && !afterTold) check(`${name}: ${side}, no plain controller first`, !kinds.includes("plain"), seen);
    if (afterTold) check(`${name}: ${side}, the plain controller until the hand is there`, kinds.filter((k) => k !== "nothing").join() === "plain,hand", seen);
  }
  if (!refuse) check(`${name}: the hands' files were asked for before the controllers were told of, once each`, before === 4 && asked.length === 4, { before, asked: asked.length });
  check(`${name}: the world stands, with no page errors`, got.stands !== null && errors.length === 0, { stands: got.stands, errors });
  await ctx.close();
}
try {
  await visit("in time", { ms: 300 });
  await visit("late", { afterTold: 3000 });
  await visit("failing", { refuse: true });
} finally {
  await browser.close();
}
console.log(fail.length ? `hands-first-moment: ${fail.length} of ${Object.keys(results).length} failed: ${fail.join("; ")}` : `hands-first-moment: ${Object.keys(results).length} checks${MEASURE ? ", none judged" : ", all as expected"}`);
process.exit(fail.length ? 1 : 0);
