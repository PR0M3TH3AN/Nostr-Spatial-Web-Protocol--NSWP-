// A Home people visit, as they arrive in it (FOYER in packages/core/src/layout.ts, nameplate.ts): on an upright phone, at
// a desk and as one eye of a Quest 3 sees it, with one door, three, five and all of them. Pictures to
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
const PLANS = process.env.PLANS ? JSON.parse(process.env.PLANS) : [{ name: "agreed", arrive: 0, main: "found", doors: [1, 3, 5, 11] }];
setTimeout(() => (console.error("public-home-room: out of time"), process.exit(2)), 170_000).unref();
const browser = await pw.chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...(process.env.GPU ? ["--use-angle=vulkan", "--enable-gpu"] : SOFTWARE)] });
const errors = [];
const seen = {};
for (const [form, viewport, more, fov] of [
  ["phone", { width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 70],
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
  for (const plan of PLANS)
    for (const doors of plan.doors) {
      const name = `${plan.name}-${form}-${doors}`;
      seen[name] = await page.evaluate((o) => trial.stand(o), { fov, ...plan, doors });
      await page.screenshot({ path: join(shots, `${name}.png`) });
    }
  await ctx.close();
}
await browser.close();
writeFileSync(join(shots, "seen.json"), JSON.stringify(seen, null, 1));
for (const [k, v] of Object.entries(seen)) console.log(k, JSON.stringify(v));
if (errors.length) (console.error(errors.slice(0, 5)), process.exit(1));
