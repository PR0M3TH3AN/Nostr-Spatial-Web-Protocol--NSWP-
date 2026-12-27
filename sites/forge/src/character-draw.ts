import * as T from "three";
import type { Part } from "./studio-model.js";
import { editedGeometry } from "./studio-mesh.js";
import { cage } from "./studio-cage.js";
import { chrOrigin } from "./character-rig.js";
import { chrGround, type ChrActor } from "./character-course.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";

const chrColor = { Iron: 0x302839, Porcelain: 0xffebce, Enamel: 0x157978, Brass: 0xd98a3a, Amber: 0xffca55 };
const chrUp = new T.Vector3(0, 1, 0);
const chrFill = (v: T.Vector3, p: ChrPoint) => v.set(p.x, p.y, p.z);

function chrShape(p: Part, far: boolean) {
  if (p.edits) return editedGeometry(cage(p.shape, p.edits));
  const n = far ? 8 : 20;
  switch (p.shape) {
    case "Box":
      return new T.BoxGeometry();
    case "Plane":
      return new T.PlaneGeometry();
    case "Sphere":
      return new T.SphereGeometry(0.5, n, far ? 5 : 12);
    case "Ring":
      return new T.TorusGeometry(0.475, 0.025, far ? 4 : 8, n * 2).scale(1, 1, 20);
    case "Capsule":
      return new T.CapsuleGeometry(0.5, 0.7, far ? 2 : 5, n).scale(1, 1 / 1.7, 1);
    default:
      return new T.CylinderGeometry(p.shape === "Shade" ? 0.23 : p.shape === "Cone" ? 0 : 0.5, 0.5, 1, n);
  }
}
type ChrDrawPart = {
  bone: number;
  local: T.Matrix4;
  color: T.Color;
  near: T.InstancedMesh;
  far: T.InstancedMesh;
  small: boolean;
};
class ChrBinding {
  readonly matrices;
  readonly parts: ChrDrawPart[] = [];
  readonly turn = new T.Quaternion();
  readonly rotation = new T.Quaternion();
  readonly align = new T.Quaternion();
  readonly a = new T.Vector3();
  readonly b = new T.Vector3();
  readonly v = new T.Vector3();
  readonly euler = new T.Euler();
  readonly shadowScale = new T.Vector3();
  readonly ground = { at: new T.Vector3(), normal: new T.Vector3() };
  readonly delta = new T.Matrix4();
  readonly final = new T.Matrix4();
  constructor(readonly actor: ChrActor) {
    this.matrices = actor.draft.rig.bones.map(() => new T.Matrix4());
  }
  // A part's local matrix is relative to its pivot in the original model.
  // Each link maps its own rest vector to the solved vector, preserving roll.
  solve() {
    const { pose } = this.actor,
      { bones, legs, arms } = pose.rig,
      j = pose.joints;
    const q = this.turn.setFromAxisAngle(chrUp, pose.walk.last.yaw);
    for (let i = 0; i < 4; i++) {
      const t = j[i].turn;
      this.rotation.setFromEuler(this.euler.set(t.x, t.y, t.z, "YXZ")).premultiply(q);
      this.matrices[i].makeRotationFromQuaternion(this.rotation).setPosition(chrFill(this.v, j[i].at));
    }
    for (let k = 0; k < legs.length + arms.length; k++) {
      const foot = k < legs.length,
        first = (foot ? legs[k] : arms[k - legs.length]).first;
      for (let i = first; i < first + 2; i++) {
        chrFill(this.a, bones[i + 1].rest)
          .sub(chrFill(this.v, bones[i].rest))
          .normalize()
          .applyQuaternion(q);
        chrFill(this.b, j[i + 1].at)
          .sub(chrFill(this.v, j[i].at))
          .normalize();
        this.rotation.setFromUnitVectors(this.a, this.b).multiply(q);
        this.matrices[i].makeRotationFromQuaternion(this.rotation).setPosition(chrFill(this.v, j[i].at));
      }
      if (foot) {
        const f = pose.walk.feet[k];
        this.rotation
          .setFromAxisAngle(chrUp, f.yaw)
          .premultiply(this.align.setFromUnitVectors(chrUp, chrFill(this.v, f.normal)));
      }
      this.matrices[first + 2].makeRotationFromQuaternion(this.rotation).setPosition(chrFill(this.v, j[first + 2].at));
    }
  }
  draw(tier: number, shade?: T.InstancedMesh) {
    if (shade && tier < 2) {
      const a = this.actor,
        legs = a.draft.rig.legs;
      // Vertex alpha fades to the rim without a texture. Stay inside each tread.
      for (let i = 0; i < Math.max(1, legs.length); i++) {
        const f = a.pose.walk.feet[i];
        if (f && !f.planted) continue;
        const radius = f ? legs[i].halfDepth : 0.18;
        if (!f) chrGround(a.root.x, a.root.z, a.root.y, radius, this.ground);
        const at = f ? f.at : this.ground.at,
          normal = f ? f.normal : this.ground.normal;
        this.rotation.setFromUnitVectors(chrUp, chrFill(this.a, normal));
        this.v.set(at.x, at.y + 0.0015, at.z);
        this.shadowScale.set(radius, 1, radius);
        shade.setMatrixAt(shade.count++, this.final.compose(this.v, this.rotation, this.shadowScale));
      }
    }
    const r = this.actor.root,
      l = this.actor.pose.walk.last;
    // Even when the pose is sampled less often the world transform is current.
    this.delta.makeRotationY(r.yaw - l.yaw);
    this.v.set(-l.x, -l.y, -l.z).applyMatrix4(this.delta);
    this.delta.setPosition(this.v.x + r.x, this.v.y + r.y, this.v.z + r.z);
    for (let i = 0; i < this.parts.length; i++) {
      const p = this.parts[i];
      if (tier === 3 && p.small) continue;
      const mesh = tier >= 1 ? p.far : p.near;
      this.final.multiplyMatrices(this.matrices[p.bone], p.local).premultiply(this.delta);
      mesh.setMatrixAt(mesh.count, this.final);
      mesh.setColorAt(mesh.count++, p.color);
    }
  }
}

// One batch per shape and detail across the whole cast. No skin, texture
// fetches or per-part scene nodes. Build fully before attaching to the scene.
export class ChrBatch {
  readonly group = new T.Group();
  readonly bindings: ChrBinding[] = [];
  private meshes: T.InstancedMesh[] = [];
  private shade: T.InstancedMesh<T.CircleGeometry, T.MeshBasicMaterial>;
  private material = new T.MeshPhongMaterial({ specular: 0x37312b, shininess: 26 });
  draws = 0;
  triangles = 0;
  constructor(actors: ChrActor[]) {
    const disk = new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
    const ink = new T.BufferAttribute(new Float32Array(disk.attributes.position.count * 4), 4);
    ink.setXYZW(0, 0, 0, 0, 0.56);
    disk.setAttribute("color", ink);
    this.shade = new T.InstancedMesh(
      disk,
      new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
      actors.reduce((n, a) => n + Math.max(1, a.draft.rig.legs.length), 0),
    );
    this.shade.frustumCulled = false;
    this.group.add(this.shade);
    const key = (p: Part) => p.shape + JSON.stringify(p.edits ?? []);
    const pool = new Map<string, T.InstancedMesh>();
    const totals = new Map<string, number>();
    for (const a of actors) for (const p of a.draft.model.parts) totals.set(key(p), (totals.get(key(p)) ?? 0) + 1);
    const batch = (p: Part, far: boolean) => {
      const id = key(p) + (far && !p.edits ? "far" : "");
      let mesh = pool.get(id);
      if (!mesh) {
        const g = chrShape(p, far),
          pos = g.attributes.position;
        // A shaded underside and a warm edge along the crown.
        const color = new T.BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let i = 0; i < pos.count; i++) {
          const t = Math.min(1, Math.max(0, pos.getY(i) + 0.5));
          color.setXYZ(i, 0.63 + 0.42 * t, 0.57 + 0.44 * t, 0.63 + 0.31 * t);
        }
        g.setAttribute("color", color);
        this.material.vertexColors = true;
        mesh = new T.InstancedMesh(g, this.material, totals.get(key(p))!);
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
        mesh.setColorAt(0, new T.Color());
        mesh.instanceColor!.setUsage(T.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.group.add(mesh);
        pool.set(id, mesh);
        this.meshes.push(mesh);
      }
      return mesh;
    };
    for (const a of actors) {
      const binding = new ChrBinding(a),
        d = a.draft,
        origin = chrOrigin({ ...d.model, parts: d.model.parts.map((p) => ({ ...p, name: d.labels[p.id] })) }),
        u = d.scale / 1000;
      for (const p of d.model.parts) {
        const bone = d.rig.parts[p.id],
          pivot = d.rig.bones[bone].rest;
        const local = new T.Matrix4()
          .makeRotationY((p.yaw * Math.PI) / 180)
          .scale(new T.Vector3(p.width * u, p.height * u, p.depth * u));
        local.setPosition((p.x - origin.x) * u - pivot.x, (p.y - origin.y) * u - pivot.y, p.z * u - pivot.z);
        binding.parts.push({
          bone,
          local,
          color: new T.Color(chrColor[p.finish]),
          near: batch(p, false),
          far: batch(p, true),
          small: Math.max(p.width, p.height, p.depth) * u < 0.055,
        });
      }
      this.bindings.push(binding);
    }
  }
  draw(index: number, tier: number) {
    this.bindings[index].draw(tier, this.shade);
  }
  begin() {
    this.shade.count = 0;
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i].count = 0;
  }
  finish() {
    this.shade.visible = this.shade.count > 0;
    this.shade.instanceMatrix.needsUpdate = true;
    this.draws = Number(this.shade.visible);
    this.triangles = this.shade.count * 18;
    for (let i = 0; i < this.meshes.length; i++) {
      const m = this.meshes[i];
      m.visible = m.count > 0;
      if (m.visible) {
        this.draws++;
        this.triangles += (m.count * m.geometry.index!.count) / 3;
        m.instanceMatrix.needsUpdate = m.instanceColor!.needsUpdate = true;
      }
    }
  }
  dispose() {
    this.group.removeFromParent();
    for (const m of this.meshes) {
      m.dispose();
      m.geometry.dispose();
    }
    this.shade.dispose();
    this.shade.material.dispose();
    this.shade.geometry.dispose();
    this.material.dispose();
  }
}
