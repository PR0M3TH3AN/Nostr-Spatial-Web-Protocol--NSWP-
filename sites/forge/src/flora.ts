/**
 * Every plant the Forge can grow. Saved worlds hold these names, so none is ever renamed or taken out, and packed
 * rows count by place, so a new one goes in at the end. It also needs a world format of its own (voxel/recipe.ts):
 * that is how an older Forge says it can't open the world.
 */
export type Flora = {
  /** Low plants cover the ground: no trunk, no far crown, and a count of their own. */
  low: boolean;
  /** Metres between two of them under the plant brush. */
  spacing: number;
  /** Metres tall at scale 100, to keep them under a world's ceiling. */
  height: number;
  /** The scale that makes it as tall as a real one. What is planted now starts here; saved plants keep the scale they have. */
  real: number;
  /** Grown by the plant grower (plant-recipe.ts), in metres. The older kinds have shapes of their own. */
  grown?: true;
  /** Metres from the middle that you can't walk through at scale 100, where that is more than one trunk. */
  foot?: number;
  name: string;
  /** What its button says. */
  action: string;
};
export const flora = {
  oak: { low: false, spacing: 2.5, height: 6, real: 340, name: "Oak", action: "Plant oak" },
  pine: { low: false, spacing: 1.8, height: 6, real: 540, name: "Pine", action: "Plant pine" },
  grass: { low: true, spacing: 0.64, height: 0.5, real: 130, name: "Grass", action: "Paint grass" },
  fern: { low: true, spacing: 0.62, height: 0.5, real: 160, name: "Fern", action: "Plant fern" },
  coconut: { low: false, spacing: 5, height: 14, real: 100, grown: true, name: "Coconut palm", action: "Plant coconut palm" },
  treefern: { low: false, spacing: 3, height: 5.4, real: 100, grown: true, name: "Tree fern", action: "Plant tree fern" },
  banana: { low: false, spacing: 2, height: 4, real: 100, grown: true, name: "Banana", action: "Plant banana" },
  swordfern: { low: true, spacing: 0.9, height: 0.9, real: 100, grown: true, name: "Sword fern", action: "Plant sword fern" },
  longgrass: { low: true, spacing: 0.6, height: 0.7, real: 100, grown: true, name: "Long grass", action: "Paint long grass" },
  elephantear: { low: true, spacing: 1.3, height: 1.5, real: 100, grown: true, name: "Elephant ear", action: "Plant elephant ear" },
  bamboo: { low: false, spacing: 3.5, height: 9, real: 100, grown: true, foot: 0.45, name: "Bamboo", action: "Plant bamboo" },
  treeA: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree A", action: "Plant A" },
  treeB: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree B", action: "Plant B" },
  treeC: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree C", action: "Plant C" },
  treeD: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree D", action: "Plant D" },
  treeE: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree E", action: "Plant E" },
  treeF: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree F", action: "Plant F" },
  treeG: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree G", action: "Plant G" },
  treeH: { low: false, spacing: 3.6, height: 10, real: 100, name: "Tree H", action: "Plant H" },
  plantA: { low: true, spacing: 1, height: 1, real: 100, name: "Plant A", action: "Plant A" },
  plantB: { low: true, spacing: 1, height: 1, real: 100, name: "Plant B", action: "Plant B" },
  plantC: { low: true, spacing: 1, height: 1, real: 100, name: "Plant C", action: "Plant C" },
  plantD: { low: true, spacing: 1, height: 1, real: 100, name: "Plant D", action: "Plant D" },
  plantE: { low: true, spacing: 1, height: 1, real: 100, name: "Plant E", action: "Plant E" },
  plantF: { low: true, spacing: 1, height: 1, real: 100, name: "Plant F", action: "Plant F" },
} as const satisfies Record<string, Flora>;
export type Species = keyof typeof flora;
/** The largest scale a world may hold, and the largest there was before plants had real sizes. */
export const maxScale = 1000, oldScale = 250;
/** `size` is in percent of a real plant. */
export const realScale = (kind: Species, size = 100) => Math.min(maxScale, Math.max(20, Math.round((flora[kind].real * size) / 100)));
/** Metres. The limit is for what is built: a tree with a real size may stand taller. */
export const ceiling = (scale: number | undefined, built: number) => ((scale ?? 100) > oldScale ? Math.max(built, 96) : built);
export const isGrown = (kind: Species): boolean => isSpecies(kind) && "grown" in flora[kind];
/** How much taller it is than the first trees at the same scale. Distances for detail count in these. */
export const tallness = (kind: Species) => (isGrown(kind) || kind.startsWith("tree") ? flora[kind].height / 6 : 1);
/** How far its trunk or its stems reach from the middle. An oak in a style has a wider one of its own. */
export const footOf = (kind: Species) => (flora[kind] as Flora).foot ?? 0.16;
export const species = Object.keys(flora) as Species[];
export const isSpecies = (kind: unknown): kind is Species => typeof kind === "string" && Object.hasOwn(flora, kind);
/** A row that has not been checked yet may hold any name. It counts as a tree, and the check refuses it later. */
export const isLow = (kind: Species): boolean => isSpecies(kind) && flora[kind].low;
