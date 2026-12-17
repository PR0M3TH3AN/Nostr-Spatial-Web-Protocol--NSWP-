// Writing a shared draw's instances only where they changed (batch-put.ts): each number compared as a 32-bit buffer
// keeps it, so a number the buffer can't hold exactly is never counted as changed when it hasn't.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { batchPut, batchPut3, batchPut4, batchPutMatrix } from "../src/batch-put.js";

describe("batch-put", () => {
  it("writes a number and says so once; the same number again, though a buffer can't hold it, is no change", () => {
    const a = new Float32Array(4);
    expect(batchPut(a, 1, 0.1)).toBe(true);
    expect(a[1]).toBe(Math.fround(0.1));
    expect(batchPut(a, 1, 0.1)).toBe(false);
    expect(batchPut(a, 1, 0.2)).toBe(true);
    expect(batchPut(a, 0, 0)).toBe(false);
  });

  it("writes every number of three or four at an instance, and says whether any differed", () => {
    const a = new Float32Array(8);
    expect(batchPut4(a, 1, 0.1, 0.2, 0.3, 0.4)).toBe(true);
    expect(Array.from(a.slice(4))).toEqual([0.1, 0.2, 0.3, 0.4].map(Math.fround));
    expect(batchPut4(a, 1, 0.1, 0.2, 0.3, 0.4)).toBe(false);
    // Only the last differs: still written, and said.
    expect(batchPut4(a, 1, 0.1, 0.2, 0.3, 0.5)).toBe(true);
    expect(a[7]).toBe(Math.fround(0.5));
    const b = new Float32Array(6);
    expect(batchPut3(b, 1, 0.7, 0, 0.9)).toBe(true);
    expect(Array.from(b.slice(3))).toEqual([0.7, 0, 0.9].map(Math.fround));
    expect(batchPut3(b, 1, 0.7, 0, 0.9)).toBe(false);
    // The first differs, the others not: all three still checked and the first written.
    expect(batchPut3(b, 1, 0.8, 0, 0.9)).toBe(true);
    expect(b[3]).toBe(Math.fround(0.8));
  });

  it("writes a matrix at an instance as an instanced mesh keeps it, and a turned one again is no change", () => {
    const mesh = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(), 2);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(0.1, 1.3, -2.7), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.7, 0)), new THREE.Vector3(0.3, 0.3, 0.3));
    const a = mesh.instanceMatrix.array as Float32Array;
    expect(batchPutMatrix(a, 1, m.elements)).toBe(true);
    const got = new THREE.Matrix4();
    mesh.getMatrixAt(1, got);
    got.elements.forEach((v, k) => expect(v).toBe(Math.fround(m.elements[k]!)));
    expect(batchPutMatrix(a, 1, m.elements)).toBe(false);
    m.elements[13] += 0.5;
    expect(batchPutMatrix(a, 1, m.elements)).toBe(true);
    // The other instance untouched.
    mesh.getMatrixAt(0, got);
    expect(got.equals(new THREE.Matrix4().makeScale(1, 1, 1))).toBe(true);
  });
});
