/** The sign on a thing (price-sign.ts): what it says, and that it is only read. */
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPriceSign, markWords, PRICE_SIGN } from "../src/price-sign.js";

const g = globalThis as Record<string, unknown>;
let said: string[] = [];
beforeEach(() => {
  said = [];
  const pen = new Proxy({}, { get: (_t, key) => (key === "measureText" ? (s: string) => ({ width: s.length * 30 }) : key === "fillText" ? (s: string) => void said.push(s) : () => {}), set: () => true });
  g.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
});
afterEach(() => void delete g.document);

describe("the price sign", () => {
  it("says what a thing is to the visitor in words, never only in a colour, and never \"Paid\"", () => {
    expect([markWords({ is: "costs", price: "900 sats" }), markWords({ is: "costs-unknown" }), markWords({ is: "free" }), markWords({ is: "yours" })]).toEqual(["900 sats", "Costs sats", "Free", "Yours"]);
  });

  it("shows the name, the mark and the lines, and changes when told", () => {
    const sign = createPriceSign({ name: "Little trefoil", mark: { is: "costs", price: "900 sats" }, lines: ["Made by Ada"] });
    expect(said).toEqual(["Little trefoil", "900 sats", "Made by Ada"]);
    said = [];
    sign.says({ name: "Little trefoil", mark: { is: "yours" } });
    expect(said).toEqual(["Little trefoil", "Yours"]);
    sign.dispose();
  });

  it("says something else in place of its price for a while, and then what is true of it by then", () => {
    const sign = createPriceSign({ name: "Little trefoil", mark: { is: "costs", price: "900 sats" }, lines: ["Made by Ada"] });
    said = [];
    sign.tells("BitLogin asks. Look at your wrist.");
    expect(said).toEqual(["Little trefoil", "BitLogin asks.", "Look at your wrist."]);
    sign.says({ name: "Little trefoil", mark: { is: "yours" } });
    said = [];
    sign.tells(null);
    expect(said).toEqual(["Little trefoil", "Yours"]);
    sign.dispose();
  });

  it("cuts a name too long for it, and is never wider than it may be", () => {
    const sign = createPriceSign({ name: "x".repeat(300) });
    expect(said[0]).toMatch(/^x+…$/);
    expect(sign.object.scale.x).toBeLessThanOrEqual(PRICE_SIGN.widest + 1e-3);
    sign.dispose();
  });

  it("lets a ray through to the thing under it, and grows upwards from its own place", () => {
    const sign = createPriceSign({ name: "Little trefoil" });
    sign.object.position.set(0, 0, -2);
    sign.object.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.05, 0), new THREE.Vector3(0, 0, -1));
    ray.camera = new THREE.PerspectiveCamera();
    expect(ray.intersectObject(sign.object)).toEqual([]);
    expect(sign.object.center.y).toBe(0);
    sign.dispose();
  });
});
