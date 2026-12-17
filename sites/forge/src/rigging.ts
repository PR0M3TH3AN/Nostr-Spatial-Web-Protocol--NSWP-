import * as T from "three";
import type { Site } from "./fx-data.js";

const up = new T.Vector3(0, 1, 0);
const rad = Math.PI / 180;
// Round segments, a fixed number of instances, no geometry rebuild as either anchor moves.
export class LineRig {
  private a = new T.Vector3();
  private b = new T.Vector3();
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
  ) {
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
    }
  }
  update(pins: Map<number, T.Object3D>) {
    const s = this.s;
    this.a.set(s.x, s.y, s.z).multiplyScalar(0.001);
    this.b.fromArray(s.end!).multiplyScalar(0.001).add(this.a);
    for (const [pin, p] of [
      [s.pinA, this.a],
      [s.pinB, this.b],
    ] as const) {
      const obj = pin ? pins.get(pin - 1) : undefined;
      if (obj) p.copy(obj.position).addScaledVector(up, obj.scale.y * 0.5);
    }
    if (this.lastA.equals(this.a) && this.lastB.equals(this.b)) return;
    this.lastA.copy(this.a);
    this.lastB.copy(this.b);
    const a = this.a,
      b = this.b,
      r = (s.gauge ?? 22) * 0.0005;
    this.from.copy(a);
    let k = 0;
    const span = (x: T.Vector3, y: T.Vector3, steps: number) => {
      const sag = (s.slack ?? 10) * 0.01 * x.distanceTo(y);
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
      span(a, p, 9);
      span(p, b, 9);
    } else span(a, b, 18);
    this.line.instanceMatrix.needsUpdate = true;
    this.line.computeBoundingSphere();
  }
}
