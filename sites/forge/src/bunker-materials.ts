import { textures, type FinishLayer, type Noise } from "./environment.js";

/**
 * What the test bunker is made of, in the Forge's own layered finishes: every number here has a slider in the material
 * editor. A building has two finishes only, so all concrete is one and all painted metal is the other. The color of a single
 * piece (its tint) shows wherever the layers leave some of it.
 */
const noise = (pattern: (typeof textures)[number], size: number, seed: number, contrast = 50, warp = 0, rotation = 0, detail = 0): Noise =>
  [textures.indexOf(pattern), size, seed, contrast, warp, rotation, detail];
/** At this size a brick is 2 m wide and 1 m high, and its edges fall on whole metres, where the panels of the cladding have theirs. */
const cast = noise("brick", 400, 0);

/** 16 x 16 points on each square metre: faint mottling, and in the middle the hole of the tie that held the formwork. */
export const tieHole = Array.from({ length: 256 }, (_, i) => {
  const x = i % 16, y = i >> 4, d = Math.abs(x - 8) + Math.abs(y - 8);
  return d === 0 ? "2" : d === 1 ? "7" : (x * 7 + y * 13 + ((x * y) % 5)) % 3 ? "8" : "7";
}).join("");

/** Cast concrete. Two fifths of a piece's own color stay visible, and with it the joints of the panel cladding under it. */
export const concrete: FinishLayer = {
  color: 0x85827a, pattern: "image", mix: 100, contrast: 100, octave: 45, bump: 18, rough: 92, shine: 0, reflect: 0,
  layers: [
    // Panels of 2 x 1 m, each a little lighter or darker than the next, and darker towards the joint.
    { noise: cast, ramp: [[0, 0x77746b], [40, 0x7f7c73], [72, 0x7f7c73], [100, 0x949187]], blend: "Normal", opacity: 60, bump: [cast, 41, 51] },
    // Broad brown damp, with soft edges: what stands out here would be seen again every 4 m.
    { noise: noise("clouds", 170, 23, 55, 5, 0, 30), ramp: [[0, 0x514a3d], [100, 0x6b6456]], blend: "Normal", opacity: 38, mask: [noise("clouds", 230, 61, 55, 8, 0, 25), 60, 66, 0] },
    // Runs from the top down. On a floor they lie along one side.
    { noise: noise("grain", 150, 5), ramp: [[0, 0x45403a], [100, 0x5f594d]], blend: "Normal", opacity: 24, mask: [noise("strata", 130, 47, 40, 10, 90, 60), 78, 60, 0] },
    // Small pores.
    { noise: noise("grain", 130, 91), ramp: [[0, 0x4c483f], [100, 0x5e594e]], blend: "Normal", opacity: 20, mask: [noise("grain", 130, 12, 60), 88, 34, 0], bump: [noise("grain", 130, 9), 38, 46] },
  ],
};

/** Painted steel: the paint is the piece's own color, and the layers lie on it only where it is chipped, rusty or dirty. */
export const paintedMetal: FinishLayer = {
  color: 0x4f5550,
  layers: [
    { noise: noise("clouds", 150, 14, 60, 8, 0, 30), ramp: [[0, 0x2b2721], [100, 0x4a443a]], blend: "Normal", opacity: 32 },
    // Chips down to dark steel, a little rust, and runs of it.
    { noise: noise("grain", 170, 33), ramp: [[0, 0x2a2825], [100, 0x45413a]], blend: "Normal", opacity: 80, mask: [noise("clouds", 65, 71, 60, 15, 0, 60), 74, 14, 0], bump: [noise("grain", 170, 33), 34, 42] },
    { noise: noise("clouds", 90, 8, 70, 10, 0, 60), ramp: [[0, 0x35241b], [60, 0x4e3323], [100, 0x633f29]], blend: "Normal", opacity: 72, mask: [noise("clouds", 110, 39, 60, 15, 0, 60), 76, 22, 0] },
    { noise: noise("grain", 150, 3), ramp: [[0, 0x31251d], [100, 0x46352a]], blend: "Normal", opacity: 34, mask: [noise("strata", 90, 88, 45, 10, 90, 60), 84, 40, 0] },
  ],
};

/** The same worn paint for Studio models. There a tile lies once on each face, so its patches are larger. */
export const wornPaint: FinishLayer = {
  color: 0x50534c, rough: 62, reflect: 8, bump: 25,
  layers: [
    { noise: noise("clouds", 300, 14, 50, 5, 0, 30), ramp: [[0, 0x40423c], [100, 0x595c54]], blend: "Normal", opacity: 100, bump: [noise("grain", 200, 4), 46, 54] },
    { noise: noise("grain", 220, 33), ramp: [[0, 0x282622], [100, 0x3f3b35]], blend: "Normal", opacity: 80, mask: [noise("clouds", 130, 71, 60, 15, 0, 60), 73, 16, 0], rough: [noise("grain", 200, 33), 45, 60] },
    { noise: noise("clouds", 160, 8, 70, 10, 0, 60), ramp: [[0, 0x35241b], [60, 0x50351f], [100, 0x65402a]], blend: "Normal", opacity: 66, mask: [noise("clouds", 200, 39, 60, 15, 0, 60), 77, 26, 0], rough: [noise("grain", 200, 3), 85, 98], reflect: [noise("grain", 200, 3), 0, 0] },
  ],
};

/** The flood: dark, and smooth enough for the lamps to lie on it. */
export const water: FinishLayer = {
  color: 0x4c5350, rough: 22, reflect: 78, bump: 100,
  layers: [
    { noise: noise("clouds", 90, 7, 40, 40, 20, 0), ramp: [[0, 0x474e4b], [100, 0x525956]], blend: "Normal", opacity: 100, bump: [noise("clouds", 18, 11, 85, 60, 25, 0), 0, 100], rough: [noise("clouds", 90, 3, 50, 30, 0, 0), 17, 27], reflect: [noise("clouds", 90, 3, 50, 0, 0, 0), 78, 78] },
  ],
};

/** A floor under a film of water: the concrete darker, and as smooth as the flood. It is no mirror, or it would be a black hole where no lamp lies on it. */
export const wet: FinishLayer = {
  color: 0x34312a, rough: 20, reflect: 12, bump: 35,
  layers: [
    // Almost even: the picture lies on every square of the puddle again.
    { noise: noise("clouds", 400, 7, 30), ramp: [[0, 0x33302a], [100, 0x36332c]], blend: "Normal", opacity: 100, bump: [noise("clouds", 300, 11, 40), 44, 56], rough: [noise("clouds", 400, 3, 40), 18, 24], reflect: [noise("clouds", 400, 3, 40), 12, 12] },
  ],
};
