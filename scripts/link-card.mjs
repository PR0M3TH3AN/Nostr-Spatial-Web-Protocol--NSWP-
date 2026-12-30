// What a chat shows when somebody pastes a world's address: a picture, a title that says what one does there, and one
// line. The texts are in sites/links/links.json, the pictures beside it (1200x630, real pictures of the world, taken by
// scripts/capture-links.mjs). The page's own <title> stays the world's name: the kit reads it.
//
// The picture is served at the world's own address, named by its hash: a chat keeps a picture by its address, so a new
// picture needs a new one.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const LINKS = join(dirname(fileURLToPath(import.meta.url)), "..", "sites", "links");
/** The size every chat shows large, and the most a picture may weigh. */
export const CARD = { width: 1200, height: 630, bytes: 300_000 };

const escape = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

/** A JPEG's width and height, from its own frame header. */
export function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error("not a JPEG");
  for (let i = 2; i + 9 < bytes.length; ) {
    if (bytes[i] !== 0xff) throw new Error("not a JPEG");
    const kind = bytes[i + 1];
    if (kind >= 0xc0 && kind <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(kind)) return { width: bytes.readUInt16BE(i + 7), height: bytes.readUInt16BE(i + 5) };
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  throw new Error("a JPEG with no size");
}

/**
 * The tags for a world's page, its picture written into `out`. "" for a world links.json doesn't name. A picture that is
 * missing, the wrong size or too heavy stops the build; `beforePictures` builds without, which is how one gets taken.
 */
export function linkCard(name, url, out, { beforePictures = false } = {}) {
  const card = JSON.parse(readFileSync(join(LINKS, "links.json"), "utf8"))[name];
  if (!card) return "";
  const file = join(LINKS, `${name}.jpg`);
  const tags = [["og:type", "website"], ["og:url", url], ["og:title", card.title], ["og:description", card.line]];
  if (existsSync(file)) {
    const bytes = readFileSync(file);
    const size = jpegSize(bytes);
    if (size.width !== CARD.width || size.height !== CARD.height) throw new Error(`sites/links/${name}.jpg is ${size.width}x${size.height}, and must be ${CARD.width}x${CARD.height}`);
    if (bytes.length > CARD.bytes) throw new Error(`sites/links/${name}.jpg is ${bytes.length} bytes, over ${CARD.bytes}`);
    const served = `link-${createHash("sha256").update(bytes).digest("hex").slice(0, 12)}.jpg`;
    writeFileSync(join(out, served), bytes);
    tags.push(["og:image", new URL(served, url).href], ["og:image:type", "image/jpeg"], ["og:image:width", CARD.width], ["og:image:height", CARD.height], ["og:image:alt", card.picture]);
  } else if (!beforePictures) throw new Error(`${name} has no picture for its link (sites/links/${name}.jpg). Take it: node scripts/capture-links.mjs ${name}`);
  return `${tags.map(([p, c]) => `<meta property="${p}" content="${escape(String(c))}">`).join("\n")}\n<meta name="twitter:card" content="summary_large_image">\n`;
}
