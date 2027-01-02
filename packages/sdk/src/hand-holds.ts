/**
 * Whether a hand holds something, for whoever has to leave it alone: the arch comes to a wrist a hand points at
 * (arm-up.ts `createPointedArm`), but never from a hand that holds something, nor to one. What is held is known in two
 * places (presence.ts: a Bag item, a world's own thing; input.ts: what a grip picked up), and asked for in a third
 * (console.ts). Each says so here, by the rig the hands hang on, so a page wires nothing.
 */
import type * as THREE from "three";
import type { HandRouter, PresentedItem } from "./hand-actions.js";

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

/** Presence, input and the optional presenter may be constructed in any order.
 * Only the presenter opts the rig into shared press arbitration. */

interface HandTracking {
  source(side: HandSide): XRInputSource | null;
  grip(side: HandSide): THREE.Object3D | null;
  blocked(): boolean;
}

export interface HandEquipment extends HandTracking {
  held(): PresentedItem | null;
  pinch(side: HandSide): THREE.Vector3 | null;
  near(at: THREE.Vector3): boolean;
  transfer(side: HandSide): void;
  restore(): void;
}

export interface HandInput extends HandTracking {
  menu(): boolean;
  pinch(source: XRInputSource, out: THREE.Vector3): THREE.Vector3 | null | undefined;
  grabbing(side: HandSide): boolean;
  grab(source: XRInputSource): boolean;
  release(source: XRInputSource): void;
  refreshGuides(): void;
}

export const equipmentOf = new WeakMap<object, HandEquipment>();
export const inputOf = new WeakMap<object, HandInput>();
export const routerOf = new WeakMap<object, HandRouter>();
