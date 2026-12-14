/**
 * A big merged mesh cut in two across a line of the hall, so the part behind a visitor can be left undrawn.
 *
 * No triangle is cut, and none is moved or made: each goes whole to one piece or the other, in its order. Both
 * pieces together are exactly the mesh they came from, vertex for vertex, so nothing can open or flicker along the
 * line, and colours, normals and every other attribute are as they were. A triangle that crosses the line stays with
 * the near piece.
 *
 * three.js tests a mesh against the view by its bounding sphere, which for a piece the length of a hall reaches past
 * a visitor standing near its end, so it would always be drawn. Give the far piece to `kit.cullByBox` with its box.
 */
import * as THREE from "three";

/**
 * A geometry without an index, in two: `near`, the triangles that reach below `z` (toward the stage, -z), and
 * `beyond`, those wholly at or past it. Each in the order it had, with every attribute. `nearFirst` and
 * `beyondFirst` are how many of each piece's triangles came from the first `first` triangles of the whole (a mesh
 * drawn only that far, as the Cathedral's mirror is, is drawn as far in each piece).
 */
export function cutAcross(
  geometry: THREE.BufferGeometry,
  z: number,
  first = Infinity,
): { near: THREE.BufferGeometry; beyond: THREE.BufferGeometry; nearFirst: number; beyondFirst: number } {
  if (geometry.index) throw new Error("cutAcross: a geometry with an index");
  const at = geometry.getAttribute("position");
  const count = Math.floor(at.count / 3);
  const far = new Uint8Array(count);
  let farCount = 0;
  let nearFirst = 0;
  let beyondFirst = 0;
  for (let t = 0; t < count; t++) {
    const lowest = Math.min(at.getZ(3 * t), at.getZ(3 * t + 1), at.getZ(3 * t + 2));
    if (lowest >= z) {
      far[t] = 1;
      farCount++;
      if (t < first) beyondFirst++;
    } else if (t < first) nearFirst++;
  }
  const piece = (want: number, triangles: number): THREE.BufferGeometry => {
    const out = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(geometry.attributes)) {
      if (!(attribute instanceof THREE.BufferAttribute)) throw new Error(`cutAcross: "${name}" is interleaved`);
      const size = attribute.itemSize;
      const from = attribute.array as Float32Array;
      const to = new (from.constructor as Float32ArrayConstructor)(triangles * 3 * size);
      let o = 0;
      for (let t = 0; t < count; t++) {
        if (far[t] !== want) continue;
        to.set(from.subarray(t * 3 * size, (t + 1) * 3 * size), o);
        o += 3 * size;
      }
      out.setAttribute(name, new THREE.BufferAttribute(to, size, attribute.normalized));
    }
    out.computeBoundingBox();
    out.computeBoundingSphere();
    return out;
  };
  return { near: piece(0, count - farCount), beyond: piece(1, farCount), nearFirst, beyondFirst };
}
