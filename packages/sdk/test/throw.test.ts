// A headset's throw, the hand's own (throw.ts; docs/plans/intent-in-every-mode.md, step 3).
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { handThrow, THROW_MOST, type HandSample } from "../src/throw.js";

const q = (axis: [number, number, number], angle: number) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis).normalize(), angle).toArray() as [number, number, number, number];
const still = q([0, 1, 0], 0);

describe("a throw from the hand's own motion", () => {
  it("leaves with the speed and way of the last tenth of a second, and nothing earlier", () => {
    // Slow for a while, then 5 m/s ahead (-z) and a little up over the last 0.1 s, at 90 frames a second.
    const samples: HandSample[] = [];
    for (let i = 0; i <= 30; i++) samples.push({ t: i / 90, at: [0, 1, -0.1 * (i / 30)], turn: still });
    const from = samples[samples.length - 1]!;
    for (let i = 1; i <= 9; i++) samples.push({ t: from.t + i / 90, at: [0, from.at[1] + (1 * i) / 90, from.at[2] - (5 * i) / 90], turn: still });
    const t = handThrow(samples);
    expect(t.velocity[2]).toBeCloseTo(-5, 1);
    expect(t.velocity[1]).toBeCloseTo(1, 1);
    expect(t.velocity[0]).toBeCloseTo(0, 6);
    expect(t.speed).toBeCloseTo(Math.hypot(5, 1), 1);
    expect(t.spin).toEqual([0, 0, 0]);
  });

  it("spins as the wrist turned, about its own axis", () => {
    // A quarter turn about z over 0.1 s: about 15.7 radians a second.
    const samples: HandSample[] = [0, 0.05, 0.1].map((t) => ({ t, at: [0, 1, 0], turn: q([0, 0, 1], (Math.PI / 2) * (t / 0.1)) }));
    const t = handThrow(samples);
    expect(t.spin[2]).toBeCloseTo(Math.PI / 2 / 0.1, 1);
    expect(Math.abs(t.spin[0]) + Math.abs(t.spin[1])).toBeLessThan(1e-6);
    expect(t.speed).toBe(0);
  });

  it("is nothing from a still hand or too few samples, and never faster than anything sent out", () => {
    expect(handThrow([])).toEqual({ velocity: [0, 0, 0], spin: [0, 0, 0], speed: 0 });
    expect(handThrow([{ t: 0, at: [0, 1, 0], turn: still }])).toEqual({ velocity: [0, 0, 0], spin: [0, 0, 0], speed: 0 });
    const flung = handThrow([
      { t: 0, at: [0, 1, 0], turn: still },
      { t: 0.01, at: [0, 1, -5], turn: still },
    ]);
    expect(flung.speed).toBe(THROW_MOST);
    expect(Math.hypot(...flung.velocity)).toBeCloseTo(THROW_MOST, 6);
    // Nonsense in, nothing out.
    expect(handThrow([{ t: 0, at: [0, 0, 0], turn: still }, { t: 0.05, at: [Number.NaN, 0, 0], turn: still }]).speed).toBe(0);
  });
});
