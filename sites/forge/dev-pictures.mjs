// The dev world's own door pictures: each place of the Forge's, all round, as somebody sees it on arriving there. From the
// built site, with nothing asked of the network. After a build: node sites/forge/dev-pictures.mjs [id ...], then build again.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, siteRules } from "../../trials/lib.mjs";

const dir = fileURLToPath(new URL(".", import.meta.url)), dist = join(dir, "dist"), folder = join(dir, "dev-previews"), index = join(dir, "dev-pictures.json");
const origin = "https://forge.bitblocks.network", rules = siteRules(dist), only = process.argv.slice(2);
const types = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
mkdirSync(folder, { recursive: true });
const kept = JSON.parse(readFileSync(index, "utf8"));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const missed = [];
try {
  const open = async (path) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: "block" }), page = await ctx.newPage();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      const file = join(dist, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname);
      if (url.origin !== origin || !file.startsWith(dist) || !existsSync(file)) return route.abort();
      return route.fulfill({ body: readFileSync(file), contentType: types[extname(file)] ?? "application/octet-stream", headers: rules(url.pathname) });
    });
    await page.goto(origin + path);
    return page;
  };
  const first = await open("/dev/");
  await first.waitForFunction(() => window.__nswpTest?.state["dev-doors"]);
  const doors = (await first.evaluate(() => window.__nswpTest.state["dev-doors"])).filter((d) => d.to.path && (only.length ? only.includes(d.id) : !d.picture));
  await first.context().close();
  for (const door of doors) {
    // A page without the kit's world in it (the empty room) keeps its hall's color.
    if (door.to.path.startsWith("/empty-room/")) continue;
    const page = await open(door.to.path);
    try {
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state.ready, null, { timeout: 60000 });
      await page.waitForTimeout(3500);
      const shot = await page.evaluate(async () => {
        const t = window.__nswpTest, all = await t.capturePreview(1024, true);
        const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(all.base64), (c) => c.charCodeAt(0))], { type: "image/webp" }));
        // The middle of a door's window is the middle of the picture: turned so that it is what one faces on arriving.
        const wide = 1024, high = 512, by = (((t.headLook().yaw / 360) * wide) % wide + wide) % wide;
        const turned = new OffscreenCanvas(wide, high), g = turned.getContext("2d");
        g.drawImage(picture, by, 0);
        g.drawImage(picture, by - wide, 0);
        const small = new OffscreenCanvas(96, 48), soft = new OffscreenCanvas(256, 128);
        for (const [to, from, w, h] of [[small, turned, 96, 48], [soft, small, 256, 128]]) {
          const c = to.getContext("2d");
          c.imageSmoothingQuality = "high";
          c.drawImage(from, 0, 0, w, h);
        }
        const text = async (canvas, most) => {
          for (const quality of [0.82, 0.7, 0.55, 0.4, 0.25]) {
            const blob = await canvas.convertToBlob({ type: "image/webp", quality });
            if (blob.size > most) continue;
            let out = "";
            for (const b of new Uint8Array(await blob.arrayBuffer())) out += String.fromCharCode(b);
            return btoa(out);
          }
          throw Error("a picture over " + most + " bytes");
        };
        return { full: await text(turned, 120 * 1024), soft: await text(soft, 16 * 1024) };
      });
      const keep = (base64) => {
        const bytes = Buffer.from(base64, "base64"), sha256 = createHash("sha256").update(bytes).digest("hex");
        writeFileSync(join(folder, sha256 + ".webp"), bytes);
        return { sha256 };
      };
      kept[door.id] = { ...keep(shot.full), soft: keep(shot.soft) };
      console.log(door.id, Math.round(shot.full.length * 0.75 / 1024) + " KB");
    } catch (error) {
      missed.push(door.id + ": " + String(error.message).split("\n")[0]);
    }
    await page.context().close();
  }
} finally {
  await browser.close();
}
writeFileSync(index, JSON.stringify(Object.fromEntries(Object.entries(kept).sort()), null, 1) + "\n");
const used = new Set(Object.values(kept).flatMap((p) => [p.sha256, p.soft.sha256]));
for (const name of readdirSync(folder)) if (!used.has(name.replace(".webp", ""))) unlinkSync(join(folder, name));
if (missed.length) { console.error("No picture of:\n" + missed.join("\n")); process.exitCode = 1; }
