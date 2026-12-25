// Takes pictures for each world's link (sites/links, scripts/link-card.mjs), to choose from.
//
//   npm run build -- --before-pictures && node scripts/capture-links.mjs [world ...]
//
// Each built world is served on this machine and opened in headless Chrome, sealed. A picture is what a visitor's own
// camera would take: the world as it is, from where a visitor can stand (links.json `looks`: x, z, yaw, pitch in
// degrees), without the page's menu bar. Nothing in the world is moved, added or painted over. They go to
// <SHOTS or .shots>/links/<world>-<n>.png at twice the size, and nothing in the repository changes. The chosen one is
// scaled to 1200x630 and kept as sites/links/<world>.jpg.
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { CARD, LINKS } from "./link-card.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const cards = JSON.parse(readFileSync(join(LINKS, "links.json"), "utf8"));
const asked = process.argv.slice(2);
for (const name of asked) if (!cards[name]) throw new Error(`links.json has no ${name}`);
const outDir = join(process.env.SHOTS ?? join(root, ".shots"), "links");
mkdirSync(outDir, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".css": "text/css", ".wasm": "application/wasm", ".png": "image/png", ".svg": "image/svg+xml", ".ogg": "audio/ogg", ".glb": "model/gltf-binary" };

function serve(dir) {
  const server = createServer((req, res) => {
    let file = join(dir, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  return new Promise((done) => server.listen(0, "127.0.0.1", () => done(server)));
}

const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-networking", "--autoplay-policy=no-user-gesture-required", "--mute-audio", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let bad = 0;
try {
  for (const name of asked.length ? asked : Object.keys(cards)) {
    const godot = name === "foundry";
    const dist = godot ? join(root, "engines", "godot", "dist") : join(root, "sites", name, "dist");
    if (!existsSync(join(dist, "index.html"))) {
      console.log(`${name}: not built, no picture`);
      if (!godot) bad++;
      continue;
    }
    const server = await serve(dist);
    const page = await browser.newPage({ viewport: { width: CARD.width, height: CARD.height }, deviceScaleFactor: 2 });
    page.setDefaultTimeout(180000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    try {
      await page.goto(`http://127.0.0.1:${server.address().port}/`);
      if (godot) await page.waitForFunction(() => typeof window.NSWP?.capturePreview === "function" && !!window.nswpExample);
      else await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && window.__nswpTest?.crossing?.() === "none");
      // The page's bar and notes, out of the picture as they are out of a visitor's own (said on the element: a page's
      // rules refuse a style sheet put in from outside).
      const bar = () => page.evaluate(() => document.querySelectorAll("nswp-hud").forEach((e) => (e.style.visibility = "hidden")));
      const shoot = async (n) => {
        await bar();
        const path = join(outDir, `${name}-${n}.png`);
        await page.screenshot({ path, timeout: 180000 });
        console.log(`${name}-${n}: ${path}`);
      };
      if (godot) {
        await page.waitForTimeout(4000);
        await shoot(1);
        await page.keyboard.down("KeyW");
        await page.waitForTimeout(1500);
        await page.keyboard.up("KeyW");
        await page.waitForTimeout(800);
        await shoot(2);
      } else {
        const drawn = (more) => page.waitForFunction((to) => window.__nswpTest.framesDrawn() >= to, more);
        const [x0, z0] = cards[name].looks[0];
        await page.evaluate(([x, z]) => window.__nswpTest.teleport(x, z), [x0, z0]);
        await page.waitForTimeout((cards[name].wait ?? 5) * 1000);
        for (const [i, [x, z, yaw, pitch]] of cards[name].looks.entries()) {
          await page.evaluate(([x, z, yaw, pitch]) => (window.__nswpTest.face(yaw, pitch), window.__nswpTest.teleport(x, z)), [x, z, yaw, pitch]);
          await drawn((await page.evaluate(() => window.__nswpTest.framesDrawn())) + 15);
          await shoot(i + 1);
        }
        console.log(`${name}: ${JSON.stringify(await page.evaluate(() => ({ where: window.__nswpTest.where(), mainDoor: window.__nswpTest.mainDoorView?.()?.at ?? null })))}`);
      }
      if (errors.length) throw new Error(errors.join("; "));
    } catch (e) {
      bad++;
      console.log(`${name}: FAILED ${String(e).slice(0, 400)}`);
    }
    await page.close();
    server.close();
  }
} finally {
  await browser.close();
}
process.exit(bad ? 1 : 0);
