import { physicsHeights, physicsLimitMm } from "./physics-bounds.js";
import * as T from "three";
import R from "@dimforge/rapier3d-compat";
import type { Blockout } from "./blockout.js";
import type { Workshop } from "./fx.js";
import { woodMaterial } from "./fixture-batch.js";

// Four separated slabs per break. Use the same physics world as intact
// crates, gates and lifts. No new fixtures, signal targets or saved edits.
const max = 8,
  ticks = 720;
type Source = { id: number; m: T.Object3D; broken: boolean };
type Board = {
  key: number;
  body: R.RigidBody;
  ticks: number;
  size: T.Vector3;
  position: T.Vector3;
  rotation: T.Quaternion;
  burnt: boolean;
};
const fresh = new T.Color(0xeac085),
  charred = new T.Color(0x554337);
const integer = (x: number) => Math.round(T.MathUtils.clamp(x, -100, 100) * 1000);

export class Fractures {
  private pieces: Board[] = [];
  private readonly limit: number;
  private readonly reach: readonly [number, number];
  private dirty = false;
  private mesh?: T.InstancedMesh;
  private pose = new T.Matrix4();
  private pos = new T.Vector3();
  private rot = new T.Quaternion();
  get count() {
    return this.pieces.length;
  }
  constructor(
    private world: R.World,
    private boxes: Source[],
    private fx: Workshop,
    private b: Blockout,
  ) {
    this.limit = physicsLimitMm(b.halfExtent) / 1000;
    const [low, high] = physicsHeights(b.maxHeightM > 24);
    this.reach = [low / 1000, high / 1000];
  }
  private remove(i: number) {
    this.dirty = true;
    this.world.removeRigidBody(this.pieces[i].body);
    this.pieces.splice(i, 1);
  }
  private create(key: number, burnt: boolean) {
    const src = this.boxes[key >> 2],
      s = this.fx.list[src.id],
      v = src.m.scale;
    // Side planks span the depth. End planks fit between them.
    const side = key % 4 < 2;
    const size = side
      ? new T.Vector3(v.x * 0.11, v.y * 0.93, v.z * 0.95)
      : new T.Vector3(v.x * 0.74, v.y * 0.93, v.z * 0.11);
    const body = this.world.createRigidBody(
      R.RigidBodyDesc.dynamic().setLinearDamping(0.28).setAngularDamping(0.55).setCcdEnabled(true),
    );
    // Rounded contact edges keep spinning planks from catching on terrain seams.
    const radius = Math.min(0.024, Math.min(size.x, size.y, size.z) * 0.35);
    this.world.createCollider(
      R.ColliderDesc.roundCuboid(size.x / 2 - radius, size.y / 2 - radius, size.z / 2 - radius, radius)
        .setMass((s.mass ?? 8) * 0.22)
        .setFriction(0.74)
        .setRestitution(0.13),
      body,
    );
    const piece = { key, body, size, ticks, burnt, position: new T.Vector3(), rotation: new T.Quaternion() };
    this.dirty = true;
    this.pieces.push(piece);
    return piece;
  }
  split(index: number, velocity: T.Vector3, burnt: boolean) {
    const src = this.boxes[index];
    if (this.fx.list[src.id].boards === 0) return;
    const m = src.m;
    // Retire the oldest fracture together, never leave an unbounded pile.
    while (this.pieces.length > max - 4) this.remove(0);
    for (let j = 0; j < 4; j++) {
      const side = j < 2,
        sign = j % 2 ? 1 : -1;
      const dir = new T.Vector3(side ? sign : 0, 0, side ? 0 : sign).applyQuaternion(m.quaternion);
      const p = this.create(index * 4 + j, burnt);
      p.position.copy(m.position).addScaledVector(dir, 0.435 * (side ? m.scale.x : m.scale.z));
      p.rotation.copy(m.quaternion);
      p.body.setTranslation(p.position, true);
      p.body.setRotation(p.rotation, true);
      this.pos
        .copy(velocity)
        .clampLength(0, 5)
        .multiplyScalar(0.56)
        .addScaledVector(dir, burnt ? 0.55 : 1.75);
      this.pos.y += burnt ? 0.24 : 1.4 + j * 0.14;
      p.body.setLinvel(this.pos, true);
      p.body.setAngvel({ x: dir.z * 4, y: sign * (j + 1), z: -dir.x * 4 }, true);
    }
  }
  step() {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const p = this.pieces[i],
        v = p.position,
        t = p.body.translation(),
        q = p.body.rotation();
      if (
        p.ticks <= 30 ||
        !v.equals(t) ||
        p.rotation.x !== q.x ||
        p.rotation.y !== q.y ||
        p.rotation.z !== q.z ||
        p.rotation.w !== q.w
      )
        this.dirty = true;
      v.copy(t);
      p.rotation.copy(q);
      if (--p.ticks <= 0 || Math.abs(v.x) > this.limit || Math.abs(v.z) > this.limit || v.y < this.reach[0] || v.y > this.reach[1]) {
        this.remove(i);
        continue;
      }
      const level = (this.b.water?.surfaceLevel(v.x * 1000, v.z * 1000) ?? -Infinity) * 0.001;
      this.b.water?.ripples?.body(p,v.x,v.y-p.size.y/2,v.z,Math.max(p.size.x,p.size.z),p.size.y,p.body.mass());
      if (level > v.y - 0.3) {
        const s = this.fx.list[this.boxes[p.key >> 2].id];
        const wet = T.MathUtils.clamp((level - v.y) / Math.min(p.size.x, p.size.z) + 0.5, 0, 1);
        if (wet) {
          const k = (p.body.mass() * wet) / 60,
            vel = p.body.linvel();
          p.body.applyImpulse(
            { x: -2 * k * vel.x, y: k * (-this.world.gravity.y * (s.buoyancy ?? 165) * 0.01 - 5 * vel.y), z: -2 * k * vel.z },
            true,
          );
        }
      }
    }
  }
  draw() {
    if (!this.dirty) return;
    this.dirty = false;
    if (!this.pieces.length) {
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    if (!this.mesh) {
      const mesh = (this.mesh = new T.InstancedMesh(
        new T.BoxGeometry(),
        woodMaterial(this.b.coatings.shade, true),
        max,
      ));
      mesh.name = "forge-boards";
      mesh.userData.nswpNoHit = true;
      mesh.raycast = () => {};
      mesh.receiveShadow = true;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      this.fx.root.add(mesh);
    }
    const mesh = this.mesh;
    mesh.visible = true;
    mesh.count = this.pieces.length;
    for (let i = 0; i < mesh.count; i++) {
      const p = this.pieces[i];
      this.pose.compose(p.position, p.rotation, p.size);
      if (p.ticks < 30) this.pose.scale(this.pos.setScalar(p.ticks / 30));
      mesh.setMatrixAt(i, this.pose);
      mesh.setColorAt(i, p.burnt ? charred : fresh);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  // Key combines the crate's stable ordinal and face. A negative tick count
  // marks charred wood. Guests never infer an impulse from a missing crate.
  capture() {
    return this.pieces.map((p) => {
      const v = p.body.linvel(),
        w = p.body.angvel();
      return [
        p.key,
        p.burnt ? -p.ticks : p.ticks,
        Math.round(p.position.x * 1000), Math.round(p.position.y * 1000), Math.round(p.position.z * 1000),
        ...[...p.rotation.toArray(), v.x, v.y, v.z, w.x, w.y, w.z].map(integer),
      ];
    });
  }
  restore(rows: number[][], alpha: number) {
    for (let i = this.pieces.length - 1; i >= 0; i--)
      if (!rows.some((r) => r[0] === this.pieces[i].key)) this.remove(i);
    for (const row of rows) {
      const key = row[0],
        src = this.boxes[key >> 2];
      if (!src?.broken || this.fx.list[src.id].boards === 0) continue;
      const prev = this.pieces.find((p) => p.key === key);
      const p = prev ?? this.create(key, row[1] < 0);
      this.dirty = true;
      p.ticks = Math.abs(row[1]);
      p.burnt = row[1] < 0;
      this.pos.fromArray(row, 2).multiplyScalar(0.001);
      const t = !prev || p.position.distanceToSquared(this.pos) > 9 ? 1 : alpha;
      p.position.lerp(this.pos, t);
      p.rotation.slerp(this.rot.fromArray(row, 5).normalize(), t);
      p.body.setTranslation(p.position, false);
      p.body.setRotation(p.rotation, false);
      p.body.setLinvel(this.pos.fromArray(row, 9).multiplyScalar(0.001), true);
      p.body.setAngvel(this.pos.fromArray(row, 12).multiplyScalar(0.001), true);
    }
  }
  dispose() {
    const mesh = this.mesh;
    if (!mesh) return;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    (mesh.material as T.Material).dispose();
    mesh.dispose();
  }
}
