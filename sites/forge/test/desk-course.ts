import { newRecipe, normalize } from "../src/voxel/recipe.js";
import { layout, studio, type Block } from "../src/voxel/studio.js";
import { isExit, type Zone } from "../src/zones.js";

/** Where the flat ground of the course is, in metres. */
export const COURSE_GROUND = 4;
export const at = (type: "floor" | "wall", x: number, z: number, w: number, d: number, bottom: number, top: number): Block =>
  ({ type, x: Math.round((x - w / 2) * 1000), z: Math.round((z - d / 2) * 1000), w: Math.round(w * 1000), d: Math.round(d * 1000), y: Math.round((COURSE_GROUND + bottom) * 1000), h: Math.round((top - bottom) * 1000), thickness: 100, finish: "gray" }) as Block;
/** The same flat ground with other things on it, and with volumes, each on its middle and its bottom over the ground. */
export const yard = (blocks: Block[], zones: Zone[] = []) =>
  normalize({ ...newRecipe(4), terrain: { heightMm: 0 }, edits: [], studio: { ...layout({ ...studio(), surface: "natural", blocks }), zones } });
export const zone = (kind: Zone["kind"], x: number, z: number, w: number, d: number, bottom: number, h: number): Zone =>
  ({ id: "123456789012", kind, x: x * 1000, y: (COURSE_GROUND + bottom) * 1000, z: z * 1000, w: w * 1000, d: d * 1000, h: h * 1000, yaw: 0, channel: 1, ...(isExit(kind) ? { level: "woodland" } : {}) }) as Zone;
/**
 * A flat yard to try moving about in, for the unit tests and the browser trial: things side by side along x, each met
 * by walking north (-z) from z = 6. At x = 0 nothing; -6 a crate 0.7 m high; -10 one of 1.3 m; -14 one of 1.6 m;
 * 6 a passage 1 m high and 4 m long; 12 a thin wall 0.65 m high, which is no floor by name; 18 a thin wall 3 m high; 24 an
 * unseen solid volume 1 m high.
 */
export const course = () => normalize({ ...newRecipe(4), terrain: { heightMm: 0 }, edits: [], studio: { zones: [zone("boundary", 24, 0, 4, 2, 0, 1)], ...layout({ ...studio(), surface: "natural", blocks: [
  at("floor", -6, 0, 3, 3, 0, 0.7),
  at("floor", -10, 0, 3, 3, 0, 1.3),
  at("floor", -14, 0, 3, 3, 0, 1.6),
  at("floor", 6, 0, 3, 4, 1, 1.2),
  at("wall", 12, 0, 3, 0.1, 0, 0.65),
  at("wall", 18, 0, 3, 0.1, 0, 3),
] }) } });
