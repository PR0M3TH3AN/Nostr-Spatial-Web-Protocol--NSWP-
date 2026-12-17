import * as T from "three";
import type { Site } from "./fx-data.js";

const up = new T.Vector3(0, 1, 0);
const rad = Math.PI / 180;
// Both simulation and rendering use the same two guided ends and fixed
// middle run. Length is based on authored poses, never a late joiner's pose.
export class Route {
  readonly a = new T.Vector3();
  readonly b = new T.Vector3();
  readonly guideA?: T.Vector3;
  readonly guideB?: T.Vector3;
  readonly middle: number;
  readonly rest: number;
  reel = 0;
  constructor(
    readonly site: Site,
    list: readonly Site[],
  ) {
    const p = this.a.set(site.x, site.y, site.z).multiplyScalar(0.001);
    this.b.fromArray(site.end!).multiplyScalar(0.001).add(p);
    if (site.pulley) {
      this.guideA = p.clone().addScaledVector(up, site.pulley * 0.001);
      this.guideB = site.second ? new T.Vector3().fromArray(site.second).multiplyScalar(0.001).add(p) : this.guideA;
    }
    this.middle = this.guideA ? this.guideA.distanceTo(this.guideB!) : 0;
    const rest = (v: T.Vector3, pin?: number) => {
      const s = pin ? list[pin - 1] : undefined;
      if (s) v.set(s.x, s.y + s.h * 0.5, s.z).multiplyScalar(0.001);
    };
    rest(this.a, site.pinA);
    rest(this.b, site.pinB);
    this.rest = this.length() * (1 + (site.slack ?? 10) * 0.01);
  }
  length() {
    return this.guideA ? this.a.distanceTo(this.guideA) + this.b.distanceTo(this.guideB!) : this.a.distanceTo(this.b);
  }
  update(pins: Map<number, T.Object3D>) {
    const a = this.site.pinA ? pins.get(this.site.pinA - 1) : undefined;
    const b = this.site.pinB ? pins.get(this.site.pinB - 1) : undefined;
    if (a) this.a.copy(a.position).addScaledVector(up, a.scale.y * 0.5);
    if (b) this.b.copy(b.position).addScaledVector(up, b.scale.y * 0.5);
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
  private lastA = new T.Vector3(Infinity, 0, 0);
  private lastB = this.lastA.clone();
  private from = new T.Vector3();
  private to = new T.Vector3();
  private wheel?: T.Mesh;
  private part = new T.Object3D();
  readonly line: T.InstancedMesh;
  constructor(
    private s: Site,
    root: T.Group,
    list: readonly Site[] = [],
  ) {
    this.route = new Route(s, list);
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
    if (this.lastA.equals(a) && this.lastB.equals(b) && this.lastReel === route.reel) return;
    this.lastA.copy(a);
    this.lastB.copy(b);
    this.lastReel = route.reel;
    const length = route.length();
    const amount = s.tension
      ? Math.min(0.75, Math.sqrt(Math.max(0, (route.available - length) / Math.max(0.01, length)) * 0.375))
      : (s.slack ?? 10) * 0.01;
    const r = (s.gauge ?? 22) * 0.0005;
    this.from.copy(a);
    let k = 0;
    const span = (x: T.Vector3, y: T.Vector3, steps: number) => {
      const sag = (x === route.guideA && y === route.guideB ? 0 : amount) * x.distanceTo(y);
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
    };
    if (this.wheel) {
      const p = this.wheel.position.set(s.x, s.y + s.pulley!, s.z).multiplyScalar(0.001);
      this.wheel.rotation.z = -p.distanceTo(b) / 0.14;
      this.wheel.rotation.y = s.yaw * rad;
      if (this.wheel2) {
        this.wheel2.position.copy(route.guideB!);
        this.wheel2.rotation.copy(this.wheel.rotation);
        span(a, route.guideA!, 7);
        span(route.guideA!, route.guideB!, 4);
        span(route.guideB!, b, 7);
      } else {
        span(a, p, 9);
        span(p, b, 9);
      }
    } else span(a, b, 18);
    this.line.instanceMatrix.needsUpdate = true;
    this.line.computeBoundingSphere();
  }
}
