// Builds what an engine that isn't JavaScript's takes from the kit, and puts it where the Godot addon carries it:
//
//   engines/nswp-engine.js                           the kit's script, with no rendering in it (packages/sdk/src/engine.ts)
//   engines/godot/addons/nswp/web/nswp-engine.js     a copy, to go beside a Godot export's page
//   engines/godot/addons/nswp/web/sounds/kit/        the kit's sound files, to go beside it too
//   engines/godot/addons/nswp/web/docent/kit/        the kit's Docent, served by the world itself (NSWP.docent())
//   engines/godot/addons/nswp/gate/frame.obj         the standard doorway's frame, as the kit models it
//   engines/godot/addons/nswp/gate/main-frame.obj    the main place's door's frame, likewise
//
//   node scripts/build-engine.mjs           build
//   node scripts/build-engine.mjs --check   fail if what is in the repository isn't what the source builds
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { outsidePaths } from "./engine-paths.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const esbuild = join(root, "node_modules", ".bin", "esbuild");
const work = mkdtempSync(join(tmpdir(), "nswp-engine-"));
const addon = join(root, "engines", "godot", "addons", "nswp");

/**
 * What the kit fetches late (`askAgain(() => import("./part.js"), import.meta.url)`, packages/sdk/src/late.ts) is in this
 * one file from the start: the part is imported as any other. Left as it is, esbuild wraps every module such a part uses.
 */
const LATE = /\(\) => import\("(\.\/[^"]+)"\), import\.meta\.url/g;
const lateAtOnce = {
  name: "late-at-once",
  setup: (b) =>
    b.onLoad({ filter: /packages[\\/]sdk[\\/]src[\\/].*\.ts$/ }, ({ path }) => {
      const text = readFileSync(path, "utf8");
      const parts = [];
      const at = text.replace(LATE, (_, from) => `() => Promise.resolve(latePart${parts.push(from)}), ""`);
      return parts.length ? { contents: `${at}\n${parts.map((from, i) => `import * as latePart${i + 1} from "${from}";`).join("\n")}\n`, loader: "ts", resolveDir: dirname(path) } : null;
    }),
};

// The script.
const script = join(work, "nswp-engine.js");
await build({
  entryPoints: [join(root, "packages/sdk/src/engine.ts")],
  bundle: true,
  format: "iife",
  globalName: "NSWP",
  target: "es2020",
  legalComments: "inline",
  logLevel: "warning",
  outfile: script,
  absWorkingDir: root,
  plugins: [lateAtOnce],
});

// Built only where its module paths are the repository's own (`node_modules/…`, `packages/…`): a checkout whose
// node_modules links into another checkout writes that machine's paths into it (scripts/engine-paths.mjs). Nothing is
// written, and --check fails, until it is built in a tree with node_modules of its own at its root (`npm ci`).
const outside = outsidePaths(readFileSync(script, "utf8"));
if (outside.length) {
  rmSync(work, { recursive: true, force: true });
  console.error(`The engine script built here names ${outside.length} module paths outside the repository, for example:\n${outside.slice(0, 3).map((o) => `  line ${o.line}: ${o.path}`).join("\n")}\nBuild it in a checkout with its own node_modules at its root (npm ci): nothing was written.`);
  process.exit(1);
}

// The doorway's frame: the kit's own modelling code, run here, written out as a mesh any engine can read.
const maker = join(work, "gate-mesh.mjs");
execFileSync(esbuild, [join(root, "scripts/gate-mesh.ts"), "--bundle", "--platform=node", "--format=esm", "--log-level=warning", `--outfile=${maker}`], { stdio: "inherit", cwd: root });
const frame = join(work, "frame.obj");
writeFileSync(frame, execFileSync(process.execPath, [maker], { maxBuffer: 64 * 1024 * 1024 }));
const mainFrame = join(work, "main-frame.obj");
writeFileSync(mainFrame, execFileSync(process.execPath, [maker, "main"], { maxBuffer: 64 * 1024 * 1024 }));

/** Every file under a folder, as paths from it. */
function filesIn(dir, from = dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .sort()
    .flatMap((name) => {
      const at = join(dir, name);
      return statSync(at).isDirectory() ? filesIn(at, from) : [relative(from, at)];
    });
}

// What is built, and each place it goes.
const sounds = join(root, "packages", "sdk", "sounds");
const soundsCopy = join(addon, "web", "sounds", "kit");
// The Docent other people are drawn as, where an add-on draws it (docs/plans/godot-docent.md): beside the page, as a
// Three.js world serves it, so nothing is fetched from another host.
const docentFiles = join(root, "packages", "sdk", "assets", "docent");
const docentCopy = join(addon, "web", "docent", "kit");
const wanted = [
  [script, join(root, "engines", "nswp-engine.js")],
  [script, join(addon, "web", "nswp-engine.js")],
  [frame, join(addon, "gate", "frame.obj")],
  [mainFrame, join(addon, "gate", "main-frame.obj")],
  ...filesIn(sounds).map((f) => [join(sounds, f), join(soundsCopy, f)]),
  ...filesIn(docentFiles).map((f) => [join(docentFiles, f), join(docentCopy, f)]),
];
const same = (a, b) => existsSync(b) && readFileSync(a).equals(readFileSync(b));
// A sound taken out of the kit is taken out of the copy too.
const extra = [...filesIn(soundsCopy).filter((f) => !existsSync(join(sounds, f))).map((f) => join(soundsCopy, f)), ...filesIn(docentCopy).filter((f) => !existsSync(join(docentFiles, f))).map((f) => join(docentCopy, f))];

if (check) {
  const stale = [...wanted.filter(([from, to]) => !same(from, to)).map(([, to]) => to), ...extra];
  rmSync(work, { recursive: true, force: true });
  if (stale.length) {
    console.error(`Out of date, run node scripts/build-engine.mjs:\n${stale.map((f) => `  ${relative(root, f)}`).join("\n")}`);
    process.exit(1);
  }
  console.log("engines/ is what the source builds: the script, the doorways' frames, the sounds and the Docent");
} else {
  for (const [from, to] of wanted) {
    if (same(from, to)) continue;
    mkdirSync(dirname(to), { recursive: true });
    cpSync(from, to);
  }
  for (const f of extra) rmSync(f);
  console.log(`built engines/nswp-engine.js (${Math.round(readFileSync(script).length / 1024)} KB), the doorway's frame (${Math.round(readFileSync(frame).length / 1024)} KB), ${filesIn(sounds).length} sound files and the Docent's ${filesIn(docentFiles).length} files for the Godot addon`);
  rmSync(work, { recursive: true, force: true });
}
