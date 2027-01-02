import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHandActions, type HandActionOptions } from "../src/hand-actions.js";
import { handHolds } from "../src/hand-holds.js";
import { createXrInput } from "../src/input.js";
import { createPresence } from "../src/presence.js";
import { howHeld } from "@nswp/core";

class SilentAudio {
  currentTime = 0;
  destination = {};
  listener = { setPosition() {}, setOrientation() {} };
  createGain() {
    return { gain: { value: 1, setTargetAtTime() {} }, connect() {}, disconnect() {} };
  }
}
beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem() {}, removeItem() {} });
  vi.stubGlobal("window", { AudioContext: SilentAudio });
  vi.stubGlobal("addEventListener", () => {});
  vi.stubGlobal("removeEventListener", () => {});
});
afterEach(() => vi.unstubAllGlobals());

function room(options: HandActionOptions = {}, optical = false) {
  const rig = new THREE.Group();
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera();
  rig.add(camera);
  scene.add(rig);
  const rays = [new THREE.Group(), new THREE.Group()];
  const grips = [new THREE.Group(), new THREE.Group()];
  const hands = [new THREE.Group(), new THREE.Group()];
  const sources = ["left", "right"].map((handedness) => ({
    handedness, gamepad: { axes: [0, 0, 0, 0], buttons: [{ pressed: false, value: 0 }, { pressed: false, value: 0 }] },
    ...(optical && handedness === "left" ? { hand: new Map([["thumb-tip", {}], ["index-finger-tip", {}]]), gripSpace: {} } : {}),
  }));
  const left = sources[0]!;
  const session = { inputSources: sources, visibilityState: "visible" };
  const tips = new THREE.Vector3();
  const frame = {
    getJointPose: () => ({ transform: { position: tips } }),
    getPose: () => ({ transform: { matrix: new THREE.Matrix4().setPosition(tips).elements } }),
  };
  const xr = {
    isPresenting: true, getSession: () => session, getFrame: () => frame, getReferenceSpace: () => ({}),
    getController: (i: number) => rays[i], getControllerGrip: (i: number) => grips[i], getHand: (i: number) => hands[i],
    addEventListener() {}, removeEventListener() {},
  };
  const renderer = { xr } as unknown as THREE.WebGLRenderer;
  let menu = false;
  const input = createXrInput({ rig, scene, camera, renderer, models: false, menuOpen: () => menu });
  const presence = createPresence({ rig, scene, camera, renderer, controllers: rays });
  const actions = createHandActions(rig, options);
  sources.forEach((data, i) => {
    for (const o of [rays[i]!, grips[i]!]) o.dispatchEvent({ type: "connected", data } as never);
  });
  if (optical) grips[0]!.visible = false;
  const event = (type: string) => rays[0]!.dispatchEvent({ type, data: left } as never);
  const step = (dt = 0.01) => {
    scene.updateMatrixWorld(true);
    input.update(dt);
    presence.update(dt);
  };
  const squeeze = (pressed: boolean) => { left.gamepad.buttons[1]!.pressed = pressed; step(); };
  const item = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.1, 0.1), new THREE.MeshBasicMaterial());
  const arm = new THREE.Group();
  const moving = new THREE.Group();
  const support = new THREE.Group();
  arm.add(moving);
  item.add(arm, support);
  scene.add(item);
  const how = howHeld({ size: [0.6, 0.1, 0.1], colliders: [], grips: [
    { at: [0, 0, 0], palm: [0, -1, 0], fingers: [0, 0, -1], close: "wrap" },
  ] });
  const onSide = vi.fn();
  const equip = (authored = true, available = () => false) =>
    presence.holdOwn(item, how, { onSide, ...(authored ? { contacts: { support, moving, available } } : {}) });
  const put = (x: number) => { grips[0]!.position.x = tips.x = x; };
  const prop = (x = 0) => {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.05), new THREE.MeshBasicMaterial());
    box.position.x = x;
    scene.add(box);
    const onGrab = vi.fn();
    input.grabbable(box, { onGrab, far: false });
    return onGrab;
  };
  step();
  return { rig, session, grips, hands, input, presence, actions, event, step, squeeze, item, moving, arm, support, equip, onSide, put, prop, menu: (on: boolean) => { menu = on; } };
}

describe("one shared press for the local hands", () => {
  it("takes the moving child before support, transfer or a world grab, even with duplicate events", () => {
    const w = room();
    let active = true;
    w.equip(true, () => active);
    const grabbed = w.prop();
    w.event("squeezestart");
    w.squeeze(true);
    w.event("squeezestart");
    expect(w.actions.role("left")).toBe("contact");
    expect(w.actions.pose("left")?.pose).toBe("pinch");
    w.arm.position.x = 0.2;
    w.put(0.2);
    w.step(0.1);
    expect(w.actions.role("left")).toBe("contact");
    active = false;
    w.step();
    expect(w.actions.role("left")).toBe("free");
    expect(grabbed).not.toHaveBeenCalled();
    expect(w.onSide).not.toHaveBeenCalled();
  });

  it("requires a new press and tolerates 60 ms of jitter in tracking metres, independent of rig scale", () => {
    const w = room();
    w.rig.scale.setScalar(3);
    w.equip();
    w.put(0.05);
    w.squeeze(true);
    w.put(0.04);
    w.step();
    expect(w.actions.role("left")).toBe("free");
    w.squeeze(false);
    w.squeeze(true);
    expect(handHolds(w.rig, "left")).toBe(true);
    w.put(0.08);
    w.step(0.05);
    expect(w.actions.role("left")).toBe("support");
    w.put(0.06);
    w.step();
    expect(w.actions.pose("left")?.amount).toBeCloseTo(0.5);
    w.put(0.08);
    w.step(0.06);
    expect(w.actions.role("left")).toBe("free");
    w.put(0);
    w.event("squeezestart");
    expect(w.actions.role("left")).toBe("free");
  });

  it("explicitly swaps once while supported, reusing the item and cancelling the old contact", () => {
    const w = room();
    const old = w.equip();
    w.squeeze(true);
    expect(w.actions.role("left")).toBe("support");
    w.presence.swapHands();
    w.step();
    expect(w.onSide.mock.calls).toEqual([["left"]]);
    expect(w.actions.role("left")).toBe("primary");
    expect(w.actions.role("right")).toBe("free");
    expect(w.item.parent).toBe(w.actions.palm("left"));
    const revision = w.actions.held()!.revision;
    w.equip();
    old.release();
    expect(w.actions.held()!.revision).toBeGreaterThan(revision);
  });

  it("uses the existing legacy bounds only when contacts were not declared", () => {
    const w = room();
    w.equip();
    w.put(0.24);
    w.squeeze(true);
    expect(w.onSide).not.toHaveBeenCalled();
    w.squeeze(false);
    w.equip(false);
    w.squeeze(true);
    expect(w.onSide.mock.calls).toEqual([["left"]]);
  });

  it("reserves the primary palm for transfer on an authored item", () => {
    const w = room();
    w.support.position.x = 0.2;
    w.equip();
    w.event("squeezestart");
    w.squeeze(true);
    expect(w.onSide.mock.calls).toEqual([["left"]]);
  });

  it("passes a miss to the world exactly once and respects an existing grab", () => {
    const w = room();
    w.equip();
    w.put(0.3);
    const grabbed = w.prop(0.3);
    w.squeeze(true);
    w.event("squeezestart");
    expect(grabbed).toHaveBeenCalledTimes(1);
    expect(w.actions.role("left")).toBe("grab");
    w.presence.swapHands();
    expect(w.onSide).not.toHaveBeenCalled();
    w.squeeze(false);
    expect(w.actions.role("left")).toBe("free");
  });

  it.each(["menu", "focus", "crossing", "tracking"])("suppresses a held press through %s loss and resume", (reason) => {
    const w = room();
    w.equip();
    const grabbed = w.prop();
    const block = (on: boolean) => {
      if (reason === "menu") w.menu(on);
      if (reason === "focus") w.session.visibilityState = on ? "visible-blurred" : "visible";
      if (reason === "crossing") w.presence.setTransit(on);
      if (reason === "tracking") w.grips[0]!.visible = !on;
    };
    block(true);
    w.squeeze(true);
    block(false);
    w.step();
    w.event("squeezestart");
    expect(w.actions.role("left")).toBe("free");
    expect(grabbed).not.toHaveBeenCalled();
    w.squeeze(false);
    w.squeeze(true);
    expect(w.actions.role("left")).toBe("support");
  });

  it("does not promote the support hand after losing the primary source", () => {
    const w = room();
    w.equip();
    w.squeeze(true);
    w.session.inputSources.pop();
    w.step();
    expect(w.actions.role("left")).toBe("free");
    expect(w.actions.grip("right")).toBeNull();
    expect(w.item.parent).not.toBe(w.actions.palm("left"));
    expect(w.presence.heldSide).toBe("right");
  });

  it("claims optical select until release, even if the contact broke", () => {
    const w = room({}, true);
    const grabbed = w.prop();
    w.equip();
    w.event("selectstart");
    expect(w.input.claimed(0)).toBe(true);
    expect(w.actions.role("left")).toBe("support");
    w.put(0.2);
    w.step(0.1);
    expect(w.actions.role("left")).toBe("free");
    expect(w.input.claimed(0)).toBe(true);
    w.event("selectend");
    expect(w.input.claimed(0)).toBe(false);
    expect(grabbed).not.toHaveBeenCalled();
  });

  it("uses event-time optical joints before the next animation frame", () => {
    const w = room({}, true);
    w.equip();
    w.put(0.4);
    w.step();
    const thumb = new THREE.Group(), index = new THREE.Group();
    w.hands[0]!.add(thumb, index);
    Object.assign(w.hands[0]!, { joints: { "thumb-tip": thumb, "index-finger-tip": index } });
    w.event("selectstart");
    expect(w.actions.role("left")).toBe("support");
    w.event("selectend");
    index.visible = false;
    w.event("selectstart");
    expect(w.actions.role("left")).toBe("free");
    expect(w.input.claimed(0)).toBe(true);
  });

  it("does not grab the equipped item a second time when its support misses", () => {
    const w = room();
    const onGrab = vi.fn();
    w.equip();
    w.input.grabbable(w.item, { onGrab });
    w.put(0.2);
    w.squeeze(true);
    expect(onGrab).not.toHaveBeenCalled();
    expect(w.item.parent).toBe(w.actions.palm("right"));
  });

  it("restores the legacy palm while disabled and waits for release when re-enabled", () => {
    const w = room();
    w.equip();
    const palm = w.item.parent;
    w.squeeze(true);
    w.actions.enabled = false;
    expect(w.item.parent).not.toBe(palm);
    expect(w.actions.role("left")).toBe("free");
    w.step();
    w.actions.enabled = true;
    w.step();
    expect(w.actions.role("left")).toBe("free");
    expect(w.onSide).not.toHaveBeenCalled();
    w.squeeze(false);
    w.squeeze(true);
    expect(w.actions.role("left")).toBe("support");
  });

  it("resets guide state and restores legacy routing on disposal", () => {
    const guide = vi.fn(() => 0);
    const resetGuide = vi.fn();
    const w = room({ guide, resetGuide });
    w.equip();
    w.actions.refreshGuides();
    expect(guide).toHaveBeenCalledWith("left", w.grips[0], 0, 0, 0, false);
    w.actions.dispose();
    expect(resetGuide).toHaveBeenCalledWith("left");
    w.squeeze(true);
    expect(w.onSide.mock.calls).toEqual([["left"]]);
  });
});

it("accepts support on a world prop without transferring it or the underlying Bag item", () => {
  const w = room();
  const off = w.actions.contactsFor("right", w.item, { support: w.support });
  w.support.position.copy(w.actions.palm("left")!.getWorldPosition(new THREE.Vector3()));
  w.squeeze(true);
  expect(w.actions.role("left")).toBe("support");
  expect(w.item.parent).toBe(w.rig.parent);
  off();
  expect(w.actions.role("left")).toBe("free");
  expect(w.actions.held()).toBeNull();
  expect(w.onSide).not.toHaveBeenCalled();
});
