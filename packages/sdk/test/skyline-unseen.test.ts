// The skyline without the triangles no visitor sees (src/environment.ts, `withoutUnseen`): every triangle left out
// faces away from every eye in the cylinder round the middle a world says, so no picture changes; a world that says
// nothing has nothing left out.
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { bakeSkyline, createEnvironment, withoutUnseen } from "../src/environment.js";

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

  it("is the environment's skyline where a world says where eyes are (the Grove's): nothing seen left out, over a third cut", () => {
    const clear = 14;
    const seed = 4242;
    const whole = bakeSkyline(clear, seed);
    const before = triangles(whole);
    const seenFrom = { radius: 40, high: 30 };
    const env = createEnvironment(0xffb703, { seed, seenFrom });
    const cut = (env.group.getObjectByName("skyline") as THREE.Mesh).geometry;
    const left = cut.getAttribute("position").count / 3;
    expect(1 - left / before.length).toBeGreaterThan(0.35);
    expect(leftOutSeen(before, cut, eyes(seenFrom.radius, 0, seenFrom.high))).toBe(0);
    // Every attribute kept with its triangle: the cut is the whole, less whole triangles.
    expect(Object.keys(cut.attributes).sort()).toEqual(Object.keys(whole.attributes).sort());
    const again = whole.clone();
    withoutUnseen(again, seenFrom.radius, 0, seenFrom.high);
    for (const name of Object.keys(cut.attributes)) expect(Array.from(cut.getAttribute(name).array)).toEqual(Array.from(again.getAttribute(name).array));
  });

  it("leaves out nothing where a world doesn't say where eyes can be: every world built on world.ts but those that say", () => {
    const whole = bakeSkyline(14, 77);
    const env = createEnvironment(0xffb703, { seed: 77 });
    expect((env.group.getObjectByName("skyline") as THREE.Mesh).geometry.getAttribute("position").count).toBe(whole.getAttribute("position").count);
  });

  it("keeps every face an eye sees in a 256 m Forge layout up to 100 m high, said as its seenFrom, or not said", () => {
    const whole = bakeSkyline(14, 4242);
    const before = triangles(whole);
    // A 4 x 4 array of 64 m plots round the middle, eyes from the ground to 100 m: on a grid all over it.
    const forge: THREE.Vector3[] = [];
    for (let x = -128; x <= 128; x += 16) for (let z = -128; z <= 128; z += 16) for (const y of [0, 2, 25, 60, 100]) forge.push(new THREE.Vector3(x, y, z));
    // Said: the cylinder round that square (its corners 181 m out), as high.
    const said = createEnvironment(0xffb703, { seed: 4242, seenFrom: { radius: Math.hypot(128, 128), high: 100 } });
    const cut = (said.group.getObjectByName("skyline") as THREE.Mesh).geometry;
    expect(leftOutSeen(before, cut, forge)).toBe(0);
    // Not said: the whole skyline, so every face any of them sees.
    const unsaid = createEnvironment(0xffb703, { seed: 4242 });
    expect(leftOutSeen(before, (unsaid.group.getObjectByName("skyline") as THREE.Mesh).geometry, forge)).toBe(0);
    expect((unsaid.group.getObjectByName("skyline") as THREE.Mesh).geometry.getAttribute("position").count).toBe(whole.getAttribute("position").count);
  });

  it("is right for any cylinder, eyes among the towers too", () => {
    const whole = bakeSkyline(14, 9);
    const before = triangles(whole);
    for (const [radius, high] of [[150, 100], [320, 200]] as const) {
      const cut = whole.clone();
      withoutUnseen(cut, radius, 0, high);
      expect(leftOutSeen(before, cut, eyes(radius, 0, high))).toBe(0);
    }
  });
});
