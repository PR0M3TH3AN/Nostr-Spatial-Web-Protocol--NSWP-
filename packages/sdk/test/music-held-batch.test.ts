import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { bowModel, heldModel, INSTRUMENTS } from "../src/music.js";
import { heldInOneDraw } from "../src/music-held-batch.js";

/**
 * A band's held instruments and bows in one draw (docs/backlog/cathedral-over-budget-near-the-stage.md, item 2): each
 * model keeps its name and place in its player's hands; its shape is drawn with the others', where it is, while it is
 * shown.
 */
const meshesUnder = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((m) => (m as THREE.Mesh).isMesh && n++);
  return n;
};

describe("heldInOneDraw", () => {
  it("draws every held instrument and bow as one mesh, each where its own object is, shown only while it and what holds it are", () => {
    const choir = new THREE.Group();
    choir.position.set(3, 0, -20);
    choir.rotation.y = 0.4;
    const ids = ["violin", "cello", "oboe"] as const;
    const models = ids.map((id) => ({ id, instrument: heldModel(INSTRUMENTS[id]!)!, bow: bowModel(INSTRUMENTS[id]!) }));
    // Each one's shape before: what it is drawn as.
    const before = models.map((m) => [m.instrument, m.bow].filter((o): o is THREE.Object3D => !!o).map((o) => new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())));
    const all = models.flatMap((m) => [m.instrument, ...(m.bow ? [m.bow] : [])]);
    expect(all.length).toBe(5);
    const batch = heldInOneDraw(all, choir)!;
    expect(batch).toBeInstanceOf(THREE.BatchedMesh);
    expect(batch.name).toBe("held-batch");
    expect(batch.instanceCount).toBe(5);
    choir.add(batch);
    // Each keeps its name and its place to be placed by; none draws on its own.
    for (const m of models) {
      expect(m.instrument.name).toBe(`held-${m.id}`);
      expect(meshesUnder(m.instrument)).toBe(0);
      if (m.bow) expect(meshesUnder(m.bow)).toBe(0);
    }
    // Two players in hands; the oboist's figure not there yet.
    const bodies = [new THREE.Group(), new THREE.Group()];
    bodies[0]!.position.set(-1, 0.5, 0);
    bodies[1]!.position.set(1, 0.5, 0.3);
    bodies[1]!.scale.setScalar(1.2);
    bodies.forEach((b) => choir.add(b));
    bodies[0]!.add(models[0]!.instrument, models[0]!.bow!);
    bodies[1]!.add(models[1]!.instrument, models[1]!.bow!);
    models[0]!.instrument.position.set(0.1, 1.3, 0.2);
    models[0]!.instrument.quaternion.setFromEuler(new THREE.Euler(0.3, -0.2, 1.1));
    models[0]!.bow!.position.set(0.2, 1.2, 0.3);
    models[1]!.instrument.position.set(0, 0.2, 0.4);
    // The cellist's bow lifted away.
    models[1]!.bow!.visible = false;
    const scene = new THREE.Scene();
    scene.add(choir);
    const camera = new THREE.PerspectiveCamera();
    const drawn = () => {
      scene.updateMatrixWorld(true);
      batch.onBeforeRender({ coordinateSystem: THREE.WebGLCoordinateSystem } as THREE.WebGLRenderer, scene, camera, batch.geometry, batch.material as THREE.Material, null);
    };
    drawn();
    // The order they went in: violin, its bow, cello, its bow, oboe.
    const at = [models[0]!.instrument, models[0]!.bow!, models[1]!.instrument, models[1]!.bow!, models[2]!.instrument];
    expect(at.map((_, i) => batch.getVisibleAt(i))).toEqual([true, true, true, false, false]);
    // Each copy where its own object is, in the choir's space.
    const toChoir = choir.matrixWorld.clone().invert();
    for (const i of [0, 1, 2]) {
      const got = batch.getMatrixAt(i, new THREE.Matrix4());
      const want = toChoir.clone().multiply(at[i]!.children[0]!.matrixWorld);
      got.elements.forEach((e, k) => expect(e).toBeCloseTo(want.elements[k]!, 6));
    }
    // Its shape is the one it had: the violin's batch bounds the size it was.
    const shape = new THREE.Box3();
    batch.getBoundingBoxAt(batch.getGeometryIdAt(0), shape);
    const size = shape.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(before[0]![0]!.x, 6);
    expect(size.y).toBeCloseTo(before[0]![0]!.y, 6);
    expect(size.z).toBeCloseTo(before[0]![0]!.z, 6);
    // It moves, the bow comes back, the oboist arrives; the cellist is hidden: each copy follows.
    models[0]!.instrument.position.x += 0.05;
    models[1]!.bow!.visible = true;
    const oboist = new THREE.Group();
    choir.add(oboist);
    oboist.add(models[2]!.instrument);
    bodies[1]!.visible = false;
    drawn();
    expect(at.map((_, i) => batch.getVisibleAt(i))).toEqual([true, true, false, false, true]);
    const moved = batch.getMatrixAt(0, new THREE.Matrix4());
    const want = toChoir.clone().multiply(at[0]!.children[0]!.matrixWorld);
    moved.elements.forEach((e, k) => expect(e).toBeCloseTo(want.elements[k]!, 6));
    batch.dispose();
  });

  it("draws nothing of its own for fewer than two, or none in the stand-ins' material", () => {
    const choir = new THREE.Group();
    expect(heldInOneDraw([heldModel(INSTRUMENTS.violin!)!], choir)).toBeNull();
    const other = new THREE.Group();
    other.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()), new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()));
    expect(heldInOneDraw([other], choir)).toBeNull();
    expect(other.children.every((c) => (c as THREE.Mesh).isMesh)).toBe(true);
  });
});
