// A choir of the kit's own Docents (nswp-sdk/music, NSWP-18): a page of its own (trials/choir-entry.ts), bundled from
// the kit's source and served under a world's own content rules (the Grove's, as built), the Docent's file from the
// world's own /docent/kit/ and from nowhere else. Eight singers and an organist on a stage: waiting, each looks its
// own way and shows its own face; singing, each shows the vowel it holds, and every arm reaches for its hands' place.
// Pictures from the audience, waiting and singing, and close.
//
// What is real: the kit's code and the artist's file, a real Chrome. It draws with SwiftShader, on this machine's
// processor. The audio clock runs; nothing is listened to.
//
//   npm run build && npm run trial -- trials/choir.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { SEALED, ROOT as NSWP, SHOTS, siteRules, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const PAGE = "https://choir.test";
const DIST = join(NSWP, "sites", "grove", "dist");
const KIT = join(NSWP, "packages", "sdk", "assets", "docent");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".glb": "model/gltf-binary" };
if (!existsSync(join(DIST, "docent", "kit", "docent.glb"))) throw new Error("Build the sites first: npm run build");
const shots = join(SHOTS, "choir");
mkdirSync(shots, { recursive: true });

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};

const work = mkdtempSync(join(tmpdir(), "choir-trial-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "choir-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(work, "choir.js")}`], { stdio: "inherit" });
writeFileSync(join(work, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/choir.js"></script>');

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] });
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 960, height: 640 } });
  const elsewhere = new Set();
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) {
      elsewhere.add(url.origin);
      return route.abort();
    }
    const file = url.pathname.startsWith("/docent/kit/") ? join(KIT, url.pathname.slice("/docent/kit/".length)) : join(work, url.pathname === "/" ? "index.html" : url.pathname);
    if (!existsSync(file)) return fulfill(route, { status: 404, body: "" });
    return fulfill(route, { status: 200, contentType: TYPES[extname(file)] ?? "application/octet-stream", headers: siteRules(DIST)(url.pathname), body: readFileSync(file) });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 300)); });
  await page.goto(`${PAGE}/`);
  await page.waitForFunction(() => document.title === "ready" || document.title === "no docent", null, { timeout: 90000 });
  check("the page is ready, the Docent's file from its own site", (await page.title()) === "ready", await page.title());

  // Waiting.
  await page.waitForTimeout(3000);
  const waiting = await page.evaluate(() => window.choirTrial.state());
  await page.screenshot({ path: join(shots, "choir-waiting.png") });
  check("nine on the stage: eight singers and the organist", waiting.performers.length === 9 && waiting.performers.filter((p) => p.kind === "player").length === 1, waiting.performers.map((p) => p.id));
  check("waiting, they look their own ways", new Set(waiting.performers.map((p) => p.head.join())).size > 3, waiting.performers.map((p) => p.head));
  check("waiting, each shows its own face (the set's, by its mark)", waiting.performers.every((p) => p.face === "set"), waiting.performers.map((p) => p.face));
  check("every arm reaches for its hands' place", waiting.performers.every((p) => p.hands), waiting.performers.map((p) => p.hands));

  // Singing.
  check("it begins", await page.evaluate(() => window.choirTrial.sing()));
  await page.waitForTimeout(2500);
  const singing = await page.evaluate(() => window.choirTrial.state());
  await page.screenshot({ path: join(shots, "choir-singing.png") });
  check("singing: its clock runs", typeof singing.at === "number" && singing.at > 1, singing.at);
  check("singing: each singer shows the vowel it holds, a face of the set by name", singing.performers.filter((p) => p.kind === "singer").every((p) => p.face === "named"), singing.performers.map((p) => p.face));
  check("singing: the organist's face is the music's", singing.performers.find((p) => p.kind === "player")?.face === "named", singing.performers.find((p) => p.kind === "player"));
  await page.evaluate(() => window.choirTrial.view(-1.5, 1.5, 3.2, -1.2, 1.1, 0));
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(shots, "choir-singing-close.png") });
  // A programme of two works, hosted: the first sung, the host's line between, the second begun after its interval.
  await page.reload();
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 90000 });
  check("a programme begins", await page.evaluate(() => window.choirTrial.programme()));
  await page.waitForTimeout(1500);
  const first = await page.evaluate(() => window.choirTrial.hosting());
  check("the programme's first work plays", first.playing === "doxology-line", first);
  await page.waitForFunction(() => window.choirTrial.hosting().line !== null, null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const between = await page.evaluate(() => window.choirTrial.hosting());
  await page.screenshot({ path: join(shots, "choir-programme-between.png") });
  check("between works, the host's line is on the screen where the words are", between.line === "Thank you. We will be back in a moment." && between.shown === between.line, between);
  await page.waitForFunction(() => window.choirTrial.hosting().playing === "doxology-line-2", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const second = await page.evaluate(() => window.choirTrial.hosting());
  await page.screenshot({ path: join(shots, "choir-programme-second.png") });
  check("then the second work, the line gone", second.playing === "doxology-line-2" && second.line === null && second.shown === null, second);
  check("no page errors", errors.length === 0, errors);
  check("nothing fetched from anywhere else", elsewhere.size === 0, [...elsewhere]);
} finally {
  await browser.close();
}
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `choir: ${fail.length} failed: ${fail.join("; ")}` : "choir: a choir of the kit's Docents waits and sings, each its own way, every arm reaching for its hands' place.");
process.exit(fail.length ? 1 : 0);
