// Makes the echo check's scripts beside its pages (trials/pages/echo-check/: top.js, world.js, talk.js), bundled from
// trials/echo-check/ with the kit. Not kept in this repository (.gitignore): the pages are a trial's, answered only by
// the local service on this machine (scripts/trial-pages.mjs). The check: does a second visitor hear themselves back
// when the microphone is opened in a client's page and the room's voices are played in a world framed under it (the
// owner's Quest 3S and a laptop; docs/plans/the-microphone-is-the-clients.md).
//
//   node scripts/echo-check.mjs
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const page = join(root, "trials", "pages", "echo-check");
const from = join(root, "trials", "echo-check");

await build({
  entryPoints: { top: join(from, "top.ts"), world: join(from, "world.ts"), talk: join(from, "talk.ts") },
  outdir: page,
  bundle: true,
  format: "esm",
  splitting: true,
  chunkNames: "echo-[name]-[hash]",
  minify: true,
  target: "es2022",
  logLevel: "warning",
});
console.log(`the echo check's scripts, in ${page}: top.js, world.js, talk.js`);
