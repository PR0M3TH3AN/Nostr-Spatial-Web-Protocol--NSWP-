import { describe, expect, it } from "vitest";
import { Vector3 } from "three";
import { stillBank } from "../src/surroundings.js";

describe("water that lies still at the level of the whole map mirrors too", () => {
  const eye = new Vector3(3.25, -1.4, -22.5), flooded = (x: number, z: number) => (z < -15000 && z > -30000 ? -2510 : -Infinity);
  it("finds the flooded corridor beside the visitor, and only that", () => {
    const bank = stillBank(-2.51, 64, eye, flooded)!;
    expect(bank.y).toBeCloseTo(-2.42);
    expect(bank.surface).toMatchObject({ id: -2, river: false });
    expect(bank.surface!.reach!.every((d) => d.z < -15 && d.z > -30)).toBe(true);
  });
  it("gives none on dry ground, far above it, or for a pond at another height", () => {
    expect(stillBank(-2.51, 64, eye, () => -Infinity)).toBeUndefined();
    expect(stillBank(-2.51, 64, new Vector3(0, 20, -22), flooded)).toBeUndefined();
    expect(stillBank(-2.51, 64, eye, () => 500)).toBeUndefined();
  });
});
