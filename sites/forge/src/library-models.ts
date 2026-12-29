import { counter, hearth, table } from "./agent-tavern.js";
import { seat, stone } from "./agent-camp.js";
import { assetId } from "./studio-assets.js";
import { lantern, type Model } from "./studio-model.js";
import { nameOf } from "./studio-names.js";
import { onShelf } from "./studio-limits.js";

/** Ready pieces for the Library, all in the page itself. `scale` in percent: as large as the real thing. */
export type Piece = { id: string; title: string; tags: string; scale: number; picture: string; load(): Model | Promise<Model> };

// These have parts of at most 60 cm and the first five finishes, so every Forge that is out reads them. A slope of roof
// and a length of chimney are drawn the same way, but nothing puts them on top of a house yet.
const small: Piece[] = ([
  { id: "table", title: "Trestle table", tags: "furniture dining desk wood", scale: 230, load: () => table },
  { id: "seat", title: "Oak seat", tags: "furniture chair stool bench wood", scale: 100, load: () => seat },
  { id: "hearth", title: "Stone fireplace", tags: "furniture hearth chimney stove mantel", scale: 300, load: () => hearth },
  { id: "lantern", title: "Lantern", tags: "lamp light brass prop", scale: 100, load: lantern },
  { id: "counter", title: "Oak counter", tags: "furniture bar shop kitchen pub wood", scale: 215, load: () => counter },
  { id: "rock", title: "River rock", tags: "stone boulder prop", scale: 100, load: () => stone },
] satisfies Omit<Piece, "picture">[]).map((p) => ({ ...p, picture: "own-" + p.id }));

/**
 * The forty pieces of furniture. Their larger parts and their finishes need world format 35, which older pages can't open,
 * so they come only with `--library-furniture`: one release after the Forge that reads them is out.
 */
const shelved = (): Piece[] => onShelf.map(({ id, hash, title, tags }) => ({
  id, title, tags, scale: 100, picture: id,
  async load() {
    const answer = await fetch(new URL("./shelf/" + id + ".json", document.baseURI), { credentials: "omit", signal: AbortSignal.timeout(8000) });
    if (!answer.ok) throw Error("This piece couldn't be opened. Try again.");
    const model = await answer.json() as Model;
    if (assetId(model) !== hash) throw Error("This piece couldn't be opened. Reload the page and try again.");
    return model;
  },
}));

// With the real furniture there, the plain table, seat, fireplace, counter and lantern would be second-best twins.
export const pieces = (): Piece[] => onShelf.length ? [...shelved(), ...small.filter((p) => p.id === "rock" || p.id === "hearth")] : small;

/** What a placed model is called: the name it got in the Studio, or the one it has in the Library. */
export const titleOf = (model: Model) => nameOf(model) || small.find((p) => assetId(p.load() as Model) === assetId(model))?.title || "Model";

/** Why a level can't take one more of this, or nothing. */
export function noRoom(models: readonly { hash: string; poses: readonly unknown[] }[] | undefined, model: Model): string | undefined {
  const all = models ?? [];
  if (all.reduce((n, a) => n + a.poses.length, 0) >= 64) return "This level holds 64 models already. Remove one first.";
  if (all.length >= 8 && !all.some((a) => a.hash === assetId(model)))
    return "This level holds eight different models already. Use one of those again, or remove all copies of one.";
  return undefined;
}
