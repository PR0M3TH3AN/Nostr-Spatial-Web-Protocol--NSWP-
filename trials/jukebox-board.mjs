// The jukebox's board, read from where it is seen (NSWP-18, "A jukebox"; the Cathedral's back pews, 35 m off): drawn
// by `jukeboxBoard` and seen through the kit's camera on a desk's screen and a phone's, upright and on its side, from
// its `readFrom`, with the longest title the Cathedral has. Each view is kept as a picture in OUT, to be looked at.
//
//   npm run trial -- trials/jukebox-board.mjs <OUT folder>
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SEALED, ROOT as NSWP, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);

const OUT = process.argv[2];
if (!OUT) throw new Error("Name a folder for the pictures.");
mkdirSync(OUT, { recursive: true });
const TITLE = "Doxology — OLD HUNDREDTH (source-transcription draft)";
const board = {
  now: { work: "dox", title: TITLE },
  next: [
    { work: "a", title: "O Come, O Come, Emmanuel", askedBy: ["Guest 3bc8"] },
    { work: "b", title: "Of the Father's Love Begotten", askedBy: ["Ada", "Guest 41f0"] },
    { work: "c", title: "Lo, How a Rose E'er Blooming", askedBy: ["Ben"] },
  ],
  queue: Array.from({ length: 5 }, (_, i) => ({ work: `q${i}`, title: "x", askedBy: [] })),
  mine: null,
};
const VIEWS = [
  { name: "desk", width: 1280, height: 720 },
  { name: "phone-upright", width: 390, height: 844 },
  { name: "phone-on-its-side", width: 844, height: 390 },
];
const CASES = [{ name: "readFrom-30", readFrom: 30, d: 30 }, { name: "width-8-as-before", width: 8, d: 30 }];

const page = mkdtempSync(join(tmpdir(), "jukebox-board-"));
execFileSync(join(NSWP, "node_modules", ".bin", "esbuild"), [join(NSWP, "trials", "jukebox-board-entry.ts"), "--bundle", "--format=esm", "--log-level=warning", `--outfile=${join(page, "app.js")}`], { stdio: "inherit" });
writeFileSync(join(page, "index.html"), '<!doctype html><meta charset="utf-8"><title>loading</title><script type="module" src="/app.js"></script>');
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const sizes = {};
try {
  for (const v of VIEWS) {
    const tab = await browser.newPage({ viewport: { width: v.width, height: v.height } });
    await tab.route("https://board.test/**", (r) => {
      const p = new URL(r.request().url()).pathname;
      const f = join(page, p === "/" ? "index.html" : p);
      return existsSync(f) ? fulfill(r, { status: 200, body: readFileSync(f), contentType: p.endsWith(".js") ? "text/javascript" : "text/html" }) : fulfill(r, { status: 404, body: "" });
    });
    await tab.goto("https://board.test/");
    await tab.waitForFunction(() => document.title === "ready");
    for (const c of CASES) {
      sizes[c.name] = await tab.evaluate((o) => window.show(o), { board, ...c });
      await tab.screenshot({ path: join(OUT, `${c.name}-${v.name}.png`) });
    }
    await tab.close();
  }
} finally {
  await browser.close();
  rmSync(page, { recursive: true, force: true });
}
console.log(JSON.stringify(sizes, null, 2));
console.log(`jukebox-board: pictures in ${OUT}`);
