import { BEFORE_GROUND } from "./before-ground.js";
import * as T from "three";
import type { Shade } from "./shade.js";
import { crateTile } from "./timber.js";

// Keep the originals as exact raycast, controller, physics and cable targets.
// The SDK caches solid objects, so a broken crate must also refuse stale rays.
export class FixtureBatch {
  readonly mesh: T.InstancedMesh;
  constructor(
    private parts: T.Mesh<T.BufferGeometry, T.Material>[],
    material: T.Material,
    name: string,
    root: T.Group,
  ) {
    const first = parts[0];
    this.mesh = new T.InstancedMesh(first.geometry, material, parts.length);
    this.mesh.name = name;
    this.mesh.renderOrder = BEFORE_GROUND;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.receiveShadow = first.receiveShadow;
    this.mesh.castShadow = first.castShadow;
    this.mesh.userData.nswpNoHit = true;
    this.mesh.raycast = () => {};
    for (const m of parts) {
      m.material.visible = false;
      m.castShadow = false;
      m.raycast = function (ray, hits) {
        if (this.visible) T.Mesh.prototype.raycast.call(this, ray, hits);
      };
    }
    root.add(this.mesh);
  }
  update() {
    const mesh = this.mesh;
    let n = 0,
      moved = false,
      tinted = false;
    for (const part of this.parts) {
      if (!part.visible) continue;
      part.updateMatrix();
      const a = mesh.instanceMatrix.array,
        b = part.matrix.elements;
      for (let k = 0; k < 16; k++)
        if (a[n * 16 + k] !== Math.fround(b[k])) {
          mesh.setMatrixAt(n, part.matrix);
          moved = true;
          break;
        }
      // Timber is painted per crate. The entire wheel batch shares one
      // brass finish, including the copies used only for interaction.
      const color = part.material instanceof T.MeshLambertMaterial ? part.material.color : undefined;
      if (color) {
        const c = mesh.instanceColor?.array;
        if (
          !c ||
          c[3 * n] !== Math.fround(color.r) ||
          c[3 * n + 1] !== Math.fround(color.g) ||
          c[3 * n + 2] !== Math.fround(color.b)
        ) {
          mesh.setColorAt(n, color);
          tinted = true;
        }
      }
      n++;
    }
    if (moved || mesh.count !== n) {
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    if (tinted && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.visible = n > 0;
  }
}

export function woodMaterial(shade: Shade, boardOnly = false) {
  const m = new T.MeshLambertMaterial({ map: crateTile(boardOnly) });
  m.onBeforeCompile = (shader) => shade.bind(shader);
  return shade.programs.own(m, "rooms", "probes");
}
