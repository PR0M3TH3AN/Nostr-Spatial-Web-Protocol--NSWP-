import { lightBaseline } from "./address.js";

/**
 * Work that a wall's pixel is spared, each by itself, for the trial that holds it against the longer way (trials/forge-pixel-work.mjs).
 * The picture is the same either way. Nobody switches these while a room is shown: the programs are made with them.
 */
export const pixelWork = {
  /** Finished rooms only. The image comparison can recompile with the old work in the same frame. */
  lightSavings: !lightBaseline,
  /** Stop at an exact zero after the joint fade or the last adjustment of the finish. */ fades: true,
  /** A finish's numbers are read once for each corner of a wall instead of in every pixel. */ finishRows: false,
  /** The same for the lamp of the room a wall stands in. */ lampRows: false,
  /** The four points of a drawn tile around a pixel come in one read, and its smaller size is read only where it shows. */ tileReads: true,
  /** What a place doesn't use goes out of its walls' programs (light-programs.ts): mirrors, */ mirrorsOut: true,
  /** a finish's own pictures, */ mapsOut: true,
  /** planning lines, */ linesOut: true,
  /** and the dearer kind of close-up detail where the cheaper one is chosen. */ cheapOut: true,
  /** Which way a wall's pattern runs on the screen is worked out once, for its holes, its grain and its finish, and nothing of it is kept
   *  while the lamps are worked out. A chip draws fewer pixels at a time the more numbers each of them keeps. */ oneFrame: true,
  /** Where a room's light was finished ahead of time, nobody asks the map of roofs how far inside a pixel is. */ fieldSkip: true,
};

/**
 * What a wall's corners bring along with both, and some to spare. A driver may give every name a vector of its own: 25 in the guard room with all of
 * it on and a pattern of its own, 18 if it packs them. trials/forge-headset-limits.mjs counts them at every stop of the tour and fails above this.
 */
export const needs = 28;
/** A Quest or a computer hands about thirty vectors from corners to pixels, some phones fifteen. Those with fewer read in every pixel, as before. */
export function cornersCarry(vectors: number | undefined) { device = vectors; pixelWork.finishRows = pixelWork.lampRows = (vectors ?? 0) >= needs; }
/** What the device said it hands on. */
let device: number | undefined;
/** Which of the two ways this device's walls go, for whoever measures it: nobody can see it in the picture. */
export const wallsRead = () => ((device ?? 0) >= needs ? "Walls · quick reading" : `Walls · slow reading (${device === undefined ? "not known" : device + " of " + needs})`);
