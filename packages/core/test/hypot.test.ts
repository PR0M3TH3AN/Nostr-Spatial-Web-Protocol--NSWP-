import { describe, expect, it } from "vitest";
import { hypot, hypot3 } from "../src/index.js";

/** The same bits, -0 and NaN included. */
const same2 = (a: number, b: number) => Object.is(hypot(a, b), Math.hypot(a, b));
const same3 = (a: number, b: number, c: number) => Object.is(hypot3(a, b, c), Math.hypot(a, b, c));

/** A seeded generator, so a failure is found again. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Any finite double, from random bits. */
function anyDouble(r: () => number) {
  const buf = new Float64Array(1);
  const bits = new Uint32Array(buf.buffer);
  return () => {
    for (;;) {
      bits[0] = (r() * 4294967296) >>> 0;
      bits[1] = (r() * 4294967296) >>> 0;
      if (Number.isFinite(buf[0]!)) return buf[0]!;
    }
  };
}

const SPECIAL = [
  0, -0, 1, -1, 0.5, 3, 4, NaN, Infinity, -Infinity, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE,
  -Number.MAX_VALUE, Number.EPSILON, 1e-300, 1e300, 1e-160, 1e160, 2 ** -1074, 2 ** 1023, 1 - Number.EPSILON / 2,
];

describe("hypot: Math.hypot's own number for two, without its allocation", () => {
  it("is Math.hypot's to the bit on a million pairs of the sizes a world's distances are made of", () => {
    const r = rng(290);
    let bad = 0;
    for (let i = 0; i < 1_000_000; i++) if (!same2((r() - 0.5) * 80, (r() - 0.5) * 80)) bad++;
    expect(bad).toBe(0);
  });
  it("is Math.hypot's to the bit across every scale, from the smallest numbers to the largest", () => {
    const d = anyDouble(rng(7));
    let bad = 0;
    for (let i = 0; i < 300_000; i++) {
      const a = d(),
        b = d();
      if (!same2(a, b) || !same2(a, a * 1.000001) || !same2(a, a / 3)) bad++;
    }
    expect(bad).toBe(0);
  });
  it("is Math.hypot's on the special values and the edges, in either order", () => {
    for (const a of SPECIAL) for (const b of SPECIAL) expect(same2(a, b), `${a}, ${b}`).toBe(true);
  });
  it("is Math.hypot's once optimised, in a hot loop", () => {
    const r = rng(11);
    const xs = new Float64Array(1 << 14).map(() => (r() - 0.5) * 30);
    let bad = 0;
    for (let round = 0; round < 40; round++) for (let i = 0; i < xs.length - 1; i++) if (!same2(xs[i]!, xs[i + 1]!)) bad++;
    expect(bad).toBe(0);
  });
});

describe("hypot3: Math.hypot's own number for three, without its allocation", () => {
  it("is Math.hypot's to the bit on a million triples of the sizes a world's distances are made of", () => {
    const r = rng(3);
    let bad = 0;
    for (let i = 0; i < 1_000_000; i++) if (!same3((r() - 0.5) * 80, (r() - 0.5) * 20, (r() - 0.5) * 80)) bad++;
    expect(bad).toBe(0);
  });
  it("is Math.hypot's to the bit across every scale, the sizes far apart and near", () => {
    const d = anyDouble(rng(13));
    let bad = 0;
    for (let i = 0; i < 300_000; i++) {
      const a = d(),
        b = d(),
        c = d();
      if (!same3(a, b, c) || !same3(a, a * 1.000001, a / 3) || !same3(a, b, a)) bad++;
    }
    expect(bad).toBe(0);
  });
  it("is Math.hypot's on the special values and the edges, in every order", () => {
    for (const a of SPECIAL) for (const b of SPECIAL) for (const c of SPECIAL) expect(same3(a, b, c), `${a}, ${b}, ${c}`).toBe(true);
  });
  it("is Math.hypot's once optimised, in a hot loop", () => {
    const r = rng(17);
    const xs = new Float64Array(1 << 14).map(() => (r() - 0.5) * 30);
    let bad = 0;
    for (let round = 0; round < 40; round++) for (let i = 0; i < xs.length - 2; i++) if (!same3(xs[i]!, xs[i + 1]!, xs[i + 2]!)) bad++;
    expect(bad).toBe(0);
  });
});
