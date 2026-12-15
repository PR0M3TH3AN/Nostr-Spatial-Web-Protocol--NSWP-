// The Forge's own build, into sites/forge/dist: not part of `npm run build` or NSWP's release (it is in no sites.json and
// no vercel-projects.json). Astra runs the Forge from 2026-12-15, at the owner's word, and deploys it to nswp-forge
// itself. Here it is for trials/forge.mjs, or a look on this machine's https address.
//
//   node sites/forge/build.mjs
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = dirname(fileURLToPath(import.meta.url));
const root = join(dir, "..", "..");
const out = join(dir, "dist");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const common = { bundle: true, format: "esm", target: "es2022", minify: process.env.NSWP_MINIFY !== "0", legalComments: "linked", logLevel: "warning" };
await build({ ...common, entryPoints: { app: join(dir, "src", "main.ts") }, splitting: true, outdir: out, chunkNames: "chunks/[name]-[hash]" });
// The mesher's worker, a file of its own beside the page.
await build({ ...common, entryPoints: { "forge-worker": join(dir, "src", "voxel", "worker.ts") }, outdir: out });
writeFileSync(
  join(out, "index.html"),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>The Forge</title>
<link rel="icon" href="mark.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="mark-tile-180.png">
<meta name="description" content="A world kept as a recipe and named by its hash: sculpt it, undo it, reopen it from its hash.">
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
  "media-src 'self' blob:",
  // A world's own reach (scripts/build-sites.mjs): relays (wss), the room's ICE service by name, and its visitor's
  // signer in a frame. The Forge adds nothing to it: its recipe and terrain stay on this device.
  "connect-src 'self' blob: wss: https://bitblocks-ice.bitunlock.workers.dev",
  "frame-src 'self' https:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join("; ");
writeFileSync(
  join(out, "vercel.json"),
  `${JSON.stringify(
    {
      headers: [
        {
          source: "/(.*)",
          headers: [
            { key: "X-Content-Type-Options", value: "nosniff" },
            { key: "Referrer-Policy", value: "no-referrer" },
            { key: "Content-Security-Policy", value: csp },
            { key: "Permissions-Policy", value: "xr-spatial-tracking=(self), microphone=(self)" },
            { key: "Cache-Control", value: "no-cache" },
          ],
        },
      ],
    },
    null,
    2,
  )}\n`,
);
console.log(`The Forge: built into ${out}`);
