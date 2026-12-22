import { formatNeeded } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

/**
 * The grown plants and the rolling sea are read by this Forge, but for one release only our own Palm Bay has them.
 * If that release has to be taken back, the Forge before it reads worlds up to format 12, and a world planted in the
 * meantime wouldn't open. Turn this on once a Forge that reads them is the one we would go back to.
 */
export const newKinds: { open: boolean } = { open: false };
export const tooNew = (studio?: Studio) => !newKinds.open && formatNeeded(studio) > 12;
export const comingNext = "The new plants and the rolling sea are only in Palm Bay for now. They come to your own worlds with the next update.";
