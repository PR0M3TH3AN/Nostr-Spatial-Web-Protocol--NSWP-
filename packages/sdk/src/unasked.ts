/**
 * The one rule for an address someone else wrote, fetched with nobody's press: a door's picture in a hall, a site
 * checked for its manifest, a frame's picture in a home, a person's picture (core `publicAddressProblem`: `https`, no
 * name or password, a public name, the default port). On the builder's own machine (`isTryingHost`), a page may still
 * fetch local names and ports, as its own worlds are served there. Fetch such an address with no redirect followed.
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

/** Whether an address someone else wrote may be fetched unasked from this page. */
export function mayFetchUnasked(url: string, host: string = pageHost()): boolean {
  const problem = publicAddressProblem(url);
  if (!problem) return true;
  return problem !== "address" && !!host && isTryingHost(host);
}
