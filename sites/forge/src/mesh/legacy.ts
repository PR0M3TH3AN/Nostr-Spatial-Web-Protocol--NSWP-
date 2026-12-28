import { cage } from "../studio-cage.js";
import type { Model, Part } from "../studio-model.js";
import { add, empty, mul, product, rotation } from "./core.js";
import { MeshDesk } from "./edit.js";

// Session-only overlay. The caller still draws every untouched part with
// Parts, including recipes, finishes and repeated stock. No draft rewrite.
export function openPart(p: Part) {
  const data = cage(p.shape, p.edits),
    m = empty(),
    turn = rotation([0, 1, 0], p.yaw);
  m.points = data.points.map((v) =>
    add([p.x, p.y, p.z], turn(mul(product(v, [p.width, p.height, p.depth]), 0.001))),
  );
  m.faces = data.faces.map((v) => ({ v, color: 0xffffff, material: p.finish }));
  m.selection.ids = m.faces.map((_, i) => i);
  return new MeshDesk(m);
}
export class MeshModel {
  readonly edits = new Map<number, MeshDesk>();
  constructor(readonly original: Model) {}
  open(id: number) {
    const p = this.original.parts.find((p) => p.id === id);
    if (!p) throw Error("Unknown part");
    if (!this.edits.has(id)) this.edits.set(id, openPart(p));
    return this.edits.get(id)!;
  }
  discard(id: number) {
    this.edits.delete(id);
  }
}
