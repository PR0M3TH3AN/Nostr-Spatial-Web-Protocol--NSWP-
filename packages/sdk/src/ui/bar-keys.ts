/**
 * The bar's keys kept across a redraw (ui/hud.ts). The bar was laid out afresh whenever anything on it changed
 * (`replaceChildren`): every key a new button, so the key the visitor had reached with Tab lost the keys to the page,
 * the key a controller or a wheel had chosen was let go (its next "choose" pressed nothing), and a handle a script
 * held on a key was to a button no longer there. On a busy page, where something on the bar changes every moment
 * (a toggle's words, a key gone faint), the visitor's next press of the key they were on did nothing (Performance,
 * 2026-12-16, looking for lost presses of Enter VR). A press of the pointer was already safe: drawing is held while
 * one is being made (`pressing` in hud.ts), but only for 1200 ms, and not while a key is only chosen or focused.
 *
 * Here each key is the same element for as long as its id is on the bar: what it shows is changed in place, it is
 * moved only where the order has changed, and a press acts on what the key is now, not on what it was when made.
 */
import { placeAll, type PlacedIn } from "./rows-kept.js";

export interface KeysKept<S, N> {
  /**
   * Make `parent`'s children the nodes for `slots`, in order: a slot whose key was drawn last time keeps its node,
   * changed to show what it shows now (`patch`); a new key's node is made (`make`, then `patch`); a node whose key
   * has gone is taken out. Only what is out of place is moved. Returns how many nodes were put in or moved.
   */
  lay(parent: PlacedIn<N>, slots: readonly S[]): number;
  /** What the node for this key was last drawn from: what a press on it acts on, read at the press. */
  now(key: string): S | undefined;
  /** Whether the node is on the bar as last laid. */
  holds(node: N): boolean;
}

/**
 * Keys by `keyOf`. A key asked for twice in one drawing (two keys with one id) is two nodes, the second by a key of
 * its own, so a node is only ever in one place. `make` is given the key its node is kept by, for its press to ask
 * `now` with.
 */
export function keysKept<S, N>(keyOf: (slot: S) => string, make: (key: string) => N, patch: (node: N, slot: S) => void): KeysKept<S, N> {
  let nodes = new Map<string, N>();
  let slotsNow = new Map<string, S>();
  let held = new Set<N>();
  return {
    lay(parent, slots) {
      const next = new Map<string, N>();
      const nextSlots = new Map<string, S>();
      const order: N[] = [];
      for (const slot of slots) {
        const base = keyOf(slot);
        let key = base;
        for (let n = 2; next.has(key); n++) key = `${base}\u0000${n}`;
        const node = nodes.get(key) ?? make(key);
        patch(node, slot);
        next.set(key, node);
        nextSlots.set(key, slot);
        order.push(node);
      }
      nodes = next;
      slotsNow = nextSlots;
      held = new Set(order);
      return placeAll(parent, order);
    },
    now: (key) => slotsNow.get(key),
    holds: (node) => held.has(node),
  };
}
