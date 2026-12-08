import { describe, expect, it } from "vitest";
import { buildWorldEvent, discoveryOf, finalizeEvent, findable, gathered, GATHERED_THROUGH, getPublicKey, LED_THROUGH, parseWorldEvent, type WorldInput } from "../src/index.js";
import { TEST_KEY_1, TEST_KEY_2, T0 } from "./helpers.js";

const base: WorldInput = { d: "chapter-2", title: "Chapter Two", url: "https://two.example/", previews: [{ url: "https://two.example/pano.webp", type: "pano", sha256: "a".repeat(64) }], createdAt: T0 };
const signed = (w: WorldInput, key = TEST_KEY_1) => finalizeEvent(buildWorldEvent(w), key);
const read = (w: WorldInput) => {
  const r = parseWorldEvent(signed(w));
  if (!r.ok) throw new Error("not read");
  return r.value;
};

describe("a world found only through doors (protocol/01-worlds.md)", () => {
  it("is written only where its maker asks, and read back", () => {
    expect(buildWorldEvent(base).tags.some((t) => t[0] === "discovery")).toBe(false);
    expect(buildWorldEvent({ ...base, discovery: "doors" }).tags).toContainEqual(["discovery", "doors"]);
    expect(buildWorldEvent({ ...base, discovery: "open" }).tags).toContainEqual(["discovery", "open"]);
    expect(read({ ...base, discovery: "doors" }).discovery).toBe("doors");
    // Open, said or not, reads the same: found everywhere.
    expect(read(base).discovery).toBeUndefined();
    expect(read({ ...base, discovery: "open" }).discovery).toBeUndefined();
    expect(discoveryOf(read({ ...base, discovery: "doors" }))).toBe("doors");
    expect(discoveryOf(read(base))).toBe("open");
  });

  it("takes a word it doesn't know as doors, never as found everywhere", () => {
    const odd = buildWorldEvent(base);
    odd.tags.push(["discovery", "hidden"]);
    const r = parseWorldEvent(odd);
    expect(r.ok && r.value.discovery).toBe("doors");
    expect(r.warnings.map((w) => w.code)).toContain("unknown_discovery");
    expect(discoveryOf(odd)).toBe("doors");
    // An empty tag says nothing: open.
    const empty = buildWorldEvent(base);
    empty.tags.push(["discovery"]);
    const e = parseWorldEvent(empty);
    expect(e.ok && e.value.discovery).toBeUndefined();
    expect(discoveryOf(empty)).toBe("open");
  });

  it("reads an announcement's own tags as it reads the parsed world", () => {
    const ev = signed({ ...base, discovery: "doors" });
    expect(discoveryOf(ev)).toBe("doors");
    expect(discoveryOf(signed(base))).toBe("open");
    expect(discoveryOf(null)).toBe("open");
  });

  it("is left out where worlds are gathered, and shown where someone is led to it", () => {
    const doors = read({ ...base, discovery: "doors" });
    const open = read(base);
    for (const through of GATHERED_THROUGH) {
      expect(findable(doors, through)).toBe(false);
      expect(findable(open, through)).toBe(true);
    }
    for (const through of LED_THROUGH) expect(findable(doors, through)).toBe(true);
    // A list: by its own key, shown; by anyone else's, left out.
    expect(findable(doors, { list: getPublicKey(TEST_KEY_1) })).toBe(true);
    expect(findable(doors, { list: getPublicKey(TEST_KEY_2) })).toBe(false);
    expect(findable(open, { list: getPublicKey(TEST_KEY_2) })).toBe(true);
    // An announcement as relays give it, by its signer.
    const ev = signed({ ...base, discovery: "doors" });
    expect(findable(ev, { list: ev.pubkey })).toBe(true);
    expect(findable(ev, "feed")).toBe(false);
  });

  it("is the one filter every gatherer uses: the rest kept, in their order", () => {
    const one = read({ ...base, d: "one" });
    const two = read({ ...base, d: "two", discovery: "doors" });
    const three = read({ ...base, d: "three" });
    expect(gathered([one, two, three], "search").map((w) => w.d)).toEqual(["one", "three"]);
    expect(gathered([one, two, three], "saved").map((w) => w.d)).toEqual(["one", "two", "three"]);
    // Things that carry their world, and one with none to read (kept: nothing says doors).
    const rows = [{ w: two }, { w: null }, { w: one }];
    expect(gathered(rows, "feed", (r) => r.w)).toEqual([{ w: null }, { w: one }]);
  });
});
