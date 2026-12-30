// Made by assets/gloves/build/to_kit.py in our art repository, from a fit of each glove against the item's real mesh. Don't edit by hand.
import type { HandLook, ItemHold, Worn } from "./own-hands-pose.js";

/** What each number of `HandPose.bends` turns, in degrees: a finger's bend at the knuckle, sideways there, and its two other bends; the thumb's root three ways. */
export const BENDS = ["index.bend", "index.side", "index.mid", "index.end", "middle.bend", "middle.side", "middle.mid", "middle.end", "ring.bend", "ring.side", "ring.mid", "ring.end", "pinky.bend", "pinky.side", "pinky.mid", "pinky.end", "thumb.bend", "thumb.side", "thumb.roll", "thumb.mid", "thumb.end"] as const;

/** Where a wrist bends, along the hand from its joint (m), and how far at most (degrees). */
export const WRIST = { at: -0.007, most: 62 } as const;

/** How the jacket's sleeve is worn over each hand: slid along the arm from there (m), and its cuff's width. */
export const WORN: Record<HandLook, Worn> = {
  work: { slide: 0.009, wide: 0.96 },
  bulky: { slide: 0.037, wide: 0.86 },
  bare: { slide: -0.031, wide: 0.84 },
};

/** The way each arm goes from its wrist to its elbow, before the eye (across, up, back; m), for a thing held at the right. */
export const ELBOWS = { main: [0.09, -0.3, 0.17], front: [-0.16, -0.4, 0.18] } as const;

/** Every item that hands were fitted to, known by its size and where its description says it is held. */
export const HOLDS: readonly ItemHold[] = [
  {
    name: "rifle", size: [0.098, 0.275, 0.882], grips: [[0.036, 0.087, 0.221], [0.005, 0.155, -0.075]],
    rods: [{ from: [0.005, 0.19, -0.27], to: [0.005, 0.165, 0.32], thick: 0.027 }, { from: [0.005, 0.115, 0.205], to: [0.005, 0.045, 0.245], thick: 0.017 }],
    looks: {
      work: {
        grip: { at: [0.07944, 0.07237, 0.27451], turn: [-0.038998, 0.226727, -0.631084, 0.740815], bends: [-20, -4.6, 0, 1.9, 52.3, 8.3, 67.5, 39.2, 59.3, -0, 39.8, 37.4, 59.6, 0, 27.4, 41.5, 9.4, 26, 48.4, 33.5, 46.3] },
        trigger: { at: [0.07944, 0.07237, 0.27451], turn: [-0.038998, 0.226727, -0.631084, 0.740815], bends: [-20, -9.7, 48.8, 63.4, 52.3, 8.3, 67.5, 39.2, 59.3, -0, 39.8, 37.4, 59.6, 0, 27.4, 41.5, 9.4, 26, 48.4, 33.5, 46.3] },
        fore: { at: [0.02584, 0.12, -0.0294], turn: [0.396841, -0.008162, 0.9069, 0.141363], bends: [37.6, -1.6, 37.2, 23.9, 48.1, -0, 40.4, 25.1, 52.7, 1.7, 36.9, 18.2, 40.4, 0.7, 58, 27.3, 10.3, 29, 48.7, 2.5, 55] },
      },
      bulky: {
        grip: { at: [0.08119, 0.07719, 0.27788], turn: [-0.059434, 0.20759, -0.650512, 0.728154], bends: [-20, 5.7, 0, 0, 42.7, 12, 64.2, 44.6, 51.6, 1.2, 46.3, 38.4, 47.6, -12, 30.2, 36.3, 12.3, 30.1, 41.4, 30.5, 42.9] },
        trigger: { at: [0.08119, 0.07719, 0.27788], turn: [-0.059434, 0.20759, -0.650512, 0.728154], bends: [-20, -8, 43.9, 56.1, 42.7, 12, 64.2, 44.6, 51.6, 1.2, 46.3, 38.4, 47.6, -12, 30.2, 36.3, 12.3, 30.1, 41.4, 30.5, 42.9] },
        fore: { at: [0.01944, 0.11914, -0.0314], turn: [0.358497, -0.022055, 0.926687, 0.110654], bends: [32.9, 4.1, 37.6, 24.4, 46.8, 4.7, 38.3, 23.6, 49.9, 3.3, 41.3, 19, 45.1, -2.6, 48.8, 28.4, -9.8, 33.3, 30.7, 37.4, 11.3] },
      },
      bare: {
        grip: { at: [0.06604, 0.07008, 0.2801], turn: [0.063433, 0.184769, -0.598778, 0.776725], bends: [-13.6, -4.8, 11.5, 11.3, 65.3, -11.4, 64, 42.6, 73.5, -0, 39.9, 39.9, 74.3, -0, 24.9, 33.7, 2.4, 21.4, 49.4, 35.2, 64.1] },
        trigger: { at: [0.06604, 0.07008, 0.2801], turn: [0.063433, 0.184769, -0.598778, 0.776725], bends: [-13.1, -12, 62.1, 35.6, 65.3, -11.4, 64, 42.6, 73.5, -0, 39.9, 39.9, 74.3, -0, 24.9, 33.7, 2.4, 21.4, 49.4, 35.2, 64.1] },
        fore: { at: [0.03021, 0.12236, -0.03074], turn: [0.401196, -0.044732, 0.911638, 0.07718], bends: [39.4, -2.7, 44.6, 26.5, 53.2, -0, 44.5, 27.3, 57.3, 2, 39.3, 22.9, 56, 7.8, 37.4, 21.7, -19.2, 22.9, 17.2, 55, -2.3] },
      },
    },
  },
];
