/**
 * A tracked hand's pinch that took what the other hand held (presence.ts, the hand swap by pinch): it is not a press.
 * A tracked hand's pinch is its `select` too, so the page's own select (a door, a panel, a person) would otherwise take
 * the same pinch as a press of whatever its ray points at. The page asks `input.claimed(slot)` before it presses, as it
 * does for a pinch that picked something up (input.ts), and that answers from here as well: nothing for a page to wire.
 *
 * Kept by the input source the pinch is of, from the frame it took the thing until that source's `selectend`.
 */
const pinchesTaken = new WeakSet<object>();

/** This source's pinch took something: its select is not a press, until it ends. */
export function takePinch(source: object): void {
  pinchesTaken.add(source);
}

/** This source's pinch is over (its `selectend`). */
export function letPinchGo(source: object): void {
  pinchesTaken.delete(source);
}

/** Whether this source's pinch, still down, took something. */
export function pinchTaken(source: object | null | undefined): boolean {
  return !!source && pinchesTaken.has(source);
}
