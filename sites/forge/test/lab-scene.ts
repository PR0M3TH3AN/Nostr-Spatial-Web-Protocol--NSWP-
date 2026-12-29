// Two characters and the four lines with which the lab scene opens.
import type { ChrAnchor } from "../src/character-level-data.js";
import { rangerPresets } from "../src/ranger.js";
import type { Scene, Speaker } from "../src/story-data.js";

export const SEVEN = 3, MARLOW = 5;
export const cast: ChrAnchor[] = [
  { id: SEVEN, who: "robot", x: -900, y: 0, z: 4000, turn: 90, size: 100, mode: "stay", ring: 3000 },
  { id: MARLOW, who: "tobin", x: 900, y: 0, z: 4000, turn: 270, size: 100, mode: "stay", ring: 3000 },
];
export const speakers: Speaker[] = [
  { id: SEVEN, name: "Seven", voice: { ...rangerPresets.feminine } },
  { id: MARLOW, name: "Marlow", voice: { ...rangerPresets.masculine } },
];
export const lab: Scene = { id: 1, at: SEVEN, when: "near", lines: [
  { id: 1, by: SEVEN, to: MARLOW, text: "The reading is too high." },
  { id: 2, by: MARLOW, to: SEVEN, text: "The reading is fine." },
  { id: 3, by: MARLOW, text: "Finally. Hold this." },
  { id: 4, by: SEVEN, to: MARLOW, text: "Doctor, I would advise against…" },
] };
