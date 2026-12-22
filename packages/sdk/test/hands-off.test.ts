import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handsOff, heardPad, keepHandsOff } from "../src/hands-off.js";

/**
 * While a headset's own keyboard is up (the session "visible-blurred"), nothing a hand does reaches the world, and what
 * it holds stays held (hands-off.ts; docs/backlog/a-scene-asks-for-words.md). Both ways a browser may do it: the
 * controllers left where they were, or taken away and given back. In a made-up headset: trials/keyboard-over-world.mjs.
 */
class Session extends EventTarget {
  visibilityState: XRVisibilityState = "visible";
  fire(type: string, inputSource: unknown) {
    this.dispatchEvent(Object.assign(new Event(type), { inputSource }));
  }
}
const pad = (pressed: number[] = [], stick: [number, number] = [0, 0]) => ({ axes: [0, 0, ...stick], buttons: [0, 1, 2, 3, 4, 5].map((i) => ({ pressed: pressed.includes(i), touched: false, value: pressed.includes(i) ? 1 : 0 })) });
const as = (s: Session) => s as unknown as XRSession;

describe("a session's presses", () => {
  const world = () => {
    const session = new Session();
    keepHandsOff(as(session));
    const heard: string[] = [];
    for (const t of ["selectstart", "select", "selectend", "squeezestart", "squeeze", "squeezeend"]) session.addEventListener(t, () => heard.push(t));
    return { session, heard, press: (s: unknown, by = "select") => [`${by}start`, by, `${by}end`].forEach((t) => session.fire(t, s)) };
  };

  it("reach the world while it is in use, and none while something of the headset's is in front", () => {
    const { session, heard, press } = world();
    press("right");
    expect(heard).toEqual(["selectstart", "select", "selectend"]);
    heard.length = 0;
    session.visibilityState = "visible-blurred";
    press("right");
    press("left", "squeeze");
    expect(heard).toEqual([]);
    session.visibilityState = "visible";
    press("left", "squeeze");
    expect(heard).toEqual(["squeezestart", "squeeze", "squeezeend"]);
  });

  it("the last key's press, let go as the keyboard closes, is not the world's; the next one is", () => {
    const { session, heard, press } = world();
    session.visibilityState = "visible-blurred";
    session.fire("selectstart", "right");
    session.visibilityState = "visible";
    session.fire("select", "right");
    session.fire("selectend", "right");
    expect(heard).toEqual([]);
    press("right");
    expect(heard).toEqual(["selectstart", "select", "selectend"]);
  });

  it("nor where the controllers were taken away, and given back with the key still down", () => {
    const { session, heard, press } = world();
    const see = (v: XRVisibilityState) => ((session.visibilityState = v), session.dispatchEvent(new Event("visibilitychange")));
    const right = { handedness: "right", gamepad: pad([0]) };
    see("visible-blurred");
    see("visible");
    press(right);
    expect(heard).toEqual([]);
    // The next one is the world's, whether or not this page reads the buttons each frame.
    press(right);
    expect(heard).toEqual(["selectstart", "select", "selectend"]);
    heard.length = 0;
    see("visible-blurred");
    see("visible");
    heardPad(as(session), { handedness: "right", gamepad: pad() });
    press(right);
    expect(heard).toEqual(["selectstart", "select", "selectend"]);
  });

  it("nor a pinch still held then, by a hand with no buttons to read", () => {
    vi.useFakeTimers({ toFake: ["performance"] });
    try {
      const { session, heard, press } = world();
      const hand = { handedness: "right" };
      session.visibilityState = "visible-blurred";
      session.dispatchEvent(new Event("visibilitychange"));
      session.visibilityState = "visible";
      session.dispatchEvent(new Event("visibilitychange"));
      press(hand);
      expect(heard).toEqual([]);
      vi.advanceTimersByTime(300);
      press(hand);
      expect(heard).toEqual(["selectstart", "select", "selectend"]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("one begun in the world and ended in front of it is no press, but its end is told, so nothing stays down", () => {
    const { session, heard } = world();
    session.fire("selectstart", "right");
    session.visibilityState = "visible-blurred";
    session.fire("select", "right");
    session.fire("selectend", "right");
    expect(heard).toEqual(["selectstart", "selectend"]);
  });
});

describe("sticks and buttons", () => {
  it("are unheard while hands are off, and what was held as it came back is unheard until let go", () => {
    const session = new Session();
    const source = { handedness: "left", gamepad: pad([], [0, -1]) };
    expect(heardPad(as(session), source)?.axes[3]).toBe(-1);
    session.visibilityState = "visible-blurred";
    expect(handsOff(as(session))).toBe(true);
    expect(heardPad(as(session), source)).toBeNull();
    session.visibilityState = "visible";
    source.gamepad = pad([1, 5], [0, -1]);
    const back = heardPad(as(session), source)!;
    expect([back.axes[3], back.buttons[1]!.pressed, back.buttons[5]!.pressed]).toEqual([0, false, false]);
    source.gamepad = pad([1, 4], [0, 0]);
    // The grip still held; B let go, the stick at rest, and X newly pressed.
    const next = heardPad(as(session), source)!;
    expect([next.buttons[1]!.pressed, next.buttons[4]!.pressed]).toEqual([false, true]);
    source.gamepad = pad([5], [0, -1]);
    expect(heardPad(as(session), source)).toBe(source.gamepad);
  });

  it("are heard as they are in a browser that says nothing of how the session is seen", () => {
    const source = { handedness: "left", gamepad: pad([1]) };
    expect(handsOff({} as never)).toBe(false);
    expect(heardPad(null, source)).toBe(source.gamepad);
    expect(heardPad({} as never, source)).toBe(source.gamepad);
  });
});

describe("a thing in the hand", () => {
  beforeEach(() => vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} }));
  afterEach(() => vi.unstubAllGlobals());
  const right = { handedness: "right", targetRaySpace: {}, profiles: [], gamepad: pad() };
  const left = { handedness: "left", targetRaySpace: {}, profiles: [], gamepad: pad() };
  const holding = async () => {
    const { createXrInput } = await import("../src/input.js");
    const session = new Session();
    const groups = [0, 1].map(() => ({ ray: new THREE.Group(), grip: new THREE.Group(), hand: new THREE.Group() }));
    const renderer = { xr: { isPresenting: true, getSession: () => session, getController: (i: number) => groups[i]!.ray, getControllerGrip: (i: number) => groups[i]!.grip, getHand: (i: number) => groups[i]!.hand, addEventListener: () => {}, removeEventListener: () => {} } };
    const scene = new THREE.Scene();
    const rig = new THREE.Group();
    const camera = new THREE.PerspectiveCamera();
    rig.add(camera);
    scene.add(rig);
    const input = createXrInput({ renderer: renderer as unknown as THREE.WebGLRenderer, scene, rig, camera, models: false });
    const say = (slot: number, type: string, data?: unknown) => groups[slot]!.ray.dispatchEvent({ type, data } as never);
    const thing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    scene.add(thing);
    const let_go = vi.fn();
    input.grabbable(thing, { release: "throw", onRelease: let_go });
    say(0, "connected", left);
    say(1, "connected", right);
    say(1, "squeezestart");
    expect(thing.parent).toBe(groups[1]!.grip);
    const frames = (n: number) => { for (let k = 0; k < n; k++) input.update(0.1); };
    return { session, groups, say, thing, let_go, frames };
  };

  it("stays held through the keyboard, the controllers taken away and given back the other way round", async () => {
    const { session, groups, say, thing, let_go, frames } = await holding();
    say(0, "disconnected");
    say(1, "disconnected"); // before the session says it is blurred: some browsers do
    session.visibilityState = "visible-blurred";
    frames(50);
    expect(let_go).not.toHaveBeenCalled();
    session.visibilityState = "visible";
    frames(2);
    say(0, "connected", right);
    say(1, "connected", left);
    frames(20);
    expect(let_go).not.toHaveBeenCalled();
    expect(thing.parent).toBe(groups[0]!.grip);
    // The next grip let go lets it go.
    say(0, "squeezestart");
    say(0, "squeezeend");
    expect(let_go).toHaveBeenCalledOnce();
  });

  it("stays held where the controllers are left, whatever the grip does meanwhile", async () => {
    const { session, say, let_go, frames } = await holding();
    session.visibilityState = "visible-blurred";
    say(1, "squeezeend");
    frames(20);
    session.visibilityState = "visible";
    frames(20);
    expect(let_go).not.toHaveBeenCalled();
  });

  it("is let go when the controller is put down in a world in use, a moment later", async () => {
    const { say, let_go, frames } = await holding();
    say(1, "disconnected");
    frames(3);
    expect(let_go).not.toHaveBeenCalled();
    frames(4);
    expect(let_go).toHaveBeenCalledOnce();
  });
});
