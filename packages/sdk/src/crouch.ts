/**
 * The view goes down with crouch at a desk (docs/plans/keys-held-while-playing.md, step 3). Where a world means
 * crouch and it is held (Ctrl or C, the phone pad's Crouch button, or a world's own code meaning it), the eye goes
 * down by `CROUCH_DROP`, eased over `CROUCH_EASE_S`, and back up on release; and walking is slower, `CROUCH_PACE` of a
 * walk, with no run. At a casual and an intense desk and on a phone; never in a headset, where the visitor crouches
 * with their own body. The same in every world: no world sets them (the orchestrator, 2026-12-02). A world hears
 * crouch as before, and may do more with it.
 *
 *   const crouch = createCrouch(controls);
 *   rig.position.y = floorY + jump.update(dt) - crouch.update(dt, !renderer.xr.isPresenting);
 *   const pace = WALK * (crouch.down ? CROUCH_PACE : running ? RUN : 1);
 */
import { heldMeaning, type Controls } from "./ui/model.js";

/** How far the eye goes down while crouched, in metres. */
export const CROUCH_DROP = 0.45;
/** Walking while crouched, as a share of a walk. Running is a walk while crouched. */
export const CROUCH_PACE = 0.5;
/** How long the eye takes to go down, or back up, in seconds. */
export const CROUCH_EASE_S = 0.15;

export interface Crouch {
  /**
   * The frame's step: how far the eye is down now, in metres (0 to `CROUCH_DROP`). `notInHeadset` false (in a
   * headset) brings it back up and keeps it there.
   */
  update(dt: number, notInHeadset: boolean): number;
  /** Crouched now, out of a headset: walking goes at `CROUCH_PACE`. */
  readonly down: boolean;
  /** How far the eye is down now, as the last step left it. */
  readonly drop: number;
}

const smooth = (x: number): number => x * x * (3 - 2 * x);

/** The kit's crouch at a desk and on a phone, from the controls' meanings. */
export function createCrouch(controls: Controls): Crouch {
  let down = false;
  /** How far between standing (0) and crouched (1), before easing. */
  let along = 0;
  return {
    update(dt, notInHeadset) {
      down = notInHeadset && heldMeaning(controls, "crouch");
      const step = Math.max(0, Number.isFinite(dt) ? dt : 0) / CROUCH_EASE_S;
      along = down ? Math.min(1, along + step) : Math.max(0, along - step);
      return CROUCH_DROP * smooth(along);
    },
    get down() {
      return down;
    },
    get drop() {
      return CROUCH_DROP * smooth(along);
    },
  };
}
