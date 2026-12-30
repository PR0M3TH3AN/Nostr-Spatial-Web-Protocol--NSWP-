// Sends one built site to where it lives. A site with "cloudflare": "<worker name>" in sites/vercel-projects.json lives
// there; every other one still goes to its Vercel project, prebuilt (scripts/prebuilt.mjs). The owner, 2026-12-30: site by
// site, away from Vercel completely. Never run to look at it: a deploy is the owner's word (docs/release.md).
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stage as cloudflareStage } from "./cloudflare-site.mjs";
import { deployPrebuilt, prebuild } from "./prebuilt.mjs";

/** One fixed version, so that a deploy does the same thing on every day. */
export const WRANGLER = "wrangler@4.173.1";

export function sendSite(dist, site, orgId, { run = execFileSync, vercel = { prebuild, deployPrebuilt } } = {}) {
  if (site.cloudflare) {
    const out = mkdtempSync(join(tmpdir(), "cloudflare-site-"));
    try {
      cloudflareStage(dist, out, site.cloudflare, new URL(site.url).host);
      run("npx", ["--yes", WRANGLER, "deploy"], { cwd: out, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000, env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
      return site.url;
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  }
  const stage = vercel.prebuild(dist, { orgId, projectId: site.projectId });
  try {
    return vercel.deployPrebuilt(stage);
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
}
