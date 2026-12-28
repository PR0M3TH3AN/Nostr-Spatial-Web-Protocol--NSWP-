// A world that is held to its packed size: its private file has 26 at its beginning, which Forges from before refuse by name.
// This Forge reads one, and writes none.
import { expect, test, vi } from "vitest";
import { account, signer } from "./worlds-page.js";
import { fromFile, fromPrivate, id, MAX_BYTES, metadata, pack, PACKED_BYTES, PACKED_FORMAT, PRIVATE_BYTES, privateFile, thumbnail, unpack } from "../src/library.js";
import { stampOf } from "../src/lasting-table.js";
import { Lasting } from "../src/stream-state.js";
import { needsNewer, newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";

vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
const { Cloud } = await import("../src/cloud.js");
const text = (b: Uint8Array) => new TextDecoder().decode(b), bytes = (s: string) => new TextEncoder().encode(s);
async function doc(strokes: number) {
  const recipe = normalize({ ...newRecipe(5), edits: Array.from({ length: strokes }, (_, i) => ({ id: i + 1, op: "dig" as const, radiusMm: 1500, pointsMm: Array.from({ length: 8 }, (_, p) => [((i * 7 + p) % 60 - 30) * 1000, 0, ((i * 3) % 60 - 30) * 1000] as [number, number, number]) })) }), world = id();
  const made = (await Lasting.open(recipe, undefined, { name: "Robin", kind: "person" }, false, world)).table(recipe);
  return { info: metadata({ world, root: await stateRoot(recipe), name: "Large", parent: null, date: 1_700_000_000_000, seed: recipe.seed, count: strokes, thumb: thumbnail([]) }), recipe, made };
}
/** As a later Forge writes it: the number at the beginning says how it is counted, the recipe's own what is in it. */
const packed = (file: Uint8Array) => bytes(text(file).replace(/^(\{"format":"[^"]*","table":)\d+/, "$1" + PACKED_FORMAT));

test("a private file with 26 in front opens, with its world as it was", async () => {
  const d = await doc(3), file = packed(privateFile(d)), got = await fromPrivate(file);
  expect(text(file).slice(0, 60)).toContain('"table":26,');
  expect([got.recipe, got.made]).toEqual([d.recipe, d.made]);
  expect(await stampOf(got.recipe, got.made)).toBe(await stampOf(d.recipe, d.made));
  // What stands there today is refused by its number, by every Forge from before.
  expect(needsNewer({ format: PACKED_FORMAT })).toBe(true);
  // This one writes the number it always wrote.
  expect(text(privateFile(d)).slice(0, 60)).not.toContain('"table":26,');
});

test("longer than any other save unpacked: with the number it opens, without it, or past its own limit, it doesn't", async () => {
  const d = await doc(3), file = privateFile(d), pad = (f: Uint8Array, to: number) => { const out = new Uint8Array(to).fill(32); out.set(f); return out; };
  const over = PRIVATE_BYTES + 1000;
  await expect(fromPrivate(pad(file, over))).rejects.toThrow("Too large for this Forge version.");
  expect((await fromPrivate(pad(packed(file), over))).recipe).toEqual(d.recipe);
  await expect(fromPrivate(pad(packed(file), PACKED_BYTES + 1))).rejects.toThrow("Too large for this Forge version.");
  // A file anybody could have made has no such place.
  await expect(fromFile(pad(packed(file), MAX_BYTES + 1))).rejects.toThrow("Too large for this Forge version.");
});

test("the account's own save of such a world: read whole, and known to have names", async () => {
  account.reset();
  const d = await doc(3), file = packed(privateFile(d)), long = new Uint8Array(PRIVATE_BYTES + 5000).fill(32);
  long.set(file);
  const put = (first: string) => account.write("fg-v-" + id(), JSON.stringify({ format: "forge-chunks/1", first, ids: [] })).id, cloud = new Cloud(signer as any);
  const event = put(await pack(long, PACKED_BYTES));
  expect((await cloud.exact(event)).recipe).toEqual(d.recipe);
  expect(await cloud.tableOf(event)).toBe("there");
  // The same length under any other number stays refused, before it is unpacked whole.
  const other = new Uint8Array(PRIVATE_BYTES + 5000).fill(32);
  other.set(privateFile(d));
  await expect(cloud.exact(put(await pack(other, PACKED_BYTES)))).rejects.toThrow();
  expect((await unpack(await pack(long, PACKED_BYTES), PACKED_BYTES)).length).toBe(long.length);
  expect(recipeText(d.recipe).length).toBeLessThan(MAX_BYTES);
});
