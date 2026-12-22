/** The ring on what a hand could take (grab-mark.ts), and the squeeze that goes with it (input.ts). */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEarlyGrabs } from "../src/grab-early.js";
import { GRAB_MARK } from "../src/grab-mark.js";
import { createXrInput, type Carried, type GrabOptions, type XrInputOptions } from "../src/input.js";
import { createControls } from "../src/ui/model.js";

beforeEach(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.useFakeTimers({ toFake: ["performance"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pad = () => ({ axes: [0, 0, 0, 0], buttons: [0, 1, 2, 3, 4, 5].map(() => ({ pressed: false, touched: false, value: 0 })) });
const world = (more: Partial<XrInputOptions> = {}) => {
  const session = Object.assign(new EventTarget(), { visibilityState: "visible" });
  const groups = [0, 1].map(() => ({ ray: new THREE.Group(), grip: new THREE.Group(), hand: new THREE.Group() }));
  const xr = { isPresenting: true, getSession: () => session, getController: (i: number) => groups[i]!.ray, getControllerGrip: (i: number) => groups[i]!.grip, getHand: (i: number) => groups[i]!.hand, addEventListener: () => {}, removeEventListener: () => {} };
  const scene = new THREE.Scene();
  const rig = new THREE.Group();
  const camera = new THREE.PerspectiveCamera();
  camera.position.set(0, 1.6, 0);
  rig.add(camera);
  scene.add(rig);
  const said: string[] = [];
  const controls = createControls({ title: "Shed" });
  controls.onSay((t) => void said.push(t));
  const input = createXrInput({ renderer: { xr } as unknown as THREE.WebGLRenderer, scene, rig, camera, models: false, controls, ...more });
  const say = (slot: number, type: string, data?: unknown) => groups[slot]!.ray.dispatchEvent({ type, data } as never);
  say(0, "connected", { handedness: "left", targetRaySpace: {}, profiles: [], gamepad: pad() });
  say(1, "connected", { handedness: "right", targetRaySpace: {}, profiles: [], gamepad: pad() });
  const put = (slot: number, x: number, y: number, z: number) => {
    for (const o of [groups[slot]!.grip, groups[slot]!.ray]) o.position.set(x, y, z);
  };
  put(0, -5, 1, 0);
  put(1, 5, 1, 0);
  const frames = (n = 20) => {
    for (let k = 0; k < n; k++) {
      vi.advanceTimersByTime(1000 / 72);
      scene.updateMatrixWorld(true);
      input.update(1 / 72);
    }
  };
  const box = (name: string, at: [number, number, number], o: GrabOptions = {}, size = 0.1) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), new THREE.MeshBasicMaterial());
    m.name = name;
    m.position.set(...at);
    scene.add(m);
    input.grabbable(m, { far: false, ...o });
    return m;
  };
  const rings = () => {
    const found: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
    scene.traverse((o) => void (o.name === "nswp-grab-mark" && o.visible && found.push(o as never)));
    return found;
  };
  return { input, scene, rig, groups, say, put, frames, box, rings, xr, session, said, controls, marks: () => input.info().marks };
};
/** How far from the hand to the middle of a 10 cm box is "a squeeze takes it": its ball's radius and the reach. */
const TAKES = Math.sqrt(3) * 0.05 + 0.1;

describe("the ring", () => {
  it("is not there at half a metre, open at 30 cm, closed where a squeeze takes it, and gone once it is held", () => {
    const w = world();
    const cup = w.box("cup", [0, 1, -1]);
    w.put(1, 0, 1, -0.45);
    w.frames();
    expect(w.marks()).toEqual([null, null]);
    expect(w.rings()).toHaveLength(0);
    w.put(1, 0, 1, -0.65); // 30 cm from the box's near side
    w.frames();
    expect(w.marks()[1]).toEqual({ thing: "cup", closed: false });
    expect(w.rings()).toHaveLength(1);
    // Round the middle of a thing this small, or within a hair of it.
    expect(w.rings()[0]!.position.distanceTo(cup.position)).toBeLessThan(0.005);
    expect(w.input.marking(1)).toBe(true);
    expect(w.input.marking(0)).toBe(false);
    w.put(1, 0, 1, -1 + TAKES - 0.01);
    w.frames();
    expect(w.marks()[1]).toEqual({ thing: "cup", closed: true });
    w.say(1, "squeezestart");
    expect(cup.parent).toBe(w.groups[1]!.grip);
    w.frames(1);
    expect(w.rings()).toHaveLength(0);
    expect(w.input.marking(1)).toBe(false);
  });

  it("is closed exactly where a squeeze takes the thing, all the way in", () => {
    for (let far = 0.6; far > 0.05; far -= 0.013) {
      const w = world();
      const cup = w.box("cup", [0.02, 1.03, -1]);
      w.put(1, 0, 1, -1 + far);
      w.frames(6);
      const closed = !!w.marks()[1]?.closed;
      w.say(1, "squeezestart");
      expect([far, cup.parent === w.groups[1]!.grip]).toEqual([far, closed]);
      w.input.dispose();
    }
  });

  it("is one for each hand, on what that hand would take, whatever else is on the shelf", () => {
    const w = world();
    const shelf = Array.from({ length: 20 }, (_, i) => w.box(`jar ${i}`, [-1 + i * 0.1, 1, -1], {}, 0.06));
    w.put(1, 0.02, 1, -0.85);
    w.frames();
    expect(w.marks()[1]).toEqual({ thing: "jar 10", closed: true });
    expect(w.rings()).toHaveLength(1);
    w.put(0, -0.6, 1, -0.85);
    w.frames();
    expect(w.marks()[0]!.thing).toBe("jar 4");
    expect(w.rings()).toHaveLength(2);
    w.say(1, "squeezestart");
    expect(shelf.filter((s) => s.parent !== w.scene).map((s) => s.name)).toEqual(["jar 10"]);
    // The other hand is not offered what this one holds.
    w.put(0, 0.02, 1, -0.85);
    w.frames();
    expect(w.marks()[0]!.thing).not.toBe("jar 10");
  });

  it("stays on the one it is closed on between two, and that one is taken", () => {
    const w = world();
    const [a, b] = [w.box("a", [-0.1, 1, -1]), w.box("b", [0.1, 1, -1])];
    w.put(1, -0.02, 1, -0.95);
    w.frames();
    expect(w.marks()[1]).toEqual({ thing: "a", closed: true });
    w.put(1, 0.005, 1, -0.95); // a little nearer b now
    w.frames();
    expect(w.marks()[1]!.thing).toBe("a");
    w.say(1, "squeezestart");
    expect([a.parent === w.scene, b.parent === w.scene]).toEqual([false, true]);
  });

  it("sits where the thing is held, where it says so", () => {
    const w = world();
    const pan = w.box("pan", [0, 1, -1], { grips: [new THREE.Vector3(0.2, 0, 0), new THREE.Vector3(-0.2, 0, 0)] });
    pan.rotation.y = Math.PI / 2; // its right is now away, its left toward the hand
    w.put(1, 0, 1, -0.6);
    w.frames();
    expect(w.rings()[0]!.position.z).toBeCloseTo(-0.8);
  });

  it("lies on the side of a large thing toward the hand, clear of its edges, and glides round its corner", () => {
    const w = world();
    w.box("crate", [0, 1, -1], {}, 0.6);
    w.put(1, 0.1, 1.29, -0.5);
    w.frames();
    const at = w.rings()[0]!.position;
    expect(at.z).toBeCloseTo(-0.7, 2);
    expect([at.x, at.y].map((n) => Math.round(n * 100) / 100)).toEqual([0.1, 1.25]);
    // From in front of it round to its right side, 20 cm off: no step longer than a little more than the hand's own.
    let was: THREE.Vector3 | null = null;
    for (let a = 0; a <= 90; a += 1) {
      const t = (a * Math.PI) / 180;
      w.put(1, 0.25 + Math.sin(t) * 0.25, 1, -0.75 + Math.cos(t) * 0.25);
      w.frames(1);
      const now = w.rings()[0]!.position.clone();
      if (was) expect(now.distanceTo(was)).toBeLessThan(0.01);
      was = now;
    }
    expect(was!.x).toBeCloseTo(0.3, 2);
  });

  it("never shows on what may not be taken; a squeeze there says why, takes nothing, and reaches for nothing behind it", () => {
    const w = world();
    let free = false;
    const safe = w.box("safe", [0, 1, -1], { may: () => free || "Someone else has it." });
    const behind = w.box("behind", [0, 1, -2], { far: true });
    w.put(1, 0, 1, -0.9);
    w.frames();
    expect(w.marks()[1]).toBeNull();
    w.say(1, "squeezestart");
    expect([safe.parent === w.scene, behind.parent === w.scene]).toEqual([true, true]);
    expect(w.said).toEqual(["Someone else has it."]);
    // One that may be taken, further but in reach, is taken before one that may not.
    const cup = w.box("cup", [0.12, 1, -0.95]);
    w.frames();
    expect(w.marks()[1]).toEqual({ thing: "cup", closed: true });
    free = true;
    w.frames();
    expect(w.marks()[1]!.closed).toBe(true);
    w.say(1, "squeezestart");
    expect([safe.parent === w.scene, cup.parent === w.scene].filter((still) => !still)).toHaveLength(1);
    expect(w.said).toHaveLength(1);
  });

  it("says nothing while a menu is open, the world is quiet, they move fast, hands are off or the headset is off", () => {
    let [menu, quiet] = [false, false];
    const w = world({ menuOpen: () => menu, quiet: (slot) => quiet && slot === 1 });
    w.box("cup", [0, 1, -1]);
    w.put(1, 0, 1, -0.7);
    const sees = () => (w.frames(), w.marks()[1] !== null);
    expect(sees()).toBe(true);
    menu = true;
    expect(sees()).toBe(false);
    menu = false;
    quiet = true;
    expect(sees()).toBe(false);
    quiet = false;
    expect(sees()).toBe(true);
    w.session.visibilityState = "visible-blurred";
    expect(sees()).toBe(false);
    w.session.visibilityState = "visible";
    for (let k = 0; k < 30; k++) {
      w.rig.position.x += 3 / 72;
      w.frames(1);
    }
    expect(w.marks()[1]).toBeNull();
    w.rig.position.x = 0; // back at the cup, in one jump
    expect(sees()).toBe(true);
    w.xr.isPresenting = false;
    w.frames(1);
    expect(w.rings()).toHaveLength(0);
  });

  it("buzzes once, lightly, as it closes, and not again at the edge", () => {
    const w = world();
    const felt: number[][] = [];
    const source = { handedness: "right", targetRaySpace: {}, profiles: [], gamepad: { ...pad(), hapticActuators: [{ pulse: (s: number, ms: number) => void felt.push([s, ms]) }] } };
    w.say(1, "connected", source);
    w.box("cup", [0, 1, -1]);
    w.put(1, 0, 1, -0.7);
    w.frames();
    expect(felt).toEqual([]);
    for (let k = 0; k < 10; k++) {
      w.put(1, 0, 1, -1 + TAKES + (k % 2 ? 0.03 : -0.01));
      w.frames(2);
    }
    expect(felt).toEqual([[...GRAB_MARK.buzz]]);
  });

  it("finds a thing whose model comes later, and shows none for one that asks for none", () => {
    const w = world();
    const late = new THREE.Group();
    late.name = "late";
    late.position.set(0, 1, -1);
    w.scene.add(late);
    w.input.grabbable(late, { far: false });
    w.box("hidden", [0, 1, 1], { mark: false });
    late.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.1)));
    w.put(1, 0.3, 1, -0.7);
    w.frames();
    expect(w.marks()[1]!.thing).toBe("late");
    // Toward the hand along its length, clear of its end, and in the middle of its thickness.
    expect(Math.abs(w.rings()[0]!.position.x - (0.2 - GRAB_MARK.open.r))).toBeLessThan(0.01);
    expect(w.rings()[0]!.position.z).toBeCloseTo(-1, 1);
    w.put(1, 0, 1, 0.85);
    w.frames();
    expect(w.marks()[1]).toBeNull();
  });

  it("walks through no thing that is far off, with 200 about", () => {
    const w = world();
    for (let i = 0; i < 200; i++) w.box(`thing ${i}`, [(i % 20) * 1.5, 1, -2 - Math.floor(i / 20) * 1.5]);
    w.put(1, 0, 1, -1.75);
    w.frames();
    const walked = vi.spyOn(THREE.Box3.prototype, "setFromObject");
    w.frames(72);
    expect(w.marks()[1]!.thing).toBe("thing 0");
    // The one by the hand, once a frame.
    expect(walked.mock.calls.length).toBeLessThanOrEqual(72);
    walked.mockRestore();
    expect(w.rings()).toHaveLength(1);
  });
});

describe("a thing the world moves itself", () => {
  it("is never moved or put in the hand, and the world is told each frame where it would be", () => {
    const w = world();
    const told: { slot: number; middle: number[]; at: number[]; turn: THREE.Quaternion }[] = [];
    const [got, gone] = [vi.fn(), vi.fn()];
    const crate = w.box("crate", [0, 1, -1], { attach: false, release: "throw", onGrab: got, onRelease: gone, onCarry: (slot: number, to: Carried) => void told.push({ slot, middle: to.middle.toArray(), at: to.at.toArray(), turn: to.turn.clone() }) });
    crate.rotation.y = 0.4;
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    expect(got).toHaveBeenCalledWith(1);
    w.frames(1);
    expect(told.at(-1)!.at.map((n) => Math.round(n * 1000) / 1000)).toEqual([0, 1, -1]);
    // The hand goes up and turns a quarter about its own upright: the crate would swing round it.
    w.put(1, 0, 1.5, -0.9);
    w.groups[1]!.grip.rotation.y = Math.PI / 2;
    w.frames(1);
    const last = told.at(-1)!;
    expect(last.slot).toBe(1);
    last.at.forEach((n, i) => expect(n).toBeCloseTo([-0.1, 1.5, -0.9][i]!));
    last.middle.forEach((n, i) => expect(n).toBeCloseTo([-0.1, 1.5, -0.9][i]!));
    expect(new THREE.Euler().setFromQuaternion(last.turn, "YXZ").y).toBeCloseTo(Math.PI / 2 + 0.4);
    expect([crate.parent === w.scene, crate.position.toArray()]).toEqual([true, [0, 1, -1]]);
    w.say(1, "squeezeend");
    expect(gone).toHaveBeenCalledOnce();
    const n = told.length;
    w.frames(30);
    // Let go: the world's again, wherever it is. The kit doesn't fly it.
    expect([told.length, crate.parent === w.scene, crate.position.toArray(), w.groups[1]!.grip.children.length]).toEqual([n, true, [0, 1, -1], 0]);
  });

  it("has its ring and is told of in the scene's own space when it is a scaled cube that never stands still, in a group moved and turned", () => {
    // As the Forge's boxes are: a cube of one metre scaled to size, moved by the physics every frame, also while held.
    const w = world();
    const land = new THREE.Group();
    land.position.set(3, 0.5, -2);
    land.rotation.y = 0.7;
    w.scene.add(land);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    crate.name = "crate";
    crate.scale.set(0.6, 0.2, 0.3);
    land.add(crate);
    const told: { at: THREE.Vector3; turn: THREE.Quaternion }[] = [];
    w.input.grabbable(crate, { attach: false, far: false, onCarry: (_, to) => void told.push({ at: to.at.clone(), turn: to.turn.clone() }) });
    let t = 0;
    const move = () => {
      t += 1 / 72;
      crate.position.set(Math.sin(t * 2) * 0.4, 0.3 + t * 0.1, 0);
      crate.rotation.set(t * 0.5, t, 0);
      crate.updateWorldMatrix(true, false);
    };
    /** The right hand, this far out from the middle of the crate's right end. */
    const by = (out: number) => {
      const at = crate.localToWorld(new THREE.Vector3(0.5 + out / 0.6, 0, 0));
      w.put(1, at.x, at.y, at.z);
    };
    for (let k = 0; k < 144; k++) {
      move();
      by(0.25);
      w.frames(1);
      const end = crate.localToWorld(new THREE.Vector3(0.5, 0, 0));
      if (k > 0) expect(w.rings()[0]!.position.distanceTo(end)).toBeLessThan(0.001);
      // Closed exactly where the squeeze below would take it: from the ball round the crate as it lies now.
      const ball = new THREE.Box3().setFromObject(crate).getBoundingSphere(new THREE.Sphere());
      const hand = w.groups[1]!.grip.getWorldPosition(new THREE.Vector3());
      const off = ball.center.distanceTo(hand) - ball.radius;
      if (off < 0.1) expect(w.marks()[1]).toEqual({ thing: "crate", closed: true });
      else if (off > 0.1 + GRAB_MARK.keep) expect(w.marks()[1]).toEqual({ thing: "crate", closed: false });
    }
    by(0.02);
    w.frames(2);
    expect(w.marks()[1]!.closed).toBe(true);
    const [was, turned] = [crate.getWorldPosition(new THREE.Vector3()), crate.getWorldQuaternion(new THREE.Quaternion())];
    w.say(1, "squeezestart");
    for (let k = 0; k < 30; k++) {
      move();
      w.frames(1);
    }
    // The hand is still, so it would be where it was taken, whatever the world does with it meanwhile.
    expect(told).toHaveLength(30);
    expect(told.at(-1)!.at.distanceTo(was)).toBeLessThan(1e-6);
    expect(Math.abs(told.at(-1)!.turn.dot(turned))).toBeCloseTo(1);
    expect([crate.parent === land, crate.scale.toArray()]).toEqual([true, [0.6, 0.2, 0.3]]);
    expect(w.rings()).toHaveLength(0);
  });

  it("tells its middle where that isn't its own place", () => {
    const w = world();
    let middle: number[] = [];
    const lamp = new THREE.Group();
    const shape = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.4, 0.1));
    shape.position.y = 0.2; // it stands on its own place
    lamp.add(shape);
    lamp.position.set(0, 1, -1);
    w.scene.add(lamp);
    w.input.grabbable(lamp, { attach: false, onCarry: (_, to) => void (middle = to.middle.toArray()) });
    w.put(1, 0, 1.2, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    w.frames(1);
    middle.forEach((n, i) => expect(n).toBeCloseTo([0, 1.2, -1][i]!));
  });

  it("can be let go of by the world, there and then, and taken again", () => {
    const w = world();
    const gone = vi.fn();
    let drop = false;
    const crate = w.box("crate", [0, 1, -1], { attach: false, onRelease: gone, onCarry: () => void (drop && w.input.letGo(crate)) });
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    w.frames(3);
    expect(gone).not.toHaveBeenCalled();
    drop = true;
    w.frames(3);
    expect(gone).toHaveBeenCalledOnce();
    expect(w.input.info().holding).toEqual([null, null]);
    expect(w.input.letGo(crate)).toBe(false);
    drop = false;
    w.say(1, "squeezeend");
    w.say(1, "squeezestart");
    w.frames(1);
    expect(w.input.info().holding[1]).toBe("crate");
  });

  it("is taken from afar only within its own reach from the eyes", () => {
    for (const [z, taken] of [[-3.1, true], [-3.3, false]] as const) {
      const w = world();
      w.box("crate", [0, 1.6, z], { far: true, farReach: 3.2, attach: false });
      w.put(1, 0, 1.6, -0.5);
      w.frames();
      w.say(1, "squeezestart");
      expect(!!w.input.info().holding[1]).toBe(taken);
    }
  });
});

describe("a thing that comes and goes", () => {
  it("is let go when it is taken back while held, shows no ring after, and can't be squeezed", () => {
    const w = world();
    const gone = vi.fn();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    crate.position.set(0, 1, -1);
    w.scene.add(crate);
    const back = w.input.grabbable(crate, { attach: false, far: false, onRelease: gone });
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    expect(w.input.info().holding[1]).toBe("(unnamed)");
    back();
    expect(gone).toHaveBeenCalledTimes(1);
    expect(w.input.info().holding[1]).toBeNull();
    w.say(1, "squeezeend");
    w.frames();
    expect([w.marks()[1], w.rings().length]).toEqual([null, 0]);
    w.say(1, "squeezestart");
    expect(w.input.info().holding[1]).toBeNull();
    back(); // twice is once
    expect(gone).toHaveBeenCalledTimes(1);
  });

  it("taken back in the moment before the squeeze, with its ring closed, isn't taken", () => {
    const w = world();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    crate.position.set(0, 1, -1);
    w.scene.add(crate);
    const back = w.input.grabbable(crate, { far: false });
    w.put(1, 0, 1, -0.9);
    w.frames();
    expect(w.marks()[1]!.closed).toBe(true);
    back();
    w.say(1, "squeezestart");
    expect(w.input.info().holding[1]).toBeNull();
  });

  it("given again with other options, stays when the first giving is taken back", () => {
    const w = world();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    crate.name = "crate";
    crate.position.set(0, 1, -1);
    w.scene.add(crate);
    const first = w.input.grabbable(crate, { far: false });
    const second = w.input.grabbable(crate, { far: false });
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    first();
    expect(w.input.info().holding[1]).toBe("crate");
    second();
    expect(w.input.info().holding[1]).toBeNull();
  });
});

describe("let go by the world", () => {
  /** A hand that swings to the right at 2 m/s for a few frames. */
  const swing = (w: ReturnType<typeof world>, n = 10) => {
    const x = w.groups[1]!.grip.position.x;
    for (let k = 1; k <= n; k++) {
      w.put(1, x + (k * 2) / 72, 1, -0.9);
      w.frames(1);
    }
  };
  const taken = (o: GrabOptions) => {
    const w = world();
    const thrown = vi.fn();
    const box = w.box("ball", [0, 1, -1], { ...o, onRelease: (_, t) => thrown(t.speed) });
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    swing(w);
    return { w, box, thrown };
  };
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

  it("only drops, from a hand in mid-swing that would have thrown it", () => {
    for (const [end, throws] of [["hand", true], ["world", false]] as const) {
      const { w, box, thrown } = taken({ release: "throw" });
      const from = at(box);
      if (end === "hand") w.say(1, "squeezeend");
      else expect(w.input.letGo(box)).toBe(true);
      expect(thrown).toHaveBeenCalledOnce();
      expect(thrown.mock.calls[0]![0] > 1).toBe(throws);
      w.put(1, 5, 1, 0);
      w.frames(20);
      expect(at(box).y).toBeLessThan(from.y - 0.1); // it falls either way
      expect(Math.abs(at(box).x - from.x) > 0.2).toBe(throws);
      expect(w.input.info().holding[1]).toBeNull();
    }
  });

  it("is a throw of nought for a world's own physics too", () => {
    const { w, box, thrown } = taken({ attach: false });
    w.input.letGo(box);
    expect(thrown.mock.calls).toEqual([[0]]);
  });

  it("taken back in mid-swing, or in the air, is left where it is", () => {
    for (const when of ["held", "flying"]) {
      const w = world();
      const ball = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
      ball.position.set(0, 1, -1);
      w.scene.add(ball);
      const speeds: number[] = [];
      const back = w.input.grabbable(ball, { far: false, release: "throw", onRelease: (_, t) => void speeds.push(t.speed) });
      w.put(1, 0, 1, -0.9);
      w.frames();
      w.say(1, "squeezestart");
      swing(w);
      if (when === "flying") {
        w.say(1, "squeezeend");
        w.frames(3);
      }
      back();
      expect(speeds).toHaveLength(1);
      expect(speeds[0]! > 1).toBe(when === "flying");
      expect(ball.parent).toBe(w.scene);
      const from = at(ball);
      w.put(1, 5, 1, 0);
      w.frames(20);
      expect(at(ball).distanceTo(from)).toBeLessThan(1e-6);
      back();
      expect(speeds).toHaveLength(1);
    }
  });

  it("given again while it is held, leaves the hand when that is taken back", () => {
    const { w, box, thrown } = taken({});
    const again = w.input.grabbable(box, { far: false });
    again();
    expect(w.input.info().holding[1]).toBeNull();
    expect(thrown).toHaveBeenCalledOnce();
  });

  it("isn't put back in the scene when the world took it out first", () => {
    const w = world();
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
    crate.position.set(0, 1, -1);
    w.scene.add(crate);
    const back = w.input.grabbable(crate, { far: false });
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    crate.removeFromParent();
    back();
    expect(crate.parent).toBeNull();
    expect(w.input.info().holding[1]).toBeNull();
  });
});

describe("given before the headset's input is there", () => {
  it("is handed on in order when it is, and straight on after; and taken back before then, never", () => {
    const early = createEarlyGrabs();
    const at = (x: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
      m.name = `box ${x}`;
      m.position.set(x, 1, -1);
      return m;
    };
    const [a, b, c] = [at(0), at(1), at(2)];
    const gone = vi.fn();
    const backA = early.grabbable(a, { far: false, onRelease: gone });
    const backB = early.grabbable(b, { far: false });
    backB();
    expect(early.letGo(a)).toBe(false);
    const w = world();
    w.scene.add(a, b, c);
    const given = vi.spyOn(w.input, "grabbable");
    early.begin(w.input);
    early.grabbable(c, { far: false });
    expect(given.mock.calls.map(([o]) => o.name)).toEqual(["box 0", "box 2"]);
    // The one given early is taken, let go of by the world, and taken back, as any other.
    w.put(1, 0, 1, -0.9);
    w.frames();
    w.say(1, "squeezestart");
    expect(w.input.info().holding[1]).toBe("box 0");
    expect(early.letGo(a)).toBe(true);
    expect(gone).toHaveBeenCalledTimes(1);
    expect(early.letGo(a)).toBe(false);
    w.say(1, "squeezeend");
    backA();
    w.say(1, "squeezestart");
    expect(w.input.info().holding[1]).toBeNull();
  });
});
