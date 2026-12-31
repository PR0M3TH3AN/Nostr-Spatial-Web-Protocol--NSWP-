// Build only. The page gets the index and loads one checked drawing at a time.
import { equipmentShelf } from "./src/guard-things.js";
import { describe, shelf, type Category } from "./src/store-shelf.js";
import { cableReel, loadingPallets, windrow, yardLight } from "./src/yard-stock.js";

const yard = [
  ["yard-pallets", "Stacked pallets", "Props", "loading dock shipping wood", loadingPallets],
  ["yard-reel", "Cable reel", "Props", "wire spool wooden drum", cableReel],
  ["yard-light", "Yard light", "Lighting", "outdoor lamp post steel", yardLight],
  ["yard-leaves", "Fallen leaves", "Props", "leaf litter twigs ground autumn", windrow],
] as const satisfies readonly [string, string, Category, string, typeof yardLight][];

export function libraryStock() {
  const outside = yard.map(([id, title, category, words, make]) => {
    const model = make(), { hash, finishes } = describe(model);
    const tags = [title, category, words, ...finishes].join(" ").toLowerCase();
    return { id, title, category, tags, hash, load: () => model };
  });
  return [...shelf(), ...equipmentShelf(), ...outside];
}
