import { formatNeeded } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

/**
 * The grown plants and the rolling sea. For one release only our own Palm Bay had them, so that the Forge we would go
 * back to reads them: that is build @WAYBACK@ of 2026-12-22, which reads worlds up to format 14.
 */
export const newKinds: { open: boolean } = { open: true };
export const tooNew = (studio?: Studio) => !newKinds.open && formatNeeded(studio) > 12;
export const comingNext = "The new plants and the rolling sea are only in Palm Bay for now. They come to your own worlds with the next update.";
