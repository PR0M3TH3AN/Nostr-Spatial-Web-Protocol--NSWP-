/**
 * A choir's held instruments and bows drawn in ONE CALL (docs/backlog/cathedral-over-budget-near-the-stage.md, item 2):
 * each is already one mesh in the stand-ins' one material (`music-instruments.ts`), and here every one of them, in
 * every player's hands, is drawn together, so a band of seven costs one call where it cost twelve.
 *
 * Each model keeps its place in its player's hands, by its own name (`held-<id>`, `bow-<id>`): its mesh is taken out
 * and a bare object of the same name and place put where it was, so everything that places it, moves it, hides it or
 * finds it by name does as it did. Its shape goes into one `THREE.BatchedMesh` under the choir's group, and just
 * before that is drawn, each copy is put where its object is in the world and shown only while its object and all it
 * is held in are (a bow lifted away, a figure not yet there). Nothing looks different: the same shapes, in the same
 * material, where they were.
 */
import * as THREE from "three";
import { isStandInMaterial } from "./music-instruments.js";

/** One model's mesh in the batch: the bare object where it was, and its copy. */
interface Held {
  at: THREE.Object3D;
  copy: number;
}

/**
 * Every stand-in mesh under `models` drawn as one `THREE.BatchedMesh`, to be added under `under` (whose world place
 * it is drawn in), or null where there is none to draw. A mesh in any other material, or of another shape of data
 * than the first, is left as it is, drawn on its own.
 */
export function heldInOneDraw(models: readonly THREE.Object3D[], under: THREE.Object3D): THREE.BatchedMesh | null {
  const meshes: THREE.Mesh[] = [];
  let names: string | null = null;
  let indexed: boolean | null = null;
  for (const model of models)
    model.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.parent || Array.isArray(m.material) || !isStandInMaterial(m.material)) return;
      const own = Object.keys(m.geometry.attributes).sort().join(",");
      if ((names ??= own) !== own || (indexed ??= !!m.geometry.index) !== !!m.geometry.index) return;
      meshes.push(m);
    });
  if (meshes.length < 2) return null;
  let vertices = 0;
  let indices = 0;
  for (const m of meshes) {
    vertices += m.geometry.attributes.position!.count;
    indices += m.geometry.index?.count ?? 0;
  }
  const batch = new THREE.BatchedMesh(meshes.length, vertices, indices, meshes[0]!.material as THREE.Material);
  batch.name = "held-batch";
  // Its copies move every frame, so its bounds as a whole would be out of date: each copy is kept or left out by the view
  // on its own instead, as each was when it was a mesh of its own (a phone's narrow view leaves out the band's ends).
  batch.frustumCulled = false;
  batch.perObjectFrustumCulled = true;
  batch.sortObjects = false;
  const held: Held[] = [];
  for (const m of meshes) {
    const copy = batch.addInstance(batch.addGeometry(m.geometry));
    batch.setVisibleAt(copy, false);
    // A bare object in its place, by its name: what placed the mesh places it.
    const at = new THREE.Object3D();
    at.name = m.name;
    at.position.copy(m.position);
    at.quaternion.copy(m.quaternion);
    at.scale.copy(m.scale);
    at.visible = m.visible;
    const parent = m.parent!;
    parent.children.splice(parent.children.indexOf(m), 1, at);
    at.parent = parent;
    m.parent = null;
    m.geometry.dispose();
    held.push({ at, copy });
  }
  const toUnder = new THREE.Matrix4();
  const place = new THREE.Matrix4();
  const draw = batch.onBeforeRender.bind(batch);
  // Just before it is drawn (each eye, each view), when three.js has brought every world place up to date: each copy
  // where its object is, shown while its object and everything it is held in, up to the choir, is.
  batch.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    toUnder.copy(under.matrixWorld).invert();
    for (const h of held) {
      let shown = true;
      let o: THREE.Object3D | null = h.at;
      for (; o && o !== under; o = o.parent) if (!o.visible) shown = false;
      // Not yet in a figure's hands (its figure still coming): not drawn.
      if (o !== under) shown = false;
      if (batch.getVisibleAt(h.copy) !== shown) batch.setVisibleAt(h.copy, shown);
      if (shown) batch.setMatrixAt(h.copy, place.multiplyMatrices(toUnder, h.at.matrixWorld));
    }
    draw(renderer, scene, camera, geometry, material, group);
  };
  return batch;
}
