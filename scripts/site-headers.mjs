// The headers a site's own host sends, as its build wrote them down (its vercel.json): read by the local server
// (scripts/serve-local.mjs) and by every trial that serves a site itself (trials/lib.mjs, `siteRules`), so that what
// is tried locally meets the same content rules as the live site. A trial that met none once passed while every
// Docent's body went undrawn on the live sites (a `connect-src` without `blob:`; PR 788).
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The headers a site's own host would send, as its build wrote them down, less the ones that only make sense on
 * https, and less caching (nothing is cached here). A build may say different things for different pages: one page
 * of BitPortal may be embedded by a world and no other may. So each rule is kept with the paths it is for, and every
 * rule that fits a request is applied, a later one over an earlier. Where the build wrote none, none.
 */
export function headersOf(dist, written = join(dist, "vercel.json")) {
  try {
    const rules = JSON.parse(readFileSync(written, "utf8")).headers ?? [];
    const kept = rules.map((rule) => ({
      fits: new RegExp(`^${rule.source}$`),
      // Left out: what only makes sense on a real https host, and caching. A policy keeps everything else it says.
      headers: Object.fromEntries(
        (rule.headers ?? [])
          .filter((h) => !/strict-transport|cache-control/i.test(h.key))
          .map((h) => [h.key, h.value.replace(/;?\s*upgrade-insecure-requests/i, "")]),
      ),
    }));
    return (path) => Object.assign({}, ...kept.filter((rule) => rule.fits.test(path)).map((rule) => rule.headers));
  } catch {
    return () => ({});
  }
}
