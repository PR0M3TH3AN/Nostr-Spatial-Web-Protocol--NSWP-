import * as T from "three";
import { Parts } from "./studio-mesh.js";
import type { Asset } from "./studio-assets.js";
import { detailAt, ViewSample, type Detail } from "./detail.js";

type Copy = { matrix: T.Matrix4; center: T.Vector3; radius: number; detail: Detail };

// One batch per finish, immutable recipe and active tier. Bake curves on
// placement, never in the headset's movement loop. Materials are shared.
class Batch {
  private parts = new Parts();
  private levels: T.InstancedMesh[][] = [[], [], []];
  private bounds = new T.Sphere();
  copies: Copy[] = [];
  constructor(
    private parent: T.Group,
    asset: Asset,
  ) {
    this.parts.draw(asset.model);
    new T.Box3().setFromObject(this.parts.group).getBoundingSphere(this.bounds);
    const curved = asset.model.parts.some((p) => p.shape !== "Box" && p.shape !== "Plane");
    for (const detail of (curved ? [2, 1, 0] : [2]) as Detail[]) {
      for (const child of this.parts.compact(detail).children) {
        const m = child as T.Mesh;
        const draw = new T.InstancedMesh(m.geometry, m.material, 64);
        draw.name = "forge-object-" + asset.hash;
        draw.visible = false;
        this.levels[detail].push(draw);
      }
    }
  }
  add(matrix: T.Matrix4, scale: number) {
    const center = this.bounds.center.clone().applyMatrix4(matrix);
    this.copies.push({ matrix, center, radius: this.bounds.radius * scale, detail: 2 });
  }
  viewer(eye: T.Vector3) {
    if (!this.levels[0].length) return;
    let changed = false;
    for (const p of this.copies) {
      const next = detailAt(p.center.distanceToSquared(eye), p.detail, p.radius * 12, p.radius * 32);
      if (next !== p.detail) {
        p.detail = next;
        changed = true;
      }
    }
    if (changed) this.draw();
  }
  draw() {
    for (const level of this.levels) {
      for (const draw of level) draw.count = 0;
    }
    for (const copy of this.copies) {
      for (const draw of this.levels[copy.detail]) draw.setMatrixAt(draw.count++, copy.matrix);
    }
    for (const level of this.levels) {
      for (const draw of level) {
        draw.visible = !!draw.count;
        if (!draw.visible) {
          draw.removeFromParent();
          continue;
        }
        if (!draw.parent) this.parent.add(draw);
        draw.instanceMatrix.clearUpdateRanges();
        draw.instanceMatrix.addUpdateRange(0, draw.count * 16);
        draw.instanceMatrix.needsUpdate = true;
        draw.computeBoundingSphere();
      }
    }
  }
  dispose() {
    for (const level of this.levels) {
      for (const mesh of level) {
        mesh.removeFromParent();
        mesh.geometry.dispose();
        mesh.dispose();
      }
    }
    this.parts.dispose();
  }
}
export class PlacedModels {
  private groups = new Map<string, Batch>();
  private sample = new ViewSample();
  constructor(private parent: T.Group) {}
  viewer(eye: T.Vector3) {
    if (!this.groups.size || !this.sample.moved(eye)) return;
    for (const batch of this.groups.values()) batch.viewer(eye);
  }
  apply(assets: Asset[] = [], ground: (x: number, z: number, from: number) => number | null) {
    this.sample.invalidate();
    for (const [hash, batch] of this.groups)
      if (!assets.some((a) => a.hash === hash)) {
        batch.dispose();
        this.groups.delete(hash);
      }
    for (const a of assets) {
      let batch = this.groups.get(a.hash);
      if (!batch) {
        batch = new Batch(this.parent, a);
        this.groups.set(a.hash, batch);
      }
      batch.copies.length = 0;
      for (const p of a.poses) {
        const x = p.x / 1000,
          z = p.z / 1000;
        const y = ground(x, z, p.y / 1000 + 0.08);
        if (y === null) continue;
        const m = new T.Matrix4().makeRotationY((p.yaw * Math.PI) / 180);
        m.scale(scale.setScalar(p.scale / 100)).setPosition(x, y, z);
        batch.add(m, p.scale / 100);
      }
      batch.draw();
    }
  }
}
const scale = new T.Vector3();
