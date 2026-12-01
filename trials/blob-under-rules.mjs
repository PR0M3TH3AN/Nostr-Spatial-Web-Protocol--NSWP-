// What a page reads from where the browser keeps it (`blob:` addresses), under a world's own content rules: the
// Grove's, as built here, and as they were live until `blob:` was let in `connect-src` (PR 788). In real Chrome.
//
// Each way the kit reads a `blob:` address, tried in the world's own page:
//   - fetched (three's loader, for a model's own pictures, in Chromium);
//   - a picture drawn from one (a kept still, a file the visitor opened, a world's preview);
//   - a sound or a video played from one (the visitor's own music, a video on a panel);
//   - a worker started from one: an item's logic, in its box (`item-box.html`, which has rules of its own); a world's
//     own page starts none, and its rules let none.
// And a picture read straight from a file's bytes (`createImageBitmap`), as people's pictures and the library's are,
// which needs no address at all.
//
// What is real: the Grove as built, and its rules as its host sends them. Nothing is fetched from anywhere: every
// relay is closed, and every address but the Grove's is refused.
//
//   npm run trial -- trials/blob-under-rules.mjs
import { existsSync, readFileSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const WORLD = `https://${HOST}:4399`;
const DIST = join(NSWP, "sites", "grove", "dist");
if (!existsSync(join(DIST, "app.js"))) throw new Error("The Grove isn't built in this checkout. Run `npm run build` first.");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".webp": "image/webp", ".ogg": "audio/ogg", ".png": "image/png", ".glb": "model/gltf-binary", ".svg": "image/svg+xml", ".css": "text/css" };
const rulesFor = (path, old) => {
  const h = { ...siteRules(DIST)(path) };
  for (const k of Object.keys(h)) if (old && /content-security-policy/i.test(k)) h[k] = h[k].replace(/connect-src 'self' blob: /, "connect-src 'self' ");
  return h;
};
// A sound of the Grove's own, to play from a blob.
const SOUND = readFileSync(join(DIST, "sounds", (await import("node:fs")).readdirSync(join(DIST, "sounds")).find((f) => f.endsWith(".ogg"))));

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required"] });
const tryAll = async (old) => {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== WORLD) return route.abort();
    const path = url.pathname.endsWith("/") ? `${url.pathname}index.html` : url.pathname;
    const on = normalize(join(DIST, path));
    if (!on.startsWith(DIST) || !existsSync(on)) return route.fulfill({ status: 404, contentType: "text/plain", body: "not here" });
    return route.fulfill({ status: 200, contentType: TYPES[extname(on)] ?? "application/octet-stream", headers: rulesFor(url.pathname, old), body: readFileSync(on) });
  });
  const page = await ctx.newPage();
  await page.goto(`${WORLD}/`, { waitUntil: "domcontentloaded", timeout: 120000 });
  const got = await page.evaluate(async (sound) => {
    // One dot of picture, made from its bytes here (a `data:` address can't be fetched under these rules either).
    const png = new Blob([Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="), (c) => c.charCodeAt(0))], { type: "image/png" });
    const urlOf = (blob) => URL.createObjectURL(blob);
    const within = (p, ms = 5000) => Promise.race([p, new Promise((ok) => setTimeout(() => ok("no answer"), ms))]);
    const out = {};
    out.fetched = await within(fetch(urlOf(png)).then(() => "let", (e) => `refused (${String(e).slice(0, 40)})`));
    out.pictureDrawn = await within(new Promise((ok) => { const i = new Image(); i.onload = () => ok("let"); i.onerror = () => ok("refused"); i.src = urlOf(png); }));
    out.soundPlayed = await within(new Promise((ok) => { const a = new Audio(); a.oncanplay = () => ok("let"); a.onerror = () => ok("refused"); a.src = urlOf(new Blob([new Uint8Array(sound)], { type: "audio/ogg" })); a.load(); }));
    out.bitmapFromBytes = await within(createImageBitmap(png).then(() => "let", () => "refused"));
    return out;
  }, [...SOUND]);
  // A worker started from one: an item's logic, in its box (`item-box.html`, served with the box's own rules). The
  // world's own page starts none, and its rules let none.
  const box = await ctx.newPage();
  await box.goto(`${WORLD}/item-box.html`, { waitUntil: "domcontentloaded", timeout: 60000 });
  got.workerInTheItemBox = await box.evaluate(() => Promise.race([new Promise((ok) => { try { const w = new Worker(URL.createObjectURL(new Blob(["postMessage(1)"], { type: "text/javascript" }))); w.onmessage = () => ok("let"); w.onerror = () => ok("refused"); } catch (e) { ok(`refused (${String(e).slice(0, 40)})`); } }), new Promise((ok) => setTimeout(() => ok("no answer"), 5000))]));
  await ctx.close();
  return got;
};
const r = {};
const bad = [];
try {
  r.asBuilt = await tryAll(false);
  r.liveBefore788 = await tryAll(true);
} finally {
  await browser.close();
}
const want = (name, got, expected) => {
  r[name] = got;
  if (JSON.stringify(got) !== JSON.stringify(expected)) bad.push(`${name}: got ${JSON.stringify(got)}, wanted ${JSON.stringify(expected)}`);
};
want("as built, every way let", Object.values(r.asBuilt).every((v) => v === "let"), true);
// The old rules refused only the fetch: a picture, a sound, a worker and bytes read straight were let all along.
want("before 788, only the fetch refused", Object.entries(r.liveBefore788).filter(([, v]) => v !== "let").map(([k]) => k), ["fetched"]);
console.log(JSON.stringify(r, null, 1));
if (bad.length) {
  console.error(`\nFAILED:\n- ${bad.join("\n- ")}`);
  process.exit(1);
}
console.log("\nPASSED: under the rules as built, every way the kit reads a blob: address is let; before 788, only fetching one was refused.");
