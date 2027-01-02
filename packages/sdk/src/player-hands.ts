/** One optional local presenter per rig. Input and Presence own the actions.
 * The world owns its item transforms. Resolve visuals after both, once per frame. */
import * as THREE from "three";
import { createHandActions, type HandSide, type HandActionOptions } from "./hand-actions.js";
import { handGuide, type HandHelp } from "./hand-guide.js";
import { createOwnHands, type OwnHandsOptions, type HeldByMe, type FreeGrip, type MovingContact } from "./own-hands.js";
export * from "./own-hands.js";
export * from "./hand-actions.js";
export type { HandHelp };
export { openCover, handFit, handWrist, validContact, OPEN_COVER, type HandFit } from "./hand-contact.js";
export { heldToReload, RELOAD_TIMES, RELOAD_HOLD, RELOAD_HOLD_UPRIGHT } from "./held-reload.js";

export interface PlayerHandOptions extends OwnHandsOptions, Pick<HandActionOptions, "menu" | "blocked"> {
  camera: THREE.PerspectiveCamera;
  rig: THREE.Object3D;
  inXR?: () => boolean;
  motion?: () => boolean;
  enabled?: boolean;
  help?: HandHelp;
}
type Binding = () => HeldByMe | null;
type Clip = Omit<MovingContact, "progress"> & { duration: number };
export type PlayerHands = ReturnType<typeof createPlayerHands>;
const sides = ["left", "right"] as const;

export function createPlayerHands(options: PlayerHandOptions) {
  const { rig, camera } = options;
  let enabled = options.enabled ?? true, help = options.help ?? "near";
  const guides = { left: handGuide(), right: handGuide() };
  const samples: Partial<Record<HandSide, FreeGrip>> = {};
  const saved = { left: { grip: rig }, right: { grip: rig } } as Record<HandSide, FreeGrip>;
  const inverse = new THREE.Matrix4(), head = new THREE.Vector3(), direction = new THREE.Vector3(), delta = new THREE.Vector3();
  let frame: number | undefined, disposed = false;
  let binding: Binding | undefined;
  let clip: (Clip & { progress: number }) | undefined;
  let previous: THREE.Object3D | undefined, previousSide: HandSide | undefined;
  const cancelContact = () => { clip = undefined; };
  function resetGuide(side: HandSide) {
    guides[side].reset();
    samples[side] = undefined;
  }
  function guide(side: HandSide, grip: THREE.Object3D, dt: number, trigger: number, squeeze: number, busy = false, ready = true): number {
    const state = guides[side];
    if (!enabled || disposed) { resetGuide(side); return 1; }
    const sample = saved[side];
    if (sample.grip !== grip) state.reset();
    sample.grip = grip;
    sample.trigger = trigger;
    sample.squeeze = squeeze;
    samples[side] = sample;
    if (!hands.loaded) { state.reset(); sample.guide = 0; return 1; }
    if (busy || !ready || help === "never") { state.reset(); return sample.guide = 0; }
    // Cancel the world's scale, translation and rotation before measuring.
    grip.getWorldPosition(delta);
    camera.getWorldPosition(head);
    inverse.copy(rig.matrixWorld).invert();
    delta.applyMatrix4(inverse).sub(head.applyMatrix4(inverse));
    camera.getWorldDirection(direction).transformDirection(inverse);
    const distance = delta.length();
    const angle = direction.dot(delta) / Math.max(distance, 1e-6);
    return sample.guide = state.step(distance, angle, dt, help, options.motion?.() !== false);
  }
  const actions = createHandActions(rig, {
    menu: options.menu, blocked: options.blocked, resetGuide,
    guide(side, grip, dt, trigger, squeeze, ready) {
      return guide(side, grip, dt, trigger, squeeze, actions.role(side) !== "free", ready);
    },
  });
  actions.enabled = enabled;
  const hands = createOwnHands(camera, options);
  function present(item: HeldByMe | null | undefined, dt: number, id?: number) {
    if (disposed || (id !== undefined && frame === id)) return;
    frame = id;
    actions.refreshGuides();
    if (item === undefined) {
      const held = actions.held();
      if (binding) item = binding();
      else if (held) {
        const tracked = options.inXR?.() ?? !!actions.source(held.side);
        const other = held.side === "left" ? "right" : "left";
        const role = actions.role(other);
        item = { ...held, tracked, support: !tracked || role === "support" };
        if (tracked && !actions.grip(held.side)) item = null;
        else if (role === "contact" && held.contacts?.moving)
          item.contact = { node: held.contacts.moving, at: [0, 0, 0], progress: 0.5 };
      } else item = null;
    }
    if (!enabled || options.blocked?.()) {
      item = null;
      for (const side of sides) resetGuide(side);
    }
    if (item?.tracked && !samples[item.side]) item = null;
    if (!item || (previous && (item.model !== previous || item.side !== previousSide))) cancelContact();
    previous = item?.model;
    previousSide = item?.side;
    if (clip && item) {
      clip.progress += Math.max(0, dt) / clip.duration;
      if (clip.progress >= 1 || options.motion?.() === false || actions.role(item.side) === "ui") cancelContact();
      else item = { ...item, contact: clip };
    }
    hands.place(item, dt, samples);
    for (const side of sides) {
      if (!samples[side]) guides[side].reset();
      samples[side] = undefined;
    }
  }
  return {
    actions, guide, present, cancelContact,
    labels: (side: HandSide) => guides[side].labels,
    get enabled() { return enabled; },
    set enabled(value: boolean) {
      enabled = value;
      actions.enabled = value;
      for (const side of sides) resetGuide(side);
      if (!enabled) { cancelContact(); hands.place(null); }
    },
    get help() { return help; },
    set help(value: HandHelp) { help = value; for (const side of sides) resetGuide(side); },
    get sleeves() { return hands.sleeves; },
    set sleeves(value: boolean) { hands.sleeves = value; },
    get look() { return hands.look; },
    get loaded() { return hands.loaded; },
    get shown() { return hands.shown; },
    get object() { return hands.object; },
    visible: (side: HandSide) => hands.visible(side),
    wear: hands.wear, tap: hands.tap, finger: hands.finger,
    playContact(action: Clip) {
      if (enabled && Number.isFinite(action.duration) && action.duration > 0) clip = { ...action, progress: 0 };
    },
    /** A world-owned prop can temporarily override the default Bag presentation. */
    bind(read: Binding) {
      if (binding || disposed) throw new Error("Hand presentation unavailable");
      binding = read;
      return () => { if (binding === read) { binding = undefined; cancelContact(); } };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      binding = undefined;
      cancelContact();
      actions.dispose();
      hands.dispose();
    },
  };
}
