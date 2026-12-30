import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ArrivalCheck, Spawn } from "./entities.js";

// A single draw for eight figures. Rings identify the group, a long chevron
// shows its heading. A crossed ring also identifies an invalid landing.
export class ArrivalMarkers {
  readonly mesh: T.InstancedMesh<T.BufferGeometry, T.MeshBasicMaterial>;
  private matrix = new T.Matrix4();
  private color = new T.Color();
  private point = new T.Vector3();
  constructor(parent: T.Group) {
    const parts = [
      new T.SphereGeometry(0.15, 8, 6).translate(0, 1.57, 0),
      new T.CylinderGeometry(0.225, 0.137, 0.66, 8).translate(0, 1.04, 0),
      ...[-1, 1].map((d) => new T.CylinderGeometry(0.1, 0.07, 0.73, 6).translate(0.11 * d, 0.38, 0)),
      new T.RingGeometry(0.32, 0.42, 24).rotateX(-Math.PI / 2).translate(0, 0.045, 0),
    ];
    const geometry = mergeGeometries(parts);
    for (const g of parts) g.dispose();
    this.mesh = new T.InstancedMesh(
      geometry,
      new T.MeshBasicMaterial({ transparent: true, opacity: 0.86, depthWrite: false, side: T.DoubleSide }),
      8,
    );
    this.mesh.name = "forge-entrance";
    this.mesh.material.forceSinglePass = true;
    // Whoever stands on an entrance has their eyes in its figure, and would see the world through it. Its ring stays.
    this.mesh.material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <project_vertex>", `#include <project_vertex>
      vec3 figure = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      if (length(position.xz) < 0.3 && distance(figure.xz, cameraPosition.xz) < 0.6 && abs(cameraPosition.y - figure.y - 1.2) < 1.2)
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`);
    };
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.signs = new T.Mesh(
      new T.BufferGeometry(),
      new T.MeshBasicMaterial({ color: 0xffcf80, side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true }),
    );
    this.signs.geometry.setAttribute("position", this.points);
    (this.signs.material as T.MeshBasicMaterial).forceSinglePass = true;
    this.signs.frustumCulled = false;
    this.signs.renderOrder = 8;
    this.mesh.add(this.signs);
    parent.add(this.mesh);
  }
  private old?: T.Mesh;
  private oldHeight=0;
  /** Keep the committed start distinct from the eight preview figures. */
  private previous(start?:Spawn){
    if(!start){if(this.old)this.old.visible=false;return;}
    if(!this.old){
      this.old=new T.Mesh(new T.RingGeometry(.52,.61,32).rotateX(-Math.PI/2),
        new T.MeshBasicMaterial({color:0x73cfff,side:T.DoubleSide,depthTest:false,depthWrite:false,transparent:true}));
      this.old.name="forge-previous-start";
      this.old.renderOrder=9;
      this.mesh.add(this.old);
    }
    this.old.position.set(start.x/1000,this.oldHeight+.06,start.z/1000);
    this.old.visible=true;
  }
  private readonly signs: T.Mesh;
  private readonly points = new T.BufferAttribute(new Float32Array((6 + 8 * 12) * 3), 3);
  show(spawn: Spawn, check: ArrivalCheck, saved?: Spawn) {
    this.previous(saved);
    const angle = (spawn.yaw * Math.PI) / 180;
    let n = 0;
    check.spots.forEach((p, i) => {
      const y = Number.isFinite(p.y) ? p.y / 1000 : spawn.floor === undefined ? 4 : spawn.floor / 1000;
      if(!i && !saved)this.oldHeight=y;
      const m = this.matrix.makeRotationY(angle).setPosition(p.x / 1000, y, p.z / 1000);
      this.mesh.setMatrixAt(i, m);
      this.mesh.setColorAt(i, this.color.setHex(p.issue ? 0xff6053 : i ? 0x89e2c7 : 0xffce76));
      const vertex = (x: number, z: number) => {
        const v = this.point.set(x, 0.09, z).applyMatrix4(m);
        this.points.setXYZ(n++, v.x, v.y, v.z);
      };
      if (!i)
        for (const side of [-1, 1]) {
          vertex(0, -1.15);
          vertex(side * 0.44, -0.48);
          vertex(0, -0.69);
        }
      if (p.issue)
        for (const side of [-1, 1]) {
          const bar = (x: number, d: number) => vertex(x, x * side + d);
          bar(-0.32, -0.09);
          bar(-0.32, 0.09);
          bar(0.32, 0.09);
          bar(-0.32, -0.09);
          bar(0.32, -0.09);
          bar(0.32, 0.09);
        }
    });
    this.points.needsUpdate = true;
    this.signs.geometry.setDrawRange(0, n);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
    this.mesh.visible = true;
  }
}
