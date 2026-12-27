// How much code a first visit to BitPortal downloads: the scripts its Cyberspace page needs before it can start, gzipped
// one by one as they are sent. Everything the page's own scripts import plainly, and nothing that is fetched later
// (`import()`): moving a part of the kit behind an `import()` takes it out of this figure.
//
//   node scripts/first-visit.mjs <a BitPortal checkout's dist>                  how much it is
//   node scripts/first-visit.mjs <that dist> <a dist built with an older kit>   and how much it grew
//
// `npm run release:prepare` says it before anything is cut, for the kit BitPortal has and the one about to be released.
// (Kit 0.184.0 took a first visit from 1,038 KB to 1,057, and that was seen only once it was vendored.)
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

/** The page a first visit loads the most of: BitPortal's main place, which "Enter Cyberspace" opens. */
export const FIRST_PAGE = "walk/cyberspace/index.html";

/** The scripts `page` needs before it starts, as paths under `dist`, and their bytes gzipped. Throws where there is no such page. */
export async function weighFirstVisit(dist, page = FIRST_PAGE) {
  const at = realpathSync(dist);
  const html = readFileSync(join(at, page), "utf8");
  const named = [...html.matchAll(/<script\b[^>]*\bsrc="\/([^"?#]+\.js)"|<link\b[^>]*\brel="modulepreload"[^>]*\bhref="\/([^"?#]+\.js)"/g)].map((m) => m[1] ?? m[2]);
  const start = [...new Set(named)].filter((f) => existsSync(join(at, f)));
  if (!start.length) throw new Error(`${page} names no script of its own`);
  // Asked for here, so that release:prepare itself starts without an install, as it always has.
  const { build } = await import("esbuild");
  // Read, never written: esbuild says which file imports which, and how. An address from the site's root (`/shell/menu.js`) is a
  // page's own to load, and left alone. (Said to esbuild as `external: ["/*"]` it left out every file, their paths being whole.)
  const fromTheRoot = { name: "from-the-root", setup: (b) => b.onResolve({ filter: /^\// }, (a) => (a.kind === "entry-point" ? undefined : { path: a.path, external: true })) };
  const { metafile } = await build({ entryPoints: start.map((f) => join(at, f)), bundle: true, splitting: true, format: "esm", outdir: join(at, "never-written"), write: false, metafile: true, plugins: [fromTheRoot], absWorkingDir: at, logLevel: "silent" });
  const files = new Set();
  const follow = (f) => {
    if (files.has(f) || !metafile.inputs[f]) return;
    files.add(f);
    for (const i of metafile.inputs[f].imports) if (i.kind === "import-statement" && !i.external) follow(i.path);
  };
  for (const f of start) follow(relative(at, join(at, f)).split(sep).join("/"));
  let bytes = 0;
  for (const f of files) bytes += gzipSync(readFileSync(join(at, f))).length;
  return { files: [...files].sort(), bytes };
}

const kb = (bytes) => Math.round(bytes / 1024).toLocaleString("en-US");
/** One line about it, with how much it grew where there is an earlier one. */
export function firstVisitSaid(now, was) {
  const whole = `BitPortal's first visit downloads ${kb(now.bytes)} KB of code`;
  if (!was) return whole;
  const more = Math.round(now.bytes / 1024) - Math.round(was.bytes / 1024);
  return more === 0 ? `${whole}, as before` : `${whole}, ${kb(Math.abs(more) * 1024)} KB ${more > 0 ? "more" : "less"} than with the kit it has (${kb(was.bytes)} KB)`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [dist, older] = process.argv.slice(2);
  if (!dist) {
    console.error("Which dist? node scripts/first-visit.mjs <dist> [<an older dist>]");
    process.exit(1);
  }
  console.log(firstVisitSaid(await weighFirstVisit(dist), older ? await weighFirstVisit(older) : undefined));
}
