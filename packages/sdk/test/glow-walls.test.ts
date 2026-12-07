// Glowing walls (glow-walls.ts; docs/backlog/cyberspace-glowing-walls-and-detail.md): segments and runs, a run that
// follows its length, light only, still under reduced motion with the glow kept, and its look's options.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createGlowWalls, GLOW_MOTES_MOST, GLOW_RUN_SHORTEST, GLOW_WALL_COLOR, GLOW_WALL_DENSITY, GLOW_WALL_HEIGHT } from "../src/glow-walls.js";

const wallsOf = (group: THREE.Group) => {
  const found: THREE.Mesh[] = [];
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh);
  });
  return found;
};
const uniform = (m: THREE.Mesh, name: string) => (m.material as THREE.ShaderMaterial).uniforms[name]!.value;

describe("glowing walls", () => {
  it("a segment is one wall from one point on the floor to the other, its foot on the floor", () => {
    const w = createGlowWalls({ segments: [{ from: [-6, -6], to: [6, -6] }, { from: [6, -6], to: [6, 6] }] });
    expect(w.info().walls).toBe(2);
    const [a, b] = wallsOf(w.group);
    expect(a!.scale.x).toBeCloseTo(12, 6);
    expect(uniform(a!, "uLength")).toBeCloseTo(12, 6);
    w.group.updateMatrixWorld(true);
    // The second runs along x = 6 from z −6 to 6, from the floor to the glow's height.
    b!.geometry.computeBoundingBox();
    const box = b!.geometry.boundingBox!.clone().applyMatrix4(b!.matrixWorld);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(GLOW_WALL_HEIGHT, 6);
    expect(box.min.x).toBeCloseTo(6, 3);
    expect(box.min.z).toBeCloseTo(-6, 3);
    expect(box.max.z).toBeCloseTo(6, 3);
  });

  it("a run is a corridor's two sides, closed at its far end if asked, and follows a length that is a function", () => {
    let length = 10;
    const w = createGlowWalls({ runs: [{ at: [0, 0], half: 2.75, length: () => length, closed: true }, { at: [5, 5], turn: 90, half: 1, length: 1 }] });
    // Three for the first (two sides and its end), two for the second.
    expect(w.info().walls).toBe(5);
    // The shortest a run is, whatever its length says.
    expect(w.info().lengths).toEqual([10, GLOW_RUN_SHORTEST]);
    length = 20;
    // Read a few times a second, not every frame.
    w.update(0.1);
    expect(w.info().lengths[0]).toBe(10);
    w.update(0.1);
    w.update(0.05);
    expect(w.info().lengths[0]).toBe(20);
    const [left, right, end] = wallsOf(w.group);
    expect(left!.scale.x).toBe(20);
    expect(uniform(right!, "uLength")).toBe(20);
    expect(right!.position.z).toBe(-20);
    expect(end!.position.z).toBe(-20);
    // A run turned 90 runs toward −x from where it begins.
    w.group.updateMatrixWorld(true);
    const second = wallsOf(w.group)[3]!;
    second.geometry.computeBoundingBox();
    const placed = second.geometry.boundingBox!.clone().applyMatrix4(second.matrixWorld);
    expect(placed.min.x).toBeCloseTo(5 - GLOW_RUN_SHORTEST, 3);
    expect(placed.max.x).toBeCloseTo(5, 3);
  });

  it("is light only: a ray finds none of it, and it is drawn added to what is behind, never covering it", () => {
    const w = createGlowWalls({ segments: [{ from: [-3, -2], to: [3, -2] }], runs: [{ at: [0, 0], half: 2, length: 8 }], motes: 50 });
    expect(w.info().pointable).toBe(0);
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 1, 5), new THREE.Vector3(0, 0, -1));
    expect(ray.intersectObject(w.group, true)).toHaveLength(0);
    w.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m) return;
      expect(m.blending).toBe(THREE.AdditiveBlending);
      expect(m.depthWrite).toBe(false);
      expect(m.transparent).toBe(true);
    });
  });

  it("stands still for a visitor with Motion off: the traces' clock stops, the walls stay", () => {
    let motion = true;
    const w = createGlowWalls({ segments: [{ from: [0, 0], to: [4, 0] }], motion: () => motion });
    w.update(0.05);
    w.update(0.05);
    expect(w.info().time).toBeCloseTo(0.1, 6);
    motion = false;
    w.update(0.05);
    expect(w.info()).toMatchObject({ moving: false, walls: 1 });
    expect(w.info().time).toBeCloseTo(0.1, 6);
    // A long frame moves it no more than a tenth of a second.
    motion = true;
    w.update(5);
    expect(w.info().time).toBeCloseTo(0.2, 6);
  });

  it("its look: colour, height, density and motes, each kept to what makes sense", () => {
    const plain = createGlowWalls({ segments: [{ from: [0, 0], to: [4, 0] }] });
    const m = wallsOf(plain.group)[0]!;
    expect((uniform(m, "uColor") as THREE.Color).getHexString()).toBe(new THREE.Color(GLOW_WALL_COLOR).getHexString());
    expect(uniform(m, "uHeight")).toBe(GLOW_WALL_HEIGHT);
    expect(uniform(m, "uLit")).toBeCloseTo(1 - GLOW_WALL_DENSITY, 6);
    expect(plain.info().motes).toBe(0);
    const own = createGlowWalls({ segments: [{ from: [0, 0], to: [4, 0] }], color: "#ffc94d", height: 5, density: 3, motes: 1e6 });
    const o = wallsOf(own.group)[0]!;
    expect((uniform(o, "uColor") as THREE.Color).getHexString()).toBe("ffc94d");
    expect(uniform(o, "uHeight")).toBe(5);
    expect(uniform(o, "uLit")).toBe(0);
    expect(own.info().motes).toBe(GLOW_MOTES_MOST);
    // What isn't a wall makes none.
    expect(createGlowWalls({ segments: [{ from: [Number.NaN, 0], to: [1, 1] }], runs: [{ at: [0, 0], half: -1, length: 4 }] }).info().walls).toBe(0);
  });

  it("dispose takes it away", () => {
    const scene = new THREE.Scene();
    const w = createGlowWalls({ segments: [{ from: [0, 0], to: [4, 0] }], motes: 10 });
    scene.add(w.group);
    w.dispose();
    expect(w.group.parent).toBeNull();
    w.update(0.1);
    w.dispose();
  });
});
