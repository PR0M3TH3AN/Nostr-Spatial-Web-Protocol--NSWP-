// A Home people visit, as they arrive in it (FOYER in packages/core/src/layout.ts, nameplate.ts): on an upright phone, at
// a desk and as one eye of a Quest 3 sees it, with no world, one, three, ten and more than there are places, and with a photo and a long name. Pictures to
// SHOTS/public-home-room/, to look at; and which doors are whole in the view, and where the way back stands.
//
// Real: the kit's room, doors, sky and name from this checkout's source, in a real Chrome. Made up: the worlds and the name.
//
//   npm run build -w @nswp/core && npm run trial -- trials/public-home-room.mjs
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT as NSWP, SEALED, SHOTS, SOFTWARE, fulfill } from "./lib.mjs";
const pw = await import(`${NSWP}/node_modules/playwright-core/index.mjs`);
const { build } = await import(`${NSWP}/node_modules/esbuild/lib/main.js`);

const WORLD = "https://world.localhost";
const shots = join(SHOTS, "public-home-room");
mkdirSync(shots, { recursive: true });
const js = (await build({ entryPoints: [join(NSWP, "trials", "public-home-room-entry.ts")], bundle: true, format: "esm", target: "es2022", write: false, logLevel: "warning", absWorkingDir: NSWP })).outputFiles[0].text;
const index = JSON.parse(readFileSync(join(NSWP, "sites/previews/index.json"), "utf8"));
const previews = Object.values(index).map((p) => `/previews/${p.sha256}.webp`);
/** How many worlds are announced, and what the page says where the first door would be. */
const LOOKS = [
  { name: "none", worlds: 0, say: "Ada hasn't opened a world yet." },
  { name: "1", worlds: 1, say: "Ada hasn't opened a world yet." },
  { name: "3", worlds: 3 },
  { name: "10", worlds: 10 },
  { name: "more", worlds: 14 },
  { name: "photo", worlds: 3, photo: true, called: "Adelheid Wintergarten-Lindholm" },
];
setTimeout(() => (console.error("public-home-room: out of time"), process.exit(2)), 170_000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU ? ["--use-angle=vulkan", "--enable-gpu"] : SOFTWARE)] });
const errors = [];
const seen = {};
for (const [form, viewport, more, fov] of [
  ["phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 70],
  ["narrow", { width: 360, height: 800 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 70],
  ["desk", { width: 1280, height: 720 }, {}, 70],
  ["headset", { width: 1200, height: 1100 }, {}, 90],
]) {
  const ctx = await browser.newContext({ ignoreHTTPSErrors: true, viewport, ...more });
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== WORLD) return route.abort();
    if (url.pathname === "/app.js") return fulfill(route, { status: 200, contentType: "text/javascript; charset=utf-8", body: js });
    if (previews.includes(url.pathname)) return fulfill(route, { status: 200, contentType: "image/webp", body: readFileSync(join(NSWP, "sites", url.pathname)) });
    return fulfill(route, { status: 200, contentType: "text/html; charset=utf-8", body: `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1"><title>A Home</title><body><script>window.previews=${JSON.stringify(previews)}</script><script type="module" src="/app.js"></script>` });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 300)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 300)));
  await page.goto(`${WORLD}/`, { timeout: 20000 });
  await page.waitForFunction(() => !!window.trial, null, { timeout: 20000 });
  for (const { name: look, ...how } of LOOKS) {
    const name = `${form}-${look}`;
    seen[name] = await page.evaluate((o) => trial.stand(o), { fov, ...how });
    await page.screenshot({ path: join(shots, `${name}.png`) });
  }
  await ctx.close();
}
await browser.close();
writeFileSync(join(shots, "seen.json"), JSON.stringify(seen, null, 1));
for (const [k, v] of Object.entries(seen)) console.log(k, JSON.stringify(v));
const bad = [];
for (const form of ["phone", "narrow", "desk", "headset"]) {
  const is = (look) => seen[`${form}-${look}`];
  if (!is("none").words || is("1").words) bad.push(`${form}: the sentence stands while there is no first door, and goes with it`);
  if (is("more").list !== 3 || is("10").list !== null) bad.push(`${form}: the door to all of them, from the eleventh world on`);
  for (const l of LOOKS) if (!is(l.name).plateWhole) bad.push(`${form}-${l.name}: the name over the doors is whole on arriving`);
  if (![1, 2, 3].every((n) => is("more").whole.includes(n))) bad.push(`${form}: the first three doors are whole on arriving`);
}
if (bad.length) (console.error(bad.join("\n")), process.exit(1));
if (errors.length) (console.error(errors.slice(0, 5)), process.exit(1));
