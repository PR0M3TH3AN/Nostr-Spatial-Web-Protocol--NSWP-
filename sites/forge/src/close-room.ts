import { Color, Vector3 } from "three";
import type { Damage } from "./damage-shapes.js";
import type { Glow, Puddle } from "./wet-floor.js";
/** What time and somebody with a gun did to the guard room. */
export const guardDamage: readonly Damage[] = [
  // Over the desk, where the long lamp's light runs down the wall.
  { kind: "render", at: [7.2, 1.72, 5.92], normal: [-1, 0, 0], size: [.92, .74], seed: 11 },
  { kind: "chip", at: [7.2, 1.02, 5.42], normal: [-1, 0, 0], size: [.15, .11], turn: .5, seed: 5 },
  // A burst that ran on across the corner to the window.
  ...([[6.55, 1.42, 3], [6.72, 1.50, 8], [6.86, 1.60, 21], [7.05, 1.63, 13], [7.24, 1.76, 34], [7.47, 1.80, 55]] as const).map(([z, y, seed], i): Damage => ({ kind: "bullet", at: [7.2, y, z], normal: [-1, 0, 0], size: [.066 + .011 * (i % 3), .058 + .012 * (i % 2)], seed })),
  ...([[6.95, 1.92, 71], [6.68, 1.99, 72]] as const).map(([x, y, seed]): Damage => ({ kind: "bullet", at: [x, y, 7.7], normal: [0, 0, -1], size: [.075, .07], seed })),
  { kind: "chip", at: [6.42, 1.18, 7.7], normal: [0, 0, -1], size: [.2, .12], turn: -.3, seed: 17 },
  { kind: "crack", at: [3.42, 1.6, 7.7], normal: [0, 0, -1], size: [.62, 1.25], seed: 4 },
  { kind: "crack", at: [4.75, 0, 6.15], normal: [0, 1, 0], size: [1.5, .7], seed: 9, tone: .6 },
  { kind: "chip", at: [4.42, 0, 5.98], normal: [0, 1, 0], size: [.17, .12], turn: 1, seed: 23, tone: .55 },
  // Tiles between the bunk and the locker, where a basin once was.
  { kind: "tiles", at: [5.82, 1.32, 4.3], normal: [0, 0, 1], size: [.7, .8], seed: 6 },
  // Through the painted steel under the vent.
  ...([[5.62, 1.86, 41], [6.02, 1.80, 42]] as const).map(([x, y, seed]): Damage => ({ kind: "bullet", of: "steel", at: [x, y, 4.3], normal: [0, 0, 1], size: [.034, .03], seed })),
];
/** Where the roof lets water in. It lies where the long bulb hangs over it, as seen from the door. */
export const guardPuddles: readonly Puddle[] = [
  { at: [5.02, .0015, 6.62], size: [1.35, .85], turn: .35, seed: 3 },
  { at: [4.2, .0015, 5.6], size: [.5, .32], turn: -.6, seed: 7 },
];
/** The long bulb under the ceiling, and the lamp over the bunk. */
export const guardGlows: readonly Glow[] = [
  { from: new Vector3(6.24, 2.735, 5.52), to: new Vector3(6.24, 2.735, 6.62), thick: .045, color: new Color(1, .84, .6), strength: 7 },
];
