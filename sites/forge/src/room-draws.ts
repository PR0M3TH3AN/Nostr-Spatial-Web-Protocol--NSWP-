import * as T from "three";
import type { RoomSight } from "./room-sight.js";
import { swap } from "./visibility.js";

// Leaves out what stands in rooms that can't be seen, for the picture only. The sun's shadow, the light worked out ahead,
// reflections, collision and aiming go on with everything.

/** Draws only the first ones of a batch while `use` is set. The shadow pass never asks, so it draws the whole batch. */
export class Leading {
  use = -1;
  /** Where the last sorting put the end of them. */
  last = 0;
  private whole = -1;
  constructor(mesh: T.InstancedMesh) {
    mesh.onBeforeRender = () => {
      if (this.use < 0) return;
      this.whole = mesh.count;
      mesh.count = Math.min(this.use, this.whole);
    };
    mesh.onAfterRender = () => {
      if (this.whole >= 0) mesh.count = this.whole;
      this.whole = -1;
    };
  }
}

/**
 * Sorts a batch so that the pieces of drawn rooms come first, and answers where they end. `lanes` is everything that moves with a
 * piece from slot to slot: one left out of the list would stay behind and end up on another piece. `owner` names a slot's block.
 * `swapped` is told of each exchange, for lists kept beside the lanes.
 */
export function drawnFirst(lanes: readonly T.BufferAttribute[], count: number, drawn: Uint8Array,
                           owner: (slot: number) => number, swapped: (a: number, b: number) => void) {
  let a = 0, b = count, first = count, last = 0;
  while (true) {
    while (a < b && drawn[owner(a)]) a++;
    while (a < b && !drawn[owner(b - 1)]) b--;
    if (a >= b) break;
    first = Math.min(first, a);
    last = Math.max(last, b--);
    for (const lane of lanes) swap(lane, a, b);
    swapped(a++, b);
  }
  if (first < last) for (const lane of lanes) {
    // Keep what else is still waiting to be sent.
    lane.addUpdateRange(first * lane.itemSize, (last - first) * lane.itemSize);
    lane.needsUpdate = true;
  }
  return a;
}

const ball = new T.Sphere();
// Signs are one mesh, and so are marks. They are left out when not one of them is in sight. Kept for each shape: its triangles
// by twos, as balls.
const spots = new WeakMap<T.BufferGeometry, Float32Array>();
function spotsOf(g: T.BufferGeometry) {
  let list = spots.get(g);
  if (!list) {
    const ix = g.index!, box = new T.Box3(), p = new T.Vector3(), out: number[] = [];
    for (let i = 0; i < ix.count; i += 6) {
      box.makeEmpty();
      for (let j = i; j < Math.min(ix.count, i + 6); j++) box.expandByPoint(p.fromBufferAttribute(g.getAttribute("position"), ix.getX(j)));
      box.getBoundingSphere(ball);
      out.push(...ball.center.toArray(), ball.radius);
    }
    spots.set(g, (list = Float32Array.from(out)));
  }
  return list;
}
function inSight(m: T.Mesh, sight: RoomSight) {
  if (m.userData.roomed === "spots") {
    const list = spotsOf(m.geometry);
    for (let i = 0; i < list.length; i += 4) if (sight.sees(list[i]!, list[i + 1]!, list[i + 2]!, list[i + 3]!)) return true;
    return false;
  }
  const own = m instanceof T.InstancedMesh ? m : m.geometry;
  if (!own.boundingSphere) own.computeBoundingSphere();
  ball.copy(own.boundingSphere!).applyMatrix4(m.matrix);
  return sight.sees(ball.center.x, ball.center.y, ball.center.z, ball.radius);
}

/** Doors, lifts, crates, wheels, panes, signs and marks: a draw of their own each, so each is left out whole. */
export class RoomDraws {
  private readonly hidden: T.Object3D[] = [];
  /** `shadows`: a shadow is drawn in this frame, so what casts one has to stay. */
  begin(group: T.Object3D, sight: RoomSight | undefined, shadows: boolean) {
    if (!sight) return;
    for (const o of group.children) {
      const kind = o.userData.roomed;
      if (!kind || !o.visible) continue;
      if (kind === "each") { for (const m of o.children) this.test(m, sight, shadows); } else this.test(o, sight, shadows);
    }
  }
  private test(m: T.Object3D, sight: RoomSight, shadows: boolean) {
    // A crate that is drawn in a batch keeps an undrawn mesh of its own, for aiming.
    if (!(m instanceof T.Mesh) || !m.visible || !m.frustumCulled || m.material.visible === false || (shadows && m.castShadow) || inSight(m, sight)) return;
    this.hidden.push(m);
    m.visible = false;
  }
  end() {
    for (const m of this.hidden) m.visible = true;
    this.hidden.length = 0;
  }
}
