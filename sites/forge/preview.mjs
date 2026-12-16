// Capture the blank gray editor, with external requests disabled. Use the kit's full and softened preview sizes.
import { createHash } from "node:crypto";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { SEALED, siteRules } from "../../trials/lib.mjs";
const dir = fileURLToPath(new URL(".", import.meta.url));
const outDir = join(dir, "door", "previews");
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true,
  args: [...SEALED(), "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const SOFT = { width: 256, height: 128, bytes: 16 * 1024 };
/** A page to draw the soft copies in: nothing loads in it. */
let softPage = null;
/**
 * The small, soft copy of a picture (its bytes, base64): drawn down small and back up to 256x128, which softens it
 * without darkening its edges, then saved as WebP at the highest quality that keeps it within 16 KB.
 */
const softOf = async (base64) => {
  softPage ??= await browser.newPage();
  return softPage.evaluate(
    async ({ b64, soft }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const full = await createImageBitmap(new Blob([bytes], { type: "image/webp" }));
      const small = new OffscreenCanvas(96, 48);
      const s = small.getContext("2d");
      s.imageSmoothingQuality = "high";
      s.drawImage(full, 0, 0, 96, 48);
      const out = new OffscreenCanvas(soft.width, soft.height);
      const o = out.getContext("2d");
      o.imageSmoothingQuality = "high";
      o.drawImage(small, 0, 0, soft.width, soft.height);
      for (const quality of [0.85, 0.7, 0.5, 0.3]) {
        const blob = await out.convertToBlob({ type: "image/webp", quality });
        if (blob.size <= soft.bytes) {
          const buf = new Uint8Array(await blob.arrayBuffer());
          let bin = "";
          for (const b of buf) bin += String.fromCharCode(b);
          return { base64: btoa(bin), width: soft.width, height: soft.height };
        }
      }
      throw new Error("the soft picture would be over 16 KB");
    },
    { b64: base64, soft: SOFT },
  );
};
const keepFile = (name, shot, what) => {
  const bytes = Buffer.from(shot.base64, "base64");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(outDir, `${sha256}.webp`), bytes);
  console.log(`${name}${what}: ${shot.width}x${shot.height}, ${bytes.length} bytes, ${sha256}`);
  return { sha256, width: shot.width, height: shot.height, bytes: bytes.length };
};
/** A picture taken, and its soft copy made from the same capture. */
const keep = async (name, shot) => ({ ...keepFile(name, shot, ""), soft: keepFile(name, await softOf(shot.base64), " (soft)") });

try {
  const page = await browser.newPage();
  const dist = join(dir, "dist");
  const rules = siteRules(dist);
  const types = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".ogg": "audio/ogg" };
  await page.routeWebSocket(/^wss?:/, ws => ws.close());
  await page.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.origin !== "https://forge.test") return route.abort();
    const path = u.pathname === "/" ? "/index.html" : u.pathname;
    try {
      return route.fulfill({ body: readFileSync(join(dist, path)), contentType: types[extname(path)] ?? "application/octet-stream", headers: rules(path) });
    } catch { return route.fulfill({ status: 404 }); }
  });
  await page.goto("https://forge.test/");
  await page.waitForFunction(() => window.__nswpTest?.state?.["forge-ready"] && window.__nswpTest.state.ready, null, { timeout: 90000 });
  await page.waitForFunction(() => window.__nswpTest.state.forge.overview);
  // A tilted tabletop reads through the door, including at the horizon.
  await page.getByLabel("Forge workspace").getByRole("button", {name:"Tilt", exact:true}).click();
  await page.mouse.move(640,360);
  await page.mouse.wheel(0,-295);
  await page.waitForTimeout(500);
  const shot = await page.evaluate(() => window.__nswpTest.capturePreview(2048));
  const picture = await keep("forge", shot);
  const file = join(dir, "door", "world.json");
  const world = JSON.parse(readFileSync(file, "utf8"));
  world.previews = [picture, picture.soft].map(({sha256, width, height}, i) => ({
    url: new URL("previews/" + sha256 + ".webp", world.url).href,
    type: i ? "pano-soft" : "pano", sha256, width, height,
  }));
  writeFileSync(file, JSON.stringify(world, null, 2) + "\n");
} finally {
  await browser.close();
}
