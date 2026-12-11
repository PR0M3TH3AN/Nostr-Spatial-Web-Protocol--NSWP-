// The Forge's own build, into sites/forge/dist: never part of `npm run build` or any deploy (it is in no sites.json and
// no vercel-projects.json). Served locally only: by trials/forge.mjs, or on this machine's https address.
//
//   node sites/forge/build.mjs
import { build } from "esbuild";
import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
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
