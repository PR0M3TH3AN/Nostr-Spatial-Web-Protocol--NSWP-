// What a chat app or a social site shows for a link to one of these worlds: its picture, its title and one line.
// The same as the template gives a maker's own world (its scripts/lib.mjs and preview.mjs), for the worlds kept here.
//
//   npm run previews -- --link-only          take these pictures and nothing else: no hash a note names changes
//   npm run previews -- --link-only --only grove
//
// The pictures are in sites/previews/, each named by its hash, and links.json there says whose each is.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** The size every site that shows links takes. */
export const LINK_PICTURE = { width: 1200, height: 630 };

/** A world's own link picture, as sites/previews/links.json names it, or null where none is taken yet. */
export function linkPictureOf(root, name) {
  const list = join(root, "sites", "previews", "links.json");
  const named = existsSync(list) ? JSON.parse(readFileSync(list, "utf8"))[name] : null;
  return named && /^[0-9a-f]{64}$/.test(named.sha256 ?? "") ? named : null;
}

const escape = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/**
 * The page with what a link to it shows, all from the world's own world.json. A world with a content warning, or for
 * adults, gives its words and no picture: whoever is sent the link didn't ask to see it. A page that already says
 * `og:` things is left as it is.
 */
export function withLinkTags(html, world, picture) {
  if (/<meta\s[^>]*property=["']?og:/i.test(html)) return html;
  const tag = (property, content) => (content ? `<meta property="${property}" content="${escape(content)}">\n` : "");
  const shown = picture && world.contentWarning === undefined && world.audience !== "adult" ? new URL(`previews/${picture.sha256}.jpg`, world.url).href : null;
  const tags = [
    tag("og:type", "website"),
    tag("og:title", world.title),
    tag("og:description", world.summary || world.description),
    tag("og:url", world.url),
    shown ? tag("og:image", shown) + tag("og:image:type", "image/jpeg") + tag("og:image:width", LINK_PICTURE.width) + tag("og:image:height", LINK_PICTURE.height) + tag("og:image:alt", world.title) : "",
    `<meta name="twitter:card" content="${shown ? "summary_large_image" : "summary"}">\n`,
  ].join("");
  return html.replace(/<\/head>/i, () => `${tags}</head>`);
}

/**
 * The view somebody has as they arrive, cut flat out of a 360° picture (its bytes, base64): 90 degrees wide, level,
 * turned `yaw` degrees as the main entrance is. `page` is any page of a browser that is open. Base64 of a JPEG.
 */
export const cutLinkPicture = (page, base64, yaw = 0) =>
  page.evaluate(
    async ({ b64, size, yaw }) => {
      const full = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: "image/webp" }));
      const from = new OffscreenCanvas(full.width, full.height).getContext("2d", { willReadFrequently: true });
      from.drawImage(full, 0, 0);
      const src = from.getImageData(0, 0, full.width, full.height).data;
      const out = new OffscreenCanvas(size.width, size.height);
      const ctx = out.getContext("2d");
      const image = ctx.createImageData(size.width, size.height);
      const turn = (yaw * Math.PI) / 180;
      const half = size.width / 2;
      for (let y = 0; y < size.height; y++)
        for (let x = 0; x < size.width; x++) {
          const right = (x + 0.5 - half) / half;
          const up = (size.height / 2 - y - 0.5) / half;
          const u = ((Math.atan(right) - turn) / (2 * Math.PI) + 0.5) * full.width - 0.5;
          const v = (0.5 - Math.atan2(up, Math.hypot(right, 1)) / Math.PI) * full.height - 0.5;
          const [u0, v0] = [Math.floor(u), Math.floor(v)];
          const [fu, fv] = [u - u0, v - v0];
          for (let c = 0; c < 3; c++) {
            const at = (du, dv) => src[4 * (Math.min(full.height - 1, Math.max(0, v0 + dv)) * full.width + ((((u0 + du) % full.width) + full.width) % full.width)) + c];
            image.data[4 * (y * size.width + x) + c] = (at(0, 0) * (1 - fu) + at(1, 0) * fu) * (1 - fv) + (at(0, 1) * (1 - fu) + at(1, 1) * fu) * fv;
          }
          image.data[4 * (y * size.width + x) + 3] = 255;
        }
      ctx.putImageData(image, 0, 0);
      const bytes = new Uint8Array(await (await out.convertToBlob({ type: "image/jpeg", quality: 0.85 })).arrayBuffer());
      let bin = "";
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(bin);
    },
    { b64: base64, size: LINK_PICTURE, yaw },
  );
