/**
 * Whether a hand holds something, for whoever has to leave it alone: the arch comes to a wrist a hand points at
 * (arm-up.ts `createPointedArm`), but never from a hand that holds something, nor to one. What is held is known in two
 * places (presence.ts: a Bag item, a world's own thing; input.ts: what a grip picked up), and asked for in a third
 * (console.ts). Each says so here, by the rig the hands hang on, so a page wires nothing.
 */
type HandSide = "left" | "right";
const holdsOf = new WeakMap<object, ((side: HandSide) => boolean)[]>();

/** Say which hands on this rig hold something. Returns how to stop. */
export function tellHolds(rig: object, holds: (side: HandSide) => boolean): () => void {
  holdsOf.set(rig, [...(holdsOf.get(rig) ?? []), holds]);
  return () => void holdsOf.set(rig, (holdsOf.get(rig) ?? []).filter((x) => x !== holds));
}

/** Whether anything on this rig is in that hand. */
export function handHolds(rig: object, side: HandSide): boolean {
  return (holdsOf.get(rig) ?? []).some((holds) => holds(side));
}
