import R from "@dimforge/rapier3d-compat";
import * as T from "three";
import type { Workshop } from "./fx.js";
import type { Blockout } from "./blockout.js";

export const ready = R.init();
type Box = { id: number; m: T.Object3D; body: R.RigidBody; old: T.Vector3; broken: boolean; high: boolean };
const step = 1 / 60;
const up = new T.Vector3(0, 1, 0);
export class Dynamics {
  private world = new R.World({ x: 0, y: -9.81, z: 0 });
  private boxes: Box[] = [];
  private moving: Box[] = [];
  private acc = 0;
  private last = new T.Vector3(Infinity, 0, 0);
  private pushWait = 0;
  constructor(
    private fx: Workshop,
    b: Blockout,
  ) {
    this.world.timestep = step;
    const n = 32,
      heights = new Float32Array((n + 1) ** 2);
    for (let x = 0; x <= n; x++)
      for (let z = 0; z <= n; z++) {
        const y = b.soil?.(x * 2000 - 32000, z * 2000 - 32000);
        heights[x * (n + 1) + z] = Number.isFinite(y) ? y! / 1000 : -8;
      }
    this.world.createCollider(R.ColliderDesc.heightfield(n, n, heights, { x: 64, y: 1, z: 64 }));
    b.fixedShapes((p, s, q) => {
      if (Math.min(s.x, s.y, s.z) > 0)
        this.world.createCollider(
          R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
            .setTranslation(p.x, p.y, p.z)
            .setRotation(q),
        );
    });
    for (const [id, m] of fx.fixtures) {
      const s = fx.list[id],
        dyn = s.kind === "Crate";
      if (!dyn && s.kind !== "Lift" && s.kind !== "Gate") continue;
      const p = m.position;
      const body = this.world.createRigidBody(
        (dyn ? R.RigidBodyDesc.dynamic().setCcdEnabled(true) : R.RigidBodyDesc.kinematicPositionBased())
          .setTranslation(p.x, p.y, p.z)
          .setRotation(m.quaternion),
      );
      this.world.createCollider(
        R.ColliderDesc.cuboid(s.w / 2000, s.h / 2000, s.d / 2000)
          .setMass(s.mass ?? 8)
          .setFriction(0.68),
        body,
      );
      (dyn ? this.boxes : this.moving).push({ id, m, body, old: new T.Vector3(), broken: false, high: false });
    }
  }
  dispose() {
    this.world.free();
    for (const { m, id } of this.boxes) {
      const s = this.fx.list[id];
      if (!s || this.fx.fixtures.get(id) !== m) continue;
      m.visible = true;
      m.position.set(s.x, s.y, s.z).multiplyScalar(0.001);
      m.rotation.set(0, (s.yaw * Math.PI) / 180, 0);
    }
  }
  private break(x: Box) {
    if (x.broken) return;
    x.broken = true;
    x.m.visible = false;
    x.body.setEnabled(false);
    this.fx.hit(x.m.position, up, "Timber");
  }
  impulse(id: number, dir: T.Vector3) {
    const x = this.boxes.find((x) => x.id === id);
    if (!x || x.broken) return;
    const s = this.fx.list[id];
    if (s.fracture && dir.length() >= s.fracture) return this.break(x);
    x.body.applyImpulse(dir.clone().multiplyScalar(8), true);
  }
  walk(dt: number, p: T.Vector3, press: (id: number, v: T.Vector3) => void) {
    this.pushWait -= dt;
    const dx = p.x - this.last.x,
      dz = p.z - this.last.z,
      r = Math.hypot(dx, dz);
    this.last.copy(p);
    if (this.pushWait > 0 || r < 0.0001 || r > 0.65) return;
    for (const { m, broken, id } of this.boxes) {
      if (broken) continue;
      const a = m.position.x - p.x,
        b = m.position.z - p.z,
        h = p.y - m.position.y;
      if (
        h < -0.2 - m.scale.y / 2 ||
        h > 1.85 + m.scale.y / 2 ||
        a * dx + b * dz <= 0 ||
        Math.hypot(a, b) > 0.26 + Math.max(m.scale.x, m.scale.z) / 2
      )
        continue;
      press(id, new T.Vector3(dx / r, 0.08, dz / r).multiplyScalar(Math.min(2, r / Math.max(0.005, dt))));
      this.pushWait = 0.13;
      break;
    }
  }
  advance(dt: number, active: (ch: number) => boolean) {
    this.acc = Math.min(this.acc + dt, 3 * step);
    while (this.acc >= step) {
      this.acc -= step;
      for (const x of this.moving) x.body.setNextKinematicTranslation(x.m.position);
      for (const x of this.boxes) {
        if (x.broken) continue;
        const s = this.fx.list[x.id],
          on = !!s.channel && active(s.channel);
        if (on && !x.high)
          this.impulse(
            x.id,
            new T.Vector3(0, 0.55, -0.84).applyAxisAngle(up, (s.yaw * Math.PI) / 180).multiplyScalar(s.kick ?? 6),
          );
        x.high = on;
        x.old.copy(x.body.linvel());
      }
      this.world.step();
      for (const x of this.boxes) {
        if (x.broken || x.body.isSleeping()) continue;
        x.m.position.copy(x.body.translation());
        x.m.quaternion.copy(x.body.rotation());
        const f = this.fx.list[x.id].fracture;
        if (
          x.m.position.y < -12 ||
          Math.abs(x.m.position.x) > 36 ||
          Math.abs(x.m.position.z) > 36 ||
          (f && x.old.distanceTo(x.body.linvel()) >= f)
        )
          this.break(x);
      }
    }
  }
  capture() {
    return this.boxes.map((x) =>
      x.broken
        ? []
        : [...x.m.position.toArray(), ...x.m.quaternion.toArray(), ...x.old.toArray()].map((v) => Math.round(v * 1000)),
    );
  }
  restore(frame: number[][], alpha: number) {
    this.boxes.forEach((x, i) => {
      const v = frame[i];
      if (!v.length) return this.break(x);
      if (x.broken) {
        x.body.setEnabled(true);
        x.broken = false;
        x.m.visible = true;
      }
      const p = new T.Vector3().fromArray(v).multiplyScalar(0.001);
      x.m.position.lerp(p, x.m.position.distanceToSquared(p) > 9 ? 1 : alpha);
      x.m.quaternion.slerp(new T.Quaternion().fromArray(v, 3).normalize(), alpha);
      x.body.setTranslation(x.m.position, false);
      x.body.setRotation(x.m.quaternion, false);
      x.body.setLinvel(x.old.fromArray(v, 7).multiplyScalar(0.001), true);
    });
  }
}
