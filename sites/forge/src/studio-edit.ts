import { studioChoice, studioNumber } from "./studio-controls.js";
import * as T from "three";
import { furniture, maxFaces } from "./studio-limits.js";
import { editedGeometry } from "./studio-mesh.js";
import {
  faceAt,
  validateCage,
  cage,
  elements,
  maxSteps,
  type Mode,
  type Cage,
  type Op,
  type Point,
} from "./studio-cage.js";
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
  delta?: Point;
};
const v = (p: Point) => new T.Vector3(...p).multiplyScalar(0.001);
const supported = (p: Part) => !p.recipe && (p.shape === "Box" || p.shape === "Plane");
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
  private readonly cyan = new T.Color(0x62fff2);
  private readonly white = new T.Color(0xffffff);
  private dot = new T.InstancedMesh(
    new T.SphereGeometry(0.004, 10, 6),
    new T.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }),
    4 * maxFaces,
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
  private selected = new Set([0]);
  private adding = false;
  private topology = "";
  private readonly marker = new T.Matrix4();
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
    this.dot.frustumCulled = false;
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
    const all = this.list(data);
    return [...new Set([...this.selected].flatMap((i) => all[i]))];
  }
  private choose(id: number, add: boolean) {
    if (!add) this.selected.clear();
    if (add && this.selected.has(id) && this.selected.size > 1) this.selected.delete(id);
    else this.selected.add(id);
    this.index = [...this.selected].at(-1)!;
  }
  private movement(delta: Point, slots: number[]): Op {
    return this.selected.size > 1 ? ["Move", ...delta, ...slots] : [this.mode as Mode, this.index, ...delta];
  }
  private enter(mode: Pick) {
    if(mode!=="Object")this.d.selection.depth=9;
    this.partId = this.d.part.id;
    this.mode = mode;
    this.adding = false;
    this.choose(0, false);
    this.topology = "";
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
    this.dot.dispose();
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
    if (!data) {
      const topology = c.faces.map((f) => f.join(",")).join("/");
      if ((this.topology && topology !== this.topology) || !all[this.index]) {
        this.choose(all[this.index] ? this.index : 0, false);
        this.adding = false;
      }
      this.topology = topology;
    }
    const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrix));
    this.positions(
      this.wire,
      elements(c, "Edge").flatMap((pair) => pair.map((i) => points[i])),
    );
    const strokes: T.Vector3[] = [],
      fill: T.Vector3[] = [];
    let n = 0;
    for (const id of this.selected) {
      const selected = all[id].map((i) => points[i]);
      if (selected.length <= 2) {
        this.marker.makeTranslation(...selected[0].clone().lerp(selected.at(-1)!, 0.5).toArray());
        this.dot.setColorAt(n, this.selected.size > 1 && id === this.index ? this.white : this.cyan);
        this.dot.setMatrixAt(n++, this.marker);
        if (selected.length === 2) strokes.push(...selected);
      } else {
        selected.forEach((p, i) => strokes.push(p, selected[(i + 1) % selected.length]));
        fill.push(selected[0], selected[1], selected[2]);
        if (selected.length === 4) fill.push(selected[0], selected[2], selected[3]);
      }
    }
    this.dot.count = n;
    this.dot.visible = n > 0;
    if (n) {
      for (const [attribute, size] of [
        [this.dot.instanceMatrix, 16],
        [this.dot.instanceColor!, 3],
      ] as const) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, n * size);
        attribute.needsUpdate = true;
      }
    }
    this.highlight.visible = !!strokes.length;
    this.face.visible = !!fill.length;
    if (fill.length) this.positions(this.face, fill);
    if (strokes.length) this.positions(this.highlight, strokes);
  }
  select(mesh: T.Mesh, hit: T.Intersection, extend = false) {
    if (!this.editing) return false;
    if (this.partId !== this.d.part.id) this.enter(this.mode);
    const c = this.data();
    const face = faceAt(c, hit.faceIndex ?? 0);
    if (face < 0) return false;
    let id = face;
    if (this.mode !== "Face") {
      // Search only the front hit face. Distances include nonuniform scaling.
      const points = c.points.map((p) => v(p).applyMatrix4(mesh.matrixWorld));
      let best = Infinity;
      this.list(c).forEach((ids, i) => {
        if (!ids.every((j) => c.faces[face].includes(j))) return;
        const a = points[ids[0]],
          b = points[ids.at(-1)!];
        const p = ids.length === 1 ? a : new T.Line3(a, b).closestPointToPoint(hit.point, true, diff);
        const d = p.distanceToSquared(hit.point);
        if (d < best) {
          id = i;
          best = d;
        }
      });
    }
    if (this.adding || extend) {
      this.choose(id, true);
      return true;
    }
    // A drag beginning on any member moves the entire selection.
    if (!this.selected.has(id)) this.choose(id, false);
    return false;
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
    if (g.delta?.every((n, i) => n === delta[i])) return;
    g.delta = delta;
    g.step = this.movement(delta, g.slots);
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
    if (!cancel && g.part === this.d.part && g.step && g.delta?.some(Boolean)) {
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
  actions(add: (row: UiAction) => void, notify: () => void, wrist = () => false) {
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
        this.choose((this.index + 1) % this.list().length, this.adding);
      },
    );
    add({
      id: "fg-studio-mesh-multi",
      label: () => (this.adding ? "Finish selecting · " + this.selected.size : "Select more"),
      on: () => this.adding,
      hidden: () => !this.editing,
      act: () => {
        this.adding = !this.adding;
        this.refresh();
      },
    });
    const multiple = () => this.editing && this.selected.size > 1;
    button(
      "single",
      () => "Keep last · " + this.selected.size + " selected",
      () => {
        this.choose(this.index, false);
        this.adding = false;
      },
      multiple,
    );
    for (const target of [0, 1] as const)
      button(
        target ? "last" : "merge",
        target ? "Merge at last" : "Merge at center",
        () => {
          const ids = this.group(this.data());
          const result = cage(d.part.shape, [...(d.part.edits ?? []), ["Merge", target, ...ids]]);
          const points = this.data().points;
          const at = target
            ? points[ids.at(-1)!]
            : [0, 1, 2].map((k) => Math.round(ids.reduce((sum, i) => sum + points[i][k], 0) / ids.length));
          const merged = result.points.findIndex((p) => p.every((n, k) => n === at[k]));
          this.apply(["Merge", target, ...ids]);
          this.enter("Vertex");
          this.choose(merged, false);
        },
        () => multiple() && this.mode === "Vertex",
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
    const offset = (mm: number) => {
      const delta: Point = [0, 0, 0];
      const span = [d.part.width, d.part.height, d.part.depth][this.axis];
      delta[this.axis] = Math.sign(mm) * Math.round((Math.abs(mm) * 1000) / span);
      if (!delta[this.axis]) throw Error("Move farther for a part this large.");
      this.apply(this.movement(delta, this.group(this.data())));
    };
    for (const dir of [-1, 1])
      button(dir > 0 ? "plus" : "minus", () => (dir > 0 ? "+ " : "− ") + axis(), () => offset(dir * this.amount));
    const hidden = () => wrist() || !this.editing;
    add(studioChoice({id:"fg-studio-mesh-direction",label:"Local axis",hidden},
      ["X","Y","Z"], () => this.axis, n => { this.axis = n; notify(); }, true));
    add(studioNumber({id:"fg-studio-mesh-offset",label:"Move by",hidden}, -100, 100, " mm", () => 0,
      mm => {
        try { offset(mm); this.refresh(); }
        catch (error) { this.warn((error as Error).message); }
      }, {relative:true, target:()=>[this.partId,this.axis,this.mode,...this.selected].join(",")}));
    const snaps = [1,5,10];
    add(studioChoice({id:"fg-studio-mesh-grid",label:"Drag snap",hidden},
      snaps.map(n => n+" mm"), () => snaps.indexOf(this.snap), i => { this.snap = snaps[i]; notify(); }, true));
    button(
      "snap",
      () => "Drag snap · " + this.snap + " mm",
      () => {
        this.snap = this.snap === 1 ? 5 : this.snap === 5 ? 10 : 1;
      },
    );
    if (furniture) button(
      "chamfer", () => "Bevel all edges · " + this.amount + " mm",
      () => this.apply(["Chamfer", this.amount, d.part.width, d.part.height, d.part.depth]),
      () => this.editing && d.part.shape === "Box" && !d.part.edits,
    );
    const face = () => this.editing && this.mode === "Face" && !multiple();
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
      () => this.editing && this.mode === "Edge" && !multiple(),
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
      () => !d.part.recipe && !!d.part.edits,
    );
  }
}
