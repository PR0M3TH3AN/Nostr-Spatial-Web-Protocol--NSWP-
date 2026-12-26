/**
 * The environment's skyline (environment.ts): every tower and arch in one shape and one draw, where four kinds of
 * tower and the arches were five InstancedMeshes of the same alloy. Baked so it draws exactly as they did.
 */
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bakePlaced, createEnvironment } from "../src/environment.js";
import { floorIsClear } from "../src/floor-clear.js";

/** A small non-indexed shape with every attribute MeshBuilder gives. */
const shape = () => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 1, 0, 0, 0, 1, 0], 3));
  g.setAttribute("tone", new THREE.Float32BufferAttribute([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9], 3));
  g.setAttribute("glow", new THREE.Float32BufferAttribute([0, 0.5, 1], 1));
  g.setAttribute("flow", new THREE.Float32BufferAttribute([1, 2, 3], 1));
  return g;
};

describe("the environment and the floor", () => {
  it("never stands between the eye and the floor: a press on the floor past the middle of the world is a walk", () => {
    const env = createEnvironment(0x6cf0ff);
    env.group.updateMatrixWorld(true);
    // Where a new world's visitor stands, looking at the floor across the middle, straight ahead and to a side.
    const eye = new THREE.Vector3(0, 1.6, 4);
    for (const at of [new THREE.Vector3(0, 0, -1.3), new THREE.Vector3(-1.1, 0, 0.2), new THREE.Vector3(0, 0, -6)]) {
      const ray = new THREE.Raycaster(eye, at.clone().sub(eye).normalize());
      expect(floorIsClear(ray, at, [env.group])).toBe(true);
    }
  });
});

describe("the skyline", () => {
  it("is one mesh of the alloy, with no InstancedMesh left, and as many vertices as its towers and arches placed", () => {
    const env = createEnvironment(0x6cf0ff);
    const instanced: THREE.Object3D[] = [];
    const meshes: THREE.Mesh[] = [];
    env.group.traverse((o) => {
      if ((o as THREE.InstancedMesh).isInstancedMesh) instanced.push(o);
      else if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh);
    });
    expect(instanced).toHaveLength(0);
    // The sky, the floor and the skyline.
    expect(meshes.map((m) => m.name).filter((n) => n === "skyline")).toHaveLength(1);
    expect(meshes).toHaveLength(3);
    const skyline = meshes.find((m) => m.name === "skyline")!;
    expect(skyline.frustumCulled).toBe(false);
    // Never tried by a ray: as one shape round the whole place, a ray would be tried against all its triangles.
    expect(skyline.userData.nswpNoHit).toBe(true);
    expect(skyline.userData.nswpFar).toBe(true);
    expect(Object.keys(skyline.geometry.attributes).sort()).toEqual(["color", "flow", "glow", "normal", "position", "tone"]);
    expect(skyline.geometry.attributes.position!.count % 3).toBe(0);
    // Off, as before: no skyline at all.
    let none = 0;
    createEnvironment(0x6cf0ff, { skyline: false }).group.traverse((o) => void (o.name === "skyline" && none++));
    expect(none).toBe(0);
  });

  it("raised later, in pieces (a start behind the stars), is the same skyline to the last number", async () => {
    const find = (env: ReturnType<typeof createEnvironment>) => env.group.getObjectByName("skyline") as THREE.Mesh;
    const at = (x: number, z: number) => Math.hypot(x, z) > 70;
    const whole = find(createEnvironment(0x6cf0ff, { seed: 5, seen: at } as never));
    const env = createEnvironment(0x6cf0ff, { seed: 5, seen: at, horizonLater: true } as never);
    const later = find(env);
    expect(Object.keys(later.geometry.attributes)).toEqual([]);
    let turns = 0;
    await env.raiseHorizon(async () => void turns++);
    expect(turns).toBeGreaterThan(3);
    expect(find(env)).toBe(later);
    expect(Object.keys(later.geometry.attributes)).toEqual(Object.keys(whole.geometry.attributes));
    for (const [name, a] of Object.entries(whole.geometry.attributes))
      expect(Buffer.from(later.geometry.attributes[name]!.array.buffer).equals(Buffer.from((a as THREE.BufferAttribute).array.buffer))).toBe(true);
  });

  it("bakes each copy as the alloy drew it instanced: positions by the placement, normals by its own 3 × 3, the rest copied", () => {
    const a = new THREE.Matrix4().compose(new THREE.Vector3(10, 0, -4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2), new THREE.Vector3(7, 30, 7));
    const b = new THREE.Matrix4().makeTranslation(-3, 0, 2);
    const g = bakePlaced([{ geometry: shape(), at: [a, b] }, { geometry: shape(), at: [b] }]);
    expect(g.index).toBeNull();
    expect(g.attributes.position!.count).toBe(9);
    const src = shape();
    for (const [copy, m] of [[0, a], [1, b], [2, b]] as const) {
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Vector3().fromBufferAttribute(src.attributes.position!, i).applyMatrix4(m);
        const n = new THREE.Vector3().fromBufferAttribute(src.attributes.normal!, i).applyMatrix3(new THREE.Matrix3().setFromMatrix4(m));
        const at = copy * 3 + i;
        expect(new THREE.Vector3().fromBufferAttribute(g.attributes.position!, at).distanceTo(p)).toBeLessThan(1e-5);
        expect(new THREE.Vector3().fromBufferAttribute(g.attributes.normal!, at).distanceTo(n)).toBeLessThan(1e-5);
        expect(g.attributes.glow!.getX(at)).toBe(src.attributes.glow!.getX(i));
        expect(g.attributes.flow!.getX(at)).toBe(src.attributes.flow!.getX(i));
        expect(g.attributes.tone!.getZ(at)).toBeCloseTo(src.attributes.tone!.getZ(i));
      }
    }
    // Not the normal matrix: a tower stretched 30 tall keeps the alloy's own shading, unnormalised as the shader takes it.
    expect(new THREE.Vector3().fromBufferAttribute(g.attributes.normal!, 2).length()).toBeCloseTo(30);
  });
});
