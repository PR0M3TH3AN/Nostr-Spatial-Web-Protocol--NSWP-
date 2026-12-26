import { BITRELAY } from "@nswp/core";

/** How a release's record went: who took it, and everybody who didn't, with what they said. */
export function howItWent(relays: Record<string, string>): { took: string[]; not: string[]; bitrelay: boolean } {
  const all = Object.entries(relays);
  return {
    took: all.filter(([, said]) => said === "ok").map(([url]) => url),
    not: all.filter(([, said]) => said !== "ok").map(([url, said]) => url + ": " + (said === "timeout" ? "no answer" : said)),
    // It is the first place a world is looked for: a door that isn't there is no finished release.
    bitrelay: relays[BITRELAY] === "ok",
  };
}
