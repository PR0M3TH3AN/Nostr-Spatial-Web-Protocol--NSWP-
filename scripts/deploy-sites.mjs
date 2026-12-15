// Deploys each built site to its Vercel project (production), prebuilt: Vercel is sent the built site as its Build
// Output and builds nothing (scripts/prebuilt.mjs; the owner's rule, 2026-12-15).
// Run `npm run build` first. Needs the Vercel CLI, logged in. Deploying is the owner's word: never run to look at it.
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deployPrebuilt, prebuild } from "./prebuilt.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const only = process.argv.slice(2);
const projects = JSON.parse(readFileSync(join(root, "sites", "vercel-projects.json"), "utf8"));
for (const [name, ids] of Object.entries(projects.sites)) {
  if (only.length && !only.includes(name)) continue;
  const dist = join(root, "sites", name, "dist");
  if (!existsSync(join(dist, "index.html"))) throw new Error(`sites/${name}/dist is missing; run npm run build`);
  console.log(`deploying ${name} → ${ids.url}`);
  const stage = prebuild(dist, { orgId: projects.orgId, projectId: ids.projectId });
  try {
    console.log(`  ${deployPrebuilt(stage)}`);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
