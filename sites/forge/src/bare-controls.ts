import type { Growth } from "./growth.js";

/**
 * What a winter tree has besides an ordinary design (world format 53): how crooked and how bare it is, a split trunk, a broken top, vines that hang from it,
 * and a few habits of their own. Every Forge reads, keeps and draws them. No tool here makes one yet.
 */
export const habit = { pole: 1, hinged: 2, fallen: 3, brush: 4 } as const;
export const winterControls = { winterForm: [0, 4, 0], gnarled: [0, 100, 0], bare: [0, 100, 0], splitStem: [0, 100, 0], brokenTop: [0, 100, 0], hangingVines: [0, 100, 0] } as const;
const keys = Object.keys(winterControls) as (keyof typeof winterControls)[];
export const hasWinter = (f?: Growth) => !!f && keys.some((k) => !!f[k]);
/**
 * A low plant may be as small as a snowdrop or as high as a hazel (percent of a metre; the tools offer 30 to 180 until these worlds may be written).
 * 53 as well, read and drawn only.
 */
export const lowHeight = [5, 400] as const;
/**
 * A conifer built as it grows: boughs in whorls round a straight stem, with whole sprays of needles on them. Only these kinds have one: Norway Spruce,
 * European Silver Fir and Scots Pine. 53 as well. This Forge reads and keeps it, and draws the kind as before; the drawing comes with the next one.
 */
export const whorled = [36, 225, 5] as const;
/** Needs world format 53. */
export const needs53 = (f?: Growth) => hasWinter(f) || !!f?.whorled || (f?.height ?? 100) < 30 || (f?.height ?? 100) > 180;
/** Drawn as bare wood and twigs. The others keep their leaves, and are only bent or hung with vines. */
export const winterCrown = (f?: Growth) => !!f?.winterForm || !!f?.splitStem || !!f?.brokenTop || (f?.bare ?? 0) >= 65;
/** The two woody thickets that may be bare in the layer of low plants. */
const thickets = [275, 1668];
export function checkWinter(tree: boolean, f: Growth) {
  if (f.whorled && !(tree && (whorled as readonly number[]).includes(f.model ?? 0))) throw Error("Choose a spruce, a fir or a pine for whorled boughs.");
  if (!hasWinter(f)) return;
  if (f.splitStem && !tree) throw Error("Choose a tree to split its trunk.");
  if (f.winterForm && (f.winterForm === habit.fallen || f.winterForm === habit.brush) === tree) throw Error("Choose the matching layer for this winter plant.");
  if (!tree && !thickets.includes(f.model ?? 101)) throw Error("Choose a tree or a woody thicket.");
}
