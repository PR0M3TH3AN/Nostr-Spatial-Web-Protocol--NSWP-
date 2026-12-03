// sites/shared/moving-keys.js: while our worlds move from one publisher's key to another
// (docs/plans/move-to-the-bitportal-key.md), each site's manifest names both keys, so an announcement under either
// verifies against the site. The keys here are throwaways, but for sites.json's own.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sha256 } from "@noble/hashes/sha2.js";
import { utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { manifestPublishers, movingKeys } from "../../../sites/shared/moving-keys.js";
import { buildWorldEvent, finalizeEvent, getPublicKey, parseManifest, parseWorldEvent, verifyOrigin } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const key = (n: number) => sha256(utf8ToBytes(`nswp moving keys test key ${n}`));
const [OLD, NEW, STRANGER] = [1, 2, 3].map((n) => getPublicKey(key(n)));
const URL_ = "https://grove.example/";
const announced = (secret: Uint8Array) =>
  parseWorldEvent(finalizeEvent(buildWorldEvent({ d: "grove", title: "The Grove", url: URL_, modes: ["inline-3d"], previews: [{ url: `${URL_}preview.webp`, type: "pano", sha256: "a".repeat(64) }], createdAt: 1_800_000_000 }), secret), { requireSigned: true });
const manifestFor = (sites: { publisher: string; next?: string; former?: string }) =>
  parseManifest({ schema: "nswp/manifest/0.3", listing: "allow", publishers: manifestPublishers(sites, "grove"), worlds: { grove: { entry: { url: URL_, modes: ["inline-3d"] } } } });
const verifies = (secret: Uint8Array, sites: { publisher: string; next?: string; former?: string }) => {
  const world = announced(secret);
  const manifest = manifestFor(sites);
  if (!world.ok || !manifest.ok) throw new Error("the stand-ins aren't a world and a manifest");
  return verifyOrigin(world.value, manifest.value, `${URL_.slice(0, -1)}/.well-known/nswp.json`).verified;
};

describe("a site's publishers while its worlds move to another key", () => {
  it("names the key it is moving to before anything is announced under it, then the one it moved from, then only its own", () => {
    // Before the move: one key.
    expect(movingKeys({ publisher: OLD })).toEqual([]);
    expect(verifies(key(1), { publisher: OLD })).toBe(true);
    expect(verifies(key(2), { publisher: OLD })).toBe(false);
    // `next`: still announced under the old key, and the new key named, so its announcements verify the moment they're out.
    for (const k of [1, 2]) expect(verifies(key(k), { publisher: OLD, next: NEW })).toBe(true);
    // `former`: announced under the new key, and the old one still named, so the old announcements keep verifying.
    for (const k of [1, 2]) expect(verifies(key(k), { publisher: NEW, former: OLD })).toBe(true);
    expect(Object.keys(manifestFor({ publisher: NEW, former: OLD }).value!.publishers)).toEqual([NEW, OLD]);
    // Over: only the new key.
    expect(verifies(key(1), { publisher: NEW })).toBe(false);
    // Never anyone else, and nothing that isn't a key, or the publisher twice.
    expect(verifies(key(3), { publisher: NEW, former: OLD })).toBe(false);
    expect(movingKeys({ publisher: NEW, former: "npub1notahexkey", next: NEW })).toEqual([]);
    expect(STRANGER).not.toBe(OLD);
  });

  it("is, in sites.json now: the old publisher announcing, the BitPortal key named as the one to come", () => {
    const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8"));
    expect(sites.publisher).toBe("546f9f791aba0984777051d93605b66e87ce0dc88fb0053fbe8475eec19aa00c");
    expect(movingKeys(sites)).toEqual(["4bf82a939a396155e66e53ec978391093ce785170cfbda38ad777fde6e4537a0"]);
  });
});
