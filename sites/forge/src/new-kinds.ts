import { formatNeeded } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";

/**
 * The grown plants and the rolling sea. For one release only our own Palm Bay had them, so that the Forge we would go
 * back to reads them: that is build c59d5a9d of 2026-12-22, which reads worlds up to format 14.
 */
export const newKinds: { open: boolean } = { open: true };
/**
 * The waves' own direction and the steepness of their crests (format 15). They stayed closed for one release, so that the
 * Forge we would go back to reads them: that is build eb8cd487 of 2026-12-23, which reads worlds up to format 15.
 */
export const waveSettings: { open: boolean } = { open: true };
/**
 * Strokes that keep rivers, lakes and the sea joined (format 16), rivers that open at their mouths (format 17), and the row
 * that mends an older world with both. They stayed closed for one release, so that the Forge we would go back to reads
 * them: that is build 8a6d9c05 of 2026-12-23, which reads worlds up to format 17.
 */
export const waterJoins: { open: boolean } = { open: true };
/**
 * The rows that give one wall, floor or ceiling a material of its own (format 22). Closed until a Forge that reads that
 * format has been live for one release.
 */
export const wallMaterials: { open: boolean } = { open: false };
/** Tools that give a room's entrance a size of its own (format 22). There is no row for it yet; one waits for this, too. */
export const entranceSizes: { open: boolean } = { open: false };
/**
 * New strokes are counted by the strip they brushed, and a world may hold ten times as much. Closed until a Forge that opens
 * such worlds has been live for one release: older pages stay open for days, and refuse them.
 */
export const moreStrokes: { open: boolean } = { open: false };
export const tooNew = (studio?: Studio) => !newKinds.open && formatNeeded(studio) > 12;
export const comingNext = "The new plants and the rolling sea are only in Palm Bay for now. They come to your own worlds with the next update.";
