// Glowing walls (glow-walls.ts; docs/backlog/cyberspace-glowing-walls-and-detail.md): segments and runs, a run that
// follows its length, every wall drawn in one draw, light only, still under reduced motion with the glow kept, and its look's options.
import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createGlowWalls, GLOW_MOTES_MOST, GLOW_RUN_SHORTEST, GLOW_WALL_COLOR, GLOW_WALL_DENSITY, GLOW_WALL_HEIGHT } from "../src/glow-walls.js";

/** Each wall's placing: an empty object named "glow-wall", in its run's frame or the group. */
const wallsOf = (group: THREE.Group) => {
  const found: THREE.Object3D[] = [];
  group.traverse((o) => {
    if (o.name === "glow-wall") found.push(o);
  });
  return found;
};
/** Every mesh it draws: one for all its walls. */
const meshesOf = (group: THREE.Group) => {
  const found: THREE.Mesh[] = [];
  group.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) found.push(o as THREE.Mesh);
  });
  return found;
};
const drawnOf = (group: THREE.Group) => {
  const meshes = meshesOf(group);
  expect(meshes).toHaveLength(1);
  return meshes[0]!;
};
/** Wall i's quad in the drawn shape: where it stands, in the group's space, and how far along it its traces run. */
const quadOf = (group: THREE.Group, i: number) => {
  const g = drawnOf(group).geometry;
  const pos = g.getAttribute("position");
  const at = g.getAttribute("aAt");
  const box = new THREE.Box3();
  let along = 0;
  for (let k = 0; k < 4; k++) {
    box.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, i * 4 + k));
    along = Math.max(along, at.getX(i * 4 + k));
  }
  return { box, along };
};
const uniform = (group: THREE.Group, name: string) => (drawnOf(group).material as THREE.ShaderMaterial).uniforms[name]!.value;

describe("glowing walls", () => {
  it("a segment is one wall from one point on the floor to the other, its foot on the floor", () => {
    const w = createGlowWalls({ segments: [{ from: [-6, -6], to: [6, -6] }, { from: [6, -6], to: [6, 6] }] });
    expect(w.info().walls).toBe(2);
    const [a] = wallsOf(w.group);
    expect(a!.scale.x).toBeCloseTo(12, 6);
    expect(quadOf(w.group, 0).along).toBeCloseTo(12, 5);
    // The second runs along x = 6 from z −6 to 6, from the floor to the glow's height.
    const { box } = quadOf(w.group, 1);
    expect(box.min.y).toBeCloseTo(0, 6);
    expect(box.max.y).toBeCloseTo(GLOW_WALL_HEIGHT, 5);
    expect(box.min.x).toBeCloseTo(6, 3);
    expect(box.max.x).toBeCloseTo(6, 3);
    expect(box.min.z).toBeCloseTo(-6, 3);
    expect(box.max.z).toBeCloseTo(6, 3);
  });

  it("every wall is drawn together: one mesh, one material, one draw, its quads where the walls stand", () => {
    const w = createGlowWalls({ segments: Array.from({ length: 17 }, (_, i) => ({ from: [i, 0] as [number, number], to: [i + 1, 0] as [number, number] })), motes: 20 });
    expect(w.info().walls).toBe(17);
    const drawn = drawnOf(w.group);
    expect(drawn.geometry.index!.count).toBe(17 * 6);
    expect(drawn.renderOrder).toBe(-1);
    let points = 0;
    w.group.traverse((o) => void ((o as THREE.Points).isPoints && points++));
    expect(points).toBe(1);
    const scene = new THREE.Scene();
    scene.add(w.group);
    // Drawn by a real renderer's list: the walls one object, the motes another.
    let drawable = 0;
    scene.traverseVisible((o) => void (((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) && drawable++));
    expect(drawable).toBe(2);
    expect(quadOf(w.group, 16).box.min.x).toBeCloseTo(16, 5);
    expect(quadOf(w.group, 16).box.max.x).toBeCloseTo(17, 5);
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
    const [left, , end] = wallsOf(w.group);
    expect(left!.scale.x).toBe(20);
    // The drawn shape follows: its sides 20 m long, the traces laid along all 20, the end at −20.
    expect(quadOf(w.group, 0).box.min.z).toBeCloseTo(-20, 4);
    expect(quadOf(w.group, 1).along).toBeCloseTo(20, 5);
    expect(quadOf(w.group, 1).box.min.z).toBeCloseTo(-20, 4);
    expect(end!.position.z).toBe(-20);
    const closing = quadOf(w.group, 2).box;
    expect(closing.min.z).toBeCloseTo(-20, 4);
    expect(closing.max.z).toBeCloseTo(-20, 4);
    expect(closing.min.x).toBeCloseTo(-2.75, 4);
    expect(closing.max.x).toBeCloseTo(2.75, 4);
    // A run turned 90 runs toward −x from where it begins.
    const placed = quadOf(w.group, 3).box;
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
    expect((uniform(plain.group, "uColor") as THREE.Color).getHexString()).toBe(new THREE.Color(GLOW_WALL_COLOR).getHexString());
    expect(uniform(plain.group, "uHeight")).toBe(GLOW_WALL_HEIGHT);
    expect(uniform(plain.group, "uLit")).toBeCloseTo(1 - GLOW_WALL_DENSITY, 6);
    expect(plain.info().motes).toBe(0);
    const own = createGlowWalls({ segments: [{ from: [0, 0], to: [4, 0] }], color: "#ffc94d", height: 5, density: 3, motes: 1e6 });
    expect((uniform(own.group, "uColor") as THREE.Color).getHexString()).toBe("ffc94d");
    expect(uniform(own.group, "uHeight")).toBe(5);
    expect(uniform(own.group, "uLit")).toBe(0);
    expect(own.info().motes).toBe(GLOW_MOTES_MOST);
    // What isn't a wall makes none.
    const none = createGlowWalls({ segments: [{ from: [Number.NaN, 0], to: [1, 1] }], runs: [{ at: [0, 0], half: -1, length: 4 }] });
    expect(none.info().walls).toBe(0);
    expect(meshesOf(none.group)).toHaveLength(0);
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
