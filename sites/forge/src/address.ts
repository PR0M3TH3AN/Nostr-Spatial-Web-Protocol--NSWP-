/**
 * Which page of the Forge this is, said in one place: whatever asks for a stop, an example or what goes with one (its light, its limits)
 * asks here and not the address bar, so that all of them get the same answer.
 *
 * It is the page's own address, but for one page: a build made with `--rifle-to-try=<address>` (rifle-to-try.mjs) stands in a folder of its own, and
 * there it is the guard quarters, with the rifle on the desk to pick up before its item is published. That build carries the item, signed by a
 * key made for it and thrown away; every other build, and the same files at any other address, has null here.
 */
import type { NostrEvent } from "@nswp/core";

declare const __rifleToTry: { at: string; note: NostrEvent } | null;
export const rifleToTry: NostrEvent | null =
  typeof __rifleToTry !== "undefined" && __rifleToTry && typeof location !== "undefined" && location.origin + location.pathname === __rifleToTry.at ? __rifleToTry.note : null;

declare const __x10Try: boolean;
export const x10Try = typeof __x10Try !== "undefined" && __x10Try;
// Dedicated developer fixtures use the old individual probes. They never
// run on arrival and cannot activate outside the isolated trial page.
export const x10Menu=x10Try && (typeof location==="undefined" || location.hash!=="#diagnostics");
// Read just this comparison flag even on X10, which supplies its own tour address below.
export const lightBaseline = typeof location !== "undefined" && new URLSearchParams(location.search).get("light") === "baseline";
export type PageAddress = Pick<Location, "pathname" | "search">;
/** Undefined where there is no page, as in a build's own scripts. */
export const pageAddress = (): PageAddress | undefined => x10Try
  ? { pathname: "/", search: location.search === "?costs=short" ? "?tour=guard&costs=short" : "?tour=guard" }
  : (rifleToTry ? { pathname: "/", search: "?tour=guard" } : typeof location === "undefined" ? undefined : location);
