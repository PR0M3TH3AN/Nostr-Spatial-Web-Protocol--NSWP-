// Keeps the chunks of the build before beside a new build's, for a deploy:
//
//   node sites/forge/keep-chunks.mjs <the build before> <the new build>
//
// Each is a built site's folder (it has chunks/ in it). Run it after build.mjs and before the folder is laid out for
// Vercel: a page still open from the build before asks for chunks by its own names. "The build before" is the folder as
// it was deployed, with what it had kept itself.
//
// Chunks aren't sent with "keep for a year" (build.mjs), though their names hold a hash: Vercel says the same of a 404, so
// one asked for while it is missing would stay missing in that browser, also after a way back.
//
// It never replaces or removes a file. Two files of one name that differ stop it before anything is copied.
import { constants, copyFileSync, existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const chunksOf = (build) => {
  const folder = join(build, "chunks");
  if (!existsSync(folder)) throw Error(`${folder} is missing: not a built Forge`);
  const files = readdirSync(folder, { withFileTypes: true });
  const odd = files.find((f) => !f.isFile());
  if (odd) throw Error(`${join(folder, odd.name)} is not a plain file`);
  if (!files.length) throw Error(`${folder} is empty: not a built Forge`);
  return { folder, names: files.map((f) => f.name).sort() };
};

/** Copies into `next` each chunk only `before` has. `kept` and `bytes` are what was copied, `same` what both had. */
export function keepChunks(before, next) {
  const from = chunksOf(before);
  const to = chunksOf(next);
  if (realpathSync(from.folder) === realpathSync(to.folder)) throw Error("The build before and the new build are one folder");
  const there = new Set(to.names);
  const both = from.names.filter((n) => there.has(n));
  const differ = both.filter((n) => !readFileSync(join(from.folder, n)).equals(readFileSync(join(to.folder, n))));
  if (differ.length) throw Error(`One name, two files: ${differ.join(", ")}. Nothing was copied.`);
  let bytes = 0;
  const missing = from.names.filter((n) => !there.has(n));
  for (const n of missing) {
    // Fails if a file of that name has come meanwhile.
    copyFileSync(join(from.folder, n), join(to.folder, n), constants.COPYFILE_EXCL);
    bytes += readFileSync(join(to.folder, n)).length;
  }
  return { kept: missing.length, same: both.length, bytes };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [before, next, ...more] = process.argv.slice(2);
  if (!before || !next || more.length) {
    console.error("node sites/forge/keep-chunks.mjs <the build before> <the new build>");
    process.exit(2);
  }
  const { kept, same, bytes } = keepChunks(before, next);
  console.log(`Kept ${kept} chunks of the build before (${(bytes / 1e6).toFixed(1)} MB). ${same} were in both.`);
}
