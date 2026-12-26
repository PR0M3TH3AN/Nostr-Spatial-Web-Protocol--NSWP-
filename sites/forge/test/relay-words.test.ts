import { expect, it } from "vitest";
import { howItWent } from "../src/relay-words.js";

it("a release names who took it, and everybody who didn't in their own words", () => {
  const bitrelay = "wss://relay.bitblocks.network";
  expect(howItWent({ [bitrelay]: "ok", "wss://a.example": "ok", "wss://b.example": "blocked: not here", "wss://c.example": "timeout" }))
    .toEqual({ took: [bitrelay, "wss://a.example"], not: ["wss://b.example: blocked: not here", "wss://c.example: no answer"], bitrelay: true });
});
it("BitRelay's no, its silence and its absence all count", () => {
  for (const relays of [{ "wss://relay.bitblocks.network": "restricted: full" }, { "wss://relay.bitblocks.network": "timeout" }, { "wss://a.example": "ok" }] as Record<string, string>[])
    expect(howItWent(relays).bitrelay).toBe(false);
});
