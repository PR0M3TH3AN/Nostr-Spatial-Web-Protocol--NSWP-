/**
 * The two held controllers drawn together (held-hands.ts). Each side's controller is one mesh and one set of edge
 * lines (`mergedController`): two draws a side for each eye, four for the pair. Here, while both are shown in a scene,
 * one mesh and one set of lines draw both, two draws for each eye, and each side's own is left out of that drawing
 * only (put back as it ends). Each side's parts keep moving as before: the pair is given every part's place just
 * before it is drawn, and the graphics card puts each point there, as each side's own does.
 *
 * A side is listed with its scene the first time it draws itself. While either side is hidden (held undrawn until its
 * programs are made, holding something, not tracked, or put away), or the pair's own program is being made, each side
 * draws itself, as before. So too while the two have different places in the order of drawing (said-over-wrist.ts).
 */
import * as THREE from "three";
import { onSceneFrame, onSceneFrameEnd } from "./scene-frame.js";
import { holdUntilWarm, WARM } from "./warm.js";

/** A side's controller as `mergedController` made it, and how to make the look it is drawn with. */
export interface HeldSideDrawn {
  side: "left" | "right";
  /** Its one mesh, with its edge lines as its child. */
  one: THREE.Mesh;
  lines: THREE.LineSegments;
  /** The file's part meshes (hidden), whose places the points follow, in the order of `heldPart`. */
  parts: THREE.Mesh[];
  /** Its shell's and edges' look, made again (moved by `at`) for the pair. */
  look: (at: THREE.Matrix4[]) => { shell: THREE.Material; edges: THREE.Material };
}

interface Pair {
  left: HeldSideDrawn;
  right: HeldSideDrawn;
  mesh: THREE.Mesh;
  at: THREE.Matrix4[];
}
interface ScenePair {
  root: THREE.Group;
  left: HeldSideDrawn | null;
  right: HeldSideDrawn | null;
  pair: Pair | null;
  /** The sides left out of this drawing, to be put back once it is drawn. */
  hidden: THREE.Mesh[];
}
const pairScenes = new WeakMap<THREE.Scene, ScenePair>();

/** Drawn only where three would draw it: it and everything over it visible, up to `scene`. */
function pairShownIn(o: THREE.Object3D | null, scene: THREE.Scene): boolean {
  let top: THREE.Object3D | null = null;
  for (; o; o = o.parent) {
    if (!o.visible) return false;
    top = o;
  }
  return top === scene;
}

/** The two sides' points and edges as one mesh, the right's parts numbered after the left's. */
function makePair(left: HeldSideDrawn, right: HeldSideDrawn): Pair {
  const sides = [left, right];
  const join = (of: (s: HeldSideDrawn) => THREE.BufferGeometry, names: string[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    for (const name of names) {
      const from = sides.map((s) => of(s).getAttribute(name) as THREE.BufferAttribute);
      const size = from[0]!.itemSize;
      const out = new Float32Array(from.reduce((n, a) => n + a.count * size, 0));
      let o = 0;
      from.forEach((a, k) => {
        const src = a.array as Float32Array;
        if (name === "heldPart" && k === 1) for (let j = 0; j < src.length; j++) out[o + j] = src[j]! + left.parts.length;
        else out.set(src, o);
        o += src.length;
      });
      g.setAttribute(name, new THREE.BufferAttribute(out, size));
    }
    const indices = sides.map((s) => of(s).index);
    if (indices[0] && indices[1]) {
      const first = of(left).getAttribute("position").count;
      const total = first + of(right).getAttribute("position").count;
      const index = new (total > 65535 ? Uint32Array : Uint16Array)(indices[0].count + indices[1].count);
      for (let j = 0; j < indices[0].count; j++) index[j] = indices[0].getX(j);
      for (let j = 0; j < indices[1].count; j++) index[indices[0].count + j] = first + indices[1].getX(j);
      g.setIndex(new THREE.BufferAttribute(index, 1));
    }
    // Sorted among what is see-through by where the pair stands (between the grips), as each side was by its own.
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0.25);
    return g;
  };
  const at = [...left.parts, ...right.parts].map(() => new THREE.Matrix4());
  const look = left.look(at);
  const mesh = new THREE.Mesh(join((s) => s.one.geometry, ["position", "normal", "heldPart"]), look.shell);
  mesh.name = "nswp-held-controllers";
  const lines = new THREE.LineSegments(join((s) => s.lines.geometry, ["position", "heldPart"]), look.edges);
  for (const o of [mesh, lines]) {
    o.frustumCulled = false;
    o.renderOrder = left.one.renderOrder;
    o.userData.nswpNoHit = true;
    o.raycast = () => {};
  }
  mesh.userData.nswpHeldParts = at;
  mesh.add(lines);
  mesh.visible = false;
  return { left, right, mesh, at };
}

const pairToOwn = new THREE.Matrix4();
const pairLeftAt = new THREE.Vector3();
const pairRightAt = new THREE.Vector3();
function pairFrame(_renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  const own = pairScenes.get(scene);
  if (!own) return;
  const { left, right } = own;
  const both = !!left && !!right && left.one.renderOrder === right.one.renderOrder && pairShownIn(left.one, scene) && pairShownIn(right.one, scene) && (left.one.material as THREE.Material).visible && (right.one.material as THREE.Material).visible;
  if (own.pair && (!both || own.pair.left !== left || own.pair.right !== right)) {
    own.pair.mesh.visible = false;
    if (both) {
      // Another side's model came (another world's hands): the pair made again for the two now shown.
      own.pair.mesh.removeFromParent();
      own.pair.mesh.geometry.dispose();
      (own.pair.mesh.material as THREE.Material).dispose();
      const lines = own.pair.mesh.children[0] as THREE.LineSegments;
      lines.geometry.dispose();
      (lines.material as THREE.Material).dispose();
      own.pair = null;
    }
  }
  if (!both) return;
  if (own.root.parent !== scene) scene.add(own.root);
  let pair = own.pair;
  if (!pair) {
    pair = own.pair = makePair(left!, right!);
    own.root.add(pair.mesh);
    // Its programs made between frames before it is first shown; until then each side draws itself.
    holdUntilWarm(pair.mesh, { withinMs: WARM.handsWithinMs });
  }
  pair.mesh.visible = true;
  if (!pair.mesh.visible) return;
  // Between the grips, and every part's place in the pair's own space.
  pair.mesh.position.addVectors(pairLeftAt.setFromMatrixPosition(left!.one.matrixWorld), pairRightAt.setFromMatrixPosition(right!.one.matrixWorld)).multiplyScalar(0.5);
  pair.mesh.updateMatrixWorld(true);
  pairToOwn.copy(pair.mesh.matrixWorld).invert();
  const parts = [...left!.parts, ...right!.parts];
  parts.forEach((p, k) => pair.at[k]!.multiplyMatrices(pairToOwn, p.matrixWorld));
  for (const s of [left!, right!]) {
    s.one.visible = false;
    own.hidden.push(s.one);
  }
}
function pairFrameEnd(_renderer: THREE.WebGLRenderer, scene: THREE.Scene): void {
  const own = pairScenes.get(scene);
  if (!own) return;
  for (const o of own.hidden) o.visible = true;
  own.hidden.length = 0;
}

/** A side that drew itself in `scene`: listed there (the newest of its side), and the scene's frames watched. */
export function heldSideDrawn(scene: THREE.Scene | null | undefined, side: HeldSideDrawn): void {
  if (!scene?.isScene) return;
  let own = pairScenes.get(scene);
  if (!own) {
    const root = new THREE.Group();
    root.name = "nswp-held-pair";
    root.userData.nswpNoHit = true;
    own = { root, left: null, right: null, pair: null, hidden: [] };
    pairScenes.set(scene, own);
    onSceneFrame(scene, pairFrame);
    onSceneFrameEnd(scene, pairFrameEnd);
  }
  own[side.side] = side;
}

/** For tests and trials: the pair's mesh drawing in `scene`, if any. */
export function heldPairOf(scene: THREE.Scene): THREE.Mesh | null {
  return pairScenes.get(scene)?.pair?.mesh ?? null;
}
