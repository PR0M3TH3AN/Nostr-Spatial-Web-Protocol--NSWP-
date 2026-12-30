/**
 * The first of a world's shapes a ray meets, for what is asked often (a bullet's step, a laser's dot). It gives what
 * `Raycaster.intersectObjects(shapes)[0]` gives, for much less: three goes through every triangle of every shape whose
 * sphere the ray enters, however far behind the first one met that is, and through every copy of an instanced one. Here
 * the triangles of a big shape are kept in runs, each with the box round it, and the copies with the sphere round each
 * and a box round every run of them, put in order by where they are; three is asked only in the runs the ray enters, the nearest first, and only for the triangles it may meet there.
 *
 * What is kept goes by the version three itself draws by (`needsUpdate`), so a shape that is changed is measured anew.
 * Its `boundingSphere` is its own to keep right, as it is for three. Which way each shape of a list is asked is worked
 * out once for that list: one given another `raycast` is asked by it from the next list on.
 *
 * What is kept can be made ahead, a little at a time (`readyShapes`), and a ray can be told to make none of it (`ready`):
 * it leaves out what was never made, and goes by what was made last where a shape has changed since. Of an instanced shape
 * the places of its copies are kept too, since a world that draws only what is in view puts them in another order as
 * somebody turns: what was made last is then still where they all are.
 */
import * as THREE from "three";

/** A shape of fewer triangles than this is asked whole. */
const SHAPE_SMALL = 200;
/** An instanced shape of no more copies than this, of which nothing is kept yet, is asked about each of them as they are now. */
const COPIES_FEW = 64;
/** Copies in one run. */
const RUN_COPIES = 64;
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
  /** How many of those numbers are worked out: all of them, or it isn't kept yet. */
  made: number;
}
interface ShapeCopies {
  version: number;
  count: number;
  /** The sphere round one of them, as it was when they were worked out from it. */
  ball: THREE.Sphere;
  /** Four numbers a copy, in the space of all of them: its middle and how far it reaches from there. */
  spheres: Float64Array;
  /** Where each is, as three keeps it. */
  places: Float32Array;
  /** The box round all of them. */
  whole: Float64Array;
  /** Which copy of the shape each is, and the box round every run of them (`RUN_COPIES`), as `ShapeRuns` has them. */
  which: Uint32Array;
  boxes: Float64Array;
  /** The making of them, while they aren't kept yet. */
  making: Generator<void, void> | null;
}
/** What is ready of each, and what is being made ready. */
const runsKnown = new WeakMap<THREE.BufferGeometry, ShapeRuns>();
const runsMaking = new WeakMap<THREE.BufferGeometry, ShapeRuns>();
const copiesKnown = new WeakMap<THREE.InstancedMesh, ShapeCopies>();
const copiesMaking = new WeakMap<THREE.InstancedMesh, ShapeCopies>();
/** The version one was last asked by, when it had changed: only one that stays as it is is worth keeping. */
const copiesAsked = new WeakMap<THREE.InstancedMesh, number>();
const listsKnown = new WeakMap<readonly THREE.Object3D[], Uint8Array>();
const shapeInverse = new THREE.Matrix4();
const shapeRay = new THREE.Ray();
const oneCopy = new THREE.Mesh();
const copyAt = new THREE.Matrix4();
const copySphere = new Float64Array(4);
const versionOf = (a: ShapePoints): number => (a as THREE.BufferAttribute).version ?? (a as THREE.InterleavedBufferAttribute).data?.version ?? 0;

/** Whether a shape's points lie as plain numbers, one after another. */
const isPlain = (position: ShapePoints): boolean =>
  !(position as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && !position.normalized && !(position as THREE.Float16BufferAttribute & { isFloat16BufferAttribute?: boolean }).isFloat16BufferAttribute;

/** The runs of a shape as it is now, ready or being made, or null where there are none. */
function runsOf(from: WeakMap<THREE.BufferGeometry, ShapeRuns>, geometry: THREE.BufferGeometry, position: ShapePoints): ShapeRuns | null {
  const { index } = geometry;
  const known = from.get(geometry);
  return known && known.position === position && known.index === index && known.of[0] === versionOf(position) && known.of[1] === (index?.version ?? -1) && known.of[2] === position.count && known.of[3] === (index?.count ?? -1) ? known : null;
}

/** The runs of a shape, made as far as `until` says: none of them is of use before all are, and null till then. */
function makeRuns(geometry: THREE.BufferGeometry, position: ShapePoints, until = Infinity): ShapeRuns | null {
  const ready = runsOf(runsKnown, geometry, position);
  if (ready) return ready;
  const { index } = geometry;
  const count = index?.count ?? position.count;
  const step = RUN_TRIANGLES * 3;
  let runs = runsOf(runsMaking, geometry, position);
  if (!runs) {
    runs = { position, index, of: [versionOf(position), index?.version ?? -1, position.count, index?.count ?? -1], boxes: new Float64Array(Math.ceil(count / step) * 6), whole: new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]), made: 0 };
    runsMaking.set(geometry, runs);
  }
  const { boxes, whole } = runs;
  // Straight from the numbers where they lie plainly, which is nearly always: several times as quick.
  const plain = isPlain(position);
  const [points, size, order] = [position.array, position.itemSize, index?.array];
  const begun = runs.made;
  for (let b = begun; b < boxes.length; b += 6) {
    // The clock is looked at now and then, not for each, and never before some are done.
    if ((b / 6) % 4 === 3 && b > begun && performance.now() > until) return null;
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
  runsMaking.delete(geometry);
  runsKnown.set(geometry, runs);
  return runs;
}

/** Whether three's own answer for a shape can be had by its runs: not of one that moves in itself, nor of one with a way of its own to be met. */
const inRuns = (mesh: THREE.Mesh): boolean =>
  !!mesh.geometry?.attributes.position && (mesh.raycast === THREE.Mesh.prototype.raycast || mesh.raycast === THREE.InstancedMesh.prototype.raycast) && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && !mesh.geometry.morphAttributes.position?.length;

/** Which shapes of a list can be asked so, worked out once for it. */
function quickOf(shapes: readonly THREE.Object3D[]): Uint8Array {
  let quick = listsKnown.get(shapes);
  if (!quick || quick.length !== shapes.length) listsKnown.set(shapes, (quick = Uint8Array.from(shapes, (s) => Number(inRuns(s as THREE.Mesh)))));
  return quick;
}

/**
 * Make all that is kept of these shapes a little at a time, so that no ray through a big world is the one that pays for
 * it: from the `from`th on, for so many milliseconds. Gives how many are done. One that has changed again before it was
 * done, as one that is moved in every picture does, is passed by: it can never be.
 */
export function readyShapes(shapes: readonly THREE.Object3D[], from: number, ms: number): number {
  const until = performance.now() + ms;
  const quick = quickOf(shapes);
  for (let i = from; i < shapes.length; i++) {
    const mesh = shapes[i] as THREE.InstancedMesh & THREE.SkinnedMesh;
    if (!mesh.geometry) continue;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    // Asked by three's own way, which would work this out as it is asked.
    if (mesh.isSkinnedMesh && !mesh.boundingSphere) mesh.computeBoundingSphere();
    if (quick[i]) {
      const position = mesh.geometry.attributes.position as ShapePoints;
      const begun = [runsMaking.get(mesh.geometry), copiesMaking.get(mesh)];
      const done = ((mesh.geometry.index?.count ?? position.count) < SHAPE_SMALL * 3 || !!makeRuns(mesh.geometry, position, until)) && (!mesh.isInstancedMesh || !!makeCopies(mesh, mesh.geometry.boundingSphere!, until));
      const again = (begun[0] && runsMaking.has(mesh.geometry) && runsMaking.get(mesh.geometry) !== begun[0]) || (begun[1] && copiesMaking.has(mesh) && copiesMaking.get(mesh) !== begun[1]);
      if (!done && !again) return i;
    }
    if (performance.now() > until) return i + 1;
  }
  return shapes.length;
}

const corner = new Float64Array(9);
/**
 * Whether `shapeRay` may meet the triangle that begins at the `i`th corner, no farther than `far`: a hair more of them
 * than three would say, for much less than asking it, and never one fewer.
 */
function mayMeet({ index }: THREE.BufferGeometry, position: ShapePoints, i: number, far: number): boolean {
  const c = corner;
  const plain = isPlain(position);
  const { array, itemSize } = position;
  for (let k = 0; k < 3; k++) {
    const n = index ? index.array[i + k]! : i + k;
    c[k * 3] = plain ? array[n * itemSize]! : position.getX(n);
    c[k * 3 + 1] = plain ? array[n * itemSize + 1]! : position.getY(n);
    c[k * 3 + 2] = plain ? array[n * itemSize + 2]! : position.getZ(n);
  }
  const { origin: o, direction: d } = shapeRay;
  const ax = c[3]! - c[0]!;
  const ay = c[4]! - c[1]!;
  const az = c[5]! - c[2]!;
  const bx = c[6]! - c[0]!;
  const by = c[7]! - c[1]!;
  const bz = c[8]! - c[2]!;
  const px = d.y * bz - d.z * by;
  const py = d.z * bx - d.x * bz;
  const pz = d.x * by - d.y * bx;
  const over = ax * px + ay * py + az * pz;
  // Nearly edge on, or next to nothing in size: three says.
  const size = (Math.abs(ax) + Math.abs(ay) + Math.abs(az)) * (Math.abs(bx) + Math.abs(by) + Math.abs(bz)) * (Math.abs(d.x) + Math.abs(d.y) + Math.abs(d.z));
  if (!(Math.abs(over) > size * 1e-7)) return true;
  const sx = o.x - c[0]!;
  const sy = o.y - c[1]!;
  const sz = o.z - c[2]!;
  const u = (sx * px + sy * py + sz * pz) / over;
  if (u < -1e-3 || u > 1.001) return false;
  const qx = sy * az - sz * ay;
  const qy = sz * ax - sx * az;
  const qz = sx * ay - sy * ax;
  const v = (d.x * qx + d.y * qy + d.z * qz) / over;
  if (v < -1e-3 || u + v > 1.001) return false;
  const t = (bx * qx + by * qy + bz * qz) / over;
  return !(t < -1e-3 * (1 + far) || t > far + 1e-3 * (1 + far));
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

/** The sphere round one of the copies: its middle and how far it reaches, the `s`th four numbers of `into`. */
function roundCopy(m: ArrayLike<number>, a: number, { center: { x, y, z }, radius }: THREE.Sphere, into: Float64Array, s: number): void {
  for (let k = 0; k < 3; k++) into[s + k] = m[a + k]! * x + m[a + 4 + k]! * y + m[a + 8 + k]! * z + m[a + 12 + k]!;
  // As far as its three sides together could reach, whichever way it is turned or leans.
  into[s + 3] = radius * Math.sqrt(m[a]! ** 2 + m[a + 1]! ** 2 + m[a + 2]! ** 2 + m[a + 4]! ** 2 + m[a + 5]! ** 2 + m[a + 6]! ** 2 + m[a + 8]! ** 2 + m[a + 9]! ** 2 + m[a + 10]! ** 2);
}

/** What is kept of an instanced shape as it is now, or null. */
function copiesOf(from: WeakMap<THREE.InstancedMesh, ShapeCopies>, mesh: THREE.InstancedMesh, ball: THREE.Sphere): ShapeCopies | null {
  const known = from.get(mesh);
  return known && known.version === mesh.instanceMatrix.version && known.count === mesh.count && known.ball.equals(ball) ? known : null;
}

/** Copies between two looks at the clock, and into how many steps their places are put along each way, to be put in order. */
const COPIES_TURN = 32;
const COPY_STEPS = 32;
/** The bits of each step with two empty ones after each: three of them, one for each way, make one number. */
const stepBits = Float64Array.from({ length: COPY_STEPS }, (_, n) => (n & 1) + (n & 2) * 4 + (n & 4) * 16 + (n & 8) * 64 + (n & 16) * 256);

/**
 * What is kept of an instanced shape's copies, a few at a time: where each is and the sphere round it, all as they are
 * when it begins; then those near each other put together, with a box round every run of them.
 */
function* copiesInTurns(copies: ShapeCopies, m: ArrayLike<number>): Generator<void, void> {
  const { count, ball } = copies;
  const spheres = new Float64Array(count * 4);
  const least = [Infinity, Infinity, Infinity];
  const most = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < count; i++) {
    if (i % COPIES_TURN === COPIES_TURN - 1) yield;
    roundCopy(m, i * 16, ball, spheres, i * 4);
    for (let k = 0; k < 3; k++) {
      const at = spheres[i * 4 + k]!;
      if (at < least[k]!) least[k] = at;
      if (at > most[k]!) most[k] = at;
    }
  }
  yield;
  // Near each other in space is mostly near in this number; the copy's own is after it, so that a plain list of numbers
  // is put in order, which is far quicker than anything else.
  const order = new Float64Array(count);
  const steps = (COPY_STEPS - 1e-6) / Math.max(1e-9, most[0]! - least[0]!, most[1]! - least[1]!, most[2]! - least[2]!);
  const step = (i: number, k: number): number => stepBits[Math.floor((spheres[i * 4 + k]! - least[k]!) * steps)] ?? 0;
  for (let i = 0; i < count; i++) order[i] = (step(i, 0) + step(i, 1) * 2 + step(i, 2) * 4) * 2 ** 32 + i;
  order.sort();
  const { which, boxes, places, whole } = copies;
  for (let j = 0; j < count; j++) {
    if (j % COPIES_TURN === 0) yield;
    const i = order[j]! % 2 ** 32;
    which[j] = i;
    for (let k = 0; k < 16; k++) places[j * 16 + k] = m[i * 16 + k]!;
    const r = spheres[i * 4 + 3]!;
    copies.spheres[j * 4 + 3] = r;
    const b = Math.floor(j / RUN_COPIES) * 6;
    for (let k = 0; k < 3; k++) {
      const at = spheres[i * 4 + k]!;
      copies.spheres[j * 4 + k] = at;
      // A hair wider, as for the triangles.
      const reach = r + 1e-6 * (1 + r);
      if (j % RUN_COPIES === 0 || at - reach < boxes[b + k]!) boxes[b + k] = at - reach;
      if (j % RUN_COPIES === 0 || at + reach > boxes[b + k + 3]!) boxes[b + k + 3] = at + reach;
      if (at - reach < whole[k]!) whole[k] = at - reach;
      if (at + reach > whole[k + 3]!) whole[k + 3] = at + reach;
    }
  }
}

/** What is kept of its copies, made as far as `until` says, and null till all is. */
function makeCopies(mesh: THREE.InstancedMesh, ball: THREE.Sphere, until = Infinity): ShapeCopies | null {
  const ready = copiesOf(copiesKnown, mesh, ball);
  if (ready) return ready;
  const { count } = mesh;
  let copies = copiesOf(copiesMaking, mesh, ball);
  if (!copies) {
    copies = { version: mesh.instanceMatrix.version, count, ball: ball.clone(), spheres: new Float64Array(count * 4), places: new Float32Array(count * 16), whole: new Float64Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]), which: new Uint32Array(count), boxes: new Float64Array(Math.ceil(count / RUN_COPIES) * 6), making: null };
    copies.making = copiesInTurns(copies, mesh.instanceMatrix.array);
    copiesMaking.set(mesh, copies);
  }
  while (!copies.making!.next().done) if (performance.now() > until) return null;
  copies.making = null;
  copiesMaking.delete(mesh);
  copiesKnown.set(mesh, copies);
  return copies;
}

/**
 * Each triangle of a shape that may come within `reach` of a place, both in the shape's own space: `tell` hears where its
 * first corner is in the order they are drawn in. Only of what is set to be drawn.
 */
export function trianglesNear(geometry: THREE.BufferGeometry, at: {x:number;y:number;z:number}, reach: number, tell: (first: number) => void): void {
  for (const _ of trianglesNearInTurns(geometry, at, reach, tell, () => Infinity)) { /* no deadline */ }
}

export function* trianglesNearInTurns(geometry: THREE.BufferGeometry, { x, y, z }: {x:number;y:number;z:number}, reach: number, tell: (first: number) => void, until: () => number): Generator<void> {
  const position = geometry.attributes.position as ShapePoints;
  const { index, drawRange } = geometry;
  const count = index?.count ?? position.count;
  const from = Math.ceil(drawRange.start / 3) * 3;
  const to = Math.min(count, drawRange.start + drawRange.count);
  const step = RUN_TRIANGLES * 3;
  let boxes: Float64Array | undefined;
  if (count / 3 >= SHAPE_SMALL) {
    let runs;
    while (!(runs = makeRuns(geometry, position, until()))) yield;
    boxes = runs.boxes;
  }
  for (let at = 0; at < count; at += step) {
    if (at && at % (step * 8) === 0 && performance.now() >= until()) yield;
    const b = (at / step) * 6;
    if (boxes && (boxes[b]! > x + reach || boxes[b + 3]! < x - reach || boxes[b + 1]! > y + reach || boxes[b + 4]! < y - reach || boxes[b + 2]! > z + reach || boxes[b + 5]! < z - reach)) continue;
    for (let i = Math.max(at, from), end = Math.min(at + step, to); i + 2 < end + 0.5; i += 3) {
      const [p, q, r] = index ? [index.getX(i), index.getX(i + 1), index.getX(i + 2)] : [i, i + 1, i + 2];
      const [x1, x2, x3] = [position.getX(p), position.getX(q), position.getX(r)];
      if (Math.min(x1, x2, x3) > x + reach || Math.max(x1, x2, x3) < x - reach) continue;
      const [y1, y2, y3] = [position.getY(p), position.getY(q), position.getY(r)];
      if (Math.min(y1, y2, y3) > y + reach || Math.max(y1, y2, y3) < y - reach) continue;
      const [z1, z2, z3] = [position.getZ(p), position.getZ(q), position.getZ(r)];
      if (Math.min(z1, z2, z3) > z + reach || Math.max(z1, z2, z3) < z - reach) continue;
      tell(i);
    }
  }
}

/** A shape's runs as they were last made, or null. */
function runsMade(geometry: THREE.BufferGeometry, position: ShapePoints): ShapeRuns | null {
  const known = runsKnown.get(geometry);
  return known && known.index === geometry.index && known.of[2] === position.count && known.of[3] === (geometry.index?.count ?? -1) ? known : null;
}

/**
 * `likely`: what was met the last time, asked first, so that nearly everything behind it is left out at once. `ready`:
 * nothing is made for it, so it takes no longer the first time (`readyShapes`); what isn't ready is left out. A copy it
 * meets may be another one by now: how that is turned is said with it (`turned`), and its number isn't to be used.
 */
export function firstShape(shapes: readonly THREE.Object3D[], ray: THREE.Raycaster, likely?: THREE.Object3D | null, ready = false): THREE.Intersection | undefined {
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
    const runs = ready ? runsMade(mesh.geometry, position) : makeRuns(mesh.geometry, position);
    if (!runs) return;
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
        const end = Math.min(start + count, from + RUN_TRIANGLES * 3, triangles * 3);
        for (let i = Math.max(start, from); i < end; i += 3) {
          if (!mayMeet(mesh.geometry, position, i, ray.far)) continue;
          [drawRange.start, drawRange.count] = [i, 3];
          ask(mesh);
        }
      }
    } finally {
      [drawRange.start, drawRange.count] = [start, count];
    }
  };
  const quick = quickOf(shapes);
  const askShape = (shape: THREE.Object3D, i: number): void => {
    if (!shape.visible || !shape.layers.test(ray.layers)) return;
    const mesh = shape as THREE.InstancedMesh;
    if (ready && mesh.geometry && !mesh.geometry.boundingSphere) return;
    if (!quick[i]) return ready && (shape as THREE.SkinnedMesh).isSkinnedMesh && !(shape as THREE.SkinnedMesh).boundingSphere ? undefined : ask(shape);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    const ball = mesh.geometry.boundingSphere!;
    if (!mesh.isInstancedMesh) return passes(mesh.matrixWorld, ball) ? askRuns(mesh) : undefined;
    const { version } = mesh.instanceMatrix;
    let copies = ready ? (copiesKnown.get(mesh) ?? null) : copiesOf(copiesKnown, mesh, ball);
    // Asked twice as it is: it stays so, and is worth keeping.
    if (!copies && !ready && mesh.count > COPIES_FEW && copiesAsked.get(mesh) === version) copies = makeCopies(mesh, ball);
    if (!copies && ready && mesh.count > COPIES_FEW) return;
    if (!copies) copiesAsked.set(mesh, version);
    const spheres = copies?.spheres ?? copySphere;
    const places = copies?.places ?? mesh.instanceMatrix.array;
    intoShape(ray, mesh.matrixWorld);
    if (copies && entersAt(copies.whole, 0, ray.far) < 0) return;
    const { x: ox, y: oy, z: oz } = shapeRay.origin;
    const { x: dx, y: dy, z: dz } = shapeRay.direction;
    const long = dx * dx + dy * dy + dz * dz;
    [oneCopy.geometry, oneCopy.material] = [mesh.geometry, mesh.material];
    for (let i = 0, count = copies?.count ?? mesh.count; i < count; i++) {
      if (copies && i % RUN_COPIES === 0 && entersAt(copies.boxes, (i / RUN_COPIES) * 6, ray.far) < 0) {
        i += RUN_COPIES - 1;
        continue;
      }
      const s = copies ? i * 4 : 0;
      if (!copies) roundCopy(places, i * 16, ball, spheres, 0);
      const x = spheres[s]! - ox;
      const y = spheres[s + 1]! - oy;
      const z = spheres[s + 2]! - oz;
      const r = spheres[s + 3]!;
      const t = Math.min(ray.far, Math.max(0, (x * dx + y * dy + z * dz) / long));
      if ((x - dx * t) ** 2 + (y - dy * t) ** 2 + (z - dz * t) ** 2 > r * r) continue;
      oneCopy.matrixWorld.multiplyMatrices(mesh.matrixWorld, copyAt.fromArray(places, i * 16));
      const before = first;
      askRuns(oneCopy);
      // Asking it took the ray into its own space.
      shapeRay.origin.set(ox, oy, oz);
      shapeRay.direction.set(dx, dy, dz);
      if (first && first !== before) Object.assign(first, { object: mesh, instanceId: copies ? copies.which[i]! : i, ...(ready ? { turned: oneCopy.matrixWorld.clone() } : {}) });
    }
  };
  const begin = likely ? shapes.indexOf(likely) : -1;
  if (begin >= 0) askShape(shapes[begin]!, begin);
  for (let i = 0; i < shapes.length; i++) if (i !== begin) askShape(shapes[i]!, i);
  ray.far = far;
  return first;
}
