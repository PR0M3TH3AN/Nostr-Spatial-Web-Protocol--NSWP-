import type { Part, Model, Field } from "./studio-model.js";
import { dimensions } from "./studio-model.js";

export type Pose = Pick<Part, Field>;
export class Selection {
  // A single level of focus applies to every pick. The root is implicit, so
  // legacy and newly-imported assets start as one selectable object too.
  depth = 9;
  marked: number[] = [];
  // Picked as well as the active part or group, by part. They move, turn,
  // copy and go together. The wrist's older Mark stays as it is.
  extra: number[] = [];
  members(model: Model, anchor: Part) {
    const parts = this.focus(model, anchor);
    return this.extra.length ? model.parts.filter((p) => parts.includes(p) || this.extra.includes(p.id)) : parts;
  }
  focus(model: Model, anchor: Part) {
    if (!this.depth) return model.parts;
    const path = anchor.path ?? [];
    if (this.depth > path.length) return [anchor];
    const prefix = path.slice(0, this.depth);
    return model.parts.filter((p) => prefix.every((n, i) => p.path?.[i] === n));
  }
  up(p: Part) {
    this.extra = [];
    this.depth = Math.max(0, Math.min(this.depth - 1, p.path?.length ?? 0));
  }
  enter(p: Part) {
    this.extra = [];
    this.depth = Math.min(this.depth + 1, (p.path?.length ?? 0) + 1);
  }
  group(model: Model, anchor: Part) {
    const parts = this.members(model, anchor);
    const selected = new Set(parts.map((p) => p.id));
    if (!this.marked.length || this.marked.some((n) => selected.has(n) || !model.parts.some((p) => p.id === n)))
      throw Error("Mark another part or group first.");
    for (const id of this.marked) selected.add(id);
    const group = model.next++;
    for (const p of model.parts)
      if (selected.has(p.id)) {
        if (p.path?.length === 8) throw Error("Use up to eight levels of groups.");
        p.path = [group, ...(p.path ?? [])];
      }
  }
  ungroup(model: Model, anchor: Part) {
    if (!this.depth || this.depth > (anchor.path?.length ?? 0)) throw Error("Select a group to ungroup.");
    for (const p of this.focus(model, anchor)) {
      p.path!.splice(this.depth - 1, 1);
      if (!p.path!.length) delete p.path;
    }
  }
  // Scale relative to the group's floor and rotate around its centre.
  // Reject the entire gesture at the workbench limits instead of distorting it.
  transform(model: Model, anchor: Part, pose: Pose) {
    const parts = this.members(model, anchor);
    if (parts.length === 1) {
      const { x, y, z, width, height, depth, yaw } = pose;
      if (Math.max(width, height, depth) > dimensions.width[1]) return;
      return [{ ...anchor, x, y, z, width, height, depth, yaw }];
    }
    const axis =
      anchor.width >= anchor.height && anchor.width >= anchor.depth
        ? "width"
        : anchor.height >= anchor.depth
          ? "height"
          : "depth";
    const ratio = pose[axis] / anchor[axis],
      angle = ((pose.yaw - anchor.yaw) * Math.PI) / 180;
    const c = Math.cos(angle) * ratio,
      s = Math.sin(angle) * ratio;
    const mx = parts.reduce((t, p) => t + p.x, 0) / parts.length;
    const mz = parts.reduce((t, p) => t + p.z, 0) / parts.length;
    const floor = Math.min(...parts.map((p) => p.y - p.height / 2));
    const changed = parts.map((p) => ({
      ...p,
      x: Math.round(mx + pose.x - anchor.x + (p.x - mx) * c + (p.z - mz) * s) || 0,
      y: Math.round(floor + pose.y - anchor.y + (p.y - floor) * ratio) || 0,
      z: Math.round(mz + pose.z - anchor.z + (p.z - mz) * c - (p.x - mx) * s) || 0,
      width: Math.round(p.width * ratio),
      height: Math.round(p.height * ratio),
      depth: Math.round(p.depth * ratio),
      yaw: (360 + p.yaw + pose.yaw - anchor.yaw) % 360,
    }));
    for (const p of changed)
      for (const k of Object.keys(dimensions) as Field[]) {
        if (p[k] < dimensions[k][0] || p[k] > dimensions[k][1]) return;
      }
    return changed;
  }
}
