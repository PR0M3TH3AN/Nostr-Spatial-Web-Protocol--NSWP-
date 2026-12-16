/**
 * The kit's sky (environment.ts) is worked out only where it shows: drawn after everything opaque, at the far plane,
 * tested against what is already there, and before the Airlock chamber's parts, which are drawn on a depth cleared for
 * them.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { CHAMBER_ORDER } from "../src/chamber.js";
import { createEnvironment, SKY_ORDER } from "../src/environment.js";

describe("the sky", () => {
  it("is drawn after what is opaque and before the chamber, tested against depth and writing none", () => {
    const env = createEnvironment(0x6cf0ff);
    let sky: THREE.Mesh | null = null;
    env.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (m?.uniforms?.uPlanet) sky = o as THREE.Mesh;
    });
    expect(sky).not.toBeNull();
    const s = sky! as THREE.Mesh;
    const m = s.material as THREE.ShaderMaterial;
    expect(s.renderOrder).toBe(SKY_ORDER);
    expect(SKY_ORDER).toBeGreaterThan(0);
    expect(SKY_ORDER).toBeLessThan(CHAMBER_ORDER);
    expect(m.transparent).toBe(false);
    expect(m.depthTest).toBe(true);
    expect(m.depthWrite).toBe(false);
    expect(m.depthFunc).toBe(THREE.LessEqualDepth);
    // At the far plane: z = w, so it passes only where nothing nearer was drawn.
    expect(m.vertexShader).toContain("p.xyww");
  });
});
