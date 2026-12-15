// Standalone Forge alpha. This world has its own publisher and is released independently.
import { ravine } from "./ravine.mjs";
import { orchard } from "./orchard.mjs";
import { createHash } from "node:crypto";
import { KIT_VERSION, parseManifest, parseWorldEvent, verifyOrigin, stampPage, buildWorldEvent } from "@nswp/core";
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");
const config = JSON.parse(readFileSync(join(root, "sites/sites.json"), "utf8"));
const world = JSON.parse(readFileSync(join(dir, "door", "world.json"), "utf8"));
const publisher = "1ebcbe55ca4870feb5a864fa57d041b4e2980c927771c70d9e8cffbaa91f1396";
const framers = [new URL(config.airlock).origin, ...config.trustedClients.map(url => new URL(url).origin)];
const out = join(dir, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out,"ravine.json"),JSON.stringify(ravine()));
writeFileSync(join(out,"orchard.json"),JSON.stringify(orchard()));
const common = { bundle: true, format: "esm", target: "es2022", minify: process.env.NSWP_MINIFY !== "0", legalComments: "linked", logLevel: "warning" };
await build({ ...common, entryPoints: { app: join(dir, "src", "main.ts") }, splitting: true, outdir: out, chunkNames: "chunks/[name]-[hash]" });
// The mesher's worker, a file of its own beside the page.
await build({ ...common, entryPoints: { "sky-worker": join(dir, "src", "sky-worker.ts"), "forge-worker": join(dir, "src", "voxel", "worker.ts") }, outdir: out });
writeFileSync(
  join(out, "index.html"),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>The Forge · Alpha</title>
<link rel="icon" href="mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="mark-tile-180.png">
<meta name="description" content="Build rooms, sculpt terrain and save editable worlds with BitLogin.">
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #stage canvas { display: block; touch-action: none; }
</style>
</head>
<body>
<div id="stage"></div>
<script type="module" src="./app.js"></script>
</body>
</html>
`,
);
// The mark as the page's icon, in the Forge's own accent, as every world's (scripts/build-sites.mjs): the kit's
// `markSvg`, bundled from its source, and the kit's tile for a phone's home screen.
const markModule = await build({ entryPoints: [join(root, "packages", "sdk", "src", "ui", "mark.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" });
const { markSvg } = await import(`data:text/javascript;base64,${Buffer.from(markModule.outputFiles[0].text).toString("base64")}`);
const accent = readFileSync(join(dir, "src", "main.ts"), "utf8").match(/accent:\s*0x([0-9a-fA-F]{6})\b/)?.[1]?.toLowerCase();
writeFileSync(join(out, "mark.svg"), `${markSvg({ accent: accent ? `#${accent}` : undefined, tile: false })}\n`);
cpSync(join(root, "packages", "sdk", "assets", "mark", "mark-tile-180.png"), join(out, "mark-tile-180.png"));
// The kit's own sounds, held hands and Docent, as every world serves them itself.
const sound = /\.(ogg|oga|opus|mp3|m4a|aac|wav|webm|flac|json)$/;
const copySounds = (from, to) => {
  for (const f of readdirSync(from, { withFileTypes: true })) {
    if (f.isDirectory()) copySounds(join(from, f.name), join(to, f.name));
    else if (sound.test(f.name)) {
      mkdirSync(to, { recursive: true });
      cpSync(join(from, f.name), join(to, f.name));
    }
  }
};
copySounds(join(root, "packages", "sdk", "sounds"), join(out, "sounds", "kit"));
cpSync(join(root, "packages", "sdk", "assets", "hands"), join(out, "hands", "kit"), { recursive: true });
cpSync(join(root, "packages", "sdk", "assets", "docent"), join(out, "docent", "kit"), { recursive: true });
// Its rules, as a world's (scripts/build-sites.mjs), and its worker from itself: a trial serves these.
const csp = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: https://stream.wavlake.com",
  // A world's own reach (scripts/build-sites.mjs): relays (wss), the room's ICE service by name, and its visitor's
  // signer in a frame. Account saves and shared notes use the same relay connections.
  "connect-src 'self' blob: wss: https://bitblocks-ice.bitunlock.workers.dev",
  "frame-src 'self' https:",
  "base-uri 'none'",
  "form-action 'none'",
  `frame-ancestors 'self' ${framers.join(" ")}`,
].join("; ");
const headers = [
  { source: "/(.*)", headers: [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "no-referrer" },
    { key: "Content-Security-Policy", value: csp },
    { key: "Permissions-Policy", value: "xr-spatial-tracking=(self), microphone=(self)" },
    { key: "Cache-Control", value: "no-cache" },
  ] },
  { source: "/previews/(.*)", headers: [
    { key: "Access-Control-Allow-Origin", value: "*" },
    { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
  ] },
  { source: "/.well-known/nswp.json", headers: [
    { key: "Access-Control-Allow-Origin", value: "*" },
    { key: "Content-Type", value: "application/json; charset=utf-8" },
  ] },
];
const manifest = {
  schema: "nswp/manifest/0.3", kit: KIT_VERSION, listing: "allow",
  publishers: { [publisher]: { worlds: [world.d] } },
  worlds: { [world.d]: {
    entry: { url: world.url, modes: world.modes }, entry_points: world.entryPoints,
    capabilities: world.capabilities, rooms: { transports: ["mesh"], max_mesh: 8 },
    airlock: config.airlock,
  } },
  relays: config.relays,
};
const parsed = parseManifest(manifest);
if (!parsed.ok) throw Error(JSON.stringify(parsed.errors));
const announced = parseWorldEvent({ ...buildWorldEvent(world), pubkey: publisher });
if (!announced.ok || !verifyOrigin(announced.value, parsed.value, new URL("/.well-known/nswp.json", world.url).href).verified)
  throw Error("Invalid Forge door " + JSON.stringify(announced.errors));
if (!process.argv.includes("--before-pictures")) {
  mkdirSync(join(out, "previews"));
  for (const type of ["pano", "pano-soft"]) {
    const image = world.previews.find(p => p.type === type);
    const file = image.sha256 + ".webp";
    const bytes = readFileSync(join(dir, "door", "previews", file));
    if (image.url !== new URL("previews/" + file, world.url).href || createHash("sha256").update(bytes).digest("hex") !== image.sha256)
      throw Error("Preview mismatch for " + type);
    writeFileSync(join(out, "previews", file), bytes);
  }
  mkdirSync(join(out, ".well-known"));
  writeFileSync(join(out, ".well-known/nswp.json"), JSON.stringify(manifest, null, 2) + "\n");
}
writeFileSync(join(out, "vercel.json"), JSON.stringify({ headers }, null, 2) + "\n");
const html = join(out, "index.html");
writeFileSync(html, stampPage(readFileSync(html, "utf8"), KIT_VERSION, headers));
console.log(`The Forge: built into ${out}`);
