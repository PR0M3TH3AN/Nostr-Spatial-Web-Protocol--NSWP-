// What a site of ours may fetch (scripts/site-connect.mjs): a world with no items still reaches the room's ICE service,
// by name, and not all of https; every other site's rules are what they were.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a script of the repository's, plain JavaScript
import { connectSrc, ROOM_ICE_ORIGIN } from "../../../scripts/site-connect.mjs";

const root = join(__dirname, "..", "..", "..");

describe("what a site of ours may fetch", () => {
  it("names the kit's own ICE service: the origin of nswp-sdk's ICE_FROM", () => {
    const room = readFileSync(join(root, "packages", "sdk", "src", "room.ts"), "utf8");
    const said = /export const ICE_FROM: string \| null = "([^"]+)"/.exec(room)?.[1];
    expect(said).toBeTruthy();
    expect(ROOM_ICE_ORIGIN).toBe(new URL(said!).origin);
  });
  it("a world with no items reaches itself, relays and the ICE service, and not all of https", () => {
    const said = connectSrc({ world: true, carries: false });
    expect(said).toBe(`connect-src 'self' blob: wss: ${ROOM_ICE_ORIGIN}`);
    expect(said.split(" ")).not.toContain("https:");
  });
  it("a paid world with no items adds the services that signed its receipts, after the ICE service", () => {
    expect(connectSrc({ world: true, carries: false, paid: ["https://receipts.example"] })).toBe(`connect-src 'self' blob: wss: ${ROOM_ICE_ORIGIN} https://receipts.example`);
  });
  it("a world with items, and the Airlock, are as they were", () => {
    expect(connectSrc({ world: true, carries: true })).toBe("connect-src 'self' blob: https: wss:");
    expect(connectSrc({ world: false, carries: true })).toBe("connect-src 'self' blob: https: wss:");
  });
});
