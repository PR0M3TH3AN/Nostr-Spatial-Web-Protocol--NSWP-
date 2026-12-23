// The thumb of a held hand (src/held-thumb.ts, src/held-hands.ts): on which control it is, pressing it or only touching,
// and riding the stick as it tilts; with the kit's own hands, as the owner posed them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { padOff, padOn, RIDE, type Pad } from "../../../trials/quest-hands/pads.js";
import { buildHeldHand, type HeldModel, type HeldSide } from "../src/held-hands.js";
import { createHeldThumb, rideThumb, THUMB_BONES, THUMB_MS, THUMB_ON, THUMB_POSE, type ThumbPoses } from "../src/held-thumb.js";

const glb = async (name: string) => {
  const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `${name}.glb`));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
  return { scene: gltf.scene, animations: gltf.animations };
};
const PRESS_OR_RIDE = /^thumb-.*-/;
/** The kit's hand as its file is, with only those named of the clips that press or ride, or (null) with none of them. */
const build = async (side: HeldSide, clips: true | string[] | null): Promise<HeldModel> => {
  const [ctl, hand] = [await glb(`controller-${side}`), await glb(`hand-${side}`)];
  if (clips !== true) hand.animations = hand.animations.filter((c) => !PRESS_OR_RIDE.test(c.name) || clips?.includes(c.name));
  return buildHeldHand(ctl, hand, side, () => {});
};

type On = Partial<Record<"trigger" | "grip" | "stick" | "lower" | "upper" | "rest", "touched" | "pressed" | number>>;
const INDEX = { trigger: 0, grip: 1, stick: 3, lower: 4, upper: 5, rest: 6 } as const;
/** A pad as a headset gives one: a control touched, pressed, or in by a number of its own. */
const pad = (on: On = {}, x = 0, y = 0) => {
  const buttons = Array.from({ length: 7 }, () => ({ pressed: false, touched: false, value: 0 }));
  for (const [k, v] of Object.entries(on)) buttons[INDEX[k as keyof typeof INDEX]] = { touched: true, pressed: v === "pressed" || (typeof v === "number" && v > 0.5), value: v === "pressed" ? 1 : typeof v === "number" ? v : 0 };
  return { buttons, axes: [0, 0, x, y] };
};
/** A pose that is easy to know: every bone at `at`, turned by `turn` about the hand's X. */
const plain = (at: number, turn = 0) => Float32Array.from({ length: THUMB_POSE }, (_, i) => (i % 7 < 3 ? at : i % 7 === 3 ? Math.sin(turn / 2) : i % 7 === 6 ? Math.cos(turn / 2) : 0));
/** Where it stands and how it is turned, of a pose whose bones are all alike. */
const said = (p: ArrayLike<number>) => ({ at: p[0]!, turn: 2 * Math.atan2(p[3]!, p[6]!) });
/** The controls 1 apart, a press a tenth more, and the stick's poses going with its two ways. */
const POSES: ThumbPoses = {
  touching: [plain(0), plain(1), plain(2), plain(3), plain(4)],
  ride: Float32Array.from(RIDE.flatMap(([x, y]) => [...plain(4 + x / 4 + y / 40, x / 2)])),
  pressed: [plain(4.1, 0.2), plain(2.1), plain(3.1)],
};

describe("the stick's 25 poses, read at a tilt", () => {
  const out = new Float64Array(THUMB_POSE);
  it("are each pose alone at its own tilt, in the order the keys are in", () => {
    // 25 poses with nothing in common but their length.
    const ride = Float64Array.from(RIDE.flatMap((_, k) => [...plain(k * k, k / 10)]));
    RIDE.forEach(([x, y], k) => {
      rideThumb(ride, x, y, out);
      expect(said(out).at, `key ${k}`).toBeCloseTo(k * k, 5);
      expect(said(out).turn, `key ${k}`).toBeCloseTo(k / 10, 5);
    });
  });
  it("are the four round a tilt between them, and the end past the end", () => {
    const ride = Float64Array.from(RIDE.flatMap((_, k) => [...plain(k)]));
    // Between columns 2 and 3 and rows 1 and 2: a quarter across, half down.
    rideThumb(ride, 0.125, -0.25, out);
    expect(said(out).at).toBeCloseTo((7 * 0.75 + 8 * 0.25 + 12 * 0.75 + 13 * 0.25) / 2, 5);
    rideThumb(ride, 7, -7, out);
    expect(said(out).at).toBeCloseTo(4, 6);
    rideThumb(ride, NaN, NaN, out);
    expect(said(out).at).toBeCloseTo(12, 6);
  });
  it("turn the short way, whichever sign a key is kept by, and stay a turn of length one", () => {
    const ride = Float64Array.from(RIDE.flatMap(([x], k) => [...plain(0, x)].map((v, i) => (k % 2 && i % 7 > 2 ? -v : v))));
    for (let x = -1; x <= 1; x += 0.05) {
      rideThumb(ride, x, 0.3, out);
      expect(Math.hypot(out[3]!, out[4]!, out[5]!, out[6]!)).toBeCloseTo(1, 12);
      const { turn } = said(out);
      expect(Math.atan2(Math.sin(turn), Math.cos(turn)), `${x}`).toBeCloseTo(x, 2);
    }
  });
});

describe("which control the thumb is on", () => {
  const on = (...reads: ReturnType<typeof pad>[]) => {
    const t = createHeldThumb(POSES);
    for (const p of reads) t.read(p.buttons, p.axes[2]!, p.axes[3]!);
    return THUMB_ON[t.at];
  };
  it("is one pressed before one only touched, and else as it always was", () => {
    expect(on(pad({ lower: "touched", upper: "pressed" }))).toBe("upper");
    expect(on(pad({ lower: "touched", stick: "pressed" }))).toBe("stick");
    expect(on(pad({ lower: "pressed", upper: "pressed" }))).toBe("lower");
    expect(on(pad({ lower: "touched", upper: "touched", stick: "touched" }))).toBe("lower");
    expect(on(pad({ stick: "touched", rest: "touched" }))).toBe("stick");
    expect(on(pad({ rest: "touched" }))).toBe("rest");
    expect(on(pad())).toBe("up");
  });
  it("is the stick when it is tilted, though no touch is said, and not for a stick that rests a little off", () => {
    expect(on(pad({}, 0.4, 0))).toBe("stick");
    expect(on(pad({ upper: "touched" }, 0, -0.4))).toBe("stick");
    expect(on(pad({ upper: "pressed" }, 0, -0.4))).toBe("upper");
    expect(on(pad({}, 0.08, -0.08))).toBe("up");
    // Once on it, it stays until the stick is nearly back, so it doesn't come and go at the edge.
    expect(on(pad({}, 0.12, 0))).toBe("up");
    expect(on(pad({}, 0.4, 0), pad({}, 0.12, 0))).toBe("stick");
    expect(on(pad({}, 0.4, 0), pad({}, 0.12, 0), pad({}, 0.05, 0))).toBe("up");
  });
});

describe("the thumb on its way", () => {
  /** Stepped by `ms` at a time with one pad; what is asked of it after each. */
  const run = <T>(t: ReturnType<typeof createHeldThumb>, p: ReturnType<typeof pad>, steps: number, ms: number, ask: () => T): T[] =>
    Array.from({ length: steps }, () => {
      t.read(p.buttons, p.axes[2]!, p.axes[3]!);
      t.step(ms, false);
      return ask();
    });
  const rested = (p: ReturnType<typeof pad>, poses = POSES) => {
    const t = createHeldThumb(poses);
    t.read(p.buttons, p.axes[2]!, p.axes[3]!);
    t.step(0, true);
    return t;
  };
  const near = (got: number[], want: number[]) => {
    expect(got.length).toBe(want.length);
    got.forEach((v, i) => expect(v, `${got}`).toBeCloseTo(want[i]!, 5));
  };

  it("presses in 40 ms and lets go in 60, the button drawn in just as far", () => {
    const t = rested(pad({ lower: "touched" }));
    const press = () => (said(t.pose).at - 2) * 10;
    const both = () => (expect(press()).toBeCloseTo(t.depth[1]!, 5), t.moving ? t.depth[1]! : -1 - t.depth[1]!);
    near(run(t, pad({ lower: "pressed" }), 5, 10, both), [0.25, 0.5, 0.75, -2, -2]);
    near(run(t, pad({ lower: "touched" }), 7, 10, both), [5 / 6, 4 / 6, 3 / 6, 2 / 6, 1 / 6, -1, -1]);
  });

  it("goes from one control to another in 90 ms, without a jump, and turned back on the way goes from where it is", () => {
    const t = rested(pad({ lower: "touched" }));
    let last = said(t.pose).at;
    const steps: number[] = [];
    const ask = () => {
      const now = said(t.pose).at;
      steps.push(Math.abs(now - last));
      last = now;
      return t.moving;
    };
    expect(run(t, pad({ upper: "touched" }), 9, 10, ask)).toEqual([true, true, true, true, true, true, true, true, false]);
    expect(said(t.pose).at).toBe(3);
    run(t, pad({ stick: "touched" }, 0.5, 0), 4, 10, ask);
    run(t, pad({ upper: "touched" }), 9, 10, ask);
    expect(said(t.pose).at).toBe(3);
    // Never more of the way in 10 ms than an ease of 90 goes at its middle (1.1 is the longest way here).
    expect(Math.max(...steps)).toBeLessThan(0.17 * 1.13);
  });

  it("follows the stick with no lag, and presses on top of the tilt", () => {
    const t = rested(pad({ stick: "touched" }));
    const straight = new Float64Array(THUMB_POSE);
    for (const [x, y] of [[1, 0], [-1, 0.3], [0.2, -0.9], [0, 0]] as const) {
      run(t, pad({ stick: "touched" }, x, y), 1, 1, () => 0);
      rideThumb(Float64Array.from(POSES.ride!), x, y, straight);
      expect(Array.from(t.pose)).toEqual(Array.from(Float32Array.from(straight)));
      expect(t.moving).toBe(false);
    }
    run(t, pad({ stick: "pressed" }, 1, 0), 4, 10, () => 0);
    // The tilt's own place and turn, and all that pressing adds to the stick upright.
    expect(said(t.pose).at).toBeCloseTo(4.25 + 0.1, 5);
    expect(said(t.pose).turn).toBeCloseTo(0.5 + 0.2, 5);
    expect(t.depth[0]).toBe(1);
  });

  it("takes a button's own word for how far in it is, once it gives one", () => {
    const t = rested(pad({ upper: "touched" }));
    for (const v of [0.3, 0.8, 1, 0.4, 0]) near(run(t, pad({ upper: v }), 1, 1, () => t.depth[2]!), [v]), near([(said(t.pose).at - 3) * 10], [v]);
  });

  it("never lets a button in ahead of a thumb still on its way, nor jump when the thumb goes to another", () => {
    const t = rested(pad());
    const late = run(t, pad({ lower: "pressed" }), 9, 10, () => [t.depth[1]!, said(t.pose).at / 2.1]);
    for (const [d, way] of late) expect(d).toBeLessThanOrEqual(way! + 1e-6);
    near(late.at(-1)!, [1, 1]);
    // Both held, the thumb on the lower; that let go, the thumb goes to the upper, which was in all along.
    run(t, pad({ lower: "pressed", upper: "pressed" }), 5, 10, () => 0);
    expect([...t.depth]).toEqual([0, 1, 1]);
    const swap = run(t, pad({ lower: "touched", upper: "pressed" }), 9, 10, () => [t.depth[1]!, t.depth[2]!]);
    expect(swap.every(([, u]) => u === 1)).toBe(true);
    swap.reduce((a, b) => (expect(b[0]).toBeLessThanOrEqual(a[0]!), b));
    expect(swap.at(-1)).toEqual([0, 1]);
  });

  it("only touches where a file has no pressed pose, and stays put on the stick where it has no ride", () => {
    const t = rested(pad({ stick: "pressed" }, 1, 0), { ...POSES, ride: null, pressed: [null, plain(2.1), null] });
    expect(said(t.pose)).toEqual({ at: 4, turn: 0 });
    expect(t.depth[0]).toBe(1);
  });
});

/** Where the pad meets a control now, and how far off that it is later, in mm. */
const touchOf = (m: HeldModel, on: "stick" | "lower" | "upper") => padOn(m.group.children[0]!, m.group.children[1]!, on);
const off = (m: HeldModel, pad: Pad) => {
  m.group.updateMatrixWorld(true);
  return padOff(pad);
};

/** How near the thumb's skin is to the control under it, and how deep the deepest of it is in that, in mm. */
const skinOn = (m: HeldModel, control: string) => {
  m.group.updateMatrixWorld(true);
  const skin = m.group.getObjectByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh;
  skin.skeleton.update();
  const faces: THREE.Triangle[] = [];
  m.group.getObjectByName(control)!.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const at = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.index;
    const point = (i: number) => new THREE.Vector3().fromBufferAttribute(at, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    for (let i = 0; i < (index?.count ?? at.count); i += 3) faces.push(new THREE.Triangle(point(i), point(i + 1), point(i + 2)));
  });
  const middle = new THREE.Box3().setFromPoints(faces.map((f) => f.a)).getCenter(new THREE.Vector3());
  const [bone, share] = [skin.geometry.getAttribute("skinIndex"), skin.geometry.getAttribute("skinWeight")];
  const [q, on, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  let near = Infinity;
  let deep = 0;
  for (let i = 0; i < bone.count; i++) {
    let thumb = 0;
    for (let k = 0; k < 4; k++) if (skin.skeleton.bones[bone.getComponent(i, k)]!.name.startsWith("thumb-")) thumb += share.getComponent(i, k);
    if (thumb < 0.5) continue;
    skin.getVertexPosition(i, q).applyMatrix4(skin.matrixWorld);
    if (q.distanceTo(middle) > 0.022) continue;
    let far = Infinity;
    let inside = false;
    for (const f of faces) {
      const d = f.closestPointToPoint(q, on).distanceTo(q);
      if (d >= far - 1e-9) continue;
      far = d;
      inside = q.clone().sub(on).dot(f.getNormal(out)) < 0;
    }
    near = Math.min(near, inside ? 0 : far);
    if (inside && far < 0.005) deep = Math.max(deep, far);
  }
  return { near: near * 1000, deep: deep * 1000 };
};

describe.each(["left", "right"] as const)("the kit's %s hand, as the owner posed it", (side) => {
  it("has the thumb's skin on the stick at every tilt, touched and pressed, and never deep in it", async () => {
    const m = await build(side, true);
    let now = 0;
    const worst = { near: 0, deep: 0 };
    for (const kind of ["touched", "pressed"] as const)
      for (let x = -1; x <= 1; x += 0.25)
        for (let y = -1; y <= 1; y += 0.25) {
          for (let i = 0; i < 2; i++) m.pose(pad({ stick: kind }, x, y), false, (now += 100));
          const { near, deep } = skinOn(m, "thumbstick");
          worst.near = Math.max(worst.near, near);
          worst.deep = Math.max(worst.deep, deep);
        }
    // 2.4 mm in at the most, 2026-12-23: a thumb's flesh gives. One that stays put is off it, by 5 mm and more.
    expect(worst.near, JSON.stringify(worst)).toBeLessThan(0.5);
    expect(worst.deep, JSON.stringify(worst)).toBeLessThan(3);
  });

  it("goes in with each button", async () => {
    const m = await build(side, true);
    let now = 1000;
    for (const on of ["lower", "upper"] as const) {
      for (let i = 0; i < 8; i++) m.pose(pad({ [on]: "touched" }), false, (now += 20));
      const touch = touchOf(m, on);
      for (let i = 0; i < 6; i++) {
        m.pose(pad({ [on]: "pressed" }), false, (now += 10));
        expect(off(m, touch), `${on} ${i}`).toBeLessThan(0.1);
      }
      for (let i = 0; i < 8; i++) {
        m.pose(pad({ [on]: "touched" }), false, (now += 10));
        expect(off(m, touch), `${on} out ${i}`).toBeLessThan(0.1);
      }
    }
  });
});

describe("a held hand with the thumb's new clips", () => {
  it("is posed until the thumb is there, and then not again while the controller is still", async () => {
    const m = await build("right", true);
    const mixed = vi.spyOn(THREE.AnimationMixer.prototype, "update");
    let now = 5000;
    const poses = (p: ReturnType<typeof pad>, frames: number) =>
      Array.from({ length: frames }, () => {
        const before = mixed.mock.calls.length;
        m.pose(p, false, (now += 10));
        return mixed.mock.calls.length - before;
      });
    expect(poses(pad(), 3)).toEqual([1, 0, 0]);
    expect(poses(pad({ lower: "touched" }), 12)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0]);
    expect(poses(pad({ lower: "pressed" }), 6)).toEqual([1, 1, 1, 1, 0, 0]);
    expect(poses(pad({ lower: "touched" }), 8)).toEqual([1, 1, 1, 1, 1, 1, 0, 0]);
    // A held thing is posed once; put down, the thumb is where the controls have it at once.
    m.hold({ pose: "wrap", amount: 0.5 });
    expect(poses(pad({ lower: "touched" }), 3)).toEqual([1, 0, 0]);
    m.hold(null);
    expect(poses(pad({ stick: "touched" }), 3)).toEqual([1, 0, 0]);
    expect(m.weights()).toMatchObject({ "thumb-stick": 1, "thumb-rest": 0, "thumb-own": 1 });
    mixed.mockRestore();
  });

  it("stands exactly as its file has it: touching, pressed, and at each key of the ride", async () => {
    const [ctl, hand] = [await glb("controller-right"), await glb("hand-right")];
    const m = buildHeldHand(ctl, hand, "right", () => {});
    let now = 0;
    const same = (name: string, key: number, p: ReturnType<typeof pad>) => {
      for (let i = 0; i < 2; i++) m.pose(p, false, (now += 100));
      const tracks = hand.animations.find((c) => c.name === name)!.tracks;
      expect(tracks.length).toBe(THUMB_BONES * 2);
      for (const t of tracks) {
        const [bone, part] = t.name.split(".") as [string, "position" | "quaternion"];
        const size = t.getValueSize();
        const want = Array.from(t.values.slice(key * size, (key + 1) * size));
        const got = m.group.getObjectByName(bone)![part].toArray() as number[];
        const way = part === "quaternion" && want.reduce((a, v, i) => a + v * got[i]!, 0) < 0 ? -1 : 1;
        want.forEach((v, i) => expect(got[i]! * way, `${name} ${key} ${t.name}`).toBeCloseTo(v, 5));
      }
    };
    for (const n of THUMB_ON) same(`thumb-${n}`, 0, pad(n === "up" ? {} : { [n]: "touched" }));
    for (const n of ["stick", "lower", "upper"] as const) same(`thumb-${n}-pressed`, 0, pad({ [n]: "pressed" }));
    RIDE.forEach(([x, y], k) => same("thumb-stick-ride", k, pad({ stick: "touched" }, x, y)));
  });

  it("has its fingers and a held thing's grip as ever, and both hands a thumb of their own", async () => {
    const [l, r] = [await build("left", true), await build("right", true)];
    for (let i = 0; i < 12; i++) {
      l.pose(pad({ stick: "pressed", trigger: 0.5 }, 1, 0), false, i * 10);
      r.pose(pad({ upper: "touched" }), false, i * 10);
    }
    expect(l.weights()).toMatchObject({ hold: 1, "index-pulled": 0.5, "thumb-stick": 1, "thumb-stick-pressed": 1, "thumb-upper": 0 });
    expect(r.weights()).toMatchObject({ "index-pulled": 0, "thumb-stick": 0, "thumb-stick-pressed": 0, "thumb-upper": 1 });
    l.hold({ pose: "wrap", amount: 0.5 });
    l.pose(pad({ stick: "pressed" }, 1, 0), false, 200);
    expect(l.weights()).toMatchObject({ "hand-wrap-left": 1, "thumb-own": 0, "index-pulled": 0 });
  });

  it("with a ride cut short, or a clip that lacks a bone, goes without that one", async () => {
    const m = await build("right", ["thumb-lower-pressed"]);
    m.pose(pad({ stick: "pressed" }, 1, 0), false, 0);
    expect(Object.keys(m.weights()).filter((n) => n.endsWith("-pressed"))).toEqual(["thumb-lower-pressed"]);
    const [ctl, hand] = [await glb("controller-right"), await glb("hand-right")];
    const cut = hand.animations.find((c) => c.name === "thumb-stick-ride")!.clone();
    cut.trim();
    cut.duration = 3;
    hand.animations = [...hand.animations.filter((c) => !PRESS_OR_RIDE.test(c.name)), cut];
    expect(Object.keys(buildHeldHand(ctl, hand, "right", () => {}).weights())).not.toContain("thumb-own");
  });
});

it("a hand without the new clips is moved at once, as it always was", async () => {
  const m = await build("right", null);
  const mixed = vi.spyOn(THREE.AnimationMixer.prototype, "update");
  const part = (n: string) => {
    const [v, min, max] = ["value", "min", "max"].map((e) => m.group.getObjectByName(`${n}_pressed_${e}`)!);
    return v!.position.distanceTo(min!.position) / max!.position.distanceTo(min!.position);
  };
  const thumbs = () => Object.fromEntries(Object.entries(m.weights()).filter(([n, v]) => n.startsWith("thumb-") && v));
  m.pose(pad(), false, 0);
  expect(thumbs()).toEqual({ "thumb-up": 1 });
  m.pose(pad({ lower: "pressed" }), false, 1);
  expect(thumbs()).toEqual({ "thumb-lower": 1 });
  expect(part("a_button")).toBeCloseTo(1, 5);
  // A tilt alone moves the stick and not the thumb; one touched is still taken before one pressed.
  m.pose(pad({}, 1, 0), false, 2);
  expect(thumbs()).toEqual({ "thumb-up": 1 });
  m.pose(pad({ lower: "touched", stick: "pressed" }), false, 3);
  expect(thumbs()).toEqual({ "thumb-lower": 1 });
  expect(part("xr_standard_thumbstick")).toBeCloseTo(1, 5);
  m.pose(pad({ lower: "touched", stick: "pressed" }), false, 4);
  expect(mixed.mock.calls.length).toBe(4);
  mixed.mockRestore();
});

it("the times are the ones asked for", () => {
  expect(THUMB_MS).toEqual({ pressed: 40, released: 60, moved: 90 });
});
