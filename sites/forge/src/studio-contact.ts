import * as T from "three";
import type { Parts } from "./studio-mesh.js";

// A foot is the bottom slice of a part, after all vertex edits (including
// splay). Cache per version. Only feet on the model's resting plane count.
export function feet(parts: Parts) {
  const feet: T.Matrix4[] = [];
  const point = new T.Vector3();
  for (const mesh of parts.meshes) {
    if (mesh.material.transparent) continue;
    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const bottom = mesh.geometry.boundingBox!.min.y * mesh.scale.y + mesh.position.y;
    if (Math.abs(bottom) > .0001) continue;
    const pos = mesh.geometry.attributes.position;
    const box = new T.Box3();
    for (let i = 0; i < pos.count; i++) {
      point.fromBufferAttribute(pos, i).multiply(mesh.scale);
      if (point.y + mesh.position.y <= .0001) box.expandByPoint(point);
    }
    if (box.isEmpty()) continue;
    const { x, z } = box.getSize(point);
    if (!x || !z) continue;
    const centre = box.getCenter(point).applyQuaternion(mesh.quaternion).add(mesh.position);
    feet.push(new T.Matrix4().compose(centre, mesh.quaternion, new T.Vector3(x, 1, z)));
  }
  return feet;
}

type Rest = {
  matrix: T.Matrix4; hidden?: boolean; body?: unknown; center: T.Vector3; radius: number;
  pose?: { liftMm?: number };
};
type Support = { copy: Rest; parts: Parts; feet: T.Matrix4[] };
type Ground = (x: number, z: number, from: number) => number | null;
const down = new T.Vector3(0,-1,0);

// Soft rounded edges reach zero well inside the quad, even on a white floor.
// One unlit draw for every supported foot in the world, no shadow map.
function batch(capacity: number) {
  const rgba = new Uint8Array(64*64*4);
  for (let y=0; y<64; y++) for (let x=0; x<64; x++) {
    const r = Math.hypot(x-31.5, y-31.5) / 31;
    rgba[4*(y*64+x)+3] = Math.round(255 * Math.max(0, 1-r*r) ** 2);
  }
  const texture = new T.DataTexture(rgba,64,64);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  const draw = new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({ map: texture, transparent: true, opacity: .32, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), capacity);
  draw.name = "studio-contact";
  draw.raycast = () => {};
  return draw;
}

export class Contacts {
  private draw?: ReturnType<typeof batch>;
  get active() { return !!this.draw; }
  // At picture range these flat marks are subpixel. Keep the shared
  // contact pass until the last visible prop fades, including on return.
  fade(amount: number) {
    if (!this.draw) return;
    this.draw.material.opacity = .32 * (1 - amount);
    this.draw.visible = !!this.draw.count && amount < 1;
  }
  private contacts: { foot: T.Matrix4; copy: Rest; on?: Rest }[] = [];
  update(parent: T.Group, objects: Support[], ground: Ground) {
    this.contacts.length = 0;
    const ray = new T.Raycaster(new T.Vector3(), down, 0, .006);
    let probe: T.Mesh<T.BufferGeometry,T.Material> | undefined;
    const hit: T.Intersection[] = [];
    const sample = new T.Vector3();
    for (const {copy,feet} of objects) for (const local of feet) {
      const foot = new T.Matrix4().multiplyMatrices(copy.matrix, local);
      const x = foot.elements[12], y = foot.elements[13], z = foot.elements[14];
      let on: Rest | undefined;
      const elevated = !!copy.pose?.liftMm;
      const supported = (u: number, v: number) => {
        sample.set(u,0,v).applyMatrix4(foot);
        if (!elevated) {
          const floor = ground(sample.x,sample.z,y+.006);
          return floor !== null && Math.abs(floor-y) < .002;
        }
        // A lifted copy needs an actual top beneath it. Test its neighbours'
        // full geometry, independent of visibility and current detail level.
        ray.ray.origin.set(sample.x,y+.003,sample.z);
        for (const other of objects) {
          if (other.copy === copy || (on && other.copy !== on)) continue;
          if (other.copy.center.distanceToSquared(sample) > (other.copy.radius+.002)**2) continue;
          for (const part of other.parts.meshes) {
            probe ??= new T.Mesh(part.geometry,part.material);
            probe.geometry = part.geometry;
            probe.material = part.material;
            probe.matrixWorld.multiplyMatrices(other.copy.matrix,part.matrix);
            hit.length = 0;
            probe.raycast(ray,hit);
            if (hit.some(h => Math.abs(h.point.y-y) < .002)) {
              on = other.copy;
              return true;
            }
          }
        }
        return false;
      };
      if (!supported(0,0) || !supported(-.45,0) || !supported(.45,0) ||
          !supported(0,-.45) || !supported(0,.45)) continue;
      const size = new T.Vector3().setFromMatrixScale(foot);
      const width = (w: number) => w * 1.55 + .24;
      foot.scale(new T.Vector3(width(size.x)/size.x,1,width(size.z)/size.z)).setPosition(x,y+.001,z);
      this.contacts.push({foot,copy,on});
    }
    if (this.draw && (!this.contacts.length || this.draw.instanceMatrix.count < this.contacts.length)) {
      this.draw.removeFromParent();
      this.draw.geometry.dispose();
      this.draw.material.map!.dispose();
      this.draw.material.dispose();
      this.draw.dispose();
      this.draw = undefined;
    }
    if (this.contacts.length && !this.draw) parent.add(this.draw = batch(this.contacts.length));
    this.refresh();
  }
  refresh() {
    const draw = this.draw;
    if (!draw) return;
    draw.count = 0;
    for (const {copy,on,foot} of this.contacts)
      if (!copy.hidden && !copy.body && !on?.hidden && !on?.body) draw.setMatrixAt(draw.count++,foot);
    draw.visible = !!draw.count && draw.material.opacity > 0;
    draw.instanceMatrix.needsUpdate = true;
    draw.computeBoundingSphere();
  }
}
