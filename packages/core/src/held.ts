/**
 * How a thing is held (protocol/17-items.md, "Where it is held from"): as the item says (`grip`, `carry`, `muzzle`,
 * read by `parseItem`), and worked out where it doesn't, the same in every reader that draws a held thing, so a
 * thing that says nothing looks the same in every world.
 *
 * Worked out from its box (its colliders, else its size: `itemBox`) and its `aim`:
 * - **with an `aim`:** the main hand round a handle under its back (a third of the way from the back on one over
 *   0.45 m), the index along the frame toward its front, the other hand cupped under the first (on a long one, flat
 *   under its front); carried `aimed` (the playground's D153);
 * - **wider than one hand takes** (`HELD_ONE_HAND`): two flat hands under it, toward its back; carried `front`;
 * - **anything else:** hanging from one hand as by a handle on its top, the fist just above it; carried `side`.
 * - **Grips said, no carry:** `aimed` with an `aim`, `front` with two grips, else `side`.
 * - **No muzzle, it sends something:** from the middle of its front, at 0.7 of its height.
 *
 * The space is the item's own as it is drawn: metres from the middle of its base, its front toward -z, +y up.
 */
import { itemBox, type Item, type ItemCarry, type ItemClose, type ItemGrip } from "./item.js";

type V3 = [number, number, number];

/** How a hand closes on a grip: the item's own closed list. */
export type HeldClose = ItemClose;
/** How a thing is carried. A body that can't draw `shoulder` yet draws it as `side`. */
export type HeldCarry = ItemCarry;

/** A grip as a body takes it: as said, or worked out, with how far the hand closes always given. */
export interface HeldGrip extends ItemGrip {
  closed: number;
}

export interface HowHeld {
  /** The main hand's grip first (the right hand's, as others are drawn); a second for the other hand. */
  grips: HeldGrip[];
  carry: HeldCarry;
  /** Where what it sends leaves it, as said or worked out; null where it sends nothing. */
  muzzle: V3 | null;
  /** False only where the item said all of it: its grips, its carry, and its muzzle if it sends something. */
  guessed: boolean;
}

/** Wider than this, in metres, a thing takes two hands. */
export const HELD_ONE_HAND = 0.35;
/**
 * How far each clip closes where a grip doesn't say (the playground's D152, from the artist's measurements on the
 * kit's blaster): a fist round a handle part way, a gun's grip where the fingers meet it, a hand cupped under another
 * half way, a pinch and a flat hand all the way.
 */
export const HELD_CLOSED = { wrap: 0.6, trigger: 0.48, cupped: 0.5, pinch: 1, flat: 1 } as const;
/** How far above a thing's top the middle of the palm goes, hanging it as by a handle: clear of the curled fingers. */
const HANG_ABOVE = 0.05;

const heldMm = (n: number) => Math.round(n * 1000) / 1000;

/** How far a said grip closes where it doesn't say: by its close, or the trigger hold where it has a trigger. */
const closedOf = (g: ItemGrip): number => g.closed ?? (g.trigger ? HELD_CLOSED.trigger : HELD_CLOSED[g.close]);

/** How a thing is held: as it says, and worked out from its box and its `aim` where it doesn't. */
export function howHeld(item: Pick<Item, "size" | "colliders" | "aim"> & Partial<Pick<Item, "grips" | "carry" | "muzzle" | "sends">>): HowHeld {
  const { min, max } = itemBox(item);
  const cx = (min[0] + max[0]) / 2;
  const cz = (min[2] + max[2]) / 2;
  const width = max[0] - min[0];
  const height = max[1] - min[1];
  const length = max[2] - min[2];
  const sends = (item.sends?.length ?? 0) > 0;
  const saidMuzzle = sends ? (item.muzzle ?? null) : null;
  const muzzle: V3 | null = sends ? (saidMuzzle ?? [heldMm(cx), heldMm(min[1] + height * 0.7), heldMm(min[2])]) : null;
  const saidGrips = (item.grips ?? []).slice(0, 2);
  if (saidGrips.length) {
    const grips = saidGrips.map((g) => ({ ...g, closed: closedOf(g) }));
    const carry: HeldCarry = item.carry ?? (item.aim ? "aimed" : grips.length === 2 ? "front" : "side");
    return { grips, carry, muzzle, guessed: !item.carry || (sends && !saidMuzzle) };
  }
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
    return { grips: [main, support], carry: item.carry ?? "aimed", muzzle, guessed: true };
  }
  if (Math.max(width, length) > HELD_ONE_HAND) {
    // Both hands flat under it, toward its back, where short arms reach. The right hand's first.
    const under = (x: number): HeldGrip => ({ at: [heldMm(x), heldMm(min[1]), heldMm(cz + length * 0.3)], palm: [0, 1, 0], fingers: [0, 0, -1], close: "flat", closed: HELD_CLOSED.flat });
    return { grips: [under(cx + width * 0.32), under(cx - width * 0.32)], carry: item.carry ?? "front", muzzle, guessed: true };
  }
  // Hanging from the right hand, as by a handle on its top: the hand on down the arm, the palm toward the body, the
  // fist just above the thing's top, over its middle.
  return {
    grips: [{ at: [heldMm(cx), heldMm(max[1] + HANG_ABOVE), heldMm(cz)], palm: [-1, 0, 0], fingers: [0, -1, 0], close: "wrap", closed: HELD_CLOSED.wrap }],
    carry: item.carry ?? "side",
    muzzle,
    guessed: true,
  };
}
