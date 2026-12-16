// The tags a signer writes itself for an item (vectors/items.json, `building`): BitLogin's `item` ask tests against
// these without @nswp/core. Here, the kit's own builder against them, and that every one built is read back whole.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildItem, finalizeEvent, parseItem, type ItemInput } from "../src/index.js";

const vectors = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/items.json"), "utf8")) as {
  building: { name: string; input: Record<string, unknown>; maker?: string; expect: string[][] | null }[];
};
const KEY = new Uint8Array(32).fill(7);

describe("an item's tags as its description is built (vectors/items.json, building)", () => {
  it("has a hat, a blaster with everything, one out of order and one refused", () => {
    expect(vectors.building.map((b) => b.name)).toEqual(["a_plain_item", "a_hat", "the_lantern", "a_dart_blaster", "its_own_order", "refused", "for_sale_through_a_platform", "for_sale_for_good", "a_sale_with_no_platform", "a_sale_that_leaves_the_maker_nothing"]);
  });

  for (const b of vectors.building) {
    it(`${b.name}: buildItem writes exactly these tags`, () => {
      const made = buildItem({ ...(b.input as unknown as ItemInput), now: 1794430800, ...(b.maker ? { maker: b.maker } : {}) });
      expect(made?.tags ?? null).toEqual(b.expect);
      if (!made) return;
      expect(made.kind).toBe(37303);
      expect(made.content).toBe("");
      // Signed and read back: the same item, nothing lost on the way.
      const item = parseItem(finalizeEvent(made, KEY));
      expect(item?.d).toBe(b.input.d);
      expect(item?.model).toEqual(b.input.model);
      // A thing for sale: its maker's share under the key named, the key that signs it.
      if (b.maker) expect(made.tags.some((t) => t[0] === "nswp:share" && t[1] === b.maker && t[3] === "maker")).toBe(true);
    });
  }
});
