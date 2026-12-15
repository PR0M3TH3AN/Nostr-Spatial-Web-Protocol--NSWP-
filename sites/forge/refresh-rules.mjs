// Refresh the optional local agent adapter from the pinned playground sources.
// Pass the path to a local nswp-agents checkout. Only the rules used by the
// embed entry point are bundled. Three comes from Forge.
import { execFileSync } from "node:child_process";
import { copyFileSync,mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { build } from "esbuild";
const pin = "bc24a1b9b075ca84d894726f4919c0bfc9074946";
const path = mkdtempSync(join(tmpdir(), "forge-agent-"));
try {
  const input = execFileSync("git", ["-C", process.argv[2], "archive", pin, "src"], { maxBuffer: 64 * 1024 * 1024 });
  execFileSync("tar", ["xf", "-", "-C", path], { input });
  copyFileSync(join(path,"src/world-director.ts"),join(import.meta.dirname,"src/world-director.ts"));
  await build({
    stdin: { contents: 'export {startAgent} from "./src/embed/agent.ts"', resolveDir: path },
    format: "esm",
    bundle: true,
    external: ["three"],
    minify: true,
    banner: { js: "// NSWP Agents " + pin + " · regenerate with refresh-rules.mjs" },
    outfile: join(import.meta.dirname, "src/rules.mjs"),
  });
} finally {
  rmSync(path, { recursive: true, force: true });
}
