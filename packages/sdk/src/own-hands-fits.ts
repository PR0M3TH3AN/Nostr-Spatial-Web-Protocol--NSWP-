// Made by assets/gloves/build/to_kit.py in our art repository, from a fit of each glove against the item's real mesh. Don't edit by hand.
import type { HandLook, ItemHold, Worn } from "./own-hands-pose.js";

/** What each number of `HandPose.bends` turns, in degrees: a finger's bend at the knuckle, sideways there, and its two other bends; the thumb's root three ways. */
export const BENDS = ["index.bend", "index.side", "index.mid", "index.end", "middle.bend", "middle.side", "middle.mid", "middle.end", "ring.bend", "ring.side", "ring.mid", "ring.end", "pinky.bend", "pinky.side", "pinky.mid", "pinky.end", "thumb.bend", "thumb.side", "thumb.roll", "thumb.mid", "thumb.end"] as const;

/** How the jacket's sleeve is worn over each hand: slid along the arm (m), its cuff's width, the cuff's share of the arm's turn, the most it turns (degrees). */
export const WORN: Record<HandLook, Worn> = {
  work: { slide: -0.006, wide: 0.96, cuff: 0.3, most: 46 },
  bulky: { slide: 0.022, wide: 0.86, cuff: 0.12, most: 34 },
  bare: { slide: -0.032, wide: 0.84, cuff: 0.25, most: 46 },
};

/** The way each arm goes from its wrist to its elbow, before the eye (across, up, back; m), for a thing held at the right. */
export const ELBOWS = { main: [0.09, -0.3, 0.17], front: [-0.27, -0.24, 0.2] } as const;

/** Every item that hands were fitted to, known by its size and where its description says it is held. */
export const HOLDS: readonly ItemHold[] = [
  {
    name: "rifle", size: [0.098, 0.275, 0.882], grips: [[0.036, 0.087, 0.221], [0.005, 0.155, -0.075]],
    looks: {
      work: {
        grip: { at: [0.07944, 0.07237, 0.27451], turn: [-0.038998, 0.226727, -0.631084, 0.740815], bends: [-20, -4.6, 0, 1.9, 52.3, 8.3, 67.5, 39.2, 59.3, -0, 39.8, 37.4, 59.6, 0, 27.4, 41.5, 9.4, 26, 48.4, 33.5, 46.3] },
        trigger: { at: [0.07944, 0.07237, 0.27451], turn: [-0.038998, 0.226727, -0.631084, 0.740815], bends: [-20, -9.7, 48.8, 63.4, 52.3, 8.3, 67.5, 39.2, 59.3, -0, 39.8, 37.4, 59.6, 0, 27.4, 41.5, 9.4, 26, 48.4, 33.5, 46.3] },
        fore: { at: [0.00385, 0.10331, -0.02777], turn: [0.312329, -0.143812, 0.882518, 0.320829], bends: [9.1, -5.9, 28.4, 17.5, 28.2, -0, 16.7, 18.6, 34.2, 0, 22.1, 21.9, 40.2, 0, 9, 15.1, 22.7, 18.7, -3.5, 16.8, 27.7] },
      },
      bulky: {
        grip: { at: [0.08119, 0.07719, 0.27788], turn: [-0.059434, 0.20759, -0.650512, 0.728154], bends: [-20, 5.7, 0, 0, 42.7, 12, 64.2, 44.6, 51.6, 1.2, 46.3, 38.4, 47.6, -12, 30.2, 36.3, 12.3, 30.1, 41.4, 30.5, 42.9] },
        trigger: { at: [0.08119, 0.07719, 0.27788], turn: [-0.059434, 0.20759, -0.650512, 0.728154], bends: [-20, -8, 43.9, 56.1, 42.7, 12, 64.2, 44.6, 51.6, 1.2, 46.3, 38.4, 47.6, -12, 30.2, 36.3, 12.3, 30.1, 41.4, 30.5, 42.9] },
        fore: { at: [0.01185, 0.09916, -0.03716], turn: [0.31114, -0.190162, 0.916478, 0.164615], bends: [-3.8, -1.8, 52.4, 25.2, 34.1, -3.1, 34.6, 24.2, 48.4, 0.8, 16.9, 16.9, 58, -2.3, 1.7, 2.9, -4.8, -1, -27.1, 38.5, 64.7] },
      },
      bare: {
        grip: { at: [0.06604, 0.07008, 0.2801], turn: [0.063433, 0.184769, -0.598778, 0.776725], bends: [-13.6, -4.8, 11.5, 11.3, 65.3, -11.4, 64, 42.6, 73.5, -0, 39.9, 39.9, 74.3, -0, 24.9, 33.7, 2.4, 21.4, 49.4, 35.2, 64.1] },
        trigger: { at: [0.06604, 0.07008, 0.2801], turn: [0.063433, 0.184769, -0.598778, 0.776725], bends: [-13.1, -12, 62.1, 35.6, 65.3, -11.4, 64, 42.6, 73.5, -0, 39.9, 39.9, 74.3, -0, 24.9, 33.7, 2.4, 21.4, 49.4, 35.2, 64.1] },
        fore: { at: [0.00731, 0.09944, -0.03447], turn: [0.262984, -0.199932, 0.927088, 0.177131], bends: [-10.7, -8.2, 63.6, 28.5, 23.1, 0, 37.2, 30.9, 43.2, 0, 24.5, 24.2, 57.1, 0, 0.6, 11.1, 18.5, 10.6, -6.2, 17.4, 17.9] },
      },
    },
  },
];
