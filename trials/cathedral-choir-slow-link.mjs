// The Cathedral's served choir on a slow link, as it really comes (protocol/18-performances.md, "Parts a world serves
// made"): this checkout's Cathedral as built, served by a real HTTPS server on this machine that sends every file
// through one shared link, 16 KB a turn, each response after the link's latency. A part pinned in pieces can then play
// from its opening while the rest comes; a link that hands over each file whole after its time can't show that. It
// compresses what the live host compresses (brotli, where the browser asks for it): every file of 1 KB or more but
// sound, pictures and video, which come already squeezed. Sent raw, the Messiah's 427 KB performance held the link
// for 0.6 s that it doesn't live.
//
// An upright phone in a fresh profile, after a real tap: the first whole chord (a part of every section its own) and
// every part whole from the hall, timed from the tap; the parts asked for, in order, with when. LINK=<Mbit/s>:<ms>
// (left out: 9:150, a phone on 4G). FIRST=<work> names the work heard first (left out: the hall's own first): the works
// before it in the hall's order are not served, so the jukebox, alone, begins it at once. DIST=<a Cathedral build> to
// measure another build (a "before"). RAW=1 sends every file as it is, as this trial did before it compressed.
//
// Drawn by this machine's graphics card where it has one (ANGLE on GL), as a phone draws on its own: under SwiftShader
// the Docent's first colour emoji alone took 549 ms of the tap's first 2.1 s (60 ms on the card; the Performance
// session, 2026-12-09), so the software renderer's figures are mostly its own. SOFTWARE=1 draws in SwiftShader
// anyway; a machine with no card falls back to it. Every figure is printed with what drew it.
//
// Sealed: every name but this machine's address resolves nowhere; relays are closed. Its certificate is made for the
// run in a scratch folder (openssl), and deleted after.
//
//   node scripts/build-sites.mjs cathedral && npm run trial -- trials/cathedral-choir-slow-link.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:https";
import { brotliCompressSync, constants as zlib } from "node:zlib";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { ROOT as NSWP, HOST, siteRules } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const DIST = process.env.DIST ?? join(NSWP, "sites", "cathedral", "dist");
const [MBIT, MS] = (process.env.LINK ?? "9:150").split(":").map(Number);
const ORDER = JSON.parse(readFileSync(join(NSWP, "sites", "cathedral", "world.json"), "utf8")).music ?? [];
const FIRST = process.env.FIRST ?? ORDER[0];
if (!ORDER.includes(FIRST)) throw new Error(`The hall performs no ${FIRST}: its world.json names ${ORDER.join(", ")}`);
const BEFORE = ORDER.slice(0, ORDER.indexOf(FIRST));
if (!existsSync(join(DIST, "app.js"))) throw new Error("Build it first: node scripts/build-sites.mjs cathedral");
setTimeout(() => {
  console.error("cathedral-choir-slow-link: over six minutes, stopped");
  process.exit(2);
}, 6 * 60 * 1000).unref();
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".glb": "model/gltf-binary", ".ogg": "audio/ogg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".bin": "application/octet-stream", ".webm": "audio/webm", ".wasm": "application/wasm" };

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

// As the live host answers (checked on cathedral.bitblocks.network, 2026-12-09): JSON, scripts, WebAssembly, models
// and soundfonts come brotli-compressed; parts (.webm), sound, pictures and files under 1 KB come as they are.
const SQUEEZED = new Set([".webm", ".ogg", ".mp3", ".webp", ".png", ".ktx2"]);
// Squeezed before the server listens, as the host has them ready, so squeezing takes no time from any ask.
const squeezed = new Map();
for (const e of readdirSync(DIST, { recursive: true, withFileTypes: true })) {
  const on = join(e.parentPath, e.name);
  if (!e.isFile() || SQUEEZED.has(extname(on)) || BEFORE.some((w) => on.startsWith(join(DIST, "music", w) + "/"))) continue;
  const raw = readFileSync(on);
  if (raw.length >= 1024) squeezed.set(on, brotliCompressSync(raw, { params: { [zlib.BROTLI_PARAM_QUALITY]: 5, [zlib.BROTLI_PARAM_SIZE_HINT]: raw.length } }));
}

// The link: one pipe, shared turn by turn between the responses on it.
const CHUNK = 16384;
const sending = [];
let pumping = false;
const pump = async () => {
  if (pumping) return;
  pumping = true;
  while (sending.length) {
    const r = sending.shift();
    const piece = r.body.subarray(r.at, r.at + CHUNK);
    r.at += piece.length;
    await new Promise((ok) => r.res.write(piece, ok));
    if (r.at >= r.body.length) r.res.end();
    else sending.push(r);
    await new Promise((ok) => setTimeout(ok, (piece.length * 8) / (MBIT * 1000)));
  }
  pumping = false;
};
const certs = mkdtempSync(join(tmpdir(), "slow-link-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1", "-nodes", "-keyout", join(certs, "key.pem"), "-out", join(certs, "cert.pem"), "-days", "1", "-subj", "/CN=slow-link"], { stdio: "ignore" });
const rules = siteRules(DIST);
const asked = [];
const server = createServer({ key: readFileSync(join(certs, "key.pem")), cert: readFileSync(join(certs, "cert.pem")) }, (req, res) => {
  const path = new URL(req.url, "https://here").pathname;
  const on = normalize(join(DIST, path.endsWith("/") ? `${path}index.html` : path));
  if (path.startsWith("/music/")) asked.push({ path, at: Date.now() });
  const left = BEFORE.some((w) => path.startsWith(`/music/${w}/`));
  if (left || !on.startsWith(DIST) || !existsSync(on) || !statSync(on).isFile()) return void res.writeHead(404).end();
  const raw = readFileSync(on);
  const br = /\bbr\b/.test(req.headers["accept-encoding"] ?? "") && squeezed.has(on) && process.env.RAW !== "1";
  const body = br ? squeezed.get(on) : raw;
  setTimeout(() => {
    res.writeHead(200, { "content-type": TYPES[extname(on)] ?? "application/octet-stream", "content-length": body.length, ...(br ? { "content-encoding": "br", vary: "Accept-Encoding" } : {}), ...rules(path) });
    // A HEAD is answered as a host answers it, headers alone (the kit's freshness check asks the page and its script
    // this way): sent down the pipe whole, it held the link for as long as the script takes.
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    sending.push({ res, body, at: 0 });
    void pump();
  }, MS);
});
await new Promise((ok) => server.listen(0, HOST, ok));
const SITE = `https://${HOST}:${server.address().port}`;
const SEAL = `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ${HOST}`;
const SOFT = ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const CARD = ["--use-angle=gl", "--enable-gpu", "--ignore-gpu-blocklist"];
/** What draws a browser's WebGL, asked of a blank page: "none" where it draws none. */
const drawer = async (b) => {
  const p = await b.newPage();
  try {
    return await p.evaluate(() => { const c = document.createElement("canvas").getContext("webgl2"); const e = c?.getExtension("WEBGL_debug_renderer_info"); return c ? (e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : "unnamed") : "none"; });
  } finally {
    await p.close();
  }
};
const software = (r) => /swiftshader|llvmpipe|softpipe|^none$/i.test(r);
let browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [SEAL, ...(process.env.SOFTWARE ? SOFT : CARD)] });
let drawnBy = await drawer(browser);
if (!process.env.SOFTWARE && software(drawnBy)) {
  // No card here (or Chrome won't use it): SwiftShader, said as such beside every figure.
  await browser.close();
  browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [SEAL, ...SOFT] });
  drawnBy = await drawer(browser);
}
results["drawn by"] = drawnBy;
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await ctx.routeWebSocket(/^wss?:\/\//, (ws) => ws.close());
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => m.type() === "error" && /shader|WebGL|^(TypeError|ReferenceError|RangeError|Error):/.test(m.text()) && errors.push(m.text().slice(0, 200)));
  const ev = (fn) => page.evaluate(fn);
  const until = async (ask, ms) => {
    const end = Date.now() + ms;
    for (;;) {
      const got = await Promise.resolve().then(ask).catch(() => null);
      if (got || Date.now() > end) return got;
      await page.waitForTimeout(100);
    }
  };
  await page.goto(`${SITE}/`, { timeout: 240000 });
  await until(() => ev(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none"), 240000);
  // A real tap on the floor ahead: the browser lets sound start, and the hall's own music with it.
  const tapped = Date.now();
  await page.touchscreen.tap(195, 600);
  // The singers' own (a work's players, where it has any, are counted apart: `singers`, `players`).
  const chord = await until(() => ev(() => { const c = window.__nswpTest.state.choir; return (c?.singers?.ready ?? c?.ready) >= 4 ? c : null; }), 120000);
  const chordS = Math.round((Date.now() - tapped) / 100) / 10;
  const all = await until(() => ev(() => { const c = window.__nswpTest.state.choir; const n = c?.singers?.total ?? c?.total; return c && n && c.served === n && (!c.players || c.players.ready === c.players.total) ? c : null; }), 240000);
  const allS = Math.round((Date.now() - tapped) / 100) / 10;
  const choir = await ev(() => window.__nswpTest.state.choir);
  results[`a phone at ${MBIT} Mbit/s, ${MS} ms`] = { work: choir?.work, firstChordAfterTapS: chord ? chordS : null, everyPartWholeAfterTapS: all ? allS : null, ready: choir?.ready, served: choir?.served, total: choir?.total, singers: choir?.singers, players: choir?.players, drawnBy };
  console.log(`a phone at ${MBIT} Mbit/s, ${MS} ms: first chord ${chord ? `${chordS} s` : "none"}, every part whole ${all ? `${allS} s` : "not"}, drawn by ${drawnBy}`);
  results["parts asked for, with seconds from the tap"] = asked.filter((a) => a.path.includes("/parts/")).map((a) => `${a.path.split("/").pop()} ${((a.at - tapped) / 1000).toFixed(1)}`);
  check(`the work heard first is ${FIRST}`, choir?.work === FIRST, choir);
  check("the first whole chord (a part of every section its own) after the tap", !!chord, choir);
  check("every part whole, from the hall", !!all, choir);
  check("no page errors, and no shader or WebGL line", errors.length === 0, errors);
  await ctx.close();
} finally {
  await browser.close();
  server.close();
  rmSync(certs, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`cathedral-choir-slow-link: ${fail.length} failed (drawn by ${drawnBy}): ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`cathedral-choir-slow-link: as expected, ${Object.values(results).filter((v) => v === "ok").length} checks, drawn by ${drawnBy}`);
