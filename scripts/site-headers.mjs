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

/**
 * A site's policy names the real addresses it may reach (or that may frame it): BitPortal's names the one sign-in address whose signer it
 * may embed. Here each of those has a local copy, at the address the map gives, so wherever a policy names a real
 * address the local one is named beside it. A trial's stand-ins are named the same way (`siteRules` in trials/lib.mjs). Nothing else about a policy changes, and only addresses this server
 * itself serves are ever added.
 */
export function withLocal(headers, map) {
  const key = Object.keys(headers).find((k) => k.toLowerCase() === "content-security-policy");
  if (!key) return headers;
  let policy = headers[key];
  for (const [real, local] of Object.entries(map)) policy = policy.replace(new RegExp(`(^|[\\s;])${real.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=[\\s;]|$)`, "g"), `$1${real} ${local}`);
  // And what a page may hand on to the sites it frames (a microphone, a headset) names those sites the same way,
  // each in quotes: the local copy is named beside the real one there too.
  const handed = Object.keys(headers).find((k) => k.toLowerCase() === "permissions-policy");
  let passes = handed ? headers[handed] : null;
  if (passes !== null) for (const [real, local] of Object.entries(map)) passes = passes.split(`"${real}"`).join(`"${real}" "${local}"`);
  return { ...headers, [key]: policy, ...(handed ? { [handed]: passes } : {}) };
}
