import type { Recipe } from "./voxel/recipe.js";

/** The ground is still the plain gray it came with, whatever stands on it. */
export const stillGray = ({ studio }: Pick<Recipe, "studio">) => !studio || studio.surface === "gray";

type Who = { playing: boolean; /** A visited world, not opened to build. */ published: boolean; team?: { active: boolean; hosting: boolean } };
/**
 * The measured lines are for whoever builds. Makers keep them as they explore their own world while its ground is gray, because there
 * they are what one walks by. Nobody who visits a world, or helps in somebody else's, sees them on a walk.
 */
export const showsLines = (who: Who, recipe: () => Pick<Recipe, "studio">) =>
  !who.playing || (!who.published && !(who.team?.active && !who.team.hosting) && stillGray(recipe()));
