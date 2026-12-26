// A home whose things change while it is open (`home.setItems`), on a real graphics card.
//
//   - Changed, it is the same picture as a home made with that list; changed back, the same as at first.
//   - It stays as many draws, and hundreds of changes leave no shapes, pictures or shaders behind.
//   - A picture on a wall is fetched once, however often its frame is moved.
//   - What one change costs, in a home of 8 things and in the fullest one of 64: printed, not judged.
//
// Real: the kit's `createHome` from this checkout's source, in a real Chrome. Made up: the page, the lists and the
// picture's server. Nothing leaves the machine.
//
//   npm run build -w @nswp/core && npm run trial -- trials/home-changes.mjs        GPU=1 for the machine's own card
import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { deflateSync, crc32 } from "node:zlib";
import { ROOT as NSWP, SEALED, SHOTS, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const WORLD = "https://world.localhost";
const PICTURE = "https://pictures.example/red.png";
mkdirSync(SHOTS, { recursive: true });
const js = (await build({ entryPoints: [join(NSWP, "trials", "home-changes-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP })).outputFiles[0].text;

/** A plain red picture of 8 by 6 points. */
const chunk = (name, data) => {
  const body = Buffer.concat([Buffer.from(name), data]);
  const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
  size.writeUInt32BE(data.length);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, sum]);
};
const head = Buffer.alloc(13);
head.writeUInt32BE(8, 0);
head.writeUInt32BE(6, 4);
head.set([8, 2, 0, 0, 0], 8);
const rows = Buffer.concat(Array.from({ length: 6 }, () => Buffer.concat([Buffer.from([0]), Buffer.alloc(24, Buffer.from([220, 30, 30]))])));
const red = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(rows)), chunk("IEND", Buffer.alloc(0))]);
const hash = createHash("sha256").update(red).digest("hex");

const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) fail.push(name);
};
const item = (type, x, z, args = [], rotation = 0) => ({ source: "builtin", type, position: [x, 0, z], rotation, args });

const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU === "1" ? ["--use-angle=gl", "--enable-gpu"] : [])] });
const timer = setTimeout(() => { console.error("home-changes: out of time"); process.exit(2); }, 120000);
timer.unref();
const errors = [];
let fetched = 0;
try {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1000, height: 640 } });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.href === PICTURE) {
      fetched++;
      return fulfill(route, { status: 200, contentType: "image/png", headers: { "access-control-allow-origin": "*" }, body: red });
    }
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/app.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: js });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: '<!doctype html><title>A home</title><body style="margin:0"><script type="module" src="/app.js"></script>' });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  await page.goto(`${WORLD}/`, { timeout: 20000 });
  await page.waitForFunction(() => !!window.trial, null, { timeout: 15000 });
  const run = (fn, arg) => page.evaluate(fn, arg);
  const shot = (name) => page.screenshot({ path: join(SHOTS, `home-changes-${name}.png`) });

  const first = [item("bench", -2, 1), item("table", 2.5, 0), item("lamp", -4.5, -1), item("lamp", 4.5, -1), item("plant", -3.2, 3), item("plant", 3.4, 3.4), item("plinth", 0, -4), item("note", 0, 3, ["Come in, sit down"])];
  // The bench turned, a lamp and the sign moved, one plant put away, a table more.
  const then = [item("bench", 1, 2, [], 40), item("table", 2.5, 0), item("lamp", -4.5, -1), item("lamp", 2, -5), item("plant", 3.4, 3.4), item("plinth", 0, -4), item("note", -2, 1, ["Come in, sit down"]), item("table", -4, 2, [], 20)];

  await run((x) => trial.open(x), first);
  const a = await run(() => trial.pixels());
  const before = await run(() => trial.holds());
  await shot("1-as-it-was");
  await run((x) => trial.change(x), then);
  const b = await run(() => trial.pixels());
  await shot("2-changed");
  await run((x) => trial.change(x), first);
  const back = await run(() => trial.pixels());
  await run((x) => trial.open(x), then);
  const fresh = await run(() => trial.pixels());
  await shot("3-made-with-that-list");
  const moved = await run(([x, y]) => trial.apart(x, y), [a, b]);
  check("something is drawn, and the change is seen", moved.drawn > 5000 && moved.apart > 5000, moved);
  const same = await run(([x, y]) => trial.apart(x, y), [b, fresh]);
  check("changed, it is the picture of a home made with that list", same.apart <= 60, same);
  const again = await run(([x, y]) => trial.apart(x, y), [a, back]);
  check("changed back, it is the picture it was", again.apart <= 60, again);

  await run((x) => trial.open(x), first);
  for (const x of [then, first, then, first]) await run((l) => trial.change(l), x);
  const some = await run(() => trial.holds());
  for (let i = 0; i < 100; i++) await run(([x, y]) => (trial.change(x), trial.change(y)), [then, first]);
  const many = await run(() => trial.holds());
  check("as many draws as before", many.calls === before.calls, { before, many });
  check("two hundred changes leave nothing behind", many.geometries <= some.geometries && many.textures <= some.textures && many.programs === some.programs, { some, many });

  const wall = (x) => [item("frame", x, 0, [PICTURE, hash])].map((p) => ({ ...p, position: [x, 1.6, 0] }));
  await run((x) => trial.open(x), wall(0));
  await page.waitForFunction(() => trial.hung() === 1, null, { timeout: 10000 }).catch(() => {});
  await run((x) => trial.change(x), wall(2));
  await run((x) => trial.change(x), wall(-2));
  check("a frame moved keeps its picture, fetched once", (await run(() => trial.hung())) === 1 && fetched === 1, { hung: await run(() => trial.hung()), fetched });
  await shot("4-the-frame-moved");

  const kinds = ["bench", "table", "lamp", "plant", "plinth", "note"];
  const full = Array.from({ length: 64 }, (_, i) => item(kinds[i % 6], Math.cos(i) * (2 + i / 8), Math.sin(i) * (2 + i / 8), kinds[i % 6] === "note" ? [`Sign ${i}`] : [], i * 37));
  const times = {};
  for (const [name, list] of [["8 things", first], ["64 things", full]]) {
    await run((x) => trial.open(x), list);
    times[name] = await run((x) => trial.times(x, 60), list);
  }
  await shot("5-the-fullest");
  console.log(JSON.stringify({ times, holds: { before, some, many }, card: await run(() => { const gl = document.querySelector("canvas").getContext("webgl2"); const x = gl.getExtension("WEBGL_debug_renderer_info"); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "?"; }) }, null, 1));
} catch (e) {
  check("went through", false, String(e).slice(0, 400));
}
check("no errors on the page", errors.length === 0, errors.slice(0, 5));
await browser.close();
console.log(JSON.stringify(results, null, 1));
console.log(fail.length ? `FAILED: ${fail.join("; ")}` : `home-changes: all ${Object.keys(results).length} checks pass`);
process.exit(fail.length ? 1 : 0);
