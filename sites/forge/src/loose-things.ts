// Whatever isn't a wall or ground, in every world: furniture, models, people, what somebody holds. Each gets what the walls around it have,
// the dark of a room, the lamps' shadows and the light that comes back, without having to ask. It meets things as they arrive, also late.
import * as T from "three";
import type { Shade } from "./shade.js";

export class LooseThings {
  private readonly seen = new WeakSet<T.Object3D>();
  private readonly met = new WeakSet<T.Material>();
  constructor(root: T.Object3D, private readonly shade: Pick<Shade, "loose">) { this.watch(root); }
  private meet(m: T.Material) {
    if (this.met.has(m)) return;
    this.met.add(m);
    this.shade.loose(m);
  }
  private watch(o: T.Object3D) {
    if (this.seen.has(o)) return;
    this.seen.add(o);
    if (o instanceof T.Mesh) {
      for (const m of [o.material as T.Material | T.Material[]].flat()) if (m) this.meet(m);
      // A thing can get another material later.
      const before = o.onBeforeRender, meet = (m: T.Material) => this.meet(m);
      o.onBeforeRender = function (r, s, c, g, m, group) { meet(m); before.call(this, r, s, c, g, m, group); };
    }
    o.addEventListener("childadded", ({ child }) => this.watch(child));
    for (const child of o.children) this.watch(child);
  }
}
