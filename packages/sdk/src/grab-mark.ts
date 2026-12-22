/**
 * The ring that shows where a hand can take a thing, in a headset: faint round the place to hold as the hand comes near,
 * smaller, bright and filled when a squeeze would take it, and gone once it is held. The owner chose it from three
 * pictures (2026-12-22: "I like the first one. Ring near hand"), and it follows their rule for everything of this kind:
 * "they should be there when the user needs them and gone when they are not needed or might get in the way". It belongs to
 * taking things alone: what a press acts on has the pointer's plain dot (press-pointer.ts), and one hand never shows both.
 *
 * `createXrInput` keeps it for everything given to `input.grabbable`: a world does nothing. One ring for each hand, on
 * the thing that hand would take, so a shelf of twenty shows one. This file is how it looks and where it sits; which
 * thing, and when, is input.ts's, by the same choice the squeeze makes: closed always means a squeeze takes it.
 */
import * as THREE from "three";

/** How it looks and how near it comes: first guesses, but for the ring's own sizes, which are the picture's. */
export const GRAB_MARK = {
  /** A hand this near the place to hold, in metres, has the ring; once there, it stays until this much further. */
  near: 0.35,
  leave: 0.04,
  /** The ring's middle line and half its width, in metres, how solid it is, and how solid the disc inside it. */
  open: { r: 0.046, w: 0.009, solid: 0.55, fill: 0 },
  closed: { r: 0.03, w: 0.007, solid: 0.95, fill: 0.45 },
  /** Seconds to come and go, and to close. */
  fade: 0.1,
  /** Closed, a squeeze still takes it this much further off, in metres, and another thing must be this much nearer: no flicker. */
  keep: 0.02,
  /** The one light buzz as it closes: how strong, and for how many milliseconds; and the seconds before another. */
  buzz: [0.15, 12],
  buzzAgain: 0.5,
  /** Metres a second: moving faster than this over the ground, nothing shows. */
  moving: 0.6,
  /** Things looked at closely for each hand each frame: the nearest few. */
  closely: 4,
} as const;

/** The box round everything in `object`, in its own space: empty while it has no shape yet (a model on its way). */
export function ownBox(object: THREE.Object3D, into = new THREE.Box3()): THREE.Box3 {
  into.makeEmpty();
  object.updateWorldMatrix(true, true);
  const back = new THREE.Matrix4().copy(object.matrixWorld).invert();
  const one = new THREE.Box3();
  const own = new THREE.Matrix4();
  object.traverse((o) => {
    const mesh = o as THREE.Mesh & { boundingBox?: THREE.Box3 | null; computeBoundingBox?(): void };
    if (!mesh.geometry) return;
    // An instanced or a skinned mesh has a box of its own, round all of it.
    if (mesh.boundingBox !== undefined) {
      if (!mesh.boundingBox) mesh.computeBoundingBox?.();
      if (mesh.boundingBox) one.copy(mesh.boundingBox);
    } else {
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      one.copy(mesh.geometry.boundingBox!);
    }
    // Straight into the thing's own space: by way of the scene, a box that is turned there comes back larger.
    if (!one.isEmpty()) into.union(one.applyMatrix4(own.multiplyMatrices(back, mesh.matrixWorld)));
  });
  return into;
}

const back = new THREE.Matrix4();
const spot = new THREE.Vector3();
const middle = new THREE.Vector3();
const AXES = ["x", "y", "z"] as const;
/**
 * Where the ring sits, in the scene (`into`), and how far the hand is from the thing there, in metres. On the nearest of
 * the thing's own places to hold. Without any, round the middle of a small thing or a thin one, as round a handle; on the
 * side of a large one toward the hand, clear of its edges. It glides from one to the other: no corner makes it jump.
 */
export function placeToHold(object: THREE.Object3D, box: THREE.Box3, grips: readonly THREE.Vector3Like[] | undefined, hand: THREE.Vector3, into: THREE.Vector3): number {
  const m = object.matrixWorld;
  if (grips?.length) {
    let best = Infinity;
    for (const g of grips) {
      const far = spot.set(g.x, g.y, g.z).applyMatrix4(m).distanceTo(hand);
      if (far < best) {
        best = far;
        into.copy(spot);
      }
    }
    return best;
  }
  if (box.isEmpty()) return into.setFromMatrixPosition(m).distanceTo(hand);
  back.copy(m).invert();
  spot.copy(hand).applyMatrix4(back);
  box.clampPoint(spot, into);
  // How far the hand is off each side of the box, in metres along that side: the way it comes from.
  const e = m.elements;
  const long = (k: number) => Math.hypot(e[k * 4]!, e[k * 4 + 1]!, e[k * 4 + 2]!);
  const { r } = GRAB_MARK.open;
  let all = 0.02 ** 2;
  AXES.forEach((axis, k) => void (all += ((spot[axis] - into[axis]) * long(k)) ** 2));
  box.getCenter(middle);
  AXES.forEach((axis, k) => {
    const size = long(k) || 1;
    const half = ((box.max[axis] - box.min[axis]) / 2) * size;
    // On the surface only the way the hand comes from, and only of what is thick that way: from 6 cm, wholly by 12.
    const from = ((spot[axis] - into[axis]) * size) ** 2 / all;
    const inset = r * (1 - from * Math.min(1, Math.max(0, (half - 0.06) / 0.06)));
    const most = Math.max(0, half - inset) / size;
    into[axis] = middle[axis] + Math.min(most, Math.max(-most, spot[axis] - middle[axis]));
  });
  into.applyMatrix4(m);
  return box.clampPoint(spot, spot).applyMatrix4(m).distanceTo(hand);
}

export interface GrabMark {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  /** Each frame: where the ring is and whether a squeeze takes the thing, or null for none. `motion` false: it doesn't move as it closes. */
  update(dt: number, eye: THREE.Vector3, on: { at: THREE.Vector3; closed: boolean } | null, motion?: boolean): void;
  /** At once, with no fade: the headset is off, or the thing is in the hand. */
  hide(): void;
  dispose(): void;
}

const AROUND = 48;
/** From the inside out: how far out from the middle line, in half widths; whether it is the dark edge; and how solid of the ring's own. */
const RINGS = [[-1, 0, 0], [-0.35, 0, 1], [0.35, 0, 1], [0.8, 1, 0.45], [1.5, 1, 0]] as const;

/** One hand's ring: one draw while it shows, none otherwise, in the pointer's own kind of material, so there is no shader to wait for. */
export function createGrabMark(parent: THREE.Object3D, accent: THREE.ColorRepresentation): GrabMark {
  const colour = new THREE.Color(accent);
  const rows = RINGS.length;
  // The disc: a middle and its own rim, under the ring. Then the ring's rows.
  const count = 1 + AROUND + rows * AROUND;
  const at = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const shade = new THREE.BufferAttribute(new Float32Array(count * 4), 4);
  const index: number[] = [];
  for (let i = 0; i < AROUND; i++) {
    const next = (i + 1) % AROUND;
    index.push(0, 1 + i, 1 + next);
    for (let r = 0; r < rows - 1; r++) {
      const [a, b] = [1 + AROUND * (r + 1) + i, 1 + AROUND * (r + 1) + next];
      index.push(a, a + AROUND, b, b, a + AROUND, b + AROUND);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", at);
  geometry.setAttribute("color", shade);
  geometry.setIndex(index);
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false }),
  );
  mesh.name = "nswp-grab-mark";
  mesh.frustumCulled = false;
  mesh.renderOrder = 39; // under the visitor's own hands, which are drawn at 40
  mesh.raycast = () => {}; // never in the way of a ray itself
  mesh.visible = false;
  parent.add(mesh);
  let drawn = -1;
  /** The ring `k` of the way to closed. `size` is its size, `k` how bright: apart, for someone who asked for less motion. */
  const shape = (k: number, size: number): void => {
    const key = k * 10 + size;
    if (key === drawn) return;
    drawn = key;
    const { open, closed } = GRAB_MARK;
    const mix = (of: "r" | "w" | "solid" | "fill", by: number) => open[of] + (closed[of] - open[of]) * by;
    const [r, w, solid, fill] = [mix("r", size), mix("w", size), mix("solid", k), mix("fill", k)];
    const put = (i: number, out: number, turn: number, dark: number, a: number) => {
      at.setXYZ(i, Math.cos(turn) * out, Math.sin(turn) * out, 0);
      const light = dark ? 0 : 1;
      shade.setXYZW(i, colour.r * light, colour.g * light, colour.b * light, a);
    };
    put(0, 0, 0, 0, fill);
    for (let i = 0; i < AROUND; i++) {
      const turn = (i / AROUND) * Math.PI * 2;
      put(1 + i, r, turn, 0, fill * 0.55);
      RINGS.forEach(([out, dark, a], row) => put(1 + AROUND * (row + 1) + i, r + w * out, turn, dark, solid * a));
    }
    at.needsUpdate = shade.needsUpdate = true;
  };
  let shown = 0;
  let close = 0;
  const front = new THREE.Vector3(0, 0, 1);
  const toEye = new THREE.Vector3();
  return {
    mesh,
    update(dt, eye, on, motion = true) {
      const step = dt / GRAB_MARK.fade;
      if (on) {
        // New here, it comes as it is: it doesn't open or close on the way in.
        close = shown > 0 ? Math.min(1, Math.max(0, close + (on.closed ? step : -step))) : on.closed ? 1 : 0;
        mesh.position.copy(on.at);
      }
      shown = Math.min(1, Math.max(0, shown + (on ? step : -step)));
      mesh.visible = shown > 0;
      if (!mesh.visible) return;
      shape(close, motion ? close : 0);
      mesh.material.opacity = shown;
      if (toEye.copy(eye).sub(mesh.position).lengthSq() > 1e-8) mesh.quaternion.setFromUnitVectors(front, toEye.normalize());
    },
    hide() {
      shown = 0;
      mesh.visible = false;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      mesh.material.dispose();
    },
  };
}
