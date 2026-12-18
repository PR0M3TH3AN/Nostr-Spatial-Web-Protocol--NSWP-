import * as T from "three";

export type Detail = 0 | 1 | 2;

// Distances in model metres. Scaling the whole table changes the local eye
// distance, scaling an individual object changes its thresholds. Keep a
// dead band on exit so small head movements do not swap meshes back and forth.
export function detailAt(d2: number, previous: Detail, near: number, middle: number): Detail {
  if (d2 < near * near * (previous === 2 ? 1.32 : 1)) return 2;
  return d2 < middle * middle * (previous ? 1.32 : 1) ? 1 : 0;
}

export class ViewSample {
  private last = new T.Vector3(Infinity, 0, 0);
  invalidate() {
    this.last.x = Infinity;
  }
  moved(eye: T.Vector3) {
    if (this.last.distanceToSquared(eye) < 0.04) return false;
    this.last.copy(eye);
    return true;
  }
}

// All terrain levels share the same vertex and index buffers.
// The near sphere includes the chunk radius so a large patch never drops
// detail while the player is standing at one corner.
export function terrainDetail(g: T.BufferGeometry, eye: T.Vector3) {
  const full = g.userData.fullCount;
  if (g.userData.exactPaint || !full || full === g.index!.count) return;
  const bounds = g.boundingSphere!;
  const distance2 = bounds.center.distanceToSquared(eye);
  const horizon = g.userData.horizon;
  if (horizon && distance2 > (bounds.radius + (g.drawRange.start === horizon ? 110 : 126)) ** 2) {
    g.setDrawRange(horizon, g.index!.count - horizon);
    return;
  }
  // A rough patch may have only the horizon cut. Never use it nearby.
  const far = horizon !== full && distance2 > (bounds.radius + (g.drawRange.start ? 17 : 21)) ** 2;
  g.setDrawRange(far ? full : 0, far ? (horizon ?? g.index!.count) - full : full);
}
