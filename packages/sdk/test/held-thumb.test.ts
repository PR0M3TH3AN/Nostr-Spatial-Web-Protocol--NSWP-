// The thumb of a held hand (src/held-thumb.ts, src/held-hands.ts): on which control it is, pressing it or only touching,
// and riding the stick as it tilts. The owner's own clips aren't in the hand files yet: made-up ones stand in
// (trials/quest-hands/made-up-thumbs.ts), whose pad goes just as far as the control under it does.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { madeUpThumbs, padOff, padOn, TILTS, type Pad } from "../../../trials/quest-hands/made-up-thumbs.js";
import { buildHeldHand, type HeldModel, type HeldSide } from "../src/held-hands.js";
import { createHeldThumb, THUMB_AT, THUMB_CLIPS, THUMB_MS, thumbHas, weighTilt } from "../src/held-thumb.js";

const glb = async (name: string) => {
  const bytes = readFileSync(join(__dirname, "..", "assets", "hands", `${name}.glb`));
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, "");
  return { scene: gltf.scene, animations: gltf.animations };
};
/** A hand, with the made-up clips (all, or those named), or as the kit's file is. */
const build = async (side: HeldSide, clips: true | string[] | null): Promise<HeldModel> => {
  const [ctl, hand] = [await glb(`controller-${side}`), await glb(`hand-${side}`)];
  // The kit's own file will have these clips one day; here it is always one without them, or with these.
  hand.animations = hand.animations.filter((c) => !/^thumb-.*-/.test(c.name));
  if (clips) hand.animations.push(...madeUpThumbs(ctl, hand).filter((c) => clips === true || clips.includes(c.name)));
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
const ALL = { tilts: true, stick: true, lower: true, upper: true };
const named = (weights: ArrayLike<number>) => Object.fromEntries(THUMB_CLIPS.map((n, i) => [n, weights[i]!] as const).filter(([, v]) => v !== 0));
const mixOf = (weights: ArrayLike<number>) => Array.from(weights).slice(0, -1).reduce((a, b) => a + b, 0);

describe("the nine clips of the stick, weighed for a tilt", () => {
  it("are never below nothing and always one in all, at every tilt and past the ends", () => {
    const w = new Float64Array(9);
    for (let x = -1.2; x <= 1.2; x += 0.1)
      for (let y = -1.2; y <= 1.2; y += 0.1) {
        weighTilt(x, y, w);
        expect(Math.min(...w), `${x}, ${y}`).toBeGreaterThanOrEqual(0);
        expect(w.reduce((a, b) => a + b, 0), `${x}, ${y}`).toBeCloseTo(1, 12);
      }
    weighTilt(NaN, NaN, w);
    expect(w[4]).toBe(1);
  });
  it("are each clip alone at its own end, and shared between the ends beside a tilt", () => {
    const w = new Float64Array(THUMB_CLIPS.length);
    for (const [name, [x, y]] of Object.entries({ ...TILTS, "thumb-stick": [0, 0] as const })) {
      weighTilt(x, y, w, THUMB_CLIPS.indexOf("thumb-stick-forward-left"));
      expect(named(w)).toEqual({ [name]: 1 });
    }
    weighTilt(0.25, -0.5, w, THUMB_CLIPS.indexOf("thumb-stick-forward-left"));
    expect(named(w)).toEqual({ "thumb-stick": 0.375, "thumb-stick-right": 0.125, "thumb-stick-forward": 0.375, "thumb-stick-forward-right": 0.125 });
  });
});

describe("which control the thumb is on", () => {
  const on = (...reads: ReturnType<typeof pad>[]) => {
    const t = createHeldThumb(ALL);
    for (const p of reads) t.read(p.buttons, p.axes[2]!, p.axes[3]!);
    return Object.entries(THUMB_AT).find(([, n]) => n === t.at)![0];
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
  const rested = (p: ReturnType<typeof pad>, has = ALL) => {
    const t = createHeldThumb(has);
    t.read(p.buttons, p.axes[2]!, p.axes[3]!);
    t.step(0, true);
    return t;
  };

  it("presses in 40 ms and lets go in 60, the button drawn in just as far", () => {
    const t = rested(pad({ lower: "touched" }));
    const seen = () => [t.weights[THUMB_CLIPS.indexOf("thumb-lower-pressed")]!, t.depth[1]!, t.moving];
    expect(run(t, pad({ lower: "pressed" }), 5, 10, seen)).toEqual([[0.25, 0.25, true], [0.5, 0.5, true], [0.75, 0.75, true], [1, 1, false], [1, 1, false]]);
    const back = run(t, pad({ lower: "touched" }), 7, 10, seen);
    back.slice(0, 5).forEach(([w, d], i) => {
      expect(w).toBeCloseTo(1 - (i + 1) / 6, 10);
      expect(d).toBe(w);
    });
    expect(back[6]).toEqual([0, 0, false]);
  });

  it("goes from one control to another in 90 ms, without a jump, and turned back on the way goes from where it is", () => {
    const t = rested(pad({ lower: "touched" }));
    let last = Array.from(t.weights);
    const most: number[] = [];
    const ask = () => {
      most.push(Math.max(...last.map((v, i) => Math.abs(v - t.weights[i]!))));
      last = Array.from(t.weights);
      expect(mixOf(t.weights)).toBeCloseTo(1, 12);
      expect(Math.min(...last)).toBeGreaterThanOrEqual(0);
      return t.moving;
    };
    const there = run(t, pad({ upper: "touched" }), 9, 10, ask);
    expect(there).toEqual([true, true, true, true, true, true, true, true, false]);
    expect(named(t.weights)).toEqual({ "thumb-upper": 1 });
    run(t, pad({ stick: "touched" }, 0.5, 0), 4, 10, ask);
    run(t, pad({ upper: "touched" }), 9, 10, ask);
    expect(named(t.weights)).toEqual({ "thumb-upper": 1 });
    expect(Math.max(...most)).toBeLessThan(0.18);
  });

  it("follows the stick with no lag, and presses on top of the tilt", () => {
    const t = rested(pad({ stick: "touched" }));
    const straight = new Float64Array(THUMB_CLIPS.length);
    for (const [x, y] of [[1, 0], [-1, 0.3], [0.2, -0.9], [0, 0]] as const) {
      run(t, pad({ stick: "touched" }, x, y), 1, 1, () => 0);
      straight.fill(0);
      weighTilt(x, y, straight, THUMB_CLIPS.indexOf("thumb-stick-forward-left"));
      expect(Array.from(t.weights)).toEqual(Array.from(straight));
      expect(t.moving).toBe(false);
    }
    run(t, pad({ stick: "pressed" }, 1, 0), 4, 10, () => 0);
    expect(named(t.weights)).toEqual({ "thumb-stick-right": 1, "thumb-stick-pressed": 1 });
    expect(t.depth[0]).toBe(1);
  });

  it("takes a button's own word for how far in it is, once it gives one", () => {
    const t = rested(pad({ upper: "touched" }));
    const in_ = () => [t.weights[THUMB_CLIPS.indexOf("thumb-upper-pressed")]!, t.depth[2]!];
    for (const v of [0.3, 0.8, 1, 0.4, 0]) expect(run(t, pad({ upper: v }), 1, 1, in_)).toEqual([[v, v]]);
  });

  it("never lets a button in ahead of a thumb still on its way, nor jump when the thumb goes to another", () => {
    const t = rested(pad());
    const late = run(t, pad({ lower: "pressed" }), 9, 10, () => [t.depth[1]!, t.weights[THUMB_CLIPS.indexOf("thumb-lower-pressed")]!]);
    for (const [d, w] of late) expect(d).toBeCloseTo(w!, 12);
    expect(late.at(-1)).toEqual([1, 1]);
    // Both held, the thumb on the lower; that let go, the thumb goes to the upper, which was in all along.
    run(t, pad({ lower: "pressed", upper: "pressed" }), 5, 10, () => 0);
    expect([...t.depth]).toEqual([0, 1, 1]);
    const swap = run(t, pad({ lower: "touched", upper: "pressed" }), 9, 10, () => [t.depth[1]!, t.depth[2]!]);
    expect(swap.every(([, u]) => u === 1)).toBe(true);
    swap.reduce((a, b) => (expect(b[0]).toBeLessThanOrEqual(a[0]!), b));
    expect(swap.at(-1)).toEqual([0, 1]);
  });

  it("plays what a file lacks by the plain touching clip", () => {
    expect(thumbHas(["thumb-stick", "thumb-lower", "thumb-upper", "thumb-rest", "thumb-up", "hand-wrap-left"])).toBeNull();
    // Some of the tilts are none of them.
    const has = thumbHas(["thumb-stick", "thumb-lower", "thumb-lower-pressed", "thumb-stick-left"]);
    expect(has).toEqual({ tilts: false, stick: false, lower: true, upper: false });
    const t = rested(pad({ stick: "pressed" }, 1, 0), has!);
    expect(named(t.weights)).toEqual({ "thumb-stick": 1 });
    expect(t.depth[0]).toBe(1);
  });
});

/** Where the pad meets a control now, and how far off that it is later, in mm. */
const touchOf = (m: HeldModel, on: "stick" | "lower" | "upper") => padOn(m.group.children[0]!, m.group.children[1]!, on);
const off = (m: HeldModel, pad: Pad) => {
  m.group.updateMatrixWorld(true);
  return padOff(pad);
};

describe.each(["left", "right"] as const)("the %s hand, with made-up clips", (side) => {
  it("keeps the thumb's pad on the stick at every tilt, pressed and not", async () => {
    const m = await build(side, true);
    let now = 1000;
    m.pose(pad({ stick: "touched" }), false, now);
    const touch = touchOf(m, "stick");
    const worst = { ends: 0, between: 0, pressed: 0, still: 0 };
    for (const kind of ["touched", "pressed"] as const) {
      for (let i = 0; i < 6; i++) m.pose(pad({ stick: kind }), false, (now += 20));
      for (let x = -1; x <= 1; x += 0.25)
        for (let y = -1; y <= 1; y += 0.25) {
          m.pose(pad({ stick: kind }, x, y), false, (now += 14));
          const far = off(m, touch);
          const at = kind === "pressed" ? "pressed" : Number.isInteger(x) && Number.isInteger(y) ? "ends" : "between";
          worst[at] = Math.max(worst[at], far);
        }
    }
    // And what a thumb that didn't move with the stick would be off by.
    const plain = await build(side, null);
    plain.pose(pad({ stick: "touched" }), false, 0);
    const met = touchOf(plain, "stick");
    plain.pose(pad({ stick: "touched" }, 1, 1), false, 1);
    worst.still = off(plain, met);
    expect(worst.ends, JSON.stringify(worst)).toBeLessThan(0.05);
    // Between the poses the thumb is a mix of them: 1.2 mm at the most with these, pressed 1.3. One that stays put, 8.
    expect(worst.between, JSON.stringify(worst)).toBeLessThan(1.5);
    expect(worst.pressed, JSON.stringify(worst)).toBeLessThan(1.5);
    expect(worst.still, JSON.stringify(worst)).toBeGreaterThan(7);
  });

  it("goes in with each button", async () => {
    const m = await build(side, true);
    let now = 1000;
    for (const on of ["lower", "upper"] as const) {
      for (let i = 0; i < 8; i++) m.pose(pad({ [on]: "touched" }), false, (now += 20));
      const touch = touchOf(m, on);
      for (let i = 0; i < 6; i++) {
        m.pose(pad({ [on]: "pressed" }), false, (now += 10));
        expect(off(m, touch), `${on} ${i}`).toBeLessThan(0.05);
      }
      for (let i = 0; i < 8; i++) {
        m.pose(pad({ [on]: "touched" }), false, (now += 10));
        expect(off(m, touch), `${on} out ${i}`).toBeLessThan(0.05);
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
    expect(m.weights()["thumb-stick"]).toBe(1);
    mixed.mockRestore();
  });

  it("makes nothing on the way that a still hand keeps: both sides moved together don't share a thumb", async () => {
    const [l, r] = [await build("left", true), await build("right", true)];
    for (let i = 0; i < 12; i++) {
      l.pose(pad({ stick: "pressed" }, 1, 0), false, i * 10);
      r.pose(pad({ upper: "touched" }), false, i * 10);
    }
    expect(l.weights()).toMatchObject({ "thumb-stick-right": 1, "thumb-stick-pressed": 1, "thumb-upper": 0 });
    expect(r.weights()).toMatchObject({ "thumb-stick-right": 0, "thumb-stick-pressed": 0, "thumb-upper": 1 });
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
