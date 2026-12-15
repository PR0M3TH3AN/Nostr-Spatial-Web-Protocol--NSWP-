// The Forge alone, into sites/forge/dist: the same build as every world's (`npm run build`, scripts/build-sites.mjs),
// with its rules, its manifest and its mesher, for a trial or a look on this machine without building the rest.
// @nswp/core is built first (npm run build -w @nswp/core), as for any world.
//
//   node sites/forge/build.mjs
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
execFileSync(process.execPath, [join(root, "scripts", "build-sites.mjs"), "forge"], { cwd: root, stdio: "inherit" });
