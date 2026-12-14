import { normalize, stateRoot, newRecipe, type Recipe } from "./voxel/recipe.js";

export interface Opening {
  recipe: Recipe;
  from: "new" | "root" | "last" | "recipe" | "seed" | "recovery";
  refused?: string;
}

/** Both explicit and last-used roots must match. A recovery view must not replace the last good save. */
export async function opening(location: URL): Promise<Opening> {
  try {
    const q = location.searchParams;
    let root = q.get("root");
    const file = q.get("recipe");
    const seed = q.get("seed");
    if (root === null) {
      if (file !== null) {
        const url = new URL(file, location);
        if (url.origin !== location.origin) throw Error("Different site");
        const response = await fetch(url, { redirect: "error" });
        if (!response.ok) throw Error("Missing recipe");
        return { recipe: normalize(await response.json()), from: "recipe" };
      }
      if (seed !== null) return { recipe: newRecipe(Number(seed) >>> 0), from: "seed" };
      root = localStorage.getItem("forge:last");
      if (root === null) return { recipe: newRecipe(1), from: "new" };
    }
    if (!/^[0-9a-f]{64}$/.test(root)) throw Error("Invalid hash");
    const text = localStorage.getItem(`forge:${root}`);
    if (!text) throw Error("Missing save");
    const recipe = normalize(JSON.parse(text));
    if ((await stateRoot(recipe)) !== root) throw Error("Hash mismatch");
    return { recipe, from: q.has("root") ? "root" : "last" };
  } catch {
    return { recipe: newRecipe(1), from: "recovery", refused: "Couldn't verify the world. Showing a temporary landscape. Editing starts a new save." };
  }
}
