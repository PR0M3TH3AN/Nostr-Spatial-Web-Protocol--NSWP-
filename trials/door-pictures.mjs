// The pictures in the kit's doorways hold still while a head moves, drawn as a headset's frame is: into a picture of its
// own, not straight to the page (packages/sdk/src/window-batch.ts, door-batch.ts).
//   - a frame in which a door's picture is copied for the doors' shared draw is drawn whole, never left empty;
//   - the veil behind a picture never comes through it, at 4, 10 and 20 m, 600 m out, whether the distance is kept in 16
//     bits or 24, and whether the shared draw or the window itself draws the picture;
//   - and with the picture hidden, the veil is there;
//   - nothing shows between a picture and its frame, along the whole arch, near and at 8 m, straight on and from the side;
//   - from behind a door shows the other half of the same place, the right way round, and never its veil;
//   - with both drawn, at 24 bits, the picture is the nearer in every frame, 600 m from the world's middle.
//
// What is real: the kit's doorways, three.js, Chrome's WebGL. Made up: the picture drawn into, in place of a headset's,
// and the head's moves. It measures no times, so it draws in software. Nothing is fetched from anywhere but this script.
//
//   npm run trial -- trials/door-pictures.mjs
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { build } from "esbuild";
import { fulfill, ROOT as NSWP, SEALED, SHOTS, SOFTWARE } from "./lib.mjs";

const PAGE = "https://doors.test";
const fail = [];
const check = (name, ok, got) => {
  console.log(`${ok ? "ok    " : "FAILED"} ${name}: ${JSON.stringify(got)}`);
  if (!ok) fail.push(name);
};
const work = mkdtempSync(join(tmpdir(), "door-pictures-"));
let browser;
try {
  await build({ entryPoints: [join(NSWP, "trials", "door-pictures", "page.ts")], bundle: true, format: "esm", target: "es2022", outfile: join(work, "page.js"), logLevel: "warning", alias: { "@nswp/core": join(NSWP, "packages/core/src/index.ts") } });
  const script = readFileSync(join(work, "page.js"));
  browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...SOFTWARE] });
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 700, height: 520 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    if (url.origin !== PAGE) return route.abort();
    if (url.pathname === "/page.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: script });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: '<!doctype html><title>doors</title><body><script type="module" src="/page.js"></script>' });
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto(`${PAGE}/`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 30_000 });

  const shots = join(SHOTS, "door-pictures");
  mkdirSync(shots, { recursive: true });
  const save = (name, url) => writeFileSync(join(shots, name), Buffer.from(url.split(",")[1], "base64"));

  const come = await page.evaluate(() => window.__come());
  check("the three doors' pictures are drawn together", come.together === 3, come.together);
  check("no frame is empty as a door's picture comes", come.frames === 12 && come.empty.length === 0, come);
  for (const bits of [16, 24])
    for (const by of ["shared", "own"]) {
      const m = await page.evaluate(([b, how]) => window.__move(b, how), [bits, by]);
      const name = `${bits} bits, drawn ${by === "own" ? "by the window itself" : "together"}`;
      check(`${name}: no veil through a picture in 60 frames`, m.together === (by === "own" ? 0 : 3) && m.framesWithVeil === 0, m);
      check(`${name}: the veil is there with the picture hidden`, m.hidden > 500, m.hidden);
    }
  for (const by of ["shared", "own"]) {
    const m = await page.evaluate((how) => window.__move(24, how, true), by);
    check(`24 bits, 600 m out, both drawn, ${by === "own" ? "by the window itself" : "together"}: the picture is the nearer in every frame`, m.together === (by === "own" ? 0 : 3) && m.framesWithVeil === 0 && m.mostPixels > 0, m);
  }
  for (const by of ["shared", "own"]) {
    const m = await page.evaluate((how) => window.__behind(how), by);
    const name = `from behind, drawn ${by === "own" ? "by the window itself" : "together"}`;
    save(`behind-${by}.png`, m.seen);
    delete m.seen;
    check(`${name}: the picture and never the veil, in 60 frames`, m.together === (by === "own" ? 0 : 1) && m.withVeil === 0 && m.hidden > 500, m);
    check(`${name}: what lies that way, the right way round, and nothing of the front`, m.magenta.n > 500 && m.yellow.n > 500 && m.yellow.x > m.magenta.x + 5 && m.red.n === 0, m);
    console.log(`       ${name}: ${m.draws} draws a frame`);
  }
  // The door from its foot to its crown, its crown alone, and at 8 m: as a headset draws it (24 points a degree) and enlarged.
  // The neon frame is open lines, seen through everywhere: only straight on does an edge of the picture mean anything there.
  const SPOTS = { near: { away: 2.2, at: 1.05, fov: 56 }, crown: { away: 0.9, at: 1.75, fov: 60 }, far: { away: 8, at: 1.05, fov: 40 }, "far-large": { away: 8, at: 1.05, fov: 18 } };
  for (const frame of ["alloy", "wire"])
    for (const side of frame === "alloy" ? [0, 30, 60] : [0])
      for (const [spot, o] of Object.entries(SPOTS)) {
        const m = await page.evaluate(([f, s]) => window.__rim(f, s, true), [frame, { ...o, side }]);
        // One pixel, a sixth as bright, is the edge of the plain sheet itself at 60°: the same with the veil drawn (main).
        const name = `${frame}-${spot}-${side}`;
        if (m.seen) save(`rim-${name}.png`, m.seen);
        delete m.seen;
        check(`${name}: nothing shows between the picture and the frame`, m.together === 1 && m.through <= 1 && m.most < 64 && m.open > 200, m);
      }
  save("doors.png", await page.evaluate(() => window.__show()));
  console.log(`pictures: ${shots}`);
  check("nothing went wrong in the page", errors.length === 0, errors);
} finally {
  await browser?.close();
  rmSync(work, { recursive: true, force: true });
}
console.log(fail.length ? `door-pictures: ${fail.length} failed` : "door-pictures: all ok");
process.exit(fail.length ? 1 : 0);
