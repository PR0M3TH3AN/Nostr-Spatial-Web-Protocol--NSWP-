/**
 * What one has built in co-op and the others don't have yet: it stands there at once, pale, until it is in. Of a model its own shape,
 * of a room, a wall or a floor its outline, and of the rest a ball where it goes.
 */
import * as T from "three";
import type { Edit } from "./collaboration.js";
import { Parts } from "./studio-mesh.js";
import { lantern, type Model } from "./studio-model.js";
import { assetId } from "./studio-assets.js";
import { applyEdit } from "./collaboration.js";
import type { Recipe, Stroke } from "./voxel/recipe.js";
import type { Studio } from "./voxel/studio.js";
import { radians } from "./voxel/frame.js";

export type Waits = { edit: Edit; from: Recipe };
/** Of a long stroke a few balls are enough. */
const most = 24;
const lamp = assetId(lantern());

export class Shadows {
  readonly group = new T.Group();
  private readonly ball = new T.SphereGeometry(1, 16, 10);
  private readonly box = new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1));
  private readonly pale = new T.MeshBasicMaterial({ color: 0x8cff6a, transparent: true, opacity: .28, depthWrite: false });
  private readonly line = new T.LineBasicMaterial({ color: 0x8cff6a });
  private readonly shown = new Map<Edit, { group: T.Group; parts: Parts[] }>();
  constructor(parent: T.Object3D) {
    this.group.name = "forge-waiting";
    this.group.raycast = () => {};
    parent.add(this.group);
  }
  get count() { return this.group.children.reduce((n, g) => n + g.children.length, 0); }
  show(all: readonly Waits[]) {
    const now = new Set(all.map((w) => w.edit));
    for (const [edit, { group, parts }] of this.shown) if (!now.has(edit)) {
      group.removeFromParent();
      for (const p of parts) p.dispose();
      this.shown.delete(edit);
    }
    for (const { edit, from } of all) if (!this.shown.has(edit)) {
      const one = { group: new T.Group(), parts: [] as Parts[] };
      try { this.draw(one, edit, from); } catch { /* What can't be shown is told when it can't go in. */ }
      this.shown.set(edit, one);
      this.group.add(one.group);
    }
  }
  private dot(group: T.Group, x: number, y: number, z: number, radius: number) {
    const m = new T.Mesh(this.ball, this.pale);
    m.raycast = () => {};
    m.position.set(x, y, z).multiplyScalar(.001);
    m.scale.setScalar(radius);
    group.add(m);
  }
  private draw(one: { group: T.Group; parts: Parts[] }, edit: Edit, from: Recipe) {
    if ("stroke" in edit) return this.stroke(one.group, edit.stroke);
    if (!("patch" in edit)) return;
    const was = from.studio, now = applyEdit(from, edit).studio!;
    const fresh = <T extends object>(a: readonly T[] | undefined, b: readonly T[] | undefined) => { const had = new Set((a ?? []).map((o) => JSON.stringify(o))); return (b ?? []).filter((o) => !had.has(JSON.stringify(o))); };
    for (const { hash, model, poses } of now.models ?? []) for (const p of fresh(was?.models?.find((a) => a.hash === hash)?.poses, poses)) this.model(one, hash === lamp ? lantern() : model, p);
    for (const b of fresh(was?.blocks, now.blocks)) this.block(one.group, b);
    for (const key of ["lights", "effects", "signs", "decals", "zones", "entities"] as const)
      for (const o of fresh<object>(was?.[key], now[key]) as { x?: number; y?: number; z?: number }[]) if (o.x !== undefined && o.y !== undefined && o.z !== undefined) this.dot(one.group, o.x, o.y, o.z, .2);
  }
  private model(one: { group: T.Group; parts: Parts[] }, model: Model, p: NonNullable<Studio["models"]>[number]["poses"][number]) {
    // Quick to draw, whatever it is made of.
    if (model.parts.length > 60) return this.dot(one.group, p.x, p.y + (p.liftMm ?? 0), p.z, .5);
    const parts = new Parts();
    parts.draw(model);
    for (const mesh of parts.meshes) { mesh.raycast = () => {}; mesh.material = this.pale as never; }
    parts.group.position.set(p.x, p.y + (p.liftMm ?? 0), p.z).multiplyScalar(.001);
    parts.group.rotation.y = (p.yaw * Math.PI) / 180;
    parts.group.scale.setScalar(p.scale / 100);
    one.parts.push(parts);
    one.group.add(parts.group);
  }
  private block(group: T.Group, b: Studio["blocks"][number]) {
    const m = new T.LineSegments(this.box, this.line);
    m.raycast = () => {};
    m.position.set(b.x, b.y + b.h / 2, b.z).multiplyScalar(.001);
    m.rotation.y = -radians(b.frame);
    m.scale.set(b.w, b.h, b.d).multiplyScalar(.001);
    group.add(m);
  }
  private stroke(group: T.Group, s: Stroke) {
    const step = Math.max(1, Math.ceil(s.pointsMm.length / most));
    s.pointsMm.forEach(([x, y, z], i) => { if (i % step === 0) this.dot(group, x, y, z, s.radiusMm / 1000); });
  }
}
