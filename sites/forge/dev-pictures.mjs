// The dev world's own door pictures: each place of the Forge's, all round, as somebody sees it on arriving there. From the
// built site, with nothing asked of the network. After a build: node sites/forge/dev-pictures.mjs [id ...], then build again.
// The doors to the Forge's preview site: node sites/forge/dev-pictures.mjs --next <that site's dist> [id ...]. No build of
// this one is needed first: they stand whole in dev-doors.json.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { GRAPHICS, SEALED, siteRules } from "../../trials/lib.mjs";

const dir = fileURLToPath(new URL(".", import.meta.url)), dist = join(dir, "dist"), folder = join(dir, "dev-previews"), index = join(dir, "dev-pictures.json");
const origin = "https://forge.bitblocks.network", preview = "https://nswp-forge-preview.vercel.app", only = process.argv.slice(2);
const next = only[0] === "--next" ? only.splice(0, 2)[1] : null;
if (next !== null && !existsSync(join(next ?? "", "index.html"))) throw Error("--next needs the folder of the preview's build");
const site = next ? { origin: preview, dist: next, rules: siteRules(next) } : { origin, dist, rules: siteRules(dist) };
const types = { ".js": "text/javascript", ".html": "text/html", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ogg": "audio/ogg", ".wasm": "application/wasm", ".svg": "image/svg+xml" };
mkdirSync(folder, { recursive: true });
const kept = JSON.parse(readFileSync(index, "utf8"));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED(), ...GRAPHICS, "--mute-audio"] });
const missed = [], list = JSON.parse(readFileSync(join(dir, "dev-doors.json"), "utf8"));
try {
  const open = async (path) => {
    const ctx = await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: "block" }), page = await ctx.newPage();
    await ctx.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (["blob:", "data:"].includes(url.protocol)) return route.continue();
      const file = join(site.dist, url.pathname.endsWith("/") ? url.pathname + "index.html" : url.pathname);
      if (url.origin !== site.origin || !file.startsWith(site.dist) || !existsSync(file)) return route.abort();
      return route.fulfill({ body: readFileSync(file), contentType: types[extname(file)] ?? "application/octet-stream", headers: site.rules(url.pathname) });
    });
    await page.goto(site.origin + path);
    return page;
  };
  const listed = async () => {
    const first = await open("/dev/");
    await first.waitForFunction(() => window.__nswpTest?.state["dev-doors"]);
    const all = await first.evaluate(() => window.__nswpTest.state["dev-doors"]);
    await first.context().close();
    return all;
  };
  const there = () => list.doors.filter((d) => d.url?.startsWith(preview + "/?tour=")).map((d) => ({ ...d, picture: kept[d.id], to: { path: d.url.slice(preview.length) } }));
  const doors = (next ? there() : await listed()).filter((d) => d.to.path && (only.length ? only.includes(d.id) : !d.picture));
  for (const door of doors) {
    // A page without the kit's world in it (the empty room) keeps its hall's color.
    if (door.to.path.startsWith("/empty-room/")) continue;
    const page = await open(door.to.path);
    try {
      await page.waitForFunction(() => window.__nswpTest?.state["forge-ready"] && window.__nswpTest.state.ready, null, { timeout: 60000 });
      await page.waitForTimeout(3500);
      const spare = await page.evaluate(() => window.__nswpTest.state["forge-arrival-fallback"]);
      if (spare) throw Error("nobody arrives where its entrance is: " + spare.reason);
      const shot = await page.evaluate(async (color) => {
        const t = window.__nswpTest, all = await t.capturePreview(1024, true);
        const picture = await createImageBitmap(new Blob([Uint8Array.from(atob(all.base64), (c) => c.charCodeAt(0))], { type: "image/webp" }));
        // The middle of a door's window is the middle of the picture: turned so that it is what one faces on arriving.
        const wide = 1024, high = 512, by = (((t.headLook().yaw / 360) * wide) % wide + wide) % wide;
        const turned = new OffscreenCanvas(wide, high), g = turned.getContext("2d");
        g.drawImage(picture, by, 0);
        g.drawImage(picture, by - wide, 0);
        // A thing shown in an empty gray room is shown in its hall's color instead: from beside the door there is only room.
        const image = g.getImageData(0, 0, wide, high), d = image.data, grays = [d.slice(4 * wide * 20, 4 * wide * 20 + 3), d.slice(4 * wide * (high - 20), 4 * wide * (high - 20) + 3)];
        const off = (i, c) => Math.max(Math.abs(d[i] - c[0]), Math.abs(d[i + 1] - c[1]), Math.abs(d[i + 2] - c[2]));
        let empty = 0;
        for (let i = 0; i < d.length; i += 4) if (Math.min(off(i, grays[0]), off(i, grays[1])) < 7) empty++;
        if (empty > wide * high * 0.75) {
          const [r, gr, b] = [1, 3, 5].map((n) => parseInt(color.slice(n, n + 2), 16));
          for (let i = 0; i < d.length; i += 4) {
            const y = Math.floor(i / 4 / wide) / high, far = Math.min(off(i, grays[0]), off(i, grays[1])), room = Math.min(1, Math.max(0, (16 - far) / 8));
            const light = y < 0.5 ? 0.16 + 0.34 * (y * 2) ** 2 : 0.1 + 0.2 * (1 - (y - 0.5) * 2) ** 2;
            [r, gr, b].forEach((c, n) => { d[i + n] = d[i + n] * (1 - room) + c * light * room; });
          }
          g.putImageData(image, 0, 0);
        }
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
      }, list.halls.find((h) => h.id === door.hall).color);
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
