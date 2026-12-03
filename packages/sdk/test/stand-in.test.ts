// What stands for a person while the Docent's file is coming, or where it can't be had (stand-in.ts): a plain capsule
// in their colour, never the old figure of parts (docs/plans/docent-figure.md, phase 3, slice 3).
import { generatedLook } from "@nswp/core";
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createStandIn } from "../src/stand-in.js";

describe("a stand-in", () => {
  it("is one dim capsule in their look's main colour, from near the floor to over their eyes, as a presence places it", () => {
    const look = { ...generatedLook("stand-in test"), color: "#336699" };
    const s = createStandIn(look);
    expect(s.group.name).toBe("stand-in");
    expect(s.look).toBe(look);
    // As a presence moves it: the head at the eyes (1.6 m), the body 0.45 m under it.
    s.head.position.set(0, 1.6, 0);
    s.torso.position.set(0, 1.6 - 0.45, 0);
    s.group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(s.torso);
    expect(box.min.y).toBeGreaterThan(0.03);
    expect(box.min.y).toBeLessThan(0.1);
    expect(box.max.y).toBeGreaterThan(1.6);
    expect(box.max.y).toBeLessThan(1.7);
    const metal = s.metal as THREE.MeshStandardMaterial;
    expect(metal.color.getHexString()).toBe(new THREE.Color("#336699").multiplyScalar(0.6).getHexString());
    expect(metal.transparent).toBe(true);
    // One mesh to draw while the hands are down, and nothing of the old figure's parts.
    expect(s.hands.every((h) => !h.visible)).toBe(true);
    expect(s.group.children.filter((c) => (c as THREE.Mesh).isMesh && c.visible)).toEqual([s.torso]);
    s.dispose();
  });

  it("takes a seed where it has no look, as every figure does", () => {
    const s = createStandIn("a seed");
    expect(s.look).toEqual(generatedLook("a seed"));
    s.dispose();
  });
});
