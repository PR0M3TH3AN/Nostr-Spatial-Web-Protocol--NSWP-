// A world's own lists of the items it takes (item-lists.ts; protocol/17-items.md, "A world's lists"): what
// `nswp sign-world` and the builds refuse to sign or build. What a reader takes from the lists, and whether a world
// takes an item, are held in vectors/items.json and vectors/world-events.json.
import { describe, expect, it } from "vitest";
import { itemListsIssue, ITEMS_LISTED_MOST, itemsWords } from "../src/index.js";

const MAKER = "a".repeat(64);
const OTHER = "b".repeat(64);
const blaster = `37303:${MAKER}:dart-blaster`;

describe("a world's lists as its maker writes them", () => {
  it("are fine left out, or as lists of items and makers within the most", () => {
    expect(itemListsIssue({})).toBeNull();
    expect(itemListsIssue({ items_only: [MAKER, `37303:${OTHER}:lantern`], items_refused: [blaster] })).toBeNull();
    expect(itemListsIssue({ items_refused: Array.from({ length: ITEMS_LISTED_MOST }, (_, i) => `37303:${OTHER}:thing-${i}`) })).toBeNull();
  });

  it("are refused too long, not a list, or with an entry that is neither an item nor a maker", () => {
    expect(itemListsIssue({ items_refused: Array.from({ length: ITEMS_LISTED_MOST + 1 }, (_, i) => `37303:${OTHER}:thing-${i}`) })).toMatch(/names 65; a world's list of items may name at most 64/);
    expect(itemListsIssue({ items_only: MAKER })).toMatch(/must be a list/);
    expect(itemListsIssue({ items_only: [MAKER, "every-item", MAKER.toUpperCase()] })).toMatch(/^2 entries .* aren't an item's coordinate/);
  });

  it("never refuse what the world offers itself, by its lists or by its rule", () => {
    expect(itemListsIssue({ items_offered: [blaster], items_refused: [blaster] })).toMatch(/it offers .*dart-blaster in "items_offered", which its own "items" rule or lists refuse/);
    expect(itemListsIssue({ items_offered: [blaster], items_only: [OTHER] })).toMatch(/A world can't offer what it refuses/);
    expect(itemListsIssue({ items: "none", items_offered: [blaster] })).toMatch(/A world can't offer what it refuses/);
    expect(itemListsIssue({ items_offered: [blaster], items_only: [MAKER] })).toBeNull();
  });

  it("put the door's words on it, the same everywhere", () => {
    expect(itemsWords({ items_refused: [blaster] })).toBe("Only some items here");
    expect(itemsWords({ items: "none", items_refused: [blaster] })).toBe("No items here");
    expect(itemsWords("allowed")).toBeNull();
  });
});
