import { expect, it } from "vitest";
import { nearFade, nearFull, nearGain, reachNext, reachUnder } from "../src/near-reach.js";
import { FineWalls } from "../src/surface-detail.js";

/** The strength at so many metres as a shader's own line says it. */
function strength(glsl: string, metres: number, reach: number) {
  const line = /=\s*(\(1\.-smoothstep\(1\.6,.*?\)\)\*\w+\.y)/.exec(glsl)![1]!;
  const js = line.replace(/length\(\w+\)|fineDistance|thingFar/g, "metres").replace(/\w+Range\.x/g, "reach").replace(/\w+Range\.y/g, "1").replace(/min\(/g, "Math.min(");
  const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  return new Function("smoothstep", "metres", "reach", "return " + js)(smoothstep, metres, reach) as number;
}

it("is all there up to 1.6 m however late the pictures are, and only reaches less far", () => {
  for (const pressure of [0, 0.5, 0.8, 1]) {
    const reach = reachUnder(pressure);
    for (const metres of [0.2, 1, nearFull]) expect(nearGain(metres, reach)).toBe(1);
    expect(strength("float a=" + nearFade("fineRange", "fineDistance") + ";", 1, reach)).toBe(1);
  }
  // What is farther off gives way first, and even at the end there is no line where it stops.
  expect([reachUnder(0), reachUnder(0.5), reachUnder(1)]).toEqual([3, 3, 2.2]);
  expect(nearGain(1.9, reachUnder(1))).toBeCloseTo(0.5);
});

it("moves its end so slowly that nobody sees it go, there and back", () => {
  let reach = reachUnder(0);
  for (let i = 0; i < 72; i++) reach = reachNext(reach, 1, 1000 / 72);
  expect(reach).toBeCloseTo(2.8);
  for (let i = 0; i < 300; i++) reach = reachNext(reach, 1, 1000 / 72);
  expect(reach).toBeCloseTo(2.2);
  // One long wait is no jump.
  expect(reachNext(reach, 0, 900) - reach).toBeCloseTo(0.008);
});

it("gives a wall, a floor and a thing in a headset that is late their full strength", () => {
  let pressure = 1, frame = 0;
  const fine = new FineWalls();
  fine.automatic(() => false, () => pressure);
  const draw = (n: number, presenting = true) => {
    for (let i = 0; i < n; i++) fine.observe({ info: { render: { frame: ++frame } }, xr: { isPresenting: presenting }, getRenderTarget: () => null } as never);
    return fine.uniforms.fineRange.value;
  };
  const clock = performance.now.bind(performance);
  let now = clock();
  performance.now = () => (now += 14);
  try {
    expect(draw(1).y).toBe(1);
    const late = draw(400);
    expect([late.x, late.y]).toEqual([2.2, 1]);
    expect(nearGain(1, late.x)).toBe(1);
    pressure = 0;
    expect(draw(400).x).toBe(3);
    // A computer never gives way, whatever the headset said before.
    pressure = 1;
    expect(draw(10, false).x).toBe(3);
  } finally { performance.now = clock; }
});
