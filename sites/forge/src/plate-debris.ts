import {settleFacets} from "./plate-geometry.js";
import * as T from "three";

// Local visual debris. Only Dynamics imports the physics engine. Detached
// plates never become fixtures, signal targets or saved multiplayer bodies.
export const plateBodies = 16, platePieces = 48;
const maxBytes = 2 * 1024 * 1024;
export type PlateBody = { sync(): boolean; free(): void };
export type MakePlateBody = (mesh: T.Mesh, velocity: T.Vector3, spin: T.Vector3) => PlateBody;
type Piece = {
  mesh: T.Mesh; velocity: T.Vector3; spin: T.Vector3; age: number; landing: number; large: boolean;
  secondary: boolean; persistent: boolean; still: boolean; bytes: number; body?: PlateBody;
};
const up = new T.Vector3(0,1,0);
const axis = new T.Vector3(), rotation = new T.Quaternion(), mat = new T.Matrix4();

export class PlateDebris {
  private pieces: Piece[] = [];
  private bytes = 0;
  private make?: MakePlateBody;
  private rigid = 0;
  private pending: Piece[] = [];
  get count() { return this.pieces.length; }
  get rigidCount() { return this.rigid; }
  constructor(private root: T.Group) {}

  // Loading can finish after the first shot. Followers simulate loose
  // glass locally without advancing the host's crate world.
  attach(make?: MakePlateBody) {
    if (make === this.make) return;
    this.make = make;
    for (const piece of this.pieces) {
      this.release(piece);
      if (!piece.still) this.claim(piece);
    }
  }
  private claim(s: Piece) {
    if (!s.large || !this.make || this.rigid >= plateBodies) return;
    s.body = this.make(s.mesh, s.velocity, s.spin);
    this.rigid++;
  }
  private release(s: Piece) {
    if (!s.body) return;
    s.body.free();
    s.body = undefined;
    this.rigid--;
  }
  private remove(i: number) {
    const s = this.pieces[i];
    this.release(s);
    this.bytes -= s.bytes;
    s.mesh.removeFromParent();
    s.mesh.geometry.dispose();
    this.pieces.splice(i, 1);
  }
  clear() {
    while (this.pieces.length) this.remove(this.pieces.length - 1);
  }

  drop(mesh: T.Mesh, at: T.Vector3, impulse: T.Vector3, secondary: boolean, persistent: boolean) {
    const g = mesh.geometry;
    let bytes = g.index?.array.buffer.byteLength ?? 0;
    for (const name in g.attributes) bytes += g.attributes[name].array.buffer.byteLength;
    if (bytes > maxBytes || !g.attributes.position?.count) { g.dispose(); return; }
    if (!g.boundingBox) g.computeBoundingBox();
    const size = g.boundingBox!.getSize(axis).multiply(mesh.scale);
    const extent = Math.max(Math.abs(size.x),Math.abs(size.y));
    const large = extent >= .22 && Math.abs(size.x * size.y) >= .022;
    // Preserve momentum away from the hit. The lever arm is measured
    // from the centre, so opposite strikes spin a plate in opposite ways.
    const spin = new T.Vector3().subVectors(at, mesh.position);
    const velocity = impulse.clone().clampLength(0, 9).multiplyScalar(1 / (1 + .85 * spin.length()));
    spin.cross(velocity).multiplyScalar(3 / Math.max(.04, extent * extent)).clampLength(0, 13);
    if (spin.lengthSq() < .04) spin.set(1.3, -.7, .4);
    while (this.pieces.length >= platePieces || this.bytes + bytes > maxBytes) this.remove(0);
    if (!secondary || !large) delete mesh.userData.splitPlate;
    const piece: Piece = { mesh, velocity, spin, age: 0, landing: 0, large, secondary, persistent, still: false, bytes };
    this.bytes += bytes;
    this.pieces.push(piece);
    this.root.add(mesh);
    this.claim(piece);
  }

  private hit(s: Piece, speed: number) {
    if (speed < 3.4 || !s.large || !s.secondary || typeof s.mesh.userData.splitPlate !== "function") return false;
    s.secondary = false;
    this.pending.push(s);
    return true;
  }
  // Don't evict from the ring while walking it. Children cannot split again.
  private split() {
    for (const s of this.pending) {
      const i = this.pieces.indexOf(s);
      if (i < 0) continue;
      s.mesh.updateWorldMatrix(true, false);
      const parts: T.Mesh[] = s.mesh.userData.splitPlate();
      delete s.mesh.userData.splitPlate;
      if (!parts.length) continue;
      this.remove(i);
      for (let j = 0; j < parts.length; j++) {
        const m = parts[j];
        if (j >= 4) { m.geometry.dispose(); continue; }
        const kick = new T.Vector3().subVectors(m.position, s.mesh.position);
        kick.y = 0;
        kick.normalize().multiplyScalar(.8).addScaledVector(s.velocity, .24);
        kick.y = .8;
        this.drop(m, s.mesh.position, kick, false, s.persistent);
      }
    }
    this.pending.length = 0;
  }

  // Called exactly once after a shared fixed step. Only copy transforms,
  // and retire sleeping bodies without losing the glass on the floor.
  stepped(dt: number) {
    if (!this.rigid) return;
    for (let i = this.count - 1; i >= 0; i--) {
      const s = this.pieces[i];
      if (!s.body) continue;
      const down = -s.velocity.y;
      const asleep = s.body.sync();
      s.age += dt;
      if (s.mesh.position.y < -256 || s.age > 16) { this.remove(i); continue; }
      // A glancing corner can turn a plate onto its broad face. Rapier
      // distributes that impact over several successive fixed steps.
      s.landing = down + s.velocity.y > .15 ? Math.max(s.landing, down) : 0;
      if (this.hit(s, Math.min(s.landing, s.landing + s.velocity.y))) continue;
      if (asleep) {
        this.release(s);
        delete s.mesh.userData.splitPlate;
        s.still = true;
        settleFacets(s.mesh);
      }
    }
    if (this.pending.length) this.split();
  }

  tick(dt: number, floor: (x: number, z: number, y: number) => number) {
    const t = Math.min(dt, .05);
    if (!(t > 0)) return;
    for (let i = this.count - 1; i >= 0; i--) {
      const s = this.pieces[i];
      if (s.body || (s.still && s.persistent)) continue;
      s.age += t;
      if ((!s.persistent && s.age > 8) || s.age > 16 || s.mesh.position.y < -256) { this.remove(i); continue; }
      if (s.still) continue;
      const { mesh, velocity, spin } = s, p = mesh.position;
      const priorY = p.y;
      p.addScaledVector(velocity, t);
      p.y -= 4.905 * t * t;
      velocity.y -= 9.81 * t;
      mesh.quaternion.premultiply(rotation.setFromAxisAngle(axis.copy(spin).normalize(), spin.length() * t));
      if (velocity.y >= 0) continue;
      const ground = floor(p.x, p.z, priorY);
      if (!Number.isFinite(ground)) continue;
      const e = mat.compose(p, mesh.quaternion, mesh.scale).elements;
      const { min, max } = mesh.geometry.boundingBox!;
      const bottom = p.y + e[1]*(e[1] < 0 ? max.x : min.x) + e[5]*(e[5] < 0 ? max.y : min.y) + e[9]*(e[9] < 0 ? max.z : min.z);
      if (bottom > ground) continue;
      p.y += ground - bottom;
      if (this.hit(s, -velocity.y)) continue;
      if (velocity.y < -1.2) {
        velocity.multiplyScalar(.48);
        velocity.y *= -.36;
        spin.multiplyScalar(.55);
      } else {
        axis.set(0,0,1).applyQuaternion(mesh.quaternion);
        if (axis.y < 0) axis.negate();
        mesh.quaternion.premultiply(rotation.setFromUnitVectors(axis, up));
        p.y = ground + Math.abs(mesh.scale.z) * (max.z - min.z) / 2 + .001;
        delete s.mesh.userData.splitPlate;
        s.still = true;
        settleFacets(s.mesh);
      }
    }
    if (this.pending.length) this.split();
  }
}
