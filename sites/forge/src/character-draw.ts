import { ChrSkin, ChrDetails } from "./character-skin.js";
import * as T from "three";
import { ChrWardrobe, type ChrWalls } from "./character-wear.js";
import type { ChrFine } from "./character-fine.js";
import type { Part } from "./studio-model.js";
import { editedGeometry } from "./studio-mesh.js";
import { cage } from "./studio-cage.js";
import { chrOrigin } from "./character-rig.js";
import { chrGround, type ChrActor } from "./character-course.js";
import type { ChrPoint } from "../../../packages/sdk/src/characters/index.js";

const chrColor: Record<Part["finish"], number> = {
  Oak: 0x8b673e, Walnut: 0x563628, Cloth: 0x687a74, Linen: 0xc8bca5, Embers: 0xca4111,
  "Old brass": 0x68401c, Glass: 0xb3d1dc, Plaster: 0xe4ddcc, Steel: 0x67747c,
  Concrete: 0x87837d, Rust: 0x9a5132, Brick: 0x9d5038, "Painted steel": 0x517371,
  Iron: 0x302839, Porcelain: 0xffebce, Enamel: 0x157978, Brass: 0xd98a3a, Amber: 0xffca55 };
const chrRight = new T.Vector3(1, 0, 0);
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
  frame?: T.Matrix4;
  card = false;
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
  private inverse?: T.Matrix4[];
  private details = new ChrDetails();
  constructor(
    readonly actor: ChrActor,
    readonly skin?: ChrSkin,
  ) {
    this.inverse = skin?.bind(actor.pose.rig);
    this.matrices = actor.draft.rig.bones.map(() => new T.Matrix4());
  }
  // A part's local matrix is relative to its pivot in the original model.
  // Each link maps its own rest vector to the solved vector, preserving roll.
  solve(tier = 0) {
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
      chrFill(this.v, j[first + 2].at);
      if (foot) {
        const f = pose.walk.feet[k];
        this.rotation
          .setFromAxisAngle(chrUp, f.yaw)
          .multiply(this.align.setFromAxisAngle(chrRight, f.pitch))
          .premultiply(this.align.setFromUnitVectors(chrUp, chrFill(this.a, f.normal)));
        // Follow the visible sole in the contact plane. Keep the walker's
        // joint positions and planted anchors independent of the viewer.
        const roll = tier === 1 && this.skin?.middleRoll[k];
        if (roll) {
          const u = 32 + f.pitch * 32,
            i = Math.floor(u),
            t = u - i,
            up = roll.up[i] * (1 - t) + roll.up[i + 1] * t,
            along = roll.along[i] * (1 - t) + roll.along[i + 1] * t;
          this.v.add(this.b.set(Math.sin(f.yaw) * along, up, Math.cos(f.yaw) * along).applyQuaternion(this.align));
        }
      }
      this.matrices[first + 2].makeRotationFromQuaternion(this.rotation).setPosition(this.v);
    }
    if (this.skin) this.details.solve(this.actor, this.matrices);
  }
  draw(tier: number, shade?: T.InstancedMesh) {
    if (!this.card && shade && tier < 2) {
      const a = this.actor,
        legs = a.draft.rig.legs;
      // Vertex alpha fades to the rim without a texture. Reproject lifting feet onto their support.
      for (let i = 0; i < Math.max(1, legs.length); i++) {
        const f = a.pose.walk.feet[i];

        const radius = f ? Math.max(0.052, legs[i].halfDepth * 1.88) : 0.28;
        if (!f?.planted && !a.ground(f?.at.x ?? a.root.x, f?.at.z ?? a.root.z, a.root.y, 0, this.ground)) continue;
        const at = f?.planted ? f.shadow : this.ground.at,
          normal = f?.planted ? f.normal : this.ground.normal;
        this.rotation.setFromUnitVectors(chrUp, chrFill(this.a, normal));
        this.v.set(at.x, at.y + 0.0015, at.z);
        const falloff = f ? Math.max(0, 1 - (f.at.y - at.y + a.pose.joints[0].rise) * 4 - Math.abs(f.pitch) * 0.36) : 1;
        this.shadowScale.set(radius * falloff, 1, radius * falloff);
        this.final.compose(this.v, this.rotation, this.shadowScale);
        if (this.frame) this.final.premultiply(this.frame);
        shade.setMatrixAt(shade.count++, this.final);
      }
    }
    const r = this.actor.root,
      l = this.actor.pose.walk.last;
    // Even when the pose is sampled less often the world transform is current.
    this.delta.makeRotationY(r.yaw - l.yaw);
    this.v.set(-l.x, -l.y, -l.z).applyMatrix4(this.delta);
    this.delta.setPosition(this.v.x + r.x, this.v.y + r.y, this.v.z + r.z);
    if (this.frame) this.delta.premultiply(this.frame);
    if (this.skin) return this.skin.draw(tier, this.matrices, this.delta, this.inverse);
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

// Share each figure or rigid shape across the whole cast at that detail.
// Build fully before attaching to the scene.
export class ChrBatch {
  readonly group = new T.Group();
  readonly bindings: ChrBinding[] = [];
  private meshes: T.InstancedMesh[] = [];
  private shade: T.InstancedMesh<T.CircleGeometry, T.MeshBasicMaterial>;
  private material = new T.MeshPhongMaterial({ specular: 0x37312b, shininess: 26 });
  readonly skins: ChrSkin[] = [];
  draws = 0;
  triangles = 0;
  private wardrobe?:ChrWardrobe;
  wear(walls?:ChrWalls) {
    if(this.wardrobe)this.wardrobe.walls=walls;
  }
  // Only offline captures or the "before" trial request a bare mesh.
  constructor(actors: ChrActor[], fine: ChrFine|null={}) {
    if(fine && actors.some(a=>a.figureData))this.wardrobe=new ChrWardrobe(fine);
    const disk = new T.CircleGeometry(1, 18).rotateX(-Math.PI / 2);
    const ink = new T.BufferAttribute(new Float32Array(disk.attributes.position.count * 4), 4);
    ink.setXYZW(0, 0.03, 0.015, 0.01, 0.76);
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
    for (const a of actors)
      if (!a.figureData) for (const p of a.draft.model.parts) totals.set(key(p), (totals.get(key(p)) ?? 0) + 1);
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
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.count = 0;
        this.group.add(mesh);
        pool.set(id, mesh);
        this.meshes.push(mesh);
      }
      return mesh;
    };
    for (const a of actors) {
      if (a.figureData) {
        const f = a.figureData;
        let skin = this.skins.find((v) => v.figure.id === f.id);
        if (!skin) {
          skin = new ChrSkin(f, a.pose.rig, actors.filter((v) => v.figureData?.id === f.id).length, this.wardrobe);
          this.skins.push(skin);
          this.group.add(...skin.meshes);
        }
        this.bindings.push(new ChrBinding(a, skin));
        continue;
      }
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
  begin(eye?:{x:number;y:number;z:number}) {
    for (let i = 0; i < this.skins.length; i++) this.skins[i].begin(eye);
    this.shade.count = 0;
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i].count = 0;
  }
  finish() {
    this.shade.visible = this.shade.count > 0;
    this.shade.instanceMatrix.needsUpdate = true;
    this.draws = Number(this.shade.visible);
    this.triangles = this.shade.count * 18;
    for (let i = 0; i < this.skins.length; i++) {
      const skin = this.skins[i];
      skin.finish();
      for (let j = 0; j < skin.meshes.length; j++) {
        const mesh = skin.meshes[j],
          g = mesh.geometry;
        if (mesh.visible) {
          this.draws++;
          this.triangles += (g.instanceCount * g.index!.count) / 3;
        }
      }
    }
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
    for (const skin of this.skins) skin.dispose();
    this.wardrobe?.dispose();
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
