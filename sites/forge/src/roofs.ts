import * as THREE from "three";
import { Leading, drawnFirst } from "./room-draws.js";
import {largeLimits} from "./regional-budget.js";
import { roofHeight, type Block } from "./voxel/studio.js";

// One pitched prism and a flat ceiling per covered room at most. The ceiling
// is the solid boundary. The inaccessible space above it is decorative.
function ridge(shape: "gable" | "hip" | "shed" = "gable") {
  const x = shape === "shed" ? .5 : 0;
  const z = shape === "hip" ? .23 : .5;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([
    -0.5,0,-0.5, 0.5,0,-0.5, x,1,-z, -0.5,0,0.5, 0.5,0,0.5, x,1,z,
  ],3));
  geometry.setIndex([0,2,1, 3,4,5, 0,3,5, 0,5,2, 1,2,5, 1,5,4]);
  const flat = geometry.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export class Roofs {
  readonly cap = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), largeLimits.blocks);
  readonly peak = new THREE.InstancedMesh(ridge(), this.cap.material, largeLimits.blocks);
  readonly meshes = [this.cap, this.peak,
    new THREE.InstancedMesh(ridge("hip"), this.cap.material, largeLimits.blocks),
    new THREE.InstancedMesh(ridge("shed"), this.cap.material, largeLimits.blocks)];
  private readonly matrix = new THREE.Matrix4();
  private readonly color = new THREE.Color();
  private readonly turn = new THREE.Matrix4().makeRotationY(-Math.PI / 2);
  private readonly owners: number[][] = this.meshes.map(() => []);
  private readonly cached: THREE.Matrix4[][] = this.meshes.map(() => []);
  private readonly hidden = new THREE.Matrix4().makeScale(0,0,0);
  cutaway = false;
  readonly leading = this.meshes.map(m => new Leading(m));

  reset() {
    this.meshes.forEach((mesh,i) => {this.owners[i].length = mesh.count = 0;});
  }
  add(b: Block, owner: number, color: number, plan: THREE.Matrix4) {
    if (!b.roof) return;
    const rise = roofHeight(b) - 180, x = (b.x+b.w/2)/1000, z = (b.z+b.d/2)/1000;
    this.color.setHex(color);
    if (b.profile === "timber") this.color.multiplyScalar(0.82);
    this.matrix.makeScale(b.w/1000,0.18,b.d/1000).setPosition(x,(b.y+b.h+90)/1000,z);
    this.matrix.premultiply(plan);
    this.push(0, this.cap, owner);
    if (!rise) return;
    this.matrix.makeScale(Math.min(b.w,b.d)/1000,rise/1000,Math.max(b.w,b.d)/1000);
    if (b.w > b.d) this.matrix.premultiply(this.turn);
    this.matrix.setPosition(x,(b.y+b.h+180)/1000,z);
    this.matrix.premultiply(plan);
    const k = b.roofStyle === "hip" ? 2 : b.roofStyle === "shed" ? 3 : 1;
    this.push(k, this.meshes[k], owner);
  }
  private push(k: number, mesh: THREE.InstancedMesh, owner: number) {
    const i = mesh.count++;
    this.owners[k].push(owner);
    (this.cached[k][i] ??= new THREE.Matrix4()).copy(this.matrix);
    mesh.setMatrixAt(i, this.matrix);
    mesh.setColorAt(i, this.color);
  }
  finish() {
    for (const mesh of this.meshes) {
      mesh.computeBoundingSphere();
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.visible = !this.cutaway && mesh.count > 0;
    }
  }
  /** Puts the roofs of the rooms that are drawn before the others. */
  split(drawn: Uint8Array) {
    for (const [k, mesh] of this.meshes.entries()) {
      const owners = this.owners[k], cached = this.cached[k];
      this.leading[k].last = drawnFirst(mesh.instanceColor ? [mesh.instanceMatrix, mesh.instanceColor] : [mesh.instanceMatrix],
        mesh.count, drawn, i => owners[i], (a, b) => {
          [owners[a], owners[b]] = [owners[b], owners[a]];
          [cached[a], cached[b]] = [cached[b], cached[a]];
        });
    }
  }
  mask(indices: number[], hide: boolean) {
    for (const [k, mesh] of this.meshes.entries()) {
      for (let i=0; i<mesh.count; i++) if (indices.includes(this.owners[k][i])) {
        mesh.setMatrixAt(i,hide ? this.hidden : this.cached[k][i]);
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
  }
}
