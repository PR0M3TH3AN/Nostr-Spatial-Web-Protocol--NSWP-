/**
 * The one rule for an address someone else wrote, fetched with nobody's press: a door's picture in a hall, a site
 * checked for its manifest, a frame's picture in a home, a person's picture (core `publicAddressProblem`: `https`, no
 * name or password, a public name, the default port). The page's own site is always allowed: an address on it (a
 * client's own copy of a door's picture, `/previews/<hash>.webp`, or a `blob:` the page made) is one the visitor is
 * already loading this page from, so nobody learns anything by it. On the builder's own machine (`isTryingHost`), a
 * page may still fetch local names and ports, as its own worlds are served there. Fetch such an address with no
 * redirect followed.
 */
import { isTryingHost, publicAddressProblem } from "@nswp/core";

/** This page's own host name, or "" outside a browser. */
const pageHost = (): string => {
  try {
    return globalThis.location?.hostname ?? "";
  } catch {
    return "";
  }
};
/** This page's own address, or "" outside a browser. */
const pageHref = (): string => {
  try {
    return globalThis.location?.href ?? "";
  } catch {
    return "";
  }
};

/**
 * Where the browser reads a relative address against: the document's base address (a page's `<base>`, where it sets
 * one), or the page's own address where there is no document.
 */
const pageBase = (): string => {
  try {
    return globalThis.document?.baseURI || pageHref();
  } catch {
    return pageHref();
  }
};

/**
 * Whether an address someone else wrote may be fetched unasked from this page. It is read as the browser would fetch
 * it, against the document's base address (`base`): one that lands on the page's own origin (`page`'s) may always be,
 * unless it names a user or password; anything else (a whole address, `//name/…`, or a relative one where a `<base>`
 * points at another site) is held to the public-name rule.
 */
export function mayFetchUnasked(url: string, host: string = pageHost(), page: string = pageHref(), base: string = page ? pageBase() || page : ""): boolean {
  if (typeof url !== "string" || !url) return false;
  let resolved: URL;
  try {
    resolved = base ? new URL(url, base) : new URL(url);
  } catch {
    return false;
  }
  try {
    // The page's own site, with no name or password in the address: the rule's "no name or password" holds here too.
    if (page && resolved.origin !== "null" && resolved.origin === new URL(page).origin) return !resolved.username && !resolved.password;
  } catch {
    /* a page address that isn't one: nothing is its own */
  }
  const problem = publicAddressProblem(resolved.href);
  if (!problem) return true;
  return problem !== "address" && !!host && isTryingHost(host);
}
