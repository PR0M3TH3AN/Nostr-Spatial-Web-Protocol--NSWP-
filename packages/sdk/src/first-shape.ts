/**
 * The first of a world's shapes a ray meets, for what is asked often (a bullet's step, a laser's dot). It gives what
 * `Raycaster.intersectObjects(shapes)[0]` gives, for much less: three goes through every triangle of every shape whose
 * sphere the ray enters, however far behind the first one met that is, and through every copy of an instanced one. Here
 * the triangles of a big shape are kept in runs, each with the box round it, and the copies with the sphere round each;
 * three is asked only for the runs the ray enters, the nearest first.
 *
 * What is kept goes by the version three itself draws by (`needsUpdate`), so a shape that is changed is measured anew.
 * Its `boundingSphere` is its own to keep right, as it is for three.
 */
import * as THREE from "three";

/** A shape of fewer triangles than this is asked whole. */
const SHAPE_SMALL = 200;
/** Triangles in one run. */
const RUN_TRIANGLES = 64;
/** Triangles put into runs for one ray, at most: the rest wait for the next ray, and are asked whole for this one. */
const RUNS_A_RAY = 30_000;

type ShapePoints = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
interface ShapeRuns {
  position: ShapePoints;
  index: THREE.BufferAttribute | null;
  /** The versions of its points and its order, and how many of each. */
  of: readonly [number, number, number, number];
  /** Six numbers a run, its least corner and its greatest; and the same of the whole. */
  boxes: Float64Array;
  whole: Float64Array;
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
const shapeInverse = new THREE.Matrix4();
const shapeRay = new THREE.Ray();
const oneCopy = new THREE.Mesh();
const copyAt = new THREE.Matrix4();
const versionOf = (a: ShapePoints): number => (a as THREE.BufferAttribute).version ?? (a as THREE.InterleavedBufferAttribute).data?.version ?? 0;

/** The runs of a shape as it is now, or null where they aren't made yet. */
function runsOf(geometry: THREE.BufferGeometry, position: ShapePoints): ShapeRuns | null {
  const { index } = geometry;
  const known = runsKnown.get(geometry);
  return known && known.position === position && known.index === index && known.of[0] === versionOf(position) && known.of[1] === (index?.version ?? -1) && known.of[2] === position.count && known.of[3] === (index?.count ?? -1) ? known : null;
}

function makeRuns(geometry: THREE.BufferGeometry, position: ShapePoints): ShapeRuns {
  const { index } = geometry;
  const count = index?.count ?? position.count;
  const step = RUN_TRIANGLES * 3;
  const boxes = new Float64Array(Math.ceil(count / step) * 6);
  const whole = new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  // Straight from the numbers where they lie plainly, which is nearly always: several times as quick.
  const plain = !(position as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !position.normalized && !(position as THREE.Float16BufferAttribute & { isFloat16BufferAttribute?: boolean }).isFloat16BufferAttribute;
  const [points, size, order] = [position.array, position.itemSize, index?.array];
  for (let at = 0, b = 0; at < count; at += step, b += 6) {
    let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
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
    boxes.set([x0 - hair, y0 - hair, z0 - hair, x1 + hair, y1 + hair, z1 + hair], b);
    for (let k = 0; k < 3; k++) {
      whole[k] = Math.min(whole[k]!, boxes[b + k]!);
      whole[k + 3] = Math.max(whole[k + 3]!, boxes[b + k + 3]!);
    }
  }
  const made: ShapeRuns = { position, index, of: [versionOf(position), index?.version ?? -1, position.count, index?.count ?? -1], boxes, whole };
  runsKnown.set(geometry, made);
  return made;
}

/** How far along `shapeRay` (whose way is as long as a metre of the world is there) a box begins, 0 from inside it, or -1. */
function entersAt(boxes: Float64Array, b: number, far: number): number {
  const { origin: o, direction: d } = shapeRay;
  let [from, to] = [0, far];
  for (let k = 0; k < 3; k++) {
    const at = k === 0 ? o.x : k === 1 ? o.y : o.z;
    const way = k === 0 ? d.x : k === 1 ? d.y : d.z;
    const [least, most] = [boxes[b + k]!, boxes[b + k + 3]!];
    if (way === 0) {
      if (at < least || at > most) return -1;
      continue;
    }
    const [p, q] = [(least - at) / way, (most - at) / way];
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
  let made = 0;
  const near: { run: number; at: number }[] = [];
  /** A mesh by its runs, the nearest first. */
  const askRuns = (mesh: THREE.Mesh): void => {
    const position = mesh.geometry.attributes.position as ShapePoints;
    const triangles = (mesh.geometry.index?.count ?? position.count) / 3;
    if (triangles < SHAPE_SMALL) return ask(mesh);
    let runs = runsOf(mesh.geometry, position);
    if (!runs) {
      // However big it is, one is made: else the biggest never would be.
      if (made && made + triangles > RUNS_A_RAY) return ask(mesh);
      made += triangles;
      runs = makeRuns(mesh.geometry, position);
    }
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
  const askShape = (shape: THREE.Object3D): void => {
    if (!shape.layers.test(ray.layers)) return;
    const mesh = shape as THREE.InstancedMesh;
    const position = mesh.geometry?.attributes.position as ShapePoints | undefined;
    const copied = mesh.isInstancedMesh && mesh.raycast === THREE.InstancedMesh.prototype.raycast;
    // One that moves in itself, or has its own way to be met, is asked as it is.
    if (!position || (!copied && mesh.raycast !== THREE.Mesh.prototype.raycast) || (shape as THREE.Object3D as THREE.SkinnedMesh).isSkinnedMesh || mesh.geometry.morphAttributes.position?.length) return ask(shape);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const ball = mesh.geometry.boundingSphere!;
    if (!copied) return passes(mesh.matrixWorld, ball) ? askRuns(mesh) : undefined;
    const { spheres } = copiesOf(mesh, ball);
    intoShape(ray, mesh.matrixWorld);
    const { x: ox, y: oy, z: oz } = shapeRay.origin;
    const { x: dx, y: dy, z: dz } = shapeRay.direction;
    const long = dx * dx + dy * dy + dz * dz;
    [oneCopy.geometry, oneCopy.material] = [mesh.geometry, mesh.material];
    for (let i = 0; i < mesh.count; i++) {
      const s = i * 4;
      const [x, y, z, r] = [spheres[s]! - ox, spheres[s + 1]! - oy, spheres[s + 2]! - oz, spheres[s + 3]!];
      const t = Math.min(ray.far, Math.max(0, (x * dx + y * dy + z * dz) / long));
      if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 > r * r) continue;
      mesh.getMatrixAt(i, copyAt);
      oneCopy.matrixWorld.multiplyMatrices(mesh.matrixWorld, copyAt);
      const before = first;
      askRuns(oneCopy);
      if (first && first !== before) Object.assign(first, { object: mesh, instanceId: i });
    }
  };
  if (likely && shapes.includes(likely)) askShape(likely);
  for (const shape of shapes) if (shape !== likely) askShape(shape);
  ray.far = far;
  return first;
}
