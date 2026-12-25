// Captures each reference world's preview panorama (spec §5.8).
//
//   npm run build && npm run previews
//
// It serves each built world from localhost, opens it in headless Chrome,
// asks the world to capture itself, and stores the file under its SHA-256 in
// sites/previews/. It then records the hashes in sites/previews/index.json
// and in each world.json. Re-sign and republish the announcements afterwards.
//
//   npm run previews -- --only foundry    take only the named worlds' pictures, and keep the rest
//   npm run previews -- --soft-only       take no pictures: make each kept picture's small, soft copy from it
//
//   npm run previews -- --link-only       take only what a link to each world shows (scripts/link-preview.mjs)
//
// Each picture comes with its small, soft copy (`pano-soft`, protocol/04-previews.md): the same capture drawn down to
// 256x128, soft, at most 16 KB, its own file under its own hash. Both go into each world.json's `previews`.
//
// The world made with Godot (engines/godot, `npm run build:godot` first) is asked the same way:
// its engine takes six views and the kit paints them into one picture (NSWP.capturePreview).
//
// Needs Google Chrome installed (it is driven through playwright-core).
import { createHash } from "node:crypto";
import { createReadStream, existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { cutLinkPicture, LINK_PICTURE } from "./link-preview.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8"));
const outDir = join(root, "sites", "previews");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".css": "text/css", ".txt": "text/plain", ".wasm": "application/wasm", ".png": "image/png", ".ogg": "audio/ogg" };
/** The world made with another engine: where it is built to, and where its own details are kept. */
const GODOT = { name: "foundry", dist: join(root, "engines", "godot", "dist"), world: join(root, "engines", "godot", "world.json") };

function serve(dir) {
  const server = createServer((req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname));
    let file = join(dir, path);
    if (!file.startsWith(dir)) return res.writeHead(403).end();
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
    if (!existsSync(file)) return res.writeHead(404).end();
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

// --elsewhere-only: take no pictures; only bring in the previews of worlds kept elsewhere.
const elsewhereOnly = process.argv.includes("--elsewhere-only");
// --only a b: take only these worlds' pictures. Every other picture is kept as it is, so its hash doesn't change.
const onlyAt = process.argv.indexOf("--only");
const only = onlyAt < 0 ? null : process.argv.slice(onlyAt + 1).filter((a) => !a.startsWith("--"));
const softOnly = process.argv.includes("--soft-only");
// --link-only: no 360° picture is kept, so no hash that a signed note names changes.
const linkOnly = process.argv.includes("--link-only");
const wanted = (name) => !elsewhereOnly && !softOnly && (!only || only.includes(name));
const before = existsSync(join(outDir, "index.json")) ? JSON.parse(readFileSync(join(outDir, "index.json"), "utf8")) : {};
// Sealed to this machine: a picture is of the world as it is built, and a world taking it reaches no relay, room or host
// (every name but 127.0.0.1 is refused, as in the trials' SEALED).
const SEALED_ARGS = ["--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1", "--disable-background-networking"];
const browser = await chromium.launch({ channel: "chrome", headless: true, args: [...SEALED_ARGS, "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const index = elsewhereOnly || only || softOnly || linkOnly ? Object.fromEntries(Object.entries(before).filter(([, p]) => !p.elsewhere)) : {};
/** The soft picture's size and ceiling (core's PREVIEW_LIMITS["pano-soft"]). */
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
/** What a link to each world shows: 1200x630, cut from a sharper capture than the doors' picture. By name, in links.json. */
const linksFile = join(outDir, "links.json");
const links = existsSync(linksFile) ? JSON.parse(readFileSync(linksFile, "utf8")) : {};
const keepLink = async (name, sharp, yaw) => {
  softPage ??= await browser.newPage();
  const bytes = Buffer.from(await cutLinkPicture(softPage, sharp.base64, yaw), "base64");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  writeFileSync(join(outDir, `${sha256}.jpg`), bytes);
  console.log(`${name} (link): ${LINK_PICTURE.width}x${LINK_PICTURE.height}, ${bytes.length} bytes, ${sha256}`);
  links[name] = { sha256, ...LINK_PICTURE, bytes: bytes.length };
};
/** Which way somebody faces as they arrive, from the world's own source. */
const yawOf = (name) => {
  const at = readFileSync(join(root, "sites", name, "src", "main.ts"), "utf8").match(/"main-entrance":\s*\{[^}]*?yaw:\s*(-?[\d.]+)/);
  if (!at) throw new Error(`${name}: which way its main entrance faces can't be read from src/main.ts`);
  return Number(at[1]);
};
/** A picture taken, and its soft copy made from the same capture. */
const keep = async (name, shot) => ({ ...keepFile(name, shot, ""), soft: keepFile(name, await softOf(shot.base64), " (soft)") });
try {
  for (const name of Object.keys(sites.worlds).filter(wanted)) {
    const dist = join(root, "sites", name, "dist");
    if (!existsSync(join(dist, "index.html"))) throw new Error(`sites/${name}/dist is missing; run npm run build`);
    const server = await serve(dist);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    // Ready, and, for a world whose ground comes after (the Forge makes its terrain in a worker), its `picture-ready`.
    await page.waitForFunction(() => window.__nswpTest?.state?.ready === true && window.__nswpTest.state["picture-ready"] !== false, null, { timeout: 120000 });
    await page.waitForTimeout(800); // let the scene settle for a frame or two
    const shot = linkOnly ? null : await page.evaluate(() => window.__nswpTest.capturePreview(2048));
    const sharp = await page.evaluate(() => window.__nswpTest.capturePreview(4096));
    await page.close();
    server.close();
    if (errors.length) throw new Error(`${name}: ${errors.join("; ")}`);
    if (shot) index[name] = await keep(name, shot);
    await keepLink(name, sharp, yawOf(name));
  }
  // The world made with Godot. Its engine takes the views; the page hands back the finished picture.
  if (wanted(GODOT.name)) {
    if (!existsSync(join(GODOT.dist, "index.html"))) throw new Error("engines/godot/dist is missing; run npm run build:godot");
    const server = await serve(GODOT.dist);
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => typeof window.NSWP?.capturePreview === "function" && !!window.nswpExample, null, { timeout: 120000 });
    await page.waitForTimeout(1500); // let the scene settle
    const shot = linkOnly ? null : await page.evaluate(() => window.NSWP.capturePreview(2048));
    const sharp = await page.evaluate(() => window.NSWP.capturePreview(4096));
    await page.close();
    server.close();
    if (errors.length) throw new Error(`${GODOT.name}: ${errors.join("; ")}`);
    if (shot) index[GODOT.name] = { ...(await keep(GODOT.name, shot)), godot: true };
    await keepLink(GODOT.name, sharp, 0);
  }
  // --soft-only: each kept picture's soft copy, made from its file, so the picture's own hash stays as it is.
  if (softOnly) {
    for (const [name, p] of Object.entries(index)) {
      const file = join(outDir, `${p.sha256}.webp`);
      if (!existsSync(file)) throw new Error(`${name}: sites/previews/${p.sha256}.webp is missing`);
      index[name] = { ...p, soft: keepFile(name, await softOf(readFileSync(file).toString("base64")), " (soft)") };
    }
  }
} finally {
  await browser.close();
}

for (const f of readdirSync(outDir)) if (f.endsWith(".jpg") && !Object.values(links).some((l) => `${l.sha256}.jpg` === f)) rmSync(join(outDir, f));
writeFileSync(linksFile, `${JSON.stringify(Object.fromEntries(Object.entries(links).sort(([a], [b]) => (a < b ? -1 : 1))), null, 2)}\n`);
if (linkOnly) {
  console.log("updated sites/previews/links.json: nothing to sign, build and deploy");
  process.exit(0);
}

// Worlds kept elsewhere that a door here leads to: their previews are mirrored
// too, from where their own repository keeps them.
for (const [name, place] of Object.entries(sites.elsewhere ?? {})) {
  const from = join(root, "sites", "template-demo");
  const world = JSON.parse(readFileSync(join(from, "world.json"), "utf8")).world;
  const p = world.d === place.d ? world.previews?.find((x) => x.type === "pano") : undefined;
  if (!p) continue;
  writeFileSync(join(outDir, `${p.sha256}.webp`), readFileSync(join(from, "previews", `${p.sha256}.webp`)));
  // Its soft copy too, where its own repository made one.
  const s = world.previews.find((x) => x.type === "pano-soft");
  const softFile = s ? join(from, "previews", `${s.sha256}.webp`) : null;
  if (softFile && existsSync(softFile)) writeFileSync(join(outDir, `${s.sha256}.webp`), readFileSync(softFile));
  index[name] = { sha256: p.sha256, width: p.width, height: p.height, elsewhere: true, ...(softFile && existsSync(softFile) ? { soft: { sha256: s.sha256, width: s.width, height: s.height } } : {}) };
}

// Drop preview files that no world uses any more.
const used = new Set(Object.values(index).flatMap((p) => [`${p.sha256}.webp`, ...(p.soft ? [`${p.soft.sha256}.webp`] : [])]));
for (const f of readdirSync(outDir)) if (f.endsWith(".webp") && !used.has(f)) rmSync(join(outDir, f));
writeFileSync(join(outDir, "index.json"), `${JSON.stringify(index, null, 2)}\n`);

for (const [name, p] of Object.entries(index)) {
  if (p.elsewhere || !(wanted(name) || softOnly)) continue;
  const path = p.godot ? GODOT.world : join(root, "sites", name, "world.json");
  const world = JSON.parse(readFileSync(path, "utf8"));
  const at = (sha) => new URL(`/previews/${sha}.webp`, (sites.worlds[name] ?? sites.elsewhere[name]).url).href;
  world.previews = [
    { url: at(p.sha256), type: "pano", sha256: p.sha256, width: p.width, height: p.height },
    ...(p.soft ? [{ url: at(p.soft.sha256), type: "pano-soft", sha256: p.soft.sha256, width: p.soft.width, height: p.soft.height }] : []),
  ];
  writeFileSync(path, `${JSON.stringify(world, null, 2)}\n`);
}
console.log("updated sites/previews/index.json and each world.json");
