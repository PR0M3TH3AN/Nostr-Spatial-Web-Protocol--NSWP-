import type { ChrAnchor } from "./character-level-data.js";
import type { QuestScene } from "./quest-stops.js";
import { rangerPresets } from "./ranger.js";
import type { Scene, Speaker } from "./story-data.js";
import { normalize } from "./voxel/recipe.js";
import { studio } from "./voxel/studio.js";

const SEVEN = 1, MARLOW = 2;
/** Seven and Marlow, who disagree about a reading, a few steps ahead of whoever comes in. */
export function labScene(): QuestScene {
  const cast: ChrAnchor[] = [
    { id: SEVEN, who: "robot", x: -900, y: 0, z: 4000, turn: 90, size: 100, mode: "stay", ring: 3000 },
    { id: MARLOW, who: "tobin", x: 900, y: 0, z: 4000, turn: 270, size: 100, mode: "stay", ring: 3000 },
  ];
  const speakers: Speaker[] = [{ id: SEVEN, name: "Seven", voice: { ...rangerPresets.feminine } }, { id: MARLOW, name: "Marlow", voice: { ...rangerPresets.masculine } }];
  const lab: Scene = { id: 1, at: SEVEN, when: "near", lines: [
    { id: 1, by: SEVEN, to: MARLOW, text: "The reading is too high." },
    { id: 2, by: MARLOW, to: SEVEN, text: "The reading is fine." },
    { id: 3, by: MARLOW, text: "Finally. Hold this." },
    { id: 4, by: SEVEN, to: MARLOW, text: "Doctor, I would advise against…" },
  ] };
  return { recipe: normalize({ seed: 7, terrain: { baseMm: 0, heightMm: 0 }, studio: { ...studio(), entities: [{ id: "main-entrance", kind: "spawn", x: 0, z: 10000, yaw: 0 }], cast, scenes: [lab], speakers } }) };
}
