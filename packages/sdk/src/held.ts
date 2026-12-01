/**
 * How a thing is held, worked out from what an item already says (docs/backlog/how-things-are-held.md, "The kit's
 * turn", piece A): its box, from its colliders or else its size, and its `aim`. No item says where it is held from
 * yet (NSWP-17's `grip`, `carry` and `muzzle` are piece B), so every grip here is a guess, and says so.
 *
 * - **A thing with an `aim`** is held as most things that send something are (the playground's D153): the main
 *   hand round a handle under its back, the index along the frame, the other hand cupped under the first; carried
 *   `aimed`.
 * - **A thing wider than one hand takes** (`HELD_ONE_HAND`) is held in two flat hands under it, carried `front`.
 * - **Anything else** hangs at the side from one hand, as by a handle on its top (most things carried in one hand
 *   are: the playground's lantern, paint tin, oil can, watering can), the fist just above it.
 *
 * The space is the item's own as it is drawn: metres from the middle of its base, its front toward -z, +y up. A
 * grip's point is where the middle of the palm goes; `palm` is the way the palm faces (out of it, toward the thing)
 * and `fingers` the way the fingers run, as the artist's palm nodes are set up (-Y out of the palm, -Z along the
 * fingers).
 */
import type { Item, ItemCollider } from "@nswp/core";

type V3 = [number, number, number];

/** How a hand closes on a grip: the artist's clips (bitportal-art `assets/hands/HOLDING.md`). */
export type HeldClose = "wrap" | "pinch" | "flat";
/** How a thing is carried when nothing is being done with it. */
export type HeldCarry = "side" | "level" | "front" | "aimed" | "shoulder";

export interface HeldGrip {
  /** Where the middle of the palm goes, in the thing's own space. */
  at: V3;
  /** The way the palm faces, toward the thing. */
  palm: V3;
  /** The way the fingers run. */
  fingers: V3;
  close: HeldClose;
  /** How far the hand closes, 0 open to 1 closed: where the fingers meet the thing. */
  closed: number;
  /** Where the index lies along the frame, on a grip with a trigger: the hand takes the artist's `trigger` clip. */
  trigger?: V3;
}

export interface HowHeld {
  /** The main hand's grip first (the right hand's); a second for the other hand. */
  grips: HeldGrip[];
  carry: HeldCarry;
  /** Worked out, not said by the thing. */
  guessed: boolean;
}

/** Wider than this, in metres, a thing takes two hands. */
export const HELD_ONE_HAND = 0.35;
/**
 * How far each clip closes where nothing measured says (the playground's D152, from the artist's measurements on
 * the kit's blaster): a fist round a handle part way, the blaster's grip where the fingers meet it, a hand cupped
 * under another half way, a flat hand under a box all the way.
 */
export const HELD_CLOSED = { wrap: 0.6, trigger: 0.48, cupped: 0.5, flat: 1 } as const;
/** How far above a thing's top the middle of the palm goes, hanging it as by a handle: clear of the curled fingers. */
const HANG_ABOVE = 0.05;

const heldMm = (n: number) => Math.round(n * 1000) / 1000;

/** The thing's box in its own space: from its colliders, else its size about the middle of its base. */
export function heldBox(item: Pick<Item, "size" | "colliders">): { min: V3; max: V3 } {
  const min: V3 = [Infinity, Infinity, Infinity];
  const max: V3 = [-Infinity, -Infinity, -Infinity];
  const grow = (c: V3, half: V3) => {
    for (let i = 0; i < 3; i++) {
      min[i] = Math.min(min[i]!, c[i]! - half[i]!);
      max[i] = Math.max(max[i]!, c[i]! + half[i]!);
    }
  };
  for (const c of item.colliders as ItemCollider[]) {
    if (c.shape === "box") grow(c.centre, [c.size[0] / 2, c.size[1] / 2, c.size[2] / 2]);
    else if (c.shape === "sphere") grow(c.centre, [c.radius, c.radius, c.radius]);
    else grow(c.centre, [c.radius, c.height / 2, c.radius]);
  }
  if (!Number.isFinite(min[0])) {
    const [w, h, d] = item.size;
    return { min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] };
  }
  return { min, max };
}

/** How a thing is held, worked out from its box and its `aim`. */
export function howHeld(item: Pick<Item, "size" | "colliders" | "aim">): HowHeld {
  const { min, max } = heldBox(item);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const width = max[0] - min[0];
  const height = max[1] - min[1];
  const length = max[2] - min[2];
  if (item.aim) {
    // A handle under its back, a third of the way from the back on a long thing (over 0.45 m), as a rifle's is.
    const long = length > 0.45;
    const gz = long ? cz + length / 2 - length * 0.3 : cz + length / 2 - Math.min(0.06, length * 0.2);
    const main: HeldGrip = {
      at: [heldMm(cx), heldMm(min[1] + height * 0.25), heldMm(gz)],
      palm: [-1, 0, 0],
      fingers: [0, -0.35, -1],
      close: "wrap",
      closed: HELD_CLOSED.trigger,
      trigger: [heldMm(cx), heldMm(min[1] + height * 0.45), heldMm(gz - Math.min(0.07, length * 0.2))],
    };
    // The other hand cupped under the first; on a long thing flat under its front, as far forward as arms reach.
    const support: HeldGrip = long
      ? { at: [heldMm(cx), heldMm(min[1] + height * 0.3), heldMm(gz - Math.min(0.3, length * 0.35))], palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: HELD_CLOSED.cupped }
      : { at: [heldMm(cx), heldMm(min[1] - 0.01), heldMm(gz - 0.005)], palm: [0, 1, 0], fingers: [1, 0.25, 0], close: "flat", closed: HELD_CLOSED.cupped };
    return { grips: [main, support], carry: "aimed", guessed: true };
  }
  if (Math.max(width, length) > HELD_ONE_HAND) {
    // Both hands flat under it, toward its back, where short arms reach. The right hand's first.
    const under = (x: number): HeldGrip => ({ at: [heldMm(x), heldMm(min[1]), heldMm(cz + length * 0.3)], palm: [0, 1, 0], fingers: [0, 0, -1], close: "flat", closed: HELD_CLOSED.flat });
    return { grips: [under(cx + width * 0.32), under(cx - width * 0.32)], carry: "front", guessed: true };
  }
  // Hanging from the right hand, as by a handle on its top: the hand on down the arm, the palm toward the body, the
  // fist just above the thing's top, over its middle.
  return {
    grips: [{ at: [heldMm(cx), heldMm(max[1] + HANG_ABOVE), heldMm(cz)], palm: [-1, 0, 0], fingers: [0, -1, 0], close: "wrap", closed: HELD_CLOSED.wrap }],
    carry: "side",
    guessed: true,
  };
}
