// Trying an unsigned item on the builder's own machine (docs/backlog/items-made-by-strangers.md, slice 3): the hosts
// it may happen on, pinned here as the orchestrator set them (2026-12-03): exactly what the kit's own local serving
// uses, and nothing more. And the maker it is tried under, which nothing signed is ever.
import { describe, expect, it } from "vitest";
import { getPublicKey, isLocalHost, isTryingHost, isTryingItem, ITEM_KIND, TRYING_MAKER, tryingItem } from "../src/index.js";

describe("isTryingHost: where an unsigned item may be tried", () => {
  it("is exactly localhost, 127.0.0.1, ::1, a name under .localhost or .test, and a private network address serve-local --lan serves on", () => {
    const yes = ["localhost", "LOCALHOST", "127.0.0.1", "::1", "[::1]", "grove.localhost", "a.b.localhost", "gallery.test", "client.test", "x-1.y.test", "192.168.68.84", "192.168.0.1", "10.0.0.5", "10.255.255.255", "172.16.0.1", "172.31.255.255"];
    for (const h of yes) expect(isTryingHost(h), h).toBe(true);
  });

  it("is nothing else: the rest of loopback, link-local, a VPN's, a public name or address, or a name that only looks local", () => {
    const no = [
      "127.0.0.2", "127.1.1.1", "0.0.0.0", "169.254.1.1", "100.121.92.77", "172.15.0.1", "172.32.0.1", "192.169.0.1", "11.0.0.1", "8.8.8.8",
      "192.168.1.256", "0192.168.1.1", "192.168.01.1", "fe80::1", "::ffff:192.168.1.1", "fd00::1",
      "example.com", "bitblocks.network", "grove.bitblocks.network", "localhost.example.com", "test", "localhost.", "test.example", "a.test.example", "evil-localhost", "localhost.evil.com", "",
    ];
    for (const h of no) expect(isTryingHost(h), h).toBe(false);
  });

  it("is narrower than isLocalHost, which the local door maps use, and never wider", () => {
    for (const h of ["127.0.0.2", "169.254.1.1"]) expect([isLocalHost(h), isTryingHost(h)]).toEqual([true, false]);
    for (const h of ["localhost", "127.0.0.1", "192.168.68.84", "10.0.0.5", "172.16.0.1", "grove.localhost"]) expect(isLocalHost(h), h).toBe(true);
  });
});

describe("TRYING_MAKER and tryingItem", () => {
  const words = { d: "my-mug", title: "My mug", model: { url: "https://192.168.68.84:4396/try/a.glb", sha256: "a".repeat(64) }, size: [0.1, 0.1, 0.1] };

  it("is no key anyone signs with: a coordinate under it is a tried item, and only those are", () => {
    expect(TRYING_MAKER).toBe("0".repeat(64));
    expect(isTryingItem(`${ITEM_KIND}:${TRYING_MAKER}:my-mug`)).toBe(true);
    expect(isTryingItem(`${ITEM_KIND}:${getPublicKey(new Uint8Array(32).fill(7))}:my-mug`)).toBe(false);
    expect(isTryingItem(`37300:${TRYING_MAKER}:my-mug`)).toBe(false);
    expect(isTryingItem("")).toBe(false);
  });

  it("reads an unsigned description as an item under it, and refuses one with an error", () => {
    const item = tryingItem(words)!;
    expect(item).toMatchObject({ id: `${ITEM_KIND}:${TRYING_MAKER}:my-mug`, maker: TRYING_MAKER, d: "my-mug", title: "My mug", model: words.model });
    expect(tryingItem({ ...words, d: "My Mug" })).toBeNull();
    expect(tryingItem(null)).toBeNull();
  });
});
