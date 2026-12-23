/**
 * What the kit says, drawn over the wrist that wears the menu, and under the other hand.
 *
 * With the menu open on an arm, the said line (said-line.ts) lies along that arm, nearer to the eyes than the arm. The
 * visitor's hands are drawn last, over the menu and the line (`drawnLast`, input.ts), so the wrist dimmed the words
 * nearest to it: more than a fifth of a long line's letters, for one eye (measured 2026-12-23).
 *
 * So for as long as such a line is up, the hand of that arm is drawn just before the line: still over the menu, its
 * bar and both buttons, as the owner asked (2026-11-24: "make sure that the menu is not drawn above the hands in
 * VR"), and under this one line. The other hand, which points and presses, stays over everything. Nothing moves.
 *
 * `SAID_LINE.overWrist` is the one switch: false, and every hand is drawn last again.
 *
 * What it costs: the two controllers are drawn in one go (held-pair.ts), which can't be both before and after the line.
 * While the two differ, each side draws itself, as it does whenever one of them is hidden: two draws more for each eye.
 * With no line up on an arm, nothing more.
 */
import type * as THREE from "three";
import { HANDS_ORDER } from "./input.js";

/** The wearing hand's place meanwhile, its skin one more (`buildHeldHand`): after the menu (30 to 32), before the line (35). */
export const WEARER_ORDER = 33;
const wearerDown = HANDS_ORDER - WEARER_ORDER;

export interface WearerHand {
  /** Each frame: what hangs from the wearing hand (its grip, its joints) while a said line lies on that arm, else null. */
  frame(roots: readonly (THREE.Object3D | undefined)[] | null): void;
}

export function createWearerHand(): WearerHand {
  /** What is drawn earlier now, each by `wearerDown`. */
  const moved = new Set<THREE.Object3D>();
  let on: readonly (THREE.Object3D | undefined)[] | null = null;
  const lower = (o: THREE.Object3D) => {
    // Only what is drawn as a hand. A model that comes while the line is up is seen here on the next frame.
    if (o.renderOrder !== HANDS_ORDER && o.renderOrder !== HANDS_ORDER + 1) return;
    o.renderOrder -= wearerDown;
    moved.add(o);
  };
  const back = () => {
    for (const o of moved) if (o.renderOrder === WEARER_ORDER || o.renderOrder === WEARER_ORDER + 1) o.renderOrder += wearerDown;
    moved.clear();
  };
  return {
    frame(roots) {
      if (roots !== on) back();
      on = roots;
      if (roots) for (const r of roots) r?.traverse(lower);
    },
  };
}
