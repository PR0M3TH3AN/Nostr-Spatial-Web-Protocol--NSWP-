/**
 * What their own hands are drawn on, carried on a flat screen (held-moves.ts), and the hands on it (own-hands.ts), each
 * frame: presence.ts says what is held and where the kit holds it, and this says where it is just now. What was put away
 * is drawn on its way down before the eye alone: nothing else knows of it.
 */
import * as THREE from "three";
import { createHeldMoves } from "./held-moves.js";
import { drawnOver } from "./held-over.js";
import type { HeldViewShape, ViewHold } from "./held-view.js";
import type { HeldByMe, OwnHands } from "./own-hands.js";

type V3 = [number, number, number];
interface Item {
  size?: readonly number[];
  grips?: readonly { at: readonly number[] }[] | null;
}
interface Placed {
  base: V3;
  turn: V3;
  depth: number;
  hold: ViewHold;
}
export interface HeldCarry {
  /** Where it is just now, for where the kit holds it. `far`: how far they have walked (m), a step being `stride`. */
  place(view: HeldViewShape, placed: Placed, now: { item: Item | null; model: THREE.Object3D; dt: number; side: "left" | "right"; far: number; stride: number; aims: boolean; still: boolean }): Placed;
  /** A new thing is in hand. */
  take(): void;
  /** What is in hand is put away: it goes down out of the view, and is gone then. */
  putAway(model: THREE.Object3D, item: Item | null, side: "left" | "right"): void;
  /** Once a frame, after its clips have played. `sight`: how much they aim (0 to 1). */
  hands(model: THREE.Object3D | null, item: Item | null, now: { dt: number; side: "left" | "right"; sight: number; headset: boolean; still: boolean }): void;
}

export function createHeldCarry(camera: THREE.PerspectiveCamera, own: OwnHands): HeldCarry {
  const moves = createHeldMoves();
  let leaving: { held: HeldByMe; base: V3; turn: V3 } | null = null;
  let farWas = 0;
  const drop = (): void => {
    if (!leaving) return;
    drawnOver(leaving.held.model, false);
    leaving.held.model.removeFromParent();
    leaving = null;
  };
  const as = (model: THREE.Object3D, item: Item, side: "left" | "right"): HeldByMe => ({ model, size: item.size ?? [], grips: item.grips ?? [], side });
  const clipOf = (model: THREE.Object3D | null): THREE.AnimationAction | null => {
    const clip = model?.userData.nswpReload as THREE.AnimationAction | undefined;
    return clip?.isRunning() ? clip : null;
  };
  return {
    place(view, placed, { item, model, dt, side, far, stride, aims, still }) {
      const speed = dt > 0 ? (far - farWas) / dt : 0;
      farWas = far;
      if (!item || !own.fits(as(model, item, side))) return placed;
      // The clip goes on by `dt` just after this.
      const clip = clipOf(model);
      const reload = clip ? clip.time + dt * clip.getEffectiveTimeScale() : null;
      const at = moves.place(view, placed, { dt, side, reload, speed, step: (far / stride) * Math.PI, ready: aims || own.ready, still });
      return { ...placed, base: at.base, hold: { ...placed.hold, turn: at.turn } };
    },
    take() {
      drop();
      moves.take();
    },
    putAway(model, item, side) {
      drop();
      if (!item || !own.fits(as(model, item, side))) return;
      const { position: p, rotation: r } = model;
      leaving = { held: as(model, item, side), base: [p.x, p.y, p.z], turn: [r.x, r.y, r.z] };
      moves.putAway();
    },
    hands(model, item, { dt, side, sight, headset, still }) {
      // On the trigger while they aim, but never while it reloads.
      own.finger(clipOf(model) ? 0 : sight);
      if (leaving) {
        const { held, base, turn } = leaving;
        const at = moves.place(camera, { base, turn }, { dt, side: held.side, reload: null, speed: 0, step: 0, ready: false, still });
        if (moves.gone || headset) drop();
        else {
          if (held.model.parent !== camera) {
            camera.add(held.model);
            drawnOver(held.model, true);
          }
          held.model.position.set(...at.base);
          held.model.rotation.set(...at.turn);
        }
      }
      own.place(leaving ? leaving.held : model && item ? as(model, item, side) : null, dt);
    },
  };
}
