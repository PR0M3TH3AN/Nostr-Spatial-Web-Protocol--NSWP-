/**
 * Still scenery walked once, not every frame.
 *
 * Each frame three walks every object in the scene to work out where it is (`updateMatrixWorld`), whether anything
 * moved or not: BitPortal's Cyberspace hall is 614 objects, 359 of them its own still hall, and the walk was about
 * 0.8 ms of a 4.5 ms headset frame on a phone-speed processor (the performance session, 2026-12-16). Working out only
 * what changed saved nothing: the time is in visiting each object, not in its sums. `keepStill(group)` takes a whole
 * group out of the walk while nothing about it changes: it is walked again, all of it, the frame after the group
 * itself is moved, turned or resized, the frame after what it stands in moves, the frame after anything is added
 * anywhere inside it, and the frame after `moved()` is called. In the hall that took the walk from 0.8 to 0.4 ms a
 * frame, with every object exactly where three would put it.
 *
 * Something moved inside it without `moved()` (an animated model, a door that swings) is found within
 * `STILL_CHECK_EVERY` frames: a console line names it, and the group is walked every frame again from then on, as
 * three does. So a mistake shows as a moment's lag, never a lasting wrong picture.
 */
import * as THREE from "three";

/** Every how many frames a group kept still is looked through for something moved inside it without `moved()`. */
export const STILL_CHECK_EVERY = 60;

/** A group kept out of three's walk while nothing about it changes. */
export interface KeptStill {
  readonly root: THREE.Object3D;
  /** Say something inside was moved, turned, resized or had its matrix set: the whole group is walked next frame. */
  moved(): void;
  /** Walked every frame again, as three does. */
  release(): void;
  /** Whether it is still kept out of the walk (false after `release()`, or after something moved inside unsaid). */
  readonly kept: boolean;
}

interface StillState {
  root: THREE.Object3D;
  /** What the root's own `updateMatrixWorld` was: called, forced, on each frame it is walked. */
  walk: (force?: boolean) => void;
  /** The root's own matrix and its parent's world, as they were last walked. */
  key: Float64Array;
  dirty: boolean;
  since: number;
  kept: boolean;
  /** Everything walked inside it, each listened to for children added. */
  seen: WeakSet<THREE.Object3D>;
  listened: THREE.Object3D[];
  onAdded: () => void;
}

const stillOf = new WeakMap<THREE.Object3D, StillState>();
const stillIdentity = new THREE.Matrix4().elements;
const stillLocal = new THREE.Matrix4();
/** How far apart two matrices' numbers may be and count as the same, inside a group looked through for moves. */
const STILL_SAME = 1e-9;

/** Listen to everything inside for children added, and mark it all as seen. */
function stillWatch(st: StillState): void {
  st.root.traverse((o) => {
    if (st.seen.has(o)) return;
    st.seen.add(o);
    o.addEventListener("childadded", st.onAdded);
    st.listened.push(o);
  });
}

/** Something inside moved, turned, resized, had its matrix set or came in some other way, all without a word: its name. */
function stillMovedInside(st: StillState): string | null {
  let found: string | null = null;
  st.root.traverse((o) => {
    if (found !== null || o === st.root) return;
    let moved = !st.seen.has(o) || o.matrixWorldNeedsUpdate;
    if (!moved && o.matrixAutoUpdate) {
      const a = stillLocal.compose(o.position, o.quaternion, o.scale).elements;
      const b = o.matrix.elements;
      for (let i = 0; i < 16 && !moved; i++) if (Math.abs(a[i]! - b[i]!) > STILL_SAME) moved = true;
    }
    if (moved) found = o.name || o.type;
  });
  return found;
}

function stillRelease(st: StillState): void {
  if (!st.kept) return;
  st.kept = false;
  for (const o of st.listened) o.removeEventListener("childadded", st.onAdded);
  st.listened.length = 0;
  // Its own updateMatrixWorld back as it was, if nothing has taken the root's since.
  if (stillOf.get(st.root) === st) stillOf.delete(st.root);
  if ((st.root as { updateMatrixWorld: unknown }).updateMatrixWorld === stillFrame) {
    if (Object.getPrototypeOf(st.root).updateMatrixWorld === st.walk) delete (st.root as Partial<THREE.Object3D>).updateMatrixWorld;
    else st.root.updateMatrixWorld = st.walk;
  }
}

/** The root's `updateMatrixWorld` while it is kept still. `force` from above is three's every frame, so it is not read. */
function stillFrame(this: THREE.Object3D, force?: boolean): void {
  const st = stillOf.get(this);
  if (!st || !st.kept) {
    Object.getPrototypeOf(this).updateMatrixWorld.call(this, force);
    return;
  }
  let same = !st.dirty && !this.matrixWorldNeedsUpdate;
  if (this.matrixAutoUpdate) this.matrix.compose(this.position, this.quaternion, this.scale);
  const m = this.matrix.elements;
  const p = this.parent ? this.parent.matrixWorld.elements : stillIdentity;
  const key = st.key;
  for (let i = 0; i < 16; i++) {
    if (key[i] !== m[i]) { same = false; key[i] = m[i]!; }
    if (key[16 + i] !== p[i]) { same = false; key[16 + i] = p[i]!; }
  }
  if (same) {
    if (++st.since < STILL_CHECK_EVERY) return;
    st.since = 0;
    const moved = stillMovedInside(st);
    if (moved === null) return;
    console.warn(
      `nswp-sdk keepStill: "${moved}" moved inside "${this.name || this.type}" without moved(); it is walked every frame again. ` +
        "Call moved() on its keepStill after moving something inside, or keep what moves outside it.",
    );
    stillRelease(st);
    this.updateMatrixWorld(true);
    return;
  }
  st.dirty = false;
  st.since = 0;
  st.walk.call(this, true);
  stillWatch(st);
}

/**
 * Keep `root` and everything inside it out of three's walk of the scene each frame while nothing about it changes.
 * Never round anything that moves on its own (people, agents, NPCs, held things, animated models, doors that swing):
 * keep those outside it, or call `moved()` after every move.
 * For still scenery of many objects: a hall, a town, a forest of separate trees. Keep anything that moves by itself
 * (an animated model, a door that swings, a figure) outside it, or call `moved()` after each move. `root` itself may
 * move freely, and what it stands in. `scene.updateMatrixWorld(true)` does not reach inside it: call `moved()`.
 * Called again for a root already kept, it goes on as before: each handle's `moved()` and `release()` act on it.
 */
export function keepStill(root: THREE.Object3D): KeptStill {
  const had = stillOf.get(root);
  const st: StillState =
    had && had.kept
      ? had
      : {
          root,
          walk: root.updateMatrixWorld === stillFrame ? Object.getPrototypeOf(root).updateMatrixWorld : root.updateMatrixWorld,
          key: new Float64Array(32).fill(Number.NaN),
          dirty: true,
          since: 0,
          kept: true,
          seen: new WeakSet(),
          listened: [],
          onAdded: () => {},
        };
  if (st !== had) {
    st.onAdded = () => {
      st.dirty = true;
    };
    stillOf.set(root, st);
    root.updateMatrixWorld = stillFrame;
  }
  return {
    root,
    moved: () => {
      st.dirty = true;
    },
    release: () => stillRelease(st),
    get kept() {
      return st.kept;
    },
  };
}
