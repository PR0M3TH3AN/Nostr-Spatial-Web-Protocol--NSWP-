/**
 * Every setting an effect can have, in one table: what is saved, what the editor shows and what the engine reads. An effect
 * is a stack of layers. Whatever a layer doesn't say has the value it always had, so older worlds keep their bytes.
 */
export const shapes = ["Point", "Disc", "Box", "Cone", "Ring", "Ball"] as const;
/** The shapes an effect could start from before world format 38. */
export const oldShapes = shapes.slice(0, 4);
export const looks = ["Soft", "Flame", "Cloud", "Bubble", "Star", "Flake", "Leaf", "Square", "Drop", "Heart"] as const;
export const floors = ["None", "Stop", "Bounce", "Vanish"] as const;
export type Look = (typeof looks)[number];
export type Floor = (typeof floors)[number];

/** Smallest, largest and usual value of each number that came with the particle editor. Lengths are in millimetres. */
export const layerNumbers = {
  // How one particle looks.
  edge: [0, 95, 0], glow: [0, 100, 0], wide: [10, 600, 100], tall: [10, 600, 100],
  ragged: [0, 200, 100], sway: [0, 200, 0], heart: [0, 200, 0], heartTint: [0, 0xffffff, 0xffffff],
  // How it changes while it lives.
  swell: [0, 300, 0], midAt: [5, 95, 50], fadeIn: [0, 100, 0], fadeOut: [1, 100, 100], twinkle: [0, 100, 0],
  varyLife: [0, 100, 100], varySpeed: [0, 100, 100], varySize: [0, 100, 0],
  // Where it starts.
  area: [0, 20000, 0], high: [0, 20000, 0], lift: [0, 20000, 0], aim: [0, 180, 0], bearing: [0, 359, 0],
  // How it moves.
  pull: [0, 300, 0], weave: [0, 2000, 0], weavePace: [0, 300, 60], cool: [0, 100, 0],
  swirl: [-720, 720, 0], wander: [0, 300, 0], bounce: [0, 100, 40],
  tumble: [0, 1, 0], spin: [-720, 720, 0], trail: [0, 400, 0],
  // When it is born.
  every: [0, 64, 0], delay: [0, 10000, 0], puff: [0, 10000, 0],
} as const satisfies Record<string, readonly [number, number, number]>;
export type LayerNumber = keyof typeof layerNumbers;

/** The light an effect throws on what stands around it. The world has one such light, for the fire nearest to the visitor. */
export const lightNumbers = {
  tint: [0, 0xffffff, 0xff812b], power: [0, 200, 58], reach: [5, 120, 58], height: [0, 300, 70],
  flicker: [0, 200, 100], pace: [0, 300, 100],
} as const satisfies Record<string, readonly [number, number, number]>;
export type LightSettings = Record<keyof typeof lightNumbers, number>;
/** Hot air over it, seen as a shimmer. */
export const hazeNumbers = { strength: [0, 200, 100], size: [10, 400, 100] } as const satisfies Record<string, readonly [number, number, number]>;
export type HazeSettings = Record<keyof typeof hazeNumbers, number>;

export type LayerExtras = Partial<Record<LayerNumber, number>> & {
  /** What a maker calls this layer. */
  title?: string;
  look?: Look;
  floor?: Floor;
  /** A third colour, on the way from the first to the last. */
  mid?: number;
};
export type EffectExtras = {
  light?: LightSettings;
  haze?: HazeSettings;
  /** It hurts, sets crates alight, and water or a gust puts it out. */
  burns?: number;
};
export const maxLayers = 6, maxOwn = 24, titleLength = 32;

const whole = (x: unknown, [min, max]: readonly [number, number, number]) => {
  if (!Number.isSafeInteger(x) || (x as number) < min || (x as number) > max) throw Error("Effect setting outside limits.");
  return (x as number) || 0;
};
export function cleanTitle(words: unknown) {
  if (typeof words !== "string") throw Error("Name this effect.");
  // Control characters and direction marks could make one name look like another.
  const text = words.replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim();
  if (!text || [...text].length > titleLength) throw Error("Use a name of up to " + titleLength + " characters.");
  return text;
}
export function readNumbers<K extends string>(table: Record<K, readonly [number, number, number]>, from: Partial<Record<K, number>>) {
  return Object.fromEntries(Object.entries<readonly [number, number, number]>(table).map(([k, range]) => [k, whole(from[k as K], range)])) as Record<K, number>;
}
/** Checks and copies what the editor added to a layer. Nothing unknown comes through, and nothing absent is filled in. */
export function readExtras(p: LayerExtras): LayerExtras {
  const out: LayerExtras = {};
  if (p.title !== undefined) out.title = cleanTitle(p.title);
  for (const [key, all] of [["look", looks], ["floor", floors]] as const) {
    const v = p[key];
    if (v === undefined) continue;
    if (!(all as readonly string[]).includes(v)) throw Error("Unknown effect option.");
    Object.assign(out, { [key]: v });
  }
  if (p.mid !== undefined) out.mid = whole(p.mid, [0, 0xffffff, 0]);
  for (const key of Object.keys(layerNumbers) as LayerNumber[]) if (p[key] !== undefined) out[key] = whole(p[key], layerNumbers[key]);
  return out;
}
export function readEffectExtras(p: EffectExtras): EffectExtras {
  return {
    ...(p.light !== undefined ? { light: readNumbers(lightNumbers, p.light) } : {}),
    ...(p.haze !== undefined ? { haze: readNumbers(hazeNumbers, p.haze) } : {}),
    ...(p.burns !== undefined ? { burns: whole(p.burns, [0, 1, 0]) } : {}),
  };
}
