// Draws a picture of each of our items for its note's `thumb` tag (protocol/17-items.md, "An item's picture").
//
//   node scripts/item-pictures.mjs                    draw every item, and one sheet of them all to look at
//   node scripts/item-pictures.mjs --only crown       draw only the named ones; every other picture is kept
//   node scripts/item-pictures.mjs --sheet /tmp/x.png where the sheet goes (left out: no sheet is written)
//
// Every item is drawn from its own model (sites/items/models/, checked against the hash its note gives), in its maker's
// colours, from the same view, under the same light, on the same ground, so together they look like one shelf. Each is
// a WebP, 1024x768, written beside the models under its SHA-256, and named in sites/items/pictures.json by the item's
// `d`. Nothing is signed or published here: a note names its picture once it is signed again.
//
// It draws in headless Chrome, sealed to this machine: no page here reaches any host but its own.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const items = join(root, "sites", "items");
const LIST = join(items, "pictures.json");
const SIZE = { width: 1024, height: 768 };
/** The most a picture may weigh (protocol/17-items.md, "An item's picture"). */
const MOST = 200_000;

const args = process.argv.slice(2);
const onlyAt = args.indexOf("--only");
const only = onlyAt < 0 ? null : args.slice(onlyAt + 1, args.findIndex((a, i) => i > onlyAt && a.startsWith("--")) + 1 || undefined).filter((a) => !a.startsWith("--"));
const sheetAt = args.indexOf("--sheet");
const sheet = sheetAt < 0 ? null : args[sheetAt + 1];

/** How it is stood: a worn thing with its front to the front, an aimed one from its side, anything else as on a shelf. */
const seenFrom = (tags) => (tags.some((t) => t[0] === "fits" && t.includes("head")) ? "worn" : tags.some((t) => t[0] === "carry" && t[1] === "aimed") ? "aimed" : "shelf");
/** Our signed items, each with its title and its model's hash, in the order of their names. */
const notes = readdirSync(items)
  .filter((f) => f.endsWith(".event.json"))
  .map((f) => JSON.parse(readFileSync(join(items, f), "utf8")))
  .map((e) => ({ d: e.tags.find((t) => t[0] === "d")[1], title: e.tags.find((t) => t[0] === "title")[1], model: e.tags.find((t) => t[0] === "model")[3], tints: Object.fromEntries(e.tags.filter((t) => t[0] === "tint").map((t) => [t[1], t[3]])), seen: seenFrom(e.tags) }))
  .sort((a, b) => (a.d < b.d ? -1 : 1));
const missing = (only ?? []).filter((d) => !notes.some((n) => n.d === d));
if (missing.length) throw new Error(`no signed item is named ${missing.join(", ")}`);
for (const n of notes) {
  const file = join(items, "models", `${n.model}.glb`);
  if (createHash("sha256").update(readFileSync(file)).digest("hex") !== n.model) throw new Error(`${n.d}: ${n.model}.glb isn't the file its name says.`);
}

const page = await build({ entryPoints: [join(root, "scripts", "item-pictures-page.mjs")], bundle: true, format: "esm", write: false, absWorkingDir: root, logLevel: "error" });
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  const model = /^\/([0-9a-f]{64})\.glb$/.exec(path);
  if (path === "/") return res.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><meta charset="utf-8"><title>Item pictures</title><script type="module" src="/page.js"></script>');
  if (path === "/page.js") return res.writeHead(200, { "content-type": "text/javascript" }).end(page.outputFiles[0].contents);
  if (model && existsSync(join(items, "models", `${model[1]}.glb`))) return res.writeHead(200, { "content-type": "model/gltf-binary" }).end(readFileSync(join(items, "models", `${model[1]}.glb`)));
  return res.writeHead(404).end();
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-networking", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
try {
  const tab = await browser.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(String(e)));
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.waitForFunction(() => !!window.itemPictures, null, { timeout: 60_000 });
  const before = existsSync(LIST) ? JSON.parse(readFileSync(LIST, "utf8")) : {};
  const named = {};
  for (const n of notes) {
    if (only && !only.includes(n.d)) {
      if (before[n.d]) named[n.d] = before[n.d];
      continue;
    }
    const base64 = await tab.evaluate(({ note, size, most }) => window.itemPictures.draw(note, size, most), { note: n, size: SIZE, most: MOST });
    if (errors.length) throw new Error(`${n.d}: ${errors.join("; ")}`);
    const bytes = Buffer.from(base64, "base64");
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    writeFileSync(join(items, "models", `${sha256}.webp`), bytes);
    named[n.d] = { sha256, type: "image/webp", ...SIZE, bytes: bytes.length };
    console.log(`${n.d}: ${bytes.length} bytes, ${sha256}`);
  }
  writeFileSync(LIST, `${JSON.stringify(named, null, 2)}\n`);
  if (sheet) {
    const shown = notes.filter((n) => named[n.d]).map((n) => ({ title: n.title, base64: readFileSync(join(items, "models", `${named[n.d].sha256}.webp`)).toString("base64") }));
    writeFileSync(sheet, Buffer.from(await tab.evaluate((all) => window.itemPictures.sheet(all), shown), "base64"));
    console.log(`the sheet: ${sheet}`);
  }
} finally {
  await browser.close();
  server.close();
}
