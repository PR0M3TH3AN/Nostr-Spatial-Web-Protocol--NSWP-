import type { PlateSettings } from "./plate-fracture.js";

// Local experiment. Damage and test controls never change an authored world.
export type PlateOptions = PlateSettings & {
  enabled: boolean; thickness: number; secondary: boolean; persistent: boolean;
};
export const plateOptions: PlateOptions = {
  enabled: false, thickness: 6, strength: 65, density: 55, adhesion: 70,
  secondary: true, persistent: true, seed: 312,
};
export function breakableGlass() { return plateOptions.enabled; }
