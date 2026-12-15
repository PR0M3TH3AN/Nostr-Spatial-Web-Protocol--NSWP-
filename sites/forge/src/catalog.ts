// Built-in data only. Catalog IDs identify presets. Recipes store the concrete values
// produced by tools so an author changing presets cannot change earlier saves.
import { canonical, sha256Hex } from "./voxel/canonical.js";
import type { Finish } from "./voxel/studio.js";

export const gridColors = { gray: 0x99a1ab, orange: 0xd56b28 } as const;
export const surfaces = {
  grass: [0.33, 0.47, 0.22],
  rock: [0.42, 0.38, 0.33],
  steep: 0.72,
} as const;

export const choices = {
  snap: [250, 500, 1000, 2000],
  height: [2500, 3000, 3500, 4000, 5000, 6000],
  thickness: [100, 200, 250, 500],
};
type Construction = { snap: number; height: number; thickness: number; finish: Finish };
type ToolPreset =
  | { version: 1; id: string; op: "build"; settings: Construction }
  | { version: 1; id: string; op: "add" | "dig"; radiusMm: number };

export const construction = [
  { version: 1, id: "forge/standard", op: "build", settings: { snap: 500, height: 3000, thickness: 200, finish: "orange" } },
  { version: 1, id: "forge/fine", op: "build", settings: { snap: 250, height: 2500, thickness: 100, finish: "gray" } },
] as const satisfies readonly ToolPreset[];
export const sculpt = {
  add: { version: 1, id: "forge/raise", op: "add", radiusMm: 1500 },
  dig: { version: 1, id: "forge/dig", op: "dig", radiusMm: 1500 },
} as const satisfies Record<string, ToolPreset>;

// A future package selects an existing operation. Never interpret code, URLs or
// unknown fields. Only a previously pinned digest identifies the chosen revision.
export async function readPreset(text: string, expected: string): Promise<ToolPreset> {
  if (text.length > 1024) throw Error("Preset too large.");
  const p = JSON.parse(text);
  const invalid = () => { throw Error("Unsupported tool preset."); };
  if (!p || p.version !== 1 || typeof p.id !== "string" || !/^[a-z][a-z0-9-]{0,31}\/[a-z][a-z0-9-]{0,31}$/.test(p.id))
    return invalid();
  let result: ToolPreset;
  const { version, id, op } = p;
  if (op === "build") {
    const { snap, height, thickness, finish } = p.settings ?? {};
    if (!choices.snap.includes(snap) || !choices.height.includes(height) || !choices.thickness.includes(thickness) ||
        (finish !== "orange" && finish !== "gray")) return invalid();
    result = { version, id, op, settings: { snap, height, thickness, finish } };
  } else if (op === "add" || op === "dig") {
    const { radiusMm } = p;
    if (!Number.isInteger(radiusMm) || radiusMm < 500 || radiusMm > 4000 || radiusMm % 250) return invalid();
    result = { version, id, op, radiusMm };
  } else return invalid();
  const encoded = canonical(result);
  if (canonical(p) !== encoded || await sha256Hex(encoded) !== expected) return invalid();
  return result;
}
