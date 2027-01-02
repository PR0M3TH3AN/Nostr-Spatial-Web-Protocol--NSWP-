/** Local input policy. Nothing about the guide, contact or skin is sent to a room. */
import * as THREE from "three";
import { equipmentOf, inputOf, routerOf, tellHolds } from "./hand-holds.js";
import { palmOnGrip, type HeldGrip } from "./held.js";
import { letPinchGo, pinchTaken, takePinch } from "./pinch-taken.js";

export type HandSide = "left" | "right";
export type HandRole = "free" | "primary" | "support" | "contact" | "ui" | "grab";
export interface HandContacts {
  /** Explicit item descendants. Never infer an interactive region from a second desktop grip. */
  support?: THREE.Object3D;
  moving?: THREE.Object3D;
  /** Whether the moving part accepts contact in its current phase. */
  available?: () => boolean;
  /** Defaults to the primary logical palm on an authored item. */
  transfer?: THREE.Object3D;
}
export interface PresentedItem {
  model: THREE.Object3D;
  side: HandSide;
  grips: readonly HeldGrip[];
  size: readonly number[];
  contacts?: HandContacts;
  revision: number;
}
export interface HandActionOptions {
  menu?: (side: HandSide) => boolean;
  blocked?: () => boolean;
  guide?: (side: HandSide, grip: THREE.Object3D, dt: number, trigger: number, squeeze: number, ready: boolean) => number;
  resetGuide?: (side: HandSide) => void;
}
export interface HandActions {
  enabled: boolean;
  role(side: HandSide): HandRole;
  held(): PresentedItem | null;
  /** A world already placing a prop can offer its other grip without handing over ownership. */
  contactsFor(side: HandSide, model: THREE.Object3D, contacts: Omit<HandContacts, "transfer">): () => void;
  source(side: HandSide): XRInputSource | null;
  grip(side: HandSide): THREE.Object3D | null;
  palm(side: HandSide): THREE.Object3D | null;
  pose(side: HandSide): { pose: "trigger" | "pinch" | "flat" | "wrap"; amount: number } | null;
  /** Recompose after the world and menu have updated, without advancing time. */
  refreshGuides(): void;
  dispose(): void;
}

/** Kit-internal hooks shared by Three's start/end events and the sampled pad. */
export interface HandRouter extends HandActions {
  options: HandActionOptions;
  begin(source: XRInputSource): void;
  end(source: XRInputSource): void;
  lost(source: XRInputSource): void;
  update(dt: number): void;
  cancel(): void;
}

const presenters = new WeakSet<object>();
const SIDES = ["left", "right"] as const;
const CAPTURE = 0.045;
const RELEASE = 0.075;
const OUTSIDE_SECONDS = 0.06;

interface Capture {
  role: "support" | "contact";
  anchor: THREE.Object3D;
  side: HandSide;
  revision: number;
  outside: number;
  amount: number;
}

/** One presenter per rig. Presence remains the sole owner of the equipped item and side. */
export function createHandActions(rig: THREE.Object3D, options: HandActionOptions = {}): HandActions {
  if (presenters.has(rig)) throw new Error("This rig already has a hand presenter.");
  presenters.add(rig);
  let disposed = false;
  const fresh = () => ({ source: null as XRInputSource | null, armed: false, down: false, sampled: false });
  const state = { left: fresh(), right: fresh() };
  const palms = { left: palmOnGrip("left"), right: palmOnGrip("right") };
  let capture: Capture | null = null;
  const tracking = () => equipmentOf.get(rig) ?? inputOf.get(rig);
  const source = (side: HandSide) => tracking()?.source(side) ?? null;
  let prop: PresentedItem | undefined;
  let nextProp = -1;
  const held = () => prop ?? equipmentOf.get(rig)?.held() ?? null;
  const blocked = () => !!(options.blocked?.() || equipmentOf.get(rig)?.blocked() || inputOf.get(rig)?.blocked());
  const menu = (side: HandSide) => !!(options.menu?.(side) || inputOf.get(rig)?.menu());
  const grip = (side: HandSide) => source(side) && !blocked() ? tracking()?.grip(side) ?? null : null;
  const palm = (side: HandSide) => {
    const parent = grip(side);
    if (!parent) return null;
    const node = palms[side];
    if (node.parent !== parent) parent.add(node);
    return node;
  };
  const role = (side: HandSide): HandRole => {
    if (menu(side)) return "ui";
    if (inputOf.get(rig)?.grabbing(side)) return "grab";
    if (held()?.side === side) return "primary";
    return capture?.side === side ? capture.role : "free";
  };
  const stop = tellHolds(rig, (side) => capture?.side === side);
  const here = new THREE.Vector3();
  const there = new THREE.Vector3();
  const local = new THREE.Vector3();
  // The inverse rig matrix cancels locomotion and world scaling. Optical
  // contact needs a measured tip pair, never an old controller position.
  const locate = (side: HandSide, s: XRInputSource) => {
    const tips = s.hand ? inputOf.get(rig)?.pinch(s, here) : undefined;
    const at = s.hand ? (tips === undefined ? equipmentOf.get(rig)?.pinch(side) : tips) : palm(side)?.getWorldPosition(here);
    if (!at) return false;
    here.copy(at);
    rig.worldToLocal(local.copy(here));
    return Number.isFinite(local.lengthSq());
  };
  const distance = (anchor: THREE.Object3D, item: PresentedItem) => {
    let parent: THREE.Object3D | null = anchor;
    while (parent && parent !== item.model) parent = parent.parent;
    if (!parent && anchor !== palms[item.side]) return Infinity;
    anchor.getWorldPosition(there);
    return rig.worldToLocal(there).distanceTo(local);
  };
  const cancel = () => { capture = null; };
  const lost = (s: XRInputSource) => {
    const side = s.handedness;
    if ((side !== "left" && side !== "right") || state[side].source !== s) return;
    if (s.hand) letPinchGo(s);
    state[side] = fresh();
    cancel();
    options.resetGuide?.(side);
  };
  const end = (s: XRInputSource) => {
    const side = s.handedness;
    if ((side !== "left" && side !== "right") || state[side].source !== s) return;
    if (s.hand) letPinchGo(s);
    if (capture?.side === side) cancel();
    const st = state[side];
    st.down = st.sampled = false;
    // The event may lead the last high gamepad sample by a frame.
    st.armed = !!grip(side) && !menu(side) && (!!s.hand || !s.gamepad?.buttons[1]?.pressed);
  };
  const begin = (s: XRInputSource) => {
    const side = s.handedness;
    if ((side !== "left" && side !== "right") || source(side) !== s) return;
    const st = state[side];
    if (st.source !== s) {
      if (s.hand && !menu(side)) takePinch(s);
      return;
    }
    if (st.down) return;
    // Latch even a miss. A second report of the same edge, or moving
    // inside a contact while already squeezing, can never take it.
    st.down = true;
    if (menu(side) || pinchTaken(s)) return;
    if (!st.armed || !grip(side)) {
      if (s.hand) takePinch(s);
      return;
    }
    const input = inputOf.get(rig);
    const equipment = equipmentOf.get(rig);
    if (input?.grabbing(side)) return;
    const item = held();
    // An equipped hand still uses its trigger/pinch, but cannot pick up a second object.
    if (item?.side === side) return;
    if (item && grip(item.side) && !menu(item.side)) {
      if (!locate(side, s)) {
        if (s.hand) takePinch(s);
        return;
      }
      const c = item.contacts;
      const moving = c?.moving && (c.available?.() ?? true) && distance(c.moving, item) <= CAPTURE ? c.moving : null;
      const anchor = moving ?? (c?.support && distance(c.support, item) <= CAPTURE ? c.support : null);
      // A hook may have replaced the binding or changed hands while evaluating eligibility.
      if (held()?.revision !== item.revision) return;
      if (anchor) {
        capture = { role: moving ? "contact" : "support", side, revision: item.revision, anchor, outside: 0, amount: 1 };
        if (s.hand) takePinch(s);
        return;
      }
      if (!prop && equipment && (c ? distance(c.transfer ?? palms[item.side], item) <= CAPTURE : equipment.near(here))) {
        if (s.hand) takePinch(s);
        equipment.transfer(side);
        return;
      }
    }
    if (input?.grab(s) && s.hand) takePinch(s);
  };
  const update = (dt: number) => {
    // Discover both changes before resolving either edge.
    for (const side of SIDES) {
      const s = source(side);
      const old = state[side].source;
      if (old && s !== old) lost(old);
      state[side].source = s;
      if (!s || !grip(side) || menu(side)) {
        state[side].armed = false;
        cancel();
      }
    }
    const revision = held()?.revision;
    for (const side of SIDES) {
      const st = state[side];
      const s = st.source;
      if (!s) continue;
      const pressed = !s.hand && s.gamepad?.buttons[1]?.pressed;
      if (pressed) {
        if (held()?.revision === revision) begin(s);
        else st.down = true;
        st.sampled = true;
      } else if (st.sampled) {
        end(s);
        inputOf.get(rig)?.release(s);
      } else if (!st.down && !menu(side) && grip(side)) st.armed = true;
    }
    if (!capture) return;
    const hit = capture;
    const item = held();
    const s = state[hit.side].source;
    if (!item || item.revision !== hit.revision || !s || !locate(hit.side, s)) return cancel();
    const c = item.contacts;
    if (hit.role === "contact" ? c?.moving !== hit.anchor || c.available?.() === false : c?.support !== hit.anchor) return cancel();
    const gap = distance(hit.anchor, item);
    if (!Number.isFinite(gap)) return cancel();
    hit.amount = THREE.MathUtils.clamp((RELEASE - gap) / (RELEASE - CAPTURE), 0, 1);
    hit.outside = gap > RELEASE ? hit.outside + Math.max(0, dt) : 0;
    if (hit.outside >= OUTSIDE_SECONDS) cancel();
  };
  const router: HandRouter = {
    options, role, held, source, grip, palm, begin, end, lost, update, cancel,
    pose(side) {
      const item = held();
      const g = item?.grips[0];
      if (item?.side === side && g) return { pose: g.trigger ? "trigger" : g.close, amount: g.closed };
      if (capture?.side === side) return { pose: capture.role === "contact" ? "pinch" : "flat", amount: capture.amount };
      return null;
    },
    contactsFor(side, model, contacts) {
      if (prop || disposed) throw new Error("Prop contact already bound or presenter disposed");
      cancel();
      const bound = prop = { model, side, size: [], grips: [], contacts, revision: nextProp-- };
      return () => {
        if (prop !== bound) return;
        cancel();
        prop = undefined;
      };
    },
    refreshGuides() { inputOf.get(rig)?.refreshGuides(); },
    get enabled() { return routerOf.get(rig) === router; },
    set enabled(on) {
      if (disposed || on === router.enabled) return;
      if (on) {
        routerOf.set(rig, router);
        return;
      }
      routerOf.delete(rig);
      equipmentOf.get(rig)?.restore();
      for (const side of SIDES) {
        const s = state[side].source;
        if (s) lost(s);
        if (!palms[side].children.length) palms[side].removeFromParent();
      }
      router.refreshGuides();
    },
    dispose() {
      if (disposed) return;
      router.enabled = false;
      prop = undefined;
      disposed = true;
      presenters.delete(rig);
      stop();
    },
  };
  routerOf.set(rig, router);
  return router;
}
