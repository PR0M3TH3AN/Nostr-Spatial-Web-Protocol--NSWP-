import * as T from "three";
import { editedGeometry } from "./studio-mesh.js";
import { validateCage, cage, elements, maxSteps, type Mode, type Cage, type Op, type Point } from "./studio-cage.js";
import type { Draft, Part } from "./studio-model.js";
import type { UiAction } from "nswp-sdk/ui";

type Pick = "Object" | Mode;
type Grab = {
  id: number;
  plane: T.Plane;
  start: T.Vector3;
  inverse: T.Matrix4;
  part: Part;
  mesh: T.Mesh;
  data: Cage;
  preview: Cage;
  slots: number[];
  step?: Op;
};
const v = (p: Point) => new T.Vector3(...p).multiplyScalar(0.001);
const supported = (p: Part) => p.shape === "Box" || p.shape === "Plane";
const diff = new T.Vector3();
function lines(color: number, order: number) {
  const result = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({
      color,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: order === 1 ? 0.43 : 1,
    }),
  );
  result.renderOrder = order;
  result.frustumCulled = false;
  return result;
}
// All helpers stay on the turntable, outside Parts.compact and the model recipe.
export class MeshEdit {
  readonly root = new T.Group();
  private solid = new T.Mesh<T.BufferGeometry, T.Material | T.Material[]>(new T.BufferGeometry(), []);
  private wire = lines(0xf5faff, 1);
  private highlight = lines(0x62fff2, 2);
  private dot = new T.Mesh(
    new T.SphereGeometry(0.004, 10, 6),
    new T.MeshBasicMaterial({ color: 0x62fff2, depthTest: false, depthWrite: false, transparent: true }),
  );
  private face = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0x62fff2,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.36,
      depthTest: false,
      depthWrite: false,
    }),
  );
  private partId = -1;
  private mode: Pick = "Object";
  private index = 0;
  private amount = 15;
  private axis = 1;
  private snap = 1;
  private grab?: Grab;
  constructor(
    private d: Draft,
    private refresh: () => void,
    private warn: (text: string) => void,
  ) {
    this.root.name = "forge-studio-cage";
    this.dot.renderOrder = 3;
    this.face.renderOrder = 2;
    // Borrow only the part material. A private geometry keeps duplicates and exports untouched.
    this.solid.visible = false;
    this.solid.frustumCulled = false;
    this.solid.matrixAutoUpdate = false;
    this.root.add(this.solid);
    this.root.add(this.wire, this.highlight, this.face, this.dot);
  }
  private cache?: { part: Part; data: Cage };
  private data() {
    const p = this.d.part;
    if (this.cache?.part !== p) this.cache = { part: p, data: cage(p.shape, p.edits) };
    return this.cache.data;
  }
  private list(data = this.data()) {
    return elements(data, this.mode === "Object" ? "Face" : this.mode);
  }
  private group(data: Cage) {
    return this.list(data)[this.index];
  }
  private enter(mode: Pick) {
    this.partId = this.d.part.id;
    this.mode = mode;
    this.index = 0;
  }
  get editing() {
    return this.mode !== "Object" && supported(this.d.part);
  }
  private clearDrag() {
    if (!this.grab) return;
    this.grab.mesh.visible = true;
    this.solid.visible = false;
    this.solid.material = [];
    this.grab = undefined;
  }
  dispose() {
    this.clearDrag();
    this.solid.geometry.dispose();
    this.root.removeFromParent();
    for (const h of [this.wire, this.highlight, this.face, this.dot]) {
      h.material.dispose();
      h.geometry.dispose();
    }
  }
  // Reuse small line buffers during a drag. No new draws outside mesh editing.
  private positions(node: T.Mesh | T.LineSegments, points: T.Vector3[]) {
    let g = node.geometry;
    if (!g.attributes.position || g.attributes.position.count !== points.length) {
      g.dispose();
      node.geometry = g = new T.BufferGeometry();
      g.setAttribute("position", new T.BufferAttribute(new Float32Array(points.length * 3), 3));
    }
    points.forEach((p, i) => g.attributes.position.setXYZ(i, p.x, p.y, p.z));
    g.attributes.position.needsUpdate = true;
    node.frustumCulled = false;
  }
  draw(mesh: T.Mesh, data?: Cage) {
    if (!data) {
      this.clearDrag();
      if (!supported(this.d.part)) this.enter("Object");
      else if (this.partId !== this.d.part.id) this.enter(this.mode);
    }
    this.root.visible = this.editing;
    if (!this.editing) return;
    const c = data ?? this.data(),
      all = this.list(c);
    if (!all[this.index]) this.index = 0;
    const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrix));
    const selected = all[this.index].map((i) => points[i]);
    this.positions(
      this.wire,
      elements(c, "Edge").flatMap((pair) => pair.map((i) => points[i])),
    );
    this.highlight.visible = selected.length > 1;
    this.face.visible = selected.length === 4;
    this.dot.visible = selected.length !== 4;
    if (this.dot.visible) this.dot.position.copy(selected[0]).lerp(selected.at(-1)!, 0.5);
    if (this.face.visible)
      this.positions(
        this.face,
        [0, 1, 2, 0, 2, 3].map((i) => selected[i]),
      );
    if (this.highlight.visible)
      this.positions(
        this.highlight,
        selected.flatMap((p, i) => [p, selected[(i + 1) % selected.length]]),
      );
  }
  select(mesh: T.Mesh, hit: T.Intersection) {
    if (!this.editing) return;
    this.partId = this.d.part.id;
    const c = this.data();
    const face = Math.floor((hit.faceIndex ?? 0) / 2);
    this.index = face;
    if (this.mode === "Face") return;
    // Search only the front hit face and compare in world units after nonuniform scaling.
    const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrixWorld));
    let best = Infinity;
    this.list(c).forEach((ids, i) => {
      if (!ids.every((id) => c.faces[face].includes(id))) return;
      const a = points[ids[0]],
        b = points[ids.at(-1)!];
      const p = ids.length === 1 ? a : new T.Line3(a, b).closestPointToPoint(hit.point, true, diff);
      const d = p.distanceToSquared(hit.point);
      if (d < best) {
        this.index = i;
        best = d;
      }
    });
  }
  start(id: number, ray: T.Ray, hit: T.Intersection, mesh: T.Mesh) {
    if (!this.editing || this.grab) return;
    const data = this.data();
    this.grab = {
      id,
      mesh,
      part: this.d.part,
      data,
      preview: structuredClone(data),
      slots: this.group(data),
      plane: new T.Plane().setFromNormalAndCoplanarPoint(ray.direction, hit.point),
      start: hit.point.clone(),
      inverse: mesh.matrixWorld.clone().invert(),
    };
  }
  get dragging() {
    return !!this.grab;
  }
  active(id: number) {
    return this.grab?.id === id;
  }
  move(id: number, ray: T.Ray, fine: boolean) {
    const g = this.grab;
    if (!g || g.id !== id || g.part !== this.d.part) return;
    if (!ray.intersectPlane(g.plane, diff)) return;
    const p = this.d.part;
    diff.sub(g.start);
    const a = g.inverse.elements;
    const delta = [0, 1, 2].map((i) => {
      const mm = [p.width, p.height, p.depth][i];
      const raw = (diff.x * a[i] + diff.y * a[4 + i] + diff.z * a[8 + i]) * mm;
      const grid = fine ? 0.1 : this.snap;
      return Math.round((Math.round((raw * (fine ? 0.1 : 1)) / grid) * grid * 1000) / mm) || 0;
    }) as Point;
    const op: Op = [this.mode as Mode, this.index, ...delta];
    if (g.step?.every((n, i) => n === op[i])) return;
    g.step = op;
    const data = g.preview;
    for (const i of g.slots) delta.forEach((n, k) => (data.points[i][k] = g.data.points[i][k] + n));
    try {
      validateCage(data);
    } catch {
      return;
    }
    if (!this.solid.visible) {
      this.solid.geometry.dispose();
      this.solid.geometry = editedGeometry(data);
      this.solid.matrix.copy(g.mesh.matrix);
      this.solid.matrixWorldNeedsUpdate = true;
      this.solid.material = g.mesh.material;
      this.solid.visible = true;
      g.mesh.visible = false;
    } else {
      const geo = this.solid.geometry;
      const position = geo.attributes.position;
      let j = 0;
      for (const face of data.faces)
        for (const slot of face) {
          const [x, y, z] = data.points[slot];
          position.setXYZ(j++, x / 1000, y / 1000, z / 1000);
        }
      position.needsUpdate = true;
      geo.computeVertexNormals();
    }
    this.draw(g.mesh, data);
  }
  end(id?: number, cancel = false) {
    const g = this.grab;
    if (!g || (id !== undefined && g.id !== id)) return;
    this.clearDrag();
    if (!cancel && g.part === this.d.part && g.step && g.step.slice(2).some(Boolean)) {
      try {
        this.apply(g.step);
      } catch (e) {
        this.warn((e as Error).message);
      }
    }
    this.refresh();
  }
  private apply(op: Op) {
    this.d.change((_, p) => {
      if ((p.edits?.length ?? 0) >= maxSteps) throw Error("This part has 48 edits. Undo or start another part.");
      (p.edits ??= []).push(op);
    });
  }
  actions(add: (row: UiAction) => void, notify: () => void) {
    const d = this.d;
    const show = () => supported(d.part);
    const button = (key: string, name: string | (() => string), act: () => void, visible = () => this.editing) => {
      add({
        id: "fg-studio-mesh-" + key,
        label: name,
        hidden: () => !visible(),
        act: () => {
          try {
            act();
            this.refresh();
          } catch (e) {
            this.warn((e as Error).message);
          }
        },
      });
    };
    button(
      "box",
      "Add editable box",
      () => {
        d.add("Box");
        this.enter("Face");
      },
      () => !show(),
    );
    button(
      "plane",
      "Add editable plane",
      () => {
        d.add("Plane");
        this.enter("Face");
      },
      () => !show(),
    );
    for (const mode of ["Object", "Face", "Edge", "Vertex"] as const) {
      add({
        id: "fg-studio-mesh-" + mode,
        label: mode,
        hidden: () => !show(),
        act: () => {
          this.enter(mode);
          this.refresh();
        },
        on: () => this.mode === mode,
      });
    }
    button(
      "next",
      () => (this.editing ? this.mode + " " + (this.index + 1) + " / " + this.list().length + " ›" : "Select"),
      () => {
        this.index = (this.index + 1) % this.list().length;
      },
    );
    add({
      id: "fg-studio-mesh-step",
      kind: "slider",
      label: "Distance",
      hidden: () => !this.editing,
      slider: { max: () => 99, value: () => this.amount - 1, text: () => this.amount + " mm" },
      act: (value) => {
        const n = Number(value);
        if (Number.isInteger(n) && n >= 0 && n <= 99) {
          this.amount = n + 1;
          notify();
        }
      },
    });
    const axis = () => ["X", "Y", "Z"][this.axis];
    button(
      "axis",
      () => "Local axis · " + axis(),
      () => {
        this.axis = (this.axis + 1) % 3;
      },
    );
    for (const dir of [-1, 1])
      button(
        dir > 0 ? "plus" : "minus",
        () => (dir > 0 ? "+ " : "− ") + axis(),
        () => {
          const delta: Point = [0, 0, 0];
          delta[this.axis] =
            dir * Math.round((this.amount * 1000) / [d.part.width, d.part.height, d.part.depth][this.axis]);
          this.apply([this.mode as Mode, this.index, ...delta]);
        },
      );
    button(
      "snap",
      () => "Drag snap · " + this.snap + " mm",
      () => {
        this.snap = this.snap === 1 ? 5 : this.snap === 5 ? 10 : 1;
      },
    );
    const face = () => this.editing && this.mode === "Face";
    for (const kind of ["Extrude", "Inset", "Bevel"] as const)
      button(
        kind,
        kind,
        () => {
          this.apply([kind, this.index, this.amount, d.part.width, d.part.height, d.part.depth]);
        },
        () => face() && (kind !== "Bevel" || this.data().faces.length > 1),
      );
    button(
      "cut",
      "Loop cut",
      () => this.apply(["Cut", this.index]),
      () => this.editing && this.mode === "Edge",
    );
    button("flip", "Flip normal", () => this.apply(["Flip", this.index]), face);
    button(
      "delete",
      "Delete face",
      () => {
        this.apply(["Delete", this.index]);
        this.index = 0;
      },
      () => face() && this.data().faces.length > 1,
    );
    button(
      "reset",
      "Reset mesh",
      () => {
        d.change((_, p) => {
          delete p.edits;
        });
        this.enter("Object");
      },
      () => !!d.part.edits,
    );
  }
}
