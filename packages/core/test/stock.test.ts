// What a world stocks as a shop (stock.ts): the paid things for which it is paid the place's share when one is bought
// there. Its own list, signed in its announcement beside its lists of the items it takes, and never more than it takes.
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";
import { describe, expect, it } from "vitest";
import { buildWorldEvent, cleanStock, ITEMS_LISTED_MOST, parseWorldEvent, stockIssue, stocks, type WorldInput } from "../src/index.js";

const key = (n: number) => bytesToHex(sha256(utf8ToBytes(`nswp stock test key ${n}`)));
const MAKER = key(1);
const STRANGER = key(2);
const HAT = `37303:${MAKER}:a-hat`;
const OTHER = `37303:${MAKER}:another-hat`;
const LATER = `31337:${MAKER}:a-thing-of-a-kind-to-come`;
const base: WorldInput = { d: "w", title: "W", url: "https://w.example/", previews: [{ url: "https://w.example/p.webp", type: "pano", sha256: "a".repeat(64) }] };

describe("what a world stocks", () => {
  it("is what it names, by the thing or by its maker, of any kind", () => {
    expect(stocks({ stock: [HAT] }, HAT)).toBe(true);
    expect(stocks({ stock: [HAT] }, OTHER)).toBe(false);
    expect([HAT, OTHER, LATER].map((t) => stocks({ stock: [MAKER] }, t))).toEqual([true, true, true]);
    expect(stocks({ stock: [MAKER] }, `37303:${STRANGER}:a-hat`)).toBe(false);
  });

  it("never more than it takes: its rule and its own lists win, and taking is not stocking", () => {
    expect(stocks({ items_refused: [HAT], stock: [MAKER] }, HAT)).toBe(false);
    expect(stocks({ items_only: [OTHER], stock: [MAKER] }, HAT)).toBe(false);
    expect(stocks({ items: "none", stock: [MAKER] }, HAT)).toBe(false);
    expect(stocks({ items: "none", stock: [MAKER] }, LATER)).toBe(true);
    expect(stocks({ items_only: [HAT] }, HAT)).toBe(false);
    expect(stocks({}, HAT)).toBe(false);
  });

  it("skips and counts a malformed entry, never reading it as everything, and leaves out what is past the most", () => {
    expect(cleanStock({ stock: ["a-hat", "37303:not-a-key:a-hat", MAKER, MAKER] })).toEqual({ stock: [MAKER], skipped: 2, over: 0 });
    expect(cleanStock({ stock: "everything" })).toEqual({ stock: [], skipped: 0, over: 0 });
    expect(stocks({ stock: "everything" }, HAT)).toBe(false);
    const many = Array.from({ length: ITEMS_LISTED_MOST + 3 }, (_, i) => key(100 + i));
    expect(cleanStock({ stock: many })).toMatchObject({ skipped: 0, over: 3 });
    expect(stocks({ stock: [MAKER] }, MAKER)).toBe(false);
  });

  it("says what is wrong with it, in words for the world's maker", () => {
    expect(stockIssue({ stock: [HAT, MAKER] })).toBeNull();
    expect(stockIssue({})).toBeNull();
    expect(stockIssue({ stock: "everything" })).toMatch(/must be a list/);
    expect(stockIssue({ stock: Array.from({ length: 65 }, (_, i) => key(i)) })).toMatch(/at most 64/);
    expect(stockIssue({ stock: ["a-hat"] })).toMatch(/1 entry in "stock" isn't/);
    expect(stockIssue({ items: "none", stock: [HAT] })).toMatch(/can't stock what it refuses/);
    expect(stockIssue({ items_refused: [HAT], stock: [HAT] })).toMatch(/can't stock what it refuses/);
  });

  it("is signed in the world's announcement, one tag for each entry, and read back the same, apart from items_only", () => {
    const event = buildWorldEvent({ ...base, stock: [HAT, MAKER] });
    expect(event.tags.filter((t) => t[0] === "stock")).toEqual([["stock", HAT], ["stock", MAKER]]);
    expect(event.tags.some((t) => t[0] === "items-only")).toBe(false);
    const read = parseWorldEvent(event);
    expect(read.ok && read.value.stock).toEqual([HAT, MAKER]);
    expect(read.ok && read.value.items_only).toBeUndefined();
    const odd = parseWorldEvent({ ...event, tags: [...event.tags, ["stock", "not a thing"]] });
    expect(odd.ok && odd.value.stock).toEqual([HAT, MAKER]);
    expect(odd.ok && odd.warnings.map((w) => w.code)).toContain("stock_entry_skipped");
    expect(parseWorldEvent(buildWorldEvent(base)).ok && (parseWorldEvent(buildWorldEvent(base)) as { value: { stock?: unknown } }).value.stock).toBeUndefined();
  });
});
