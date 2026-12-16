// The floor's ring under a hovering pointer (floor-clear.ts): whether anything shown stands between the eye and the
// floor point, tried by boxes, and only large things by their triangles.
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as THREE from "three";
import { generatedLook } from "@nswp/core";
import { floorIsClear } from "../src/floor-clear.js";
import { createDocent, resetDocentFiles, setDocentFile } from "../src/docent.js";
import { docentForTests } from "./docent-file.js";

let file: Awaited<ReturnType<typeof docentForTests>>;
beforeAll(async () => {
  file = await docentForTests();
});
afterEach(() => resetDocentFiles());

/** The eye 1.6 m up at the origin, looking at the floor 6 m ahead (-z). */
const eye = new THREE.Vector3(0, 1.6, 0);
const floorPoint = new THREE.Vector3(0, 0, -6);
const rayTo = (to = floorPoint) => {
  const r = new THREE.Raycaster();
  r.ray.set(eye, to.clone().sub(eye).normalize());
  return r;
};
const box = (x: number, y: number, z: number, size: [number, number, number], o: { transparent?: boolean } = {}) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial({ transparent: !!o.transparent }));
  m.position.set(x, y, z);
  return m;
};
const scene = (...things: THREE.Object3D[]) => {
  const s = new THREE.Scene();
  // The floor itself, a thin slab under the floor point: never in its own way.
  s.add(box(0, -0.05, -5, [40, 0.1, 40]), ...things);
  s.updateMatrixWorld(true);
  return s;
};

describe("whether the floor is clear", () => {
  it("passes over what says it is far (userData.nswpFar), such as the environment's skyline", () => {
    const wall = box(0, 1, -3, [4, 2, 0.2]);
    expect(floorIsClear(rayTo(), floorPoint, scene(wall).children)).toBe(false);
    const marked = box(0, 1, -3, [4, 2, 0.2]);
    marked.userData.nswpFar = true;
    expect(floorIsClear(rayTo(), floorPoint, scene(marked).children)).toBe(true);
  });
  it("is clear over an empty floor, and with something beside the way or beyond the floor point", () => {
    expect(floorIsClear(rayTo(), floorPoint, scene().children)).toBe(true);
    expect(floorIsClear(rayTo(), floorPoint, scene(box(2, 0.5, -3, [0.5, 1, 0.5])).children)).toBe(true);
    expect(floorIsClear(rayTo(), floorPoint, scene(box(0, 0.5, -8, [0.5, 1, 0.5])).children)).toBe(true);
  });
  it("is not with a pillar or a seat in the way", () => {
    expect(floorIsClear(rayTo(), floorPoint, scene(box(0, 2, -3, [0.6, 4, 0.6])).children)).toBe(false);
    expect(floorIsClear(rayTo(), floorPoint, scene(box(0, 0.4, -4.5, [2, 0.8, 0.6])).children)).toBe(false);
  });
  it("is when what is in the way is hidden, in something hidden, see-through or skipped", () => {
    const hidden = box(0, 2, -3, [0.6, 4, 0.6]);
    hidden.visible = false;
    const group = new THREE.Group();
    group.add(box(0, 2, -3, [0.6, 4, 0.6]));
    group.visible = false;
    const glass = box(0, 2, -3, [0.6, 4, 0.6], { transparent: true });
    const sky = box(0, 2, -3, [0.6, 4, 0.6]);
    expect(floorIsClear(rayTo(), floorPoint, scene(hidden).children)).toBe(true);
    expect(floorIsClear(rayTo(), floorPoint, scene(group).children)).toBe(true);
    expect(floorIsClear(rayTo(), floorPoint, scene(glass).children)).toBe(true);
    expect(floorIsClear(rayTo(), floorPoint, scene(sky).children, { skip: (o) => o === sky })).toBe(true);
  });
  it("tries a hall round the eye by its triangles: clear inside it, not through a wall of it", () => {
    // A hall's walls, seen from inside (its box holds the eye), and a floor point past its far wall.
    const hall = new THREE.Mesh(new THREE.BoxGeometry(20, 10, 20), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    hall.position.set(0, 5, -4);
    expect(floorIsClear(rayTo(), floorPoint, scene(hall).children)).toBe(true);
    const beyond = new THREE.Vector3(0, 0, -16);
    expect(floorIsClear(rayTo(beyond), beyond, scene(hall).children)).toBe(false);
  });
  it("tries a large thing by its triangles: an arch's opening lets the floor beyond be seen", () => {
    // Two legs and a lintel 8 m wide, as one mesh: its box is in the way; its triangles are not.
    const parts = [box(-3.5, 2, 0, [1, 4, 0.5]), box(3.5, 2, 0, [1, 4, 0.5]), box(0, 4.5, 0, [8, 1, 0.5])];
    parts.forEach((p) => p.updateMatrix());
    const merged = new THREE.BufferGeometry();
    const geos = parts.map((p) => (p.geometry as THREE.BufferGeometry).clone().applyMatrix4(p.matrix).toNonIndexed());
    merged.setAttribute("position", new THREE.Float32BufferAttribute(geos.flatMap((g) => [...(g.attributes.position!.array as Float32Array)]), 3));
    const arch = new THREE.Mesh(merged, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    arch.position.set(0, 0, -3);
    expect(floorIsClear(rayTo(), floorPoint, scene(arch).children)).toBe(true);
    const throughLeg = new THREE.Vector3(-3.5 * 2, 0, -6);
    expect(floorIsClear(rayTo(throughLeg), throughLeg, scene(arch).children)).toBe(false);
  });
  it("tries a large mesh's triangles in runs and agrees with three's own ray cast, whichever side it draws", () => {
    // A rumpled wall and a vault of many thousand triangles, round the eye: tried only by their triangles.
    const rumpled = (g: THREE.BufferGeometry, k: number) => {
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(i * 0.37 + k) * 0.6);
      g.computeBoundingBox();
      g.computeBoundingSphere();
      return g;
    };
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const side of [THREE.FrontSide, THREE.BackSide, THREE.DoubleSide]) {
      const wall = new THREE.Mesh(rumpled(new THREE.PlaneGeometry(30, 12, 120, 48), side), new THREE.MeshBasicMaterial({ side }));
      wall.position.set(0, 6, -9);
      wall.rotation.y = 0.3;
      const vault = new THREE.Mesh(rumpled(new THREE.SphereGeometry(18, 96, 48), side + 1), new THREE.MeshBasicMaterial({ side }));
      vault.position.set(0, 4, -4);
      const s = scene(wall, vault);
      let agreed = 0;
      for (let k = 0; k < 300; k++) {
        const to = new THREE.Vector3((random() - 0.5) * 30, random() < 0.5 ? 0 : random() * 10, -2 - random() * 20);
        const r = rayTo(to);
        const reach = eye.distanceTo(to) - 0.05;
        const theirs = r.intersectObjects([wall, vault], false).filter((h) => h.distance < reach).length === 0;
        expect(floorIsClear(r, to, s.children, { skip: (o) => o === s.children[0] }), `side ${side}, ray ${k}`).toBe(theirs);
        agreed++;
      }
      expect(agreed).toBe(300);
    }
    // 30 s, not vitest's 5: the reference is three's own ray cast through every triangle of both meshes, 900 times (300
    // rays a side), and that is what takes the time, not floorIsClear. Alone it took 7.7 to 9.5 s on a desk at load 18
    // (the kit release's gate, 2026-12-10), and 1.9 to 3.8 s with every core of an eight-core desk kept busy.
  }, 30_000);
  it("tries each copy of an instanced mesh by its own box", () => {
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 2, 0.4), new THREE.MeshBasicMaterial(), 2);
    posts.setMatrixAt(0, new THREE.Matrix4().makeTranslation(3, 1, -3));
    posts.setMatrixAt(1, new THREE.Matrix4().makeTranslation(-3, 1, -3));
    expect(floorIsClear(rayTo(), floorPoint, scene(posts).children)).toBe(true);
    posts.setMatrixAt(1, new THREE.Matrix4().makeTranslation(0, 1, -3));
    expect(floorIsClear(rayTo(), floorPoint, scene(posts).children)).toBe(false);
  });
  it("is not with a Docent in the way, tried by the box round its bones; is with one beside it", async () => {
    setDocentFile(file.scene, file.animations, undefined, file.extras);
    const d = createDocent(generatedLook("floor-clear-test"));
    expect(await d.ready).toBe(true);
    const s = scene(d.group);
    const stand = (x: number, z: number) => {
      d.head.position.set(x, 1.6, z);
      for (let k = 0; k < 3; k++) d.step(1 / 60, 0);
      s.updateMatrixWorld(true);
    };
    stand(0, -3);
    // No corner of it is moved by its bones to be tried.
    const moved = THREE.SkinnedMesh.prototype.applyBoneTransform;
    let corners = 0;
    THREE.SkinnedMesh.prototype.applyBoneTransform = function (i, v) {
      corners++;
      return moved.call(this, i, v);
    };
    try {
      expect(floorIsClear(rayTo(), floorPoint, s.children)).toBe(false);
      stand(2.5, -3);
      expect(floorIsClear(rayTo(), floorPoint, s.children)).toBe(true);
    } finally {
      THREE.SkinnedMesh.prototype.applyBoneTransform = moved;
    }
    expect(corners).toBe(0);
  });
  it("leaves the ray's reach as it found it, and is clear with the floor point at the eye", () => {
    const r = rayTo();
    r.far = 42;
    floorIsClear(r, floorPoint, scene(box(0, 2, -3, [0.6, 4, 0.6])).children);
    expect(r.far).toBe(42);
    expect(floorIsClear(r, eye.clone(), scene(box(0, 2, -3, [0.6, 4, 0.6])).children)).toBe(true);
  });
});
