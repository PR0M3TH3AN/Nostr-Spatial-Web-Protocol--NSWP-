import { physicsHeights, physicsLimitMm } from "./physics-bounds.js";
import R from "@dimforge/rapier3d-compat";
import { installSurfaces, type MovingSurface } from "./rigid-surfaces.js";
import { Fractures } from "./fractures.js";
import * as T from "three";
import type { Route } from "./rigging.js";
import type { MakePlateBody } from "./plate-debris.js";
import type { Workshop } from "./fx.js";
import type { Blockout } from "./blockout.js";

export const ready = R.init();
type Box = {
  id: number;
  m: T.Object3D;
  body: R.RigidBody;
  old: T.Vector3;
  broken: boolean;
  high: boolean;
  wet: boolean;
  burn: number;
  check: number;
  ember: number;
  tint?: T.Color;
};
const step = 1 / 60;
const up = new T.Vector3(0, 1, 0);
export class Dynamics {
  private ropes: { route: Route; a?: Box; b?: Box }[] = [];
  private pullA = new T.Vector3();
  private pullB = new T.Vector3();
  private lever = new T.Vector3();
  private cross = new T.Vector3();
  private effective = 0;
  // Point velocity along the cable and effective inverse mass. The torque
  // term prevents a hard pull on a corner from spinning a small load wildly.
  private end(box: Box | undefined, point: T.Vector3, dir: T.Vector3) {
    if (!box) return 0;
    const body = box.body;
    const arm = this.lever.subVectors(point, box.m.position);
    const axis = this.cross.crossVectors(arm, dir);
    const speed = dir.dot(body.linvel()) + axis.dot(body.angvel());
    const local = axis.applyQuaternion(this.inverse.copy(box.m.quaternion).invert());
    const size = box.m.scale,
      x = size.x ** 2,
      y = size.y ** 2,
      z = size.z ** 2;
    this.effective +=
      body.invMass() * (1 + 12 * (local.x ** 2 / (y + z) + local.y ** 2 / (x + z) + local.z ** 2 / (x + y)));
    return speed;
  }
  private inverse = new T.Quaternion();
  private turning = new T.Matrix4();
  private pull(active: (channel: number) => boolean) {
    this.fx.obstacles?.update(this.fx.fixtures);
    for (const { route, a, b } of this.ropes) {
      const s = route.site;
      if (!route.update(this.fx.fixtures)) continue;
      route.wind(step, !!s.channel && active(s.channel));
      const excess = route.length() - route.available;
      if (excess <= 0) continue;
      const va = this.pullA.subVectors(route.towardA, route.a).normalize();
      const vb = this.pullB.subVectors(route.towardB, route.b).normalize();
      this.effective = 0;
      const speed = this.end(a, route.a, va) + this.end(b, route.b, vb);
      const inv = this.effective;
      if (!inv) continue;
      // Unilateral spring. Never push when slack. Bound correction under
      // contradictory pins, collision or a player pulling on the other end.
      const rate = 4 + s.tension! * 0.26;
      const impulse = T.MathUtils.clamp(step * rate * (rate * excess - 1.65 * speed), 0, 2) / inv;
      if (!impulse) continue;
      a?.body.applyImpulseAtPoint(va.multiplyScalar(impulse), route.a, true);
      b?.body.applyImpulseAtPoint(vb.multiplyScalar(impulse), route.b, true);
    }
  }
  private world = new R.World({ x: 0, y: -9.81, z: 0 });
  private boxes: Box[] = [];
  readonly fragments: Fractures;
  readonly contactTriangles: number;
  readonly halfExtent: number;
  /** How far down a crate may fall before it breaks, in m. */
  private readonly deepest: number;
  private readonly limit: number;
  private idle = false;
  private supportChanged = false;
  get sleeping() { return this.idle; }
  private moving: Box[] = [];
  private studio: MovingSurface[] = [];
  private turn = new T.Quaternion();
  private priorTurn = new T.Quaternion();
  private next = new T.Vector3();
  private move(body: R.RigidBody, target: T.Vector3, rotation: T.Quaternion, remaining: number) {
    if (remaining <= 1) {
      body.setNextKinematicTranslation(target);
      body.setNextKinematicRotation(rotation);
    } else {
      // A 30 Hz frame spans two physics steps. Share the motion between
      // them so the platform never launches a load at twice its speed.
      this.next.copy(body.translation()).lerp(target, 1 / remaining);
      this.priorTurn.copy(body.rotation()).slerp(rotation, 1 / remaining);
      body.setNextKinematicTranslation(this.next);
      body.setNextKinematicRotation(this.priorTurn);
    }
  }
  private acc = 0;
  private last = new T.Vector3(Infinity, 0, 0);
  private pushWait = 0;
  private held = new Map<number, T.Vector3>();
  private impulseVec = new T.Vector3();
  release(id: number) {
    this.held.delete(id);
  }
  carry(id: number, target: T.Vector3) {
    const x = this.boxes.find((b) => b.id === id);
    if (
      !x ||
      x.broken ||
      this.fx.list[id].pickup === 0 ||
      !Number.isFinite(target.lengthSq()) ||
      x.m.position.distanceToSquared(target) > 9 ||
      this.b.obstructed(x.m.position, target)
    ) {
      this.release(id);
      return false;
    }
    this.held.set(id, target);
    return true;
  }
  private spring(x: Box, target: T.Vector3) {
    const b = x.body;
    // Damped acceleration towards a point, never set the pose through a collider.
    const a = this.impulseVec.subVectors(target, x.m.position).multiplyScalar(95);
    a.y -= this.world.gravity.y;
    a.clampLength(0, 85)
      .addScaledVector(b.linvel(), -18)
      .multiplyScalar(step * b.mass());
    b.applyImpulse(a, true);
  }
  constructor(
    private fx: Workshop,
    private b: Blockout,
  ) {
    this.halfExtent = b.halfExtent ?? 32000;
    this.deepest = physicsHeights(b.maxHeightM > 24)[0] / 1000;
    this.limit = physicsLimitMm(this.halfExtent) / 1000;
    this.world.gravity.y = -9.81 * (b.state?.motion?.gravity ?? 100) / 100;
    this.world.timestep = step;
    this.fragments = new Fractures(this.world, this.boxes, fx, b);
    try {
      this.contactTriangles = installSurfaces(this.world, b, fx.models, this.studio);
    } catch (err) {
      this.world.free();
      throw err;
    }
    if (b.state?.motion?.ground !== false) {
      const half=b.halfExtent??32000, n = half/1000, heights = new Float32Array((n + 1) ** 2);
      for (let x = 0; x <= n; x++) for (let z = 0; z <= n; z++) heights[x * (n + 1) + z] = this.soil(x, z);
      this.land = { n, heights, collider: this.laid(n, heights) };
    }
    b.fixedShapes((p, s, q) => {
      if (Math.min(s.x, s.y, s.z) > 0)
        this.world.createCollider(
          R.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2)
            .setTranslation(p.x, p.y, p.z)
            .setRotation(q),
        );
    }, 0); // The rest comes as triangles from installSurfaces.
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
      (dyn ? this.boxes : this.moving).push({
        id,
        m,
        body,
        old: new T.Vector3(),
        broken: false,
        high: false,
        wet: false,
        burn: 0,
        check: id % 12,
        ember: 0,
        tint: (m as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>).material?.color.clone(),
      });
    }
    for (const cable of fx.cables ?? []) {
      const route = cable.route,
        s = route.site;
      if (!s.tension || s.pinA === s.pinB) continue;
      const a = this.boxes.find((x) => x.id + 1 === s.pinA),
        b = this.boxes.find((x) => x.id + 1 === s.pinB);
      if (a || b) this.ropes.push({ route, a, b });
    }
    this.glassAuthority(true);
  }
  // Extrude the eight support points of the actual outline. Never feed
  // the crack facets or a high-resolution triangle soup into the solver.
  private glassShape(mesh: T.Mesh, size: T.Vector3, centre: T.Vector3) {
    const g = mesh.geometry, pos = g.getAttribute("position"), index = g.index;
    const depth = Math.max(.004, Math.abs(size.z) / 2);
    const points = new Float32Array(8 * 6);
    const first = g.groups[0];
    const faces = index && g.groups.length === 3 && first.materialIndex === 0 && first.start === 0;
    const count = faces ? first.count : pos.count;
    for (let k = 0; k < 8; k++) {
      const dx = Math.cos(k * Math.PI / 4), dy = Math.sin(k * Math.PI / 4);
      let peak = -Infinity;
      for (let j = 0; j < count; j++) {
        const i = faces ? index.getX(j) : j;
        const x = pos.getX(i) * mesh.scale.x - centre.x, y = pos.getY(i) * mesh.scale.y - centre.y;
        if (x * dx + y * dy <= peak) continue;
        peak = x * dx + y * dy;
        points[6*k] = points[6*k+3] = x;
        points[6*k+1] = points[6*k+4] = y;
      }
      points[6*k+2] = depth;
      points[6*k+5] = -depth;
    }
    return R.ColliderDesc.convexHull(points) ?? R.ColliderDesc.cuboid(
      Math.max(.004, Math.abs(size.x)/2), Math.max(.004, Math.abs(size.y)/2), depth);
  }
  // Shards have no network identity and must not knock other shards
  // apart merely because the convex outlines of two cells overlap.
  private readonly makeGlass: MakePlateBody = (mesh, velocity, spin) => {
    const box = mesh.geometry.boundingBox!;
    const size = box.getSize(new T.Vector3()).multiply(mesh.scale);
    const centre = box.getCenter(new T.Vector3()).multiply(mesh.scale);
    const p = mesh.position;
    const body = this.world.createRigidBody(R.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z).setRotation(mesh.quaternion)
      .setLinvel(velocity.x, velocity.y, velocity.z).setAngvel(spin)
      .setLinearDamping(.08).setAngularDamping(.36).setCcdEnabled(true));
    this.world.createCollider(this.glassShape(mesh, size, centre)
      .setTranslation(centre.x, centre.y, centre.z).setCollisionGroups(0x0002fffd)
      .setMass(T.MathUtils.clamp(Math.abs(size.x * size.y * size.z) * 2400, .08, 8))
      .setFriction(.66).setRestitution(.14), body);
    return {
      sync: () => {
        p.copy(body.translation());
        mesh.quaternion.copy(body.rotation());
        velocity.copy(body.linvel());
        spin.copy(body.angvel());
        return body.isSleeping();
      },
      free: () => this.world.removeRigidBody(body),
    };
  };
  glassAuthority(local: boolean) {
    this.fx.glassDebris?.attach(local ? this.makeGlass : undefined);
  }
  private land?: { n: number; heights: Float32Array; collider: R.Collider };
  /** The ground at one of the points it is known by, two metres apart (m). */
  private soil(x: number, z: number) {
    const y = this.b.soil?.(x * 2000 - this.halfExtent, z * 2000 - this.halfExtent);
    return Number.isFinite(y) ? y! / 1000 : this.b.maxHeightM > 24 ? -128 : -8;
  }
  private laid(n: number, heights: Float32Array) {
    return this.world.createCollider(R.ColliderDesc.heightfield(n, n, heights, { x: n*2, y: 1, z: n*2 }));
  }
  /**
   * The ground changed within these rectangles (west, north, east, south in mm) and nothing else did: all goes on as it is.
   * What the ground came up into stands on it, and what stood on that comes along. What lost its ground falls. What lay under
   * the ground already, as in a cellar, stays there.
   */
  ground(boxes: readonly (readonly number[])[]) {
    const land = this.land;
    if (!land) return;
    const { n, heights } = land, was = new Map<number, number>(), at = (v: number, up: boolean) => T.MathUtils.clamp(Math[up ? "ceil" : "floor"]((v + this.halfExtent) / 2000), 0, n);
    for (const [x0, z0, x1, z1] of boxes) for (let x = at(x0, false); x <= at(x1, true); x++) for (let z = at(z0, false); z <= at(z1, true); z++) {
      const i = x * (n + 1) + z, y = this.soil(x, z);
      if (was.has(i) || heights[i] === Math.fround(y)) continue;
      was.set(i, heights[i]);
      heights[i] = y;
    }
    if (!was.size) return;
    this.world.removeCollider(land.collider, false);
    land.collider = this.laid(n, heights);
    // The highest of the points round a box: it never begins inside a slope.
    const top = (x: number, z: number, r: number) => {
      let y = -Infinity, before = Infinity, moved = false;
      for (let i = at((x - r) * 1000, false); i <= at((x + r) * 1000, true); i++) for (let j = at((z - r) * 1000, false); j <= at((z + r) * 1000, true); j++) {
        moved ||= was.has(i * (n + 1) + j);
      }
      if (moved) for (const [a, b] of [[0, 0], [-r, -r], [-r, r], [r, -r], [r, r]]) y = Math.max(y, this.between(x + a, z + b)), before = Math.min(before, this.between(x + a, z + b, was));
      return { y, before, moved };
    };
    const raised: { x: number; z: number; r: number; top: number }[] = [];
    for (const x of this.boxes.filter((b) => !b.broken).sort((a, b) => a.m.position.y - b.m.position.y)) {
      const p = x.m.position, size = x.m.scale, r = Math.hypot(size.x, size.z) / 2, e = this.turning.makeRotationFromQuaternion(x.m.quaternion).elements;
      const half = (Math.abs(e[1]) * size.x + Math.abs(e[5]) * size.y + Math.abs(e[9]) * size.z) / 2, { y, before, moved } = top(p.x, p.z, r / Math.SQRT2);
      if (!moved || p.y < before) continue;
      const under = Math.max(y, ...raised.filter((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + r).map((o) => o.top)), up = under - (p.y - half);
      if (up > 0 && Number.isFinite(up)) {
        p.y += up + 0.01;
        x.body.setTranslation(p, false);
        raised.push({ x: p.x, z: p.z, r, top: p.y + half });
      }
      x.body.wakeUp();
    }
    this.supportChanged = true;
  }
  /** The height of its ground there, between the points. */
  private between(x: number, z: number, was?: ReadonlyMap<number, number>) {
    const { n, heights } = this.land!, u = T.MathUtils.clamp(x / 2 + n / 2, 0, n - 1e-6), v = T.MathUtils.clamp(z / 2 + n / 2, 0, n - 1e-6), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    const h = (k: number, l: number) => was?.get(k * (n + 1) + l) ?? heights[k * (n + 1) + l];
    return (1 - a) * ((1 - b) * h(i, j) + b * h(i, j + 1)) + a * ((1 - b) * h(i + 1, j) + b * h(i + 1, j + 1));
  }
  dispose() {
    for (const { route } of this.ropes) route.reel = 0;
    this.glassAuthority(false);
    this.fragments.dispose();
    this.world.free();
    for (const x of this.boxes) {
      const { m, id } = x;
      const s = this.fx.list[id];
      if (!s || this.fx.fixtures.get(id) !== m) continue;
      this.char(x, 0);
      m.visible = true;
      m.position.set(s.x, s.y, s.z).multiplyScalar(0.001);
      if (s.studioBody) m.position.y = m.userData.restY ?? m.position.y;
      m.rotation.set(0, (s.yaw * Math.PI) / 180, 0);
    }
  }
  private break(x: Box, velocity?: T.Vector3, burnt = false) {
    if (x.broken) return;
    this.char(x, 0);
    this.release(x.id);
    x.broken = true;
    x.m.visible = false;
    x.body.setEnabled(false);
    // Removing a sleeping support must still wake the load above.
    this.supportChanged = true;
    for(const other of this.boxes) if(!other.broken && other.body.isSleeping())other.body.wakeUp();
    if (velocity) this.fragments.split(this.boxes.indexOf(x), velocity, burnt);
    this.fx.hit(x.m.position, up, "Timber", undefined, false);
  }
  private char(x: Box, seconds: number) {
    if (!x.burn && !seconds) return;
    x.burn = seconds;
    x.m.userData.burning = seconds > 0;
    x.m.userData.burnAge = seconds;
    if (x.tint) {
      const mat = (x.m as T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>).material;
      mat.color.copy(x.tint).multiplyScalar(1 - 0.85 * Math.min(1, seconds / (this.fx.list[x.id].burn || 12)));
      mat.emissive.setHex(seconds > 0 ? 0x671b04 : 0);
    }
  }
  private environment(x: Box) {
    const p = x.m.position,
      s = this.fx.list[x.id],
      body = x.body;
    // Held up at four points, each by the water under it as it is drawn, so it rises and tilts with the waves.
    const e = this.turning.makeRotationFromQuaternion(x.m.quaternion).elements, size = x.m.scale;
    const tall = Math.abs(e[1]) * size.x + Math.abs(e[5]) * size.y + Math.abs(e[9]) * size.z;
    const top = (a: number, b: number) => (this.b.water?.surfaceLevel(Math.round(a * 1000), Math.round(b * 1000)) ?? -Infinity) / 1000;
    let wet = 0;
    const middle = this.b.water ? top(p.x, p.z) : -Infinity;
    this.b.water?.ripples?.body(x,p.x,p.y-tall/2,p.z,Math.max(size.x,size.z),tall,body.mass());
    if (middle + 1 > p.y - tall) {
      const v = body.linvel(), spin = body.angvel(), mass = body.mass(), lift = -this.world.gravity.y * (s.buoyancy ?? 165) * 0.01;
      if (!x.wet && x.old.y < -0.4 && middle > p.y - tall / 2) this.fx.splash(new T.Vector3(p.x, middle, p.z), Math.min(1, (-x.old.y / 5) * (0.5 + Math.max(size.x, size.z))));
      for (let i = 0; i < 4; i++) {
        const a = size.x * (i & 1 ? 0.25 : -0.25), b = size.z * (i & 2 ? 0.25 : -0.25);
        const r = this.lever.set(a * e[0] + b * e[8], a * e[1] + b * e[9], a * e[2] + b * e[10]);
        const at = this.pullA.addVectors(p, r), share = T.MathUtils.clamp((top(at.x, at.z) - at.y) / tall + 0.5, 0, 1) / 4;
        if (!share) continue;
        wet += share;
        const k = step * mass * share, go = this.pullB.set(spin.x, spin.y, spin.z).cross(r).add(v);
        body.applyImpulseAtPoint({ x: -2 * k * go.x, y: k * (lift - 5 * go.y), z: -2 * k * go.z }, at, true);
      }
    }
    // Water slows a spin. Without this a square crate rocks to twice the slope of the wave under it.
    if (x.wet !== wet > 0) body.setAngularDamping(wet > 0 ? 2 : 0);
    x.wet = wet > 0;
    const duration = s.burn ?? 12;
    if (!duration || wet > 0.26) {
      this.char(x, 0);
      return;
    }
    if (!x.burn) {
      if (++x.check < 12) return;
      x.check = 0;
      if (!this.fx.heatAt?.(p, 0.5 * Math.min(2, Math.max(x.m.scale.x, x.m.scale.y, x.m.scale.z)), x.m)) return;
    }
    this.char(x, x.burn + step);
    if (x.burn >= duration) this.break(x, x.old, true);
  }
  visuals(dt: number) {
    if (this.fx.root) this.fragments.draw();
    for (const x of this.boxes)
      if (x.burn) {
        x.ember += Math.min(dt, 0.1);
        if (x.ember >= 0.05) {
          x.ember %= 0.05;
          this.fx.burning(x.m);
        }
      }
  }
  impulse(id: number, dir: T.Vector3) {
    const x = this.boxes.find((x) => x.id === id);
    if (!x || x.broken) return;
    const s = this.fx.list[id];
    if (s.fracture && dir.length() >= s.fracture) return this.break(x, dir);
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
      if (broken || this.held.has(id)) continue;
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
      const remaining = Math.floor(this.acc / step);
      this.acc -= step;
      for (const { body, motion } of this.studio)
        this.move(body, motion.target, this.turn.setFromAxisAngle(up, motion.yaw), remaining);
      for (const x of this.moving) this.move(x.body, x.m.position, x.m.quaternion, remaining);
      for (const x of this.boxes) {
        if (x.broken) continue;
        this.environment(x);
        if (x.broken) continue;
        const s = this.fx.list[x.id],
          on = !!s.channel && active(s.channel);
        if (on && !x.high)
          this.impulse(
            x.id,
            new T.Vector3(0, 0.55, -0.84).applyAxisAngle(up, (s.yaw * Math.PI) / 180).multiplyScalar(s.kick ?? 6),
          );
        x.high = on;
        const target = this.held.get(x.id);
        if (target && !x.broken) this.spring(x, target);
        x.old.copy(x.body.linvel());
      }
      // A stationary local player says nothing about remote actors. Only
      // suspend the solver when Rapier says the entire dynamic island sleeps.
      // Signals, heat/water, grip springs and external hits still run above,
      // waking bodies before this check. Never skip a mover, cable or board.
      this.idle = !this.supportChanged && !this.studio.length && !this.moving.length && !this.ropes.length &&
        !this.fragments.count && !this.fx.glassDebris?.rigidCount && this.boxes.every(x => x.broken || x.body.isSleeping());
      if (this.idle) continue;
      this.supportChanged = false;
      this.pull(active);
      this.world.step();
      this.fragments.step();
      this.fx.glassDebris?.stepped(step);
      for (const x of this.boxes) {
        if (x.broken || x.body.isSleeping()) continue;
        x.m.position.copy(x.body.translation());
        x.m.quaternion.copy(x.body.rotation());
        const f = this.fx.list[x.id].fracture;
        if (x.m.position.y < this.deepest || Math.abs(x.m.position.x) > this.limit || Math.abs(x.m.position.z) > this.limit) this.break(x);
        else if (f && x.old.distanceTo(x.body.linvel()) >= f) this.break(x, x.old);
      }
    }
  }
  resume(active: (ch: number) => boolean) {
    for (const { body, motion } of this.studio) {
      body.setTranslation(motion.target, false);
      body.setRotation(this.turn.setFromAxisAngle(up, motion.yaw), false);
    }
    for (const x of this.moving) {
      x.body.setTranslation(x.m.position, false);
      x.body.setRotation(x.m.quaternion, false);
    }
    for (const x of this.boxes) x.high = active(this.fx.list[x.id].channel);
  }
  spin() {
    return this.boxes.map((x) => {
      const v = x.body.angvel();
      return [v.x, v.y, v.z].map((n) => Math.round(T.MathUtils.clamp(n, -100, 100) * 1000));
    });
  }
  capture() {
    return this.boxes.map((x) =>
      x.broken
        ? []
        : [
            ...x.m.position.toArray(),
            ...x.m.quaternion.toArray(),
            // No faster than the others in the room accept: from high up on a tall map a crate falls faster than 100 m/s.
            ...x.old.copy(x.body.linvel()).toArray().map((v) => T.MathUtils.clamp(v, -100, 100)),
            ...(x.burn ? [x.burn] : []),
          ].map((v) => Math.round(v * 1000)),
    );
  }
  restore(frame: number[][], alpha: number, spin?: number[][]) {
    this.boxes.forEach((x, i) => {
      const v = frame[i];
      if (!v.length) return this.break(x);
      if (x.broken) {
        x.body.setEnabled(true);
        x.broken = false;
        x.m.visible = true;
      }
      this.char(x, (v[10] ?? 0) * 0.001);
      const p = new T.Vector3().fromArray(v).multiplyScalar(0.001);
      x.m.position.lerp(p, x.m.position.distanceToSquared(p) > 9 ? 1 : alpha);
      x.m.quaternion.slerp(new T.Quaternion().fromArray(v, 3).normalize(), alpha);
      x.body.setTranslation(x.m.position, false);
      x.body.setRotation(x.m.quaternion, false);
      if (spin) x.body.setAngvel(new T.Vector3().fromArray(spin[i]).multiplyScalar(0.001), true);
      x.body.setLinvel(x.old.fromArray(v, 7).multiplyScalar(0.001), true);
    });
  }
}
