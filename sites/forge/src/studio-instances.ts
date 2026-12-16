import * as T from "three";
import { Parts } from "./studio-mesh.js";
import type { Asset } from "./studio-assets.js";

// One batch per finish and immutable recipe. Reuse it across edits, including
// resettling on freshly sculpted terrain. No animation loop or per-copy lights.
class Batch {
  parts = new Parts();
  draws: T.InstancedMesh[] = [];
  constructor(parent: T.Group, asset: Asset) {
    this.parts.draw(asset.model);
    for (const child of this.parts.compact().children) {
      const m = child as T.Mesh;
      const draw = new T.InstancedMesh(m.geometry, m.material, 64);
      draw.name = "forge-object-" + asset.hash;
      this.draws.push(draw);
      parent.add(draw);
    }
  }
  dispose() {
    for (const mesh of this.draws) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.parts.dispose();
  }
}
export class PlacedModels {
  private groups = new Map<string, Batch>();
  constructor(private parent: T.Group) {}
  apply(assets: Asset[] = [], ground: (x: number, z: number, from: number) => number | null) {
    for (const [hash, batch] of this.groups)
      if (!assets.some((a) => a.hash === hash)) {
        batch.dispose();
        this.groups.delete(hash);
      }
    if (!assets.length) return;
    const m = new T.Matrix4();
    for (const a of assets) {
      let batch = this.groups.get(a.hash);
      if (!batch) {
        batch = new Batch(this.parent, a);
        this.groups.set(a.hash, batch);
      }
      let count = 0;
      for (const p of a.poses) {
        const x = p.x / 1000,
          z = p.z / 1000;
        const y = ground(x, z, p.y / 1000 + 0.08);
        if (y === null) continue;
        m.makeScale(p.scale / 100, p.scale / 100, p.scale / 100);
        m.premultiply(turn.makeRotationY((p.yaw * Math.PI) / 180)).setPosition(x, y, z);
        for (const draw of batch.draws) draw.setMatrixAt(count, m);
        count++;
      }
      for (const draw of batch.draws) {
        draw.count = count;
        draw.instanceMatrix.needsUpdate = true;
        draw.computeBoundingSphere();
      }
    }
  }
}
const turn = new T.Matrix4();
