/**
 * A pass made by a headset's own key, kept for the tab (protocol/10-identity.md, "A device's own key"): kept with
 * the grant behind it, and the identity's while that grant holds.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { buildDeviceGrant, buildRoomPass, finalizeEvent, getPublicKey } from "@nswp/core";
import { arrival } from "../src/index.js";

const WORLD = "https://world.example";
const key = (n: number) => sha256(utf8ToBytes(`nswp arrival device test key ${n}`));
const ID = key(1);
const HEADSET = key(2);
const SESSION = key(3);
const now = () => Math.floor(Date.now() / 1000);
const pass = () => finalizeEvent(buildRoomPass({ session: getPublicKey(SESSION), origin: WORLD, createdAt: now() }), HEADSET);
const grant = (origin = WORLD) => finalizeEvent(buildDeviceGrant({ device: getPublicKey(HEADSET), origin, createdAt: now() - 60 }), ID);

const g = globalThis as Record<string, unknown>;
let saved: Record<string, unknown>;
let kept: Map<string, string>;
beforeEach(() => {
  saved = { location: g.location, window: g.window };
  kept = new Map();
  Object.assign(globalThis, { location: { origin: WORLD, pathname: "/" }, window: { sessionStorage: { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) } } });
});
afterEach(() => Object.assign(globalThis, saved));

describe("a headset's pass, kept for the tab", () => {
  it("is the identity's, with the grant handed on to a room", () => {
    const device = grant();
    expect(arrival.keepIdentity(pass(), bytesToHex(SESSION), device)).toBe(true);
    expect(arrival.identity()).toMatchObject({ pubkey: getPublicKey(ID), sessionKey: bytesToHex(SESSION), device });
  });

  it("is the device key's own without its grant, and isn't kept with a grant for another site", () => {
    expect(arrival.keepIdentity(pass(), bytesToHex(SESSION))).toBe(true);
    expect(arrival.identity()?.pubkey).toBe(getPublicKey(HEADSET));
    expect(arrival.identity()?.device).toBeUndefined();
    kept.clear();
    expect(arrival.keepIdentity(pass(), bytesToHex(SESSION), grant("https://elsewhere.example"))).toBe(false);
    expect(arrival.identity()).toBeUndefined();
  });
});
