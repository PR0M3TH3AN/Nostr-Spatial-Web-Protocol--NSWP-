// The sdk's type check, as a kit taker builds its types: declarations only, with every source under packages/sdk/src
// (`--rootDir`), the way BitPortal's scripts/vendor.mjs does. A file the sdk reaches outside src (2026-12-16: CHIMERA's
// wire.ts and types.ts under assets/, imported by chimera-render.ts) stops that build with TS6059, and BitPortal can't
// take the kit; a plain `tsc -p packages/sdk` passes it. Every type error the plain check finds, this finds too.
//
//   node scripts/check-sdk-types.mjs        (part of `npm run typecheck`)
//
// The declarations go to a folder of their own, thrown away after; nothing is written when there is an error.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = mkdtempSync(join(tmpdir(), "nswp-sdk-types-"));
const tsc = join(root, "node_modules", ".bin", "tsc");
const args = ["-p", join(root, "packages/sdk"), "--noEmit", "false", "--emitDeclarationOnly", "--declaration", "--noEmitOnError", "--rootDir", join(root, "packages/sdk/src"), "--outDir", out];
const done = spawnSync(tsc, args, { cwd: root, stdio: "inherit" });
rmSync(out, { recursive: true, force: true });
const status = done.status ?? 1;
if (status) console.error("check-sdk-types: the sdk's types don't build as a kit taker builds them (every source under packages/sdk/src, scripts/check-sdk-types.mjs)");
process.exit(status);
