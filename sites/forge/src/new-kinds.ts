import { formatNeeded } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";
import { beyondUsual, onTallMaps, usual, type Heights } from "./heights.js";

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
/** Format 22 has been read by the live Forge since 24 December 2026. */
export const wallMaterials: { open: boolean } = { open: true };
export const entranceSizes: { open: boolean } = { open: true };
export const tooNew = (studio?: Studio) => !newKinds.open && formatNeeded(studio) > 12;
export const comingNext = "The new plants and the rolling sea are only in Palm Bay for now. They come to your own worlds with the next update.";

/** Drawing on a wall and pulling the shape out or in. Format 32 has been read by the live Forge since 28 December 2026. */
export const faceCuts: { open: boolean } = { open: true };
/** Formats 33 and 34 are read everywhere. Only --fittings enables new pieces. */
declare const __roomFittings:boolean;
export const roomFittings={open:typeof __roomFittings!=="undefined"&&__roomFittings};
declare const __buildMode:boolean;
const inBuild=typeof __buildMode!=="undefined"&&__buildMode;
/** A room's own share of it, its trim, pieces and floors, is open in Build too. The examples, furniture and store aren't. */
export const roomParts={get open(){return roomFittings.open||inBuild;}};
/**
 * Arches, circles, slanted and bent outlines, and round tops for doors and windows. Format 52 is read everywhere. Only --shapes
 * makes them, for one release, so that the Forge we would go back to reads them.
 */
declare const __shapes:boolean;
export const roundShapes={open:typeof __shapes!=="undefined"&&__shapes};
/** Pieces that stand by themselves and aren't boxes. Only --free-shapes makes them until the live Forge reads format 59. */
declare const __freeShapes:boolean;
export const freeShapes={open:typeof __freeShapes!=="undefined"&&__freeShapes};
/**
 * Water at the height of the ground on tall maps, above 24 m or below -8 m (format 49). It stayed closed for one release, so
 * that the Forge we would go back to reads it.
 */
export const highWater: { open: boolean } = { open: true };
/** Ponds that open into the water they touch, and whose bank slopes up into a hillside. Format 49, closed for one release as well. */
export const openBanks: { open: boolean } = { open: true };
/**
 * Models, effects, decals, signs, volumes and the entrance above 24 m or below -8 m on tall maps (format 51). Closed for one release,
 * so that the Forge we would go back to reads it: only --any-height opens it.
 */
declare const __anyHeight: boolean;
export const anyHeight = { open: typeof __anyHeight !== "undefined" && __anyHeight };
const can = { model: "Models can stand", effect: "Effects can stand", decal: "Decals can be", sign: "Signs and buttons can hang", volume: "Doors and volumes can reach", entrance: "The entrance can be" };
/**
 * Why a change that puts something so high or so low waits for the next release. A world that has such things already takes more of
 * them. On a map that isn't tall nothing waits: that is as high as things ever stand there.
 */
export function tooHigh(next: Studio, was: Studio | undefined, tall: boolean): string | undefined {
  const there = tall && (anyHeight.open || beyondUsual(was)) ? undefined : beyondUsual(next);
  return there && can[there.what] + (there.low ? " no lower than -8 m" : " up to 24 m high") + (tall ? " for now." : ".");
}
/** Between which heights the tools offer to put things in this world. */
export const heightsFor = (tall: boolean, s?: Studio): Heights => tall && (anyHeight.open || beyondUsual(s)) ? onTallMaps : usual;
