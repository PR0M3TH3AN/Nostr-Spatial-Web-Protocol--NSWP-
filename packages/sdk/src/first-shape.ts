/**
 * The first of a world's shapes a ray meets, for what is asked often (a bullet's step, a laser's dot). It gives what
 * `Raycaster.intersectObjects(shapes)[0]` gives, for much less: three goes through every triangle of every shape whose
 * sphere the ray enters, however far behind the first one met that is, and through every copy of an instanced one. Here
 * the triangles of a big shape are kept in runs, each with the box round it, and the copies with the sphere round each;
 * three is asked only for the runs the ray enters, the nearest first.
 *
 * What is kept goes by the version three itself draws by (`needsUpdate`), so a shape that is changed is measured anew.
 * Its `boundingSphere` is its own to keep right, as it is for three. Which way each shape of a list is asked is worked
 * out once for that list: one given another `raycast` is asked by it from the next list on.
 */
import * as THREE from "three";

/** A shape of fewer triangles than this is asked whole. */
const SHAPE_SMALL = 200;
/** Triangles in one run. */
const RUN_TRIANGLES = 64;

type ShapePoints = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
interface ShapeRuns {
  position: ShapePoints;
  index: THREE.BufferAttribute | null;
  /** The versions of its points and its order, and how many of each. */
  of: readonly [number, number, number, number];
  /** Six numbers a run, its least corner and its greatest; and the same of the whole. */
  boxes: Float64Array;
  whole: Float64Array;
  /** How many of those numbers are worked out: all of them, or it isn't ready. */
  made: number;
}
interface ShapeCopies {
  version: number;
  count: number;
  /** The sphere round one of them, as it was when they were worked out from it. */
  ball: THREE.Sphere;
  /** Four numbers a copy, in the space of all of them: its middle and how far it reaches from there. */
  spheres: Float64Array;
}
const runsKnown = new WeakMap<THREE.BufferGeometry, ShapeRuns>();
const copiesKnown = new WeakMap<THREE.InstancedMesh, ShapeCopies>();
const listsKnown = new WeakMap<readonly THREE.Object3D[], Uint8Array>();
const shapeInverse = new THREE.Matrix4();
const shapeRay = new THREE.Ray();
const oneCopy = new THREE.Mesh();
const copyAt = new THREE.Matrix4();
const versionOf = (a: ShapePoints): number => (a as THREE.BufferAttribute).version ?? (a as THREE.InterleavedBufferAttribute).data?.version ?? 0;

/** The runs of a shape as it is now, ready or not, or null where they aren't begun. */
function runsOf(geometry: THREE.BufferGeometry, position: ShapePoints): ShapeRuns | null {
  const { index } = geometry;
  const known = runsKnown.get(geometry);
  return known && known.position === position && known.index === index && known.of[0] === versionOf(position) && known.of[1] === (index?.version ?? -1) && known.of[2] === position.count && known.of[3] === (index?.count ?? -1) ? known : null;
}

/** The runs of a shape, made as far as `until` says: none of them is of use before all are. */
function makeRuns(geometry: THREE.BufferGeometry, position: ShapePoints, until = Infinity): ShapeRuns {
  const { index } = geometry;
  const count = index?.count ?? position.count;
  const step = RUN_TRIANGLES * 3;
  let runs = runsOf(geometry, position);
  if (!runs) {
    runs = { position, index, of: [versionOf(position), index?.version ?? -1, position.count, index?.count ?? -1], boxes: new Float64Array(Math.ceil(count / step) * 6), whole: new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]), made: 0 };
    runsKnown.set(geometry, runs);
  }
  const { boxes, whole } = runs;
  // Straight from the numbers where they lie plainly, which is nearly always: several times as quick.
  const plain = !(position as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !position.normalized && !(position as THREE.Float16BufferAttribute & { isFloat16BufferAttribute?: boolean }).isFloat16BufferAttribute;
  const [points, size, order] = [position.array, position.itemSize, index?.array];
  for (let b = runs.made; b < boxes.length; b += 6) {
    // The clock is looked at now and then, not for each.
    if ((b / 6) % 32 === 31 && performance.now() > until) return runs;
    const at = (b / 6) * step;
    let x0 = Infinity;
    let y0 = Infinity;
    let z0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    let z1 = -Infinity;
    for (let i = at, end = Math.min(count, at + step); i < end; i++) {
      const p = order ? order[i]! : i;
      const x = plain ? points[p * size]! : position.getX(p);
      const y = plain ? points[p * size + 1]! : position.getY(p);
      const z = plain ? points[p * size + 2]! : position.getZ(p);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      if (z < z0) z0 = z;
      if (z > z1) z1 = z;
    }
    // A hair wider, so that a ray along a flat one isn't lost to rounding.
    const hair = 1e-6 * (1 + Math.max(x1 - x0, y1 - y0, z1 - z0));
    boxes[b] = x0 - hair;
    boxes[b + 1] = y0 - hair;
    boxes[b + 2] = z0 - hair;
    boxes[b + 3] = x1 + hair;
    boxes[b + 4] = y1 + hair;
    boxes[b + 5] = z1 + hair;
    for (let k = 0; k < 3; k++) {
      whole[k] = Math.min(whole[k]!, boxes[b + k]!);
      whole[k + 3] = Math.max(whole[k + 3]!, boxes[b + k + 3]!);
    }
    runs.made = b + 6;
  }
  return runs;
}

/** Whether three's own answer for a shape can be had by its runs: not of one that moves in itself, nor of one with a way of its own to be met. */
const inRuns = (mesh: THREE.Mesh): boolean =>
  !!mesh.geometry?.attributes.position && (mesh.raycast === THREE.Mesh.prototype.raycast || mesh.raycast === THREE.InstancedMesh.prototype.raycast) && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.geometry.morphAttributes.position?.length;

/**
 * Make the runs of these shapes a little at a time, so that the first ray through a big world isn't the one that pays
 * for them all: from the `from`th on, for so many milliseconds. Gives how many are ready.
 */
export function readyShapes(shapes: readonly THREE.Object3D[], from: number, ms: number): number {
  const until = performance.now() + ms;
  for (let i = from; i < shapes.length; i++) {
    const mesh = shapes[i] as THREE.Mesh;
    if (!inRuns(mesh)) continue;
    const position = mesh.geometry.attributes.position as ShapePoints;
    if ((mesh.geometry.index?.count ?? position.count) < SHAPE_SMALL * 3) continue;
    const runs = makeRuns(mesh.geometry, position, until);
    if (runs.made < runs.boxes.length || performance.now() > until) return runs.made < runs.boxes.length ? i : i + 1;
  }
  return shapes.length;
}

/** How far along `shapeRay` (whose way is as long as a metre of the world is there) a box begins, 0 from inside it, or -1. */
function entersAt(boxes: Float64Array, b: number, far: number): number {
  const { origin: o, direction: d } = shapeRay;
  // Plain numbers all through here and in the loop over the copies: it is run too seldom to be made quick by the browser.
  let from = 0;
  let to = far;
  for (let k = 0; k < 3; k++) {
    const at = k === 0 ? o.x : k === 1 ? o.y : o.z;
    const way = k === 0 ? d.x : k === 1 ? d.y : d.z;
    const least = boxes[b + k]!;
    const most = boxes[b + k + 3]!;
    if (way === 0) {
      if (at < least || at > most) return -1;
      continue;
    }
    const p = (least - at) / way;
    const q = (most - at) / way;
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
    if (from > to) return -1;
  }
  return from;
}

/** The ray in a shape's own space, its way not made one long: how far along it is the same number as in the world. */
function intoShape(ray: THREE.Raycaster, matrixWorld: THREE.Matrix4): void {
  const e = shapeInverse.copy(matrixWorld).invert().elements;
  shapeRay.origin.copy(ray.ray.origin).applyMatrix4(shapeInverse);
  const { x, y, z } = ray.ray.direction;
  shapeRay.direction.set(e[0]! * x + e[4]! * y + e[8]! * z, e[1]! * x + e[5]! * y + e[9]! * z, e[2]! * x + e[6]! * y + e[10]! * z);
}

function copiesOf(mesh: THREE.InstancedMesh, ball: THREE.Sphere): ShapeCopies {
  const { version } = mesh.instanceMatrix;
  const known = copiesKnown.get(mesh);
  if (known && known.version === version && known.count === mesh.count && known.ball.equals(ball)) return known;
  const { x, y, z } = ball.center;
  const spheres = new Float64Array(mesh.count * 4);
  const m = mesh.instanceMatrix.array;
  for (let i = 0; i < mesh.count; i++) {
    const [a, s] = [i * 16, i * 4];
    for (let k = 0; k < 3; k++) spheres[s + k] = m[a + k]! * x + m[a + 4 + k]! * y + m[a + 8 + k]! * z + m[a + 12 + k]!;
    // As far as its three sides together could reach, whichever way it is turned or leans.
    spheres[s + 3] = ball.radius * Math.hypot(m[a]!, m[a + 1]!, m[a + 2]!, m[a + 4]!, m[a + 5]!, m[a + 6]!, m[a + 8]!, m[a + 9]!, m[a + 10]!);
  }
  const made = { version, count: mesh.count, ball: ball.clone(), spheres };
  copiesKnown.set(mesh, made);
  return made;
}

/** `likely`: what was met the last time, asked first, so that nearly everything behind it is left out at once. */
export function firstShape(shapes: readonly THREE.Object3D[], ray: THREE.Raycaster, likely?: THREE.Object3D | null): THREE.Intersection | undefined {
  const { far } = ray;
  let first: THREE.Intersection | undefined;
  const met: THREE.Intersection[] = [];
  /** Three's own answer for a shape, or for the run of it that is set to be drawn. */
  const ask = (shape: THREE.Object3D): void => {
    met.length = 0;
    shape.raycast(ray, met);
    for (const hit of met) if (hit.distance <= far && (!first || hit.distance < first.distance)) first = hit;
    if (first) ray.far = first.distance;
  };
  /** Whether the ray comes near a shape at all: the cheapest thing to ask, and all that is asked of most of a world. */
  const passes = (matrixWorld: THREE.Matrix4, { center: { x, y, z }, radius: reach }: THREE.Sphere): boolean => {
    const m = matrixWorld.elements;
    const { origin: o, direction: d } = ray.ray;
    const cx = m[0]! * x + m[4]! * y + m[8]! * z + m[12]! - o.x;
    const cy = m[1]! * x + m[5]! * y + m[9]! * z + m[13]! - o.y;
    const cz = m[2]! * x + m[6]! * y + m[10]! * z + m[14]! - o.z;
    const r2 = reach * reach * (m[0]! ** 2 + m[1]! ** 2 + m[2]! ** 2 + m[4]! ** 2 + m[5]! ** 2 + m[6]! ** 2 + m[8]! ** 2 + m[9]! ** 2 + m[10]! ** 2);
    const t = Math.min(ray.far, Math.max(0, cx * d.x + cy * d.y + cz * d.z));
    return (cx - d.x * t) ** 2 + (cy - d.y * t) ** 2 + (cz - d.z * t) ** 2 <= r2;
  };
  const near: { run: number; at: number }[] = [];
  /** A mesh by its runs, the nearest first. */
  const askRuns = (mesh: THREE.Mesh): void => {
    const position = mesh.geometry.attributes.position as ShapePoints;
    const triangles = (mesh.geometry.index?.count ?? position.count) / 3;
    if (triangles < SHAPE_SMALL) return ask(mesh);
    let runs = runsOf(mesh.geometry, position);
    if (!runs || runs.made < runs.boxes.length) runs = makeRuns(mesh.geometry, position);
    intoShape(ray, mesh.matrixWorld);
    if (entersAt(runs.whole, 0, ray.far) < 0) return;
    near.length = 0;
    for (let run = 0; run * 6 < runs.boxes.length; run++) {
      const at = entersAt(runs.boxes, run * 6, ray.far);
      if (at >= 0) near.push({ run, at });
    }
    if (!near.length) return;
    near.sort((a, b) => a.at - b.at);
    const { drawRange } = mesh.geometry;
    const [start, count] = [drawRange.start, drawRange.count];
    try {
      for (const { run, at } of near) {
        if (at > ray.far) break;
        const from = run * RUN_TRIANGLES * 3;
        drawRange.start = Math.max(start, from);
        drawRange.count = Math.min(start + count, from + RUN_TRIANGLES * 3) - drawRange.start;
        if (drawRange.count > 0) ask(mesh);
      }
    } finally {
      [drawRange.start, drawRange.count] = [start, count];
    }
  };
  let quick = listsKnown.get(shapes);
  if (!quick || quick.length !== shapes.length) listsKnown.set(shapes, (quick = Uint8Array.from(shapes, (s) => Number(inRuns(s as THREE.Mesh)))));
  const askShape = (shape: THREE.Object3D, i: number): void => {
    if (!shape.layers.test(ray.layers)) return;
    const mesh = shape as THREE.InstancedMesh;
    if (!quick[i]) return ask(shape);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const ball = mesh.geometry.boundingSphere!;
    if (!mesh.isInstancedMesh) return passes(mesh.matrixWorld, ball) ? askRuns(mesh) : undefined;
    const { spheres } = copiesOf(mesh, ball);
    intoShape(ray, mesh.matrixWorld);
    const { x: ox, y: oy, z: oz } = shapeRay.origin;
    const { x: dx, y: dy, z: dz } = shapeRay.direction;
    const long = dx * dx + dy * dy + dz * dz;
    [oneCopy.geometry, oneCopy.material] = [mesh.geometry, mesh.material];
    for (let i = 0; i < mesh.count; i++) {
      const s = i * 4;
      const x = spheres[s]! - ox;
      const y = spheres[s + 1]! - oy;
      const z = spheres[s + 2]! - oz;
      const r = spheres[s + 3]!;
      const t = Math.min(ray.far, Math.max(0, (x * dx + y * dy + z * dz) / long));
      if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 > r * r) continue;
      mesh.getMatrixAt(i, copyAt);
      oneCopy.matrixWorld.multiplyMatrices(mesh.matrixWorld, copyAt);
      const before = first;
      askRuns(oneCopy);
      if (first && first !== before) Object.assign(first, { object: mesh, instanceId: i });
    }
  };
  const begin = likely ? shapes.indexOf(likely) : -1;
  if (begin >= 0) askShape(shapes[begin]!, begin);
  for (let i = 0; i < shapes.length; i++) if (i !== begin) askShape(shapes[i]!, i);
  ray.far = far;
  return first;
}
