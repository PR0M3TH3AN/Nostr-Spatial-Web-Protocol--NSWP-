// The skyline without the triangles no visitor sees (src/environment.ts, `withoutUnseen`): every triangle left out
// faces away from every eye in the cylinder round the middle, so no picture changes; and about half are left out.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { bakeSkyline, createEnvironment, SKYLINE_SEEN_FROM, withoutUnseen } from "../src/environment.js";

/** Each triangle of a geometry that isn't indexed, as its three points. */
const triangles = (g: THREE.BufferGeometry): THREE.Vector3[][] => {
  const p = g.getAttribute("position") as THREE.BufferAttribute;
  const out: THREE.Vector3[][] = [];
  for (let t = 0; t < p.count; t += 3) out.push([0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, t + k)));
  return out;
};
const key = (t: THREE.Vector3[]) => t.map((v) => v.toArray().map((n) => n.toFixed(4)).join(",")).join(";");
/** Whether an eye at `e` sees the triangle's front: the only side a one-sided material draws. */
const facing = (t: THREE.Vector3[], e: THREE.Vector3) => new THREE.Vector3().subVectors(t[1]!, t[0]!).cross(new THREE.Vector3().subVectors(t[2]!, t[0]!)).dot(new THREE.Vector3().subVectors(e, t[0]!)) > 0;
/** Eyes all through the cylinder: its rim, its middle, its top and bottom, and between. */
const eyes = (radius: number, low: number, high: number) => {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    for (const r of [0, 0.5, 1]) for (const y of [low, (low + high) / 2, high]) out.push(new THREE.Vector3(Math.sin(a) * r * radius, y, Math.cos(a) * r * radius));
  }
  return out;
};
const leftOutSeen = (before: THREE.Vector3[][], after: THREE.BufferGeometry, seen: THREE.Vector3[]) => {
  const kept = new Set(triangles(after).map(key));
  return before.filter((t) => !kept.has(key(t)) && seen.some((e) => facing(t, e))).length;
};

describe("a skyline without what nobody sees", () => {
  it("leaves out a box's back, roof and underneath, seen from far in front; keeps its front and the sides an eye can see", () => {
    const g = new THREE.BoxGeometry(10, 30, 10).toNonIndexed();
    g.translate(0, 15, -120);
    const before = triangles(g);
    expect(withoutUnseen(g, 20, 0.05, 20)).toBe(6);
    // Its front and its two sides (each seen from some eye 20 m either side of the middle): six triangles of twelve.
    expect(g.getAttribute("position").count / 3).toBe(6);
    expect(leftOutSeen(before, g, eyes(20, 0.05, 20))).toBe(0);
  });

  it("keeps a roof an eye can be above, and leaves out nothing of a geometry all of which is seen", () => {
    const g = new THREE.BoxGeometry(10, 8, 10).toNonIndexed();
    g.translate(0, 4, -40);
    withoutUnseen(g, 20, 0.05, 30);
    const kept = triangles(g);
    expect(kept.some((t) => t.every((v) => Math.abs(v.y - 8) < 1e-6))).toBe(true);
    const front = new THREE.PlaneGeometry(4, 4).toNonIndexed();
    front.translate(0, 2, -30);
    expect(withoutUnseen(front, 20, 0.05, 30)).toBe(0);
  });

  it("is the environment's skyline: nothing left out faces any eye a visitor can have, and over a third is left out", () => {
    const clear = 14;
    const seed = 4242;
    const whole = bakeSkyline(clear, seed);
    const before = triangles(whole);
    const cut = whole.clone();
    const radius = clear + SKYLINE_SEEN_FROM.past;
    const out = withoutUnseen(cut, radius, SKYLINE_SEEN_FROM.low, SKYLINE_SEEN_FROM.high);
    const left = cut.getAttribute("position").count / 3;
    expect(out + left).toBe(before.length);
    expect(out / before.length).toBeGreaterThan(0.35);
    expect(leftOutSeen(before, cut, eyes(radius, SKYLINE_SEEN_FROM.low, SKYLINE_SEEN_FROM.high))).toBe(0);
    // What the environment draws is that cut, every attribute kept with its triangle.
    const env = createEnvironment(0xffb703, { seed });
    const drawn = (env.group.getObjectByName("skyline") as THREE.Mesh).geometry;
    expect(Object.keys(drawn.attributes).sort()).toEqual(Object.keys(whole.attributes).sort());
    for (const name of Object.keys(drawn.attributes)) expect(Array.from(drawn.getAttribute(name).array)).toEqual(Array.from(cut.getAttribute(name).array));
  });
});
