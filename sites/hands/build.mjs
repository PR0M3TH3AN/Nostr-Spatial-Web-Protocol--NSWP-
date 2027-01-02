// A stand-alone, loopback trial. No world manifest, publisher or release target.
import { build } from "esbuild";
import { cpSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = join(here, "dist");
mkdirSync(out, { recursive: true });
await build({
  absWorkingDir: here, entryPoints: ["src/main.ts"], bundle: true,
  platform: "browser", format: "esm", target: "es2022", outfile: join(out, "room.js"),
});
for (const f of ["mark.svg","mark-tile-180.png"]) cpSync(join(here,"../../packages/sdk/assets/mark",f),join(out,f));
for (const f of ["index.html", "room.css"]) cpSync(join(here, f), join(out, f));
for (const [from, to] of [["own-hands", "gloves"], ["hands", "controllers"]]) {
  cpSync(join(here, "../../packages/sdk/assets", from), join(out, to), { recursive: true });
}
cpSync(join(here, "../items/models/c94fb049bf2d98b32bd497f7359dc45927a9ccf958847f2440a44f6c17c5629d.glb"), join(out, "practice.glb"));
console.log("Built", out);
