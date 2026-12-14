// A site's own static pages (sites/<name>/pages/): served as they are, at the same paths under the site's build.
// Copied unchanged, and checked against the sha256 each folder's README.md gives for its files, so a page
// copied from elsewhere (the Workshop's gpu-check, from BitBrowser) can't drift from where it came from unseen.
// The READMEs themselves stay out of the build.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

/** The sha256 a folder's README.md gives for each file: rows of `| name | 64 hex |`. */
export function pinnedHashes(folder) {
  const readme = join(folder, "README.md");
  if (!existsSync(readme)) return {};
  const pins = {};
  for (const m of readFileSync(readme, "utf8").matchAll(/^\|\s*([^|\s]+)\s*\|\s*([0-9a-f]{64})\s*\|$/gm)) pins[m[1]] = m[2];
  return pins;
}

/** Copies `pages` (a site's sites/<name>/pages) into `out`, refusing any file its README's hash doesn't match. */
export function copySitePages(pages, out) {
  if (!existsSync(pages)) return [];
  const copied = [];
  const walk = (from, to, rel) => {
    const pins = pinnedHashes(from);
    for (const f of readdirSync(from, { withFileTypes: true })) {
      if (f.isDirectory()) {
        walk(join(from, f.name), join(to, f.name), `${rel}${f.name}/`);
        continue;
      }
      if (f.name === "README.md") continue;
      const bytes = readFileSync(join(from, f.name));
      const pin = pins[f.name];
      const got = createHash("sha256").update(bytes).digest("hex");
      if (pin && pin !== got) throw new Error(`${rel}${f.name} is not the file its README pins (${pin.slice(0, 12)}…, it is ${got.slice(0, 12)}…)`);
      mkdirSync(to, { recursive: true });
      cpSync(join(from, f.name), join(to, f.name));
      copied.push(`${rel}${f.name}`);
    }
  };
  walk(pages, out, "");
  return copied;
}
