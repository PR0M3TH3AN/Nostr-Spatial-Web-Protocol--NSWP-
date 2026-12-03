// Our built sites' manifests while our worlds move to the BitPortal key (docs/plans/move-to-the-bitportal-key.md,
// step 3): each names sites.json's `publisher` and the keys it is moving between (`next`, `former`), and each world's
// signed announcement as it is checked in still verifies against its own site's manifest, signature and all.
// Nothing is fetched: the files as built.
//
//   npm run build && node trials/manifest-keys.mjs
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { manifestPublishers } from "../sites/shared/moving-keys.js";
import { ROOT } from "./lib.mjs";

const core = await import(join(ROOT, "packages", "core", "dist", "index.js"));
const sites = JSON.parse(readFileSync(join(ROOT, "sites", "sites.json"), "utf8"));
const results = {};
const fail = [];
const check = (name, ok, got) => {
  results[name] = ok ? "ok" : { failed: got ?? null };
  if (!ok) (fail.push(name), console.error(`manifest-keys: failed: ${name}: ${JSON.stringify(got ?? null)}`));
};
for (const [site, world] of Object.entries(sites.worlds)) {
  const at = join(ROOT, "sites", site, "dist", ".well-known", "nswp.json");
  if (!existsSync(at)) throw new Error(`Build the sites first: npm run build (no ${at})`);
  const text = readFileSync(at, "utf8");
  const manifest = core.parseManifest(JSON.parse(text), { byteLength: Buffer.byteLength(text) });
  check(`${site}: the manifest names the publisher, then the keys it is moving between, for its own world only`, manifest.ok && JSON.stringify(manifest.value.publishers) === JSON.stringify(manifestPublishers(sites, world.d)), manifest.ok ? manifest.value.publishers : manifest.errors);
  const event = JSON.parse(readFileSync(join(ROOT, "sites", "announcements", `${site}.event.json`), "utf8"));
  const parsed = core.parseWorldEvent(event, { requireSigned: true });
  const verified = parsed.ok && manifest.ok && core.verifyEvent(event) && core.verifyOrigin(parsed.value, manifest.value, new URL("/.well-known/nswp.json", world.url).href).verified;
  check(`${site}: its announcement as checked in still verifies against it`, verified, { pubkey: event.pubkey?.slice(0, 8), parsed: parsed.ok });
}
console.log(JSON.stringify(results, null, 1));
if (fail.length) {
  console.error(`manifest-keys: ${fail.length} failed: ${fail.join("; ")}`);
  process.exit(1);
}
console.log(`manifest-keys: ${Object.keys(results).length} checks, all as expected`);
