import * as T from "three";
import { Run, type Obstacles } from "./cable-path.js";
import type { Site } from "./fx-data.js";

const up = new T.Vector3(0, 1, 0);
const rad = Math.PI / 180;
const offset = new T.Vector3();
function hitch(v: T.Vector3, center: T.Vector3, q: T.Quaternion, size: T.Vector3, side = 0) {
  v.copy(center).add(offset.set(size.x * side * 0.005, size.y * 0.5, 0).applyQuaternion(q));
}
// Both simulation and rendering use the same two guided ends and fixed
// middle run. Length is based on authored poses, never a late joiner's pose.
export class Route {
  private isCrateA: boolean;
  private isCrateB: boolean;
  readonly a = new T.Vector3();
  readonly b = new T.Vector3();
  readonly guideA?: T.Vector3;
  readonly guideB?: T.Vector3;
  readonly first = new Run();
  readonly last = new Run();
  readonly center = new Run();
  private oldA = new T.Vector3(Infinity, 0, 0);
  private oldB = this.oldA.clone();
  private seen = -1;
  revision = 0;
  readonly middle: number;
  private authoredA = new T.Vector3();
  private authoredB = new T.Vector3();
  rest = 0;
  reel = 0;
  constructor(
    readonly site: Site,
    list: readonly Site[],
    private obstacles?: Obstacles,
  ) {
    this.isCrateA = list[(site.pinA ?? 0) - 1]?.kind === "Crate";
    this.isCrateB = list[(site.pinB ?? 0) - 1]?.kind === "Crate";
    const p = this.a.set(site.x, site.y, site.z).multiplyScalar(0.001);
    this.b.fromArray(site.end!).multiplyScalar(0.001).add(p);
    if (site.pulley) {
      this.guideA = p.clone().addScaledVector(up, site.pulley * 0.001);
      this.guideB = site.second ? new T.Vector3().fromArray(site.second).multiplyScalar(0.001).add(p) : this.guideA;
    }
    this.middle = this.guideA ? this.guideA.distanceTo(this.guideB!) : 0;
    const rest = (v: T.Vector3, pin?: number) => {
      const s = pin ? list[pin - 1] : undefined;
      if (s) {
        v.set(s.x, s.y + s.h * 0.5, s.z).multiplyScalar(0.001);
        if (s.kind === "Crate")
          v.add(
            offset
              .set(s.w * (v === this.a ? (site.hitchA ?? 0) : (site.hitchB ?? 0)) * 0.000005, 0, 0)
              .applyAxisAngle(up, s.yaw * rad),
          );
      }
    };
    rest(this.a, site.pinA);
    rest(this.b, site.pinB);
    this.authoredA.copy(this.a);
    this.authoredB.copy(this.b);
    this.refit();
  }
  // Changes in the authored terrain or architecture set a new rest
  // length. Moving loads and gate motion during play must never do so.
  refit() {
    this.a.copy(this.authoredA);
    this.b.copy(this.authoredB);
    this.solve();
    this.rest = this.length() * (1 + (this.site.slack ?? 10) * 0.01);
  }
  length() {
    return this.first.length + this.last.length + this.center.length - this.middle;
  }
  private solve() {
    const o = this.obstacles;
    const changed = this.seen !== (o?.revision ?? 0);
    const movedA = !this.oldA.equals(this.a), movedB = !this.oldB.equals(this.b);
    if (!changed && !movedA && !movedB) return;
    this.oldA.copy(this.a);
    this.oldB.copy(this.b);
    this.seen = o?.revision ?? 0;
    this.revision++;
    if (changed || movedA || !this.guideA) this.first.solve(this.a, this.guideA ?? this.b, o, this.site);
    if (this.guideA) {
      if (changed || movedB) this.last.solve(this.guideB!, this.b, o, this.site);
      if (changed) this.center.solve(this.guideA, this.guideB!, o, this.site, 4);
    }
  }
  get towardA() {
    return this.first.points[1];
  }
  get towardB() {
    const run = this.guideB ? this.last : this.first;
    return run.points[run.count - 2];
  }
  update(pins: Map<number, T.Object3D>) {
    const a = this.site.pinA ? pins.get(this.site.pinA - 1) : undefined;
    const b = this.site.pinB ? pins.get(this.site.pinB - 1) : undefined;
    if (a) hitch(this.a, a.position, a.quaternion, a.scale, this.isCrateA ? this.site.hitchA : 0);
    if (b) hitch(this.b, b.position, b.quaternion, b.scale, this.isCrateB ? this.site.hitchB : 0);
    this.solve();
    return a?.visible !== false && b?.visible !== false;
  }
  wind(dt: number, on: boolean) {
    const limit = Math.min(Math.max(0, this.rest - 0.08), (this.site.winch ?? 0) * 0.001);
    this.reel = T.MathUtils.clamp(this.reel + (on ? 1 : -1) * dt * (this.site.speed ?? 900) * 0.001, 0, limit);
  }
  get available() {
    return this.rest - this.reel;
  }
}
// Round segments, a fixed number of instances, no geometry rebuild as either anchor moves.
export class LineRig {
  readonly route: Route;
  private wheel2?: T.Mesh;
  private lastReel = -1;
  private revision = -1;
  private from = new T.Vector3();
  private to = new T.Vector3();
  private wheel?: T.Mesh;
  private part = new T.Object3D();
  readonly line: T.InstancedMesh;
  constructor(
    private s: Site,
    root: T.Group,
    list: readonly Site[] = [],
    obstacles?: Obstacles,
  ) {
    this.route = new Route(s, list, s.tension && s.contact !== 0 ? obstacles : undefined);
    const steel = s.braid === "Steel";
    const geometry = new T.CylinderGeometry(1, 1, 1, 6, 1, true);
    const shader = new T.MeshPhongMaterial({
      color: s.color ?? 0xb59968,
      shininess: steel ? 65 : 6,
      specular: steel ? 0x777777 : 0x151515,
    });
    // Stripe the tube around its circumference. Helical strands use the local tube UVs.
    shader.onBeforeCompile = (p) => {
      p.vertexShader =
        "varying vec2 strand;\n" +
        p.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nstrand=uv;");
      p.fragmentShader =
        "varying vec2 strand;\n" +
        p.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\n diffuseColor.rgb*=1.-" +
            (s.braid === "Rubber" ? "0.02" : steel ? "0.15" : "0.31") +
            "*(.5+.5*sin(6.283185*(strand.x*4.+strand.y*2.)))*(1.-smoothstep(.12,.55,fwidth(strand.y)));",
        );
    };
    shader.customProgramCacheKey = () => "line" + s.braid;
    this.line = new T.InstancedMesh(geometry, shader, 18);
    this.line.name = "forge-cable";
    root.add(this.line);
    if (s.pulley) {
      this.wheel = new T.Mesh(new T.TorusGeometry(0.14, 0.042, 6, 16), new T.MeshPhongMaterial({ color: 0x656362 }));
      root.add(this.wheel);
      if (s.second) {
        this.wheel2 = this.wheel.clone();
        root.add(this.wheel2);
      }
    }
  }
  update(pins: Map<number, T.Object3D>) {
    const s = this.s;
    const route = this.route;
    this.line.visible = route.update(pins);
    const { a, b } = route;
    if (this.revision === route.revision && this.lastReel === route.reel) return;
    this.revision = route.revision;
    this.lastReel = route.reel;
    const length = route.length();
    const amount = s.tension
      ? Math.min(0.75, Math.sqrt(Math.max(0, (route.available - length) / Math.max(0.01, length)) * 0.375))
      : (s.slack ?? 10) * 0.01;
    const r = (s.gauge ?? 22) * 0.0005;
    this.from.copy(a);
    let k = 0;
    const span = (run: Run, budget: number) => {
      const bends = run.count - 1;
      for (let i = 0; i < bends; i++) {
        const x = run.points[i],
          y = run.points[i + 1];
        const steps = Math.floor(((i + 1) * budget) / bends) - Math.floor((i * budget) / bends);
        const sag = run === route.center ? 0 : Math.min(run.sag, amount * x.distanceTo(y));
        for (let j = 1; j <= steps; j++) {
          const t = j / steps;
          this.to.lerpVectors(x, y, t);
          this.to.y -= 4 * sag * t * (1 - t);
          const m = this.part;
          m.position.lerpVectors(this.from, this.to, 0.5);
          const d = this.from.distanceTo(this.to);
          m.scale.set(r, d + r * 0.25, r);
          if (d > 0.0001) m.quaternion.setFromUnitVectors(up, this.from.subVectors(this.to, this.from).normalize());
          m.updateMatrix();
          this.line.setMatrixAt(k++, m.matrix);
          this.from.copy(this.to);
        }
      }
    };
    if (this.wheel) {
      const p = this.wheel.position.set(s.x, s.y + s.pulley!, s.z).multiplyScalar(0.001);
      this.wheel.rotation.z = -p.distanceTo(b) / 0.14;
      this.wheel.rotation.y = s.yaw * rad;
      if (this.wheel2) {
        this.wheel2.position.copy(route.guideB!);
        this.wheel2.rotation.copy(this.wheel.rotation);
        span(route.first, 7);
        span(route.center, 4);
        span(route.last, 7);
      } else {
        span(route.first, 9);
        span(route.last, 9);
      }
    } else span(route.first, 18);
    this.line.instanceMatrix.needsUpdate = true;
    this.line.computeBoundingSphere();
  }
}
