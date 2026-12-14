// A part made end to end from a built site's own music/kit/ (nswp-sdk/music, NSWP-18, "Where the sound comes from"): a
// world that names a work under `music` in its world.json (the Grove's own, with the Doxology named), the work brought
// in by `nswp music add`, and the sites' build's own music step (scripts/music-site.mjs) run on a copy of the Grove's
// built site. The page is served from that copy, under its own built rules, and the kit's own `makeSingerParts` makes
// the singers' parts there. It waits for the first parts and says how many were made, their length and loudness, and
// that nothing was fetched from anywhere but the page's own site.
//
//   npm run build && npm run trial -- trials/music-make.mjs <a folder holding the work's four files> [work id]
//
// With TEMPLATE=<a world template's folder> (one with vendor/nswp/music/, from kit 0.136.0) it does the same from a
// template world's built site: a copy of the template, the work brought in by its vendored CLI and named in its
// world.json with "webassembly": true, built and checked by its own `npm run build` and `npm run check`, its dist/
// served under the rules its build wrote. Nothing of the Grove is used.
//
//   TEMPLATE=../nswp-world-template npm run trial -- trials/music-make.mjs <a folder holding the work's four files>
//
// With CHORD=1 it waits instead for the first whole chord, a part of every section of the choir, and says when that
// came and in what order the parts were made (one voice of each section first: S1 A1 T1 B1 S2 …).
//
// The work's files come from a folder (`nswp music add --from`), so the trial fetches nothing: a builder's copy of a
// work of the Thesaurus Musicae Sacrae, which stays on their machine and is not part of the kit.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const FROM = process.argv[2];
const WORK = process.argv[3] ?? "hymns-doxology-old-hundredth";
if (!FROM || !existsSync(join(FROM, "data.json"))) throw new Error("Name a folder holding the work's four files (work.json, timeline.json, render.json, data.json).");
const PAGE = "https://music.test";
const CHORD = process.env.CHORD === "1";
const TEMPLATE = process.env.TEMPLATE ? resolve(process.env.TEMPLATE) : null;
if (TEMPLATE && !existsSync(join(TEMPLATE, "vendor", "nswp", "music"))) throw new Error(`TEMPLATE=${TEMPLATE}: no vendor/nswp/music/ there (a template from kit 0.136.0 on).`);
/** The choir's sections, as the work's render.json lists them (S, A, T, B). */
const SECTIONS = (JSON.parse(readFileSync(join(FROM, "render.json"), "utf8")).choir?.parts ?? []).map((p) => ({ id: p.id, singers: p.singers.map((x) => x.id) }));
const DIST = join(NSWP, "sites", "grove", "dist");
const CLI = join(NSWP, "packages", "cli", "dist", "nswp.mjs");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm" };
if (!TEMPLATE && !existsSync(DIST)) throw new Error("Build the sites first: npm run build");
mkdirSync(join(SHOTS, "music"), { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

let added = "";
let site = "";
let templateWorld = null;
if (TEMPLATE) {
  // A world made from the template: its files, without its history, its build or its packages (linked).
  templateWorld = mkdtempSync(join(tmpdir(), "music-make-template-"));
  cpSync(TEMPLATE, templateWorld, { recursive: true, filter: (f) => !/^\/(\.git|node_modules|dist)(\/|$)/.test(f.slice(TEMPLATE.length)) });
  symlinkSync(join(TEMPLATE, "node_modules"), join(templateWorld, "node_modules"));
  const run = (cmd, args) => execFileSync(cmd, args, { cwd: templateWorld, encoding: "utf8" });
  run("npm", ["run", "-s", "build"]);
  check("the template as it ships names no music, and serves none", !existsSync(join(templateWorld, "dist", "music")), null);
  added = run(process.execPath, ["vendor/nswp/nswp-cli.js", "music", "add", WORK, "--from", FROM]);
  check("its vendored CLI brings the work in, read back by core", /read back/.test(added), added);
  check("nswp music add says to name it under \"music\"", /"music": \[/.test(added), added);
  const config = JSON.parse(readFileSync(join(templateWorld, "world.json"), "utf8"));
  writeFileSync(join(templateWorld, "world.json"), `${JSON.stringify({ ...config, music: [WORK], webassembly: true }, null, 2)}\n`);
  const built = run("npm", ["run", "-s", "build"]);
  site = join(templateWorld, "dist");
  check("its build serves the kit's engine at music/kit/ and the work beside it", existsSync(join(site, "music", "kit", "provenance.json")) && existsSync(join(site, "music", WORK, "render.json")), built.slice(-400));
  const checked = run(process.execPath, ["scripts/check.mjs"]);
  check("its npm run check says the engine and the work are served, WebAssembly on", /music: the kit's engine at music\/kit\//.test(checked) && !/WebAssembly is off/.test(checked), checked.split("\n").filter((l) => /music|✘/.test(l)));
} else {
  // The world: the Grove's own world.json, the work brought in as a builder brings one and then named under `music`.
  const { serveMusic } = await import(join(NSWP, "scripts", "music-site.mjs"));
  const world = mkdtempSync(join(tmpdir(), "music-make-world-"));
  const own = JSON.parse(readFileSync(join(NSWP, "sites", "grove", "world.json"), "utf8"));
  check("the Grove as built names no music, and serves none", own.music === undefined && !existsSync(join(DIST, "music")), own.music);
  writeFileSync(join(world, "world.json"), `${JSON.stringify(own, null, 2)}\n`);
  added = execFileSync(process.execPath, [CLI, "music", "add", WORK, "--world", world, "--from", FROM], { encoding: "utf8" });
  check("nswp music add brings the work in, read back by core", /read back/.test(added), added);
  check("nswp music add says to name it under \"music\"", /"music": \[/.test(added), added);
  let refused = "";
  try {
    serveMusic("grove", { ...own, music: [WORK, "no-such-work"] }, world, mkdtempSync(join(tmpdir(), "music-make-no-")));
  } catch (e) {
    refused = String(e.message);
  }
  check("the build refuses a work named and not brought in", /no-such-work.*isn't brought in/.test(refused), refused);
  writeFileSync(join(world, "world.json"), `${JSON.stringify({ ...own, music: [WORK] }, null, 2)}\n`);
  // The built site: a copy of the Grove's dist, and the build's own music step on it.
  site = mkdtempSync(join(tmpdir(), "music-make-site-"));
  cpSync(DIST, site, { recursive: true });
  const served = serveMusic("grove", { ...own, music: [WORK] }, world, site);
  check("the build's music step serves the work named, and the kit's engine at music/kit/", served.join() === WORK && existsSync(join(site, "music", "kit", "provenance.json")) && existsSync(join(site, "music", WORK, "render.json")), served);
}
const work = mkdtempSync(join(tmpdir(), "music-make-page-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "music-make-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "make.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/make.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true });
  const elsewhere = new Set();
  const fetched = new Set();
  const rules = new Set();
  let wasm = false;
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const p = url.pathname;
    // The trial's own page and script at / and /make.js; everything else from the built site.
    const file = p === "/" || p === "/make.js" ? join(work, p === "/" ? "index.html" : p) : join(site, p);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    fetched.add(p.replace(/\/[^/]+$/, "/"));
    const headers = { ...siteRules(site)(p) };
    for (const k of Object.keys(headers)) if (wasm && /^content-security-policy$/i.test(k)) headers[k] = headers[k].replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'");
    rules.add(Object.entries(headers).find(([k]) => /^content-security-policy$/i.test(k))?.[1] ?? "");
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers, body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  // First as the Grove's rules are, WebAssembly off: the engine is refused, and the page says why. A template world's
  // rules are as its build wrote them, WebAssembly on, so there is no first pass.
  if (!TEMPLATE) {
    await page.goto(`${PAGE}/`);
    await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
    await page.evaluate((w) => window.makeTrial.begin(w), WORK);
    await page.waitForFunction(() => window.makeTrial.state().failed || window.makeTrial.state().parts.length, null, { timeout: 60000 }).catch(() => {});
    const off = await page.evaluate(() => window.makeTrial.state());
    check("with WebAssembly off, the engine is refused by the page's own rules", /WebAssembly|wasm/i.test(off.failed ?? "") && off.parts.length === 0, off);
  }
  // Then as a world with "webassembly": true in world.json writes them: 'wasm-unsafe-eval' added, and nothing else.
  // (A template world's build wrote them so already.)
  wasm = !TEMPLATE;
  errors.length = 0;
  await page.goto(`${PAGE}/`);
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 60000 });
  await page.evaluate((w) => window.makeTrial.begin(w), WORK);
  // The first parts: a singer takes most of a minute with the page's own workers, two at once. Or, with CHORD=1, the
  // first whole chord: a part of every section.
  await page
    .waitForFunction(
      (sections) => {
        const s = window.makeTrial.state();
        if (s.failed) return true;
        if (!sections) return s.parts.length >= 2;
        return sections.every((sec) => s.parts.some((p) => sec.includes(p.id)));
      },
      CHORD ? SECTIONS.map((x) => x.singers) : null,
      { timeout: 9 * 60 * 1000 },
    )
    .catch(() => {});
  const s = await page.evaluate(() => window.makeTrial.state());
  if (CHORD) {
    const whole = SECTIONS.every((sec) => s.parts.some((p) => sec.singers.includes(p.id)));
    check("a whole chord: a part of every section made", whole, s.parts);
    results.chord = { seconds: whole ? Math.max(...SECTIONS.map((sec) => Math.min(...s.parts.filter((p) => sec.singers.includes(p.id)).map((p) => p.at)))) : null, made: s.parts.map((p) => `${p.id}@${p.at}s`).join(" ") };
    console.log(`first whole chord at ${results.chord.seconds} s: ${results.chord.made}`);
  }
  console.log(`made ${s.parts.length} part(s) in ${s.seconds} s of ${s.progress?.total ?? "?"}: ${JSON.stringify(s.parts)}`);
  check("no part failed to be made", !s.failed, s.failed);
  check("parts made on this device from music/kit/", s.parts.length >= 1, s);
  check("each part is the work's length at the engine's rate, and not silent", s.parts.every((p) => p.rate > 0 && p.frames / p.rate > 60 && p.peak > 0.01), s.parts);
  check("the engine came from the page's own music/kit/", [...fetched].some((p) => p.startsWith("/music/kit/render/")) && [...fetched].some((p) => p.startsWith("/music/kit/engine/")), [...fetched]);
  check("no page errors", errors.length === 0, errors);
  check("nothing fetched from anywhere else", elsewhere.size === 0, [...elsewhere]);
  check("the page's rules never allowed 'unsafe-eval'", [...rules].every((r) => r && !r.includes("'unsafe-eval'")), [...rules]);
  if (TEMPLATE) check("the template world's built rules allow WebAssembly", [...rules].every((r) => r.includes("'wasm-unsafe-eval'")), [...rules]);
  check("nswp music add says a world without \"webassembly\": true needs it", /"webassembly": true/.test(added), added);
  results.count = { made: s.parts.length, of: s.progress?.total ?? null, seconds: s.seconds };
} finally {
  await browser.close();
  if (templateWorld) rmSync(templateWorld, { recursive: true, force: true });
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `music-make: ${fail.length} failed: ${fail.join("; ")}` : `music-make: ${results.count.made} part(s) made end to end from ${TEMPLATE ? "a template world's built" : "a built site's"} music/kit/, in ${results.count.seconds} s.`);
process.exit(fail.length ? 1 : 0);
