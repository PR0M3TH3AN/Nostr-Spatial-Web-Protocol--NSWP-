// Local, editable object recipe. All lengths in mm, yaw in degrees, pivot at the floor.
import { bodyBounds } from "./studio-bounds.js";
import { bursts, type Burst } from "./fx-data.js";
import { Selection, type Pose } from "./studio-group.js";
import { solid, operations, type Solid, type Operation } from "./studio-solid.js";
import { coatings, type FinishLayer } from "./environment.js";
import { cage, type Cage, type Op } from "./studio-cage.js";
import { furniture, maxDraft, maxFull, maxSide } from "./studio-limits.js";
import { kitKeys, readKit, tidy, versionOf, type Kit } from "./studio-kit.js";
import { meshLimits, meshOf, type SavedMesh } from "./studio-mesh-data.js";
export const forms = ["Box", "Cylinder", "Sphere", "Capsule", "Cone", "Plane", "Ring", "Shade"] as const;
const reach = furniture ? 2000 : 400;
const original = ["Brass", "Enamel", "Amber", "Iron", "Porcelain"] as const;
export const building = ["Oak", "Walnut", "Plaster", "Steel", "Concrete", "Rust", "Cloth", "Brick", "Painted steel"] as const;
const special = ["Old brass", "Glass", "Embers", "Linen"] as const;
type Finish = (typeof original)[number] | (typeof building)[number] | (typeof special)[number];
export const finishes: readonly Finish[] = furniture ? [...original, ...building, ...special] : original;
export const dimensions = {
  x: [-reach, reach],
  y: [0, 2 * reach],
  z: [-reach, reach],
  width: [1, maxSide],
  height: [1, maxSide],
  depth: [1, maxSide],
  yaw: [0, 359],
} as const;
export type Field = keyof typeof dimensions;
export type Shape = (typeof forms)[number] | "Mesh";
export type Part = Record<Field, number> & {
  id: number;
  name: string;
  shape: Shape;
  finish: Finish;
  edits?: Op[];
  path?: number[];
  recipe?: Solid;
  stamp?: [Burst, number, number, number, number];
  /** Version 2 from here on. The points and faces of a part whose shape is "Mesh". */
  mesh?: SavedMesh;
  /** Turns on top of `yaw`, round x, y and z, in hundredths of a degree: y first, then x, then z. */
  tilt?: [number, number, number];
  /** Tenths of a mm on top of x, y and z. */
  nudge?: [number, number, number];
  /** One of the model's own materials, in place of `finish`. */
  material?: number;
};
/** Version 2 is written only where a model holds something of it. Any other keeps version 1, its text and its hash. */
export type Model = { version: 1 | 2; parts: Part[]; next: number; grip?: number; glaze?: FinishLayer } & Kit;
/** The finish of a part by name, or "#" and the number of its own material. */
export const finishOf = (p: Part) => p.material === undefined ? p.finish : "#" + p.material;
export const limit = furniture ? 128 : 64;
export const draftKey = "forge/studio/lantern/1";
export function lantern(): Model {
  const parts: Part[] = [];
  function add(
    name: string,
    shape: Shape,
    finish: Finish,
    y: number,
    width: number,
    height: number,
    depth = width,
    x = 0,
    z = 0,
    yaw = 0,
  ) {
    parts.push({ id: parts.length + 1, name, shape, finish, x, y, z, width, height, depth, yaw });
  }
  add("Reflector", "Shade", "Enamel", 308, 262, 70);
  add("Reservoir", "Cylinder", "Enamel", 39, 184, 60);
  add("Foot", "Cylinder", "Iron", 7, 199, 14);
  add("Brass welt", "Cylinder", "Brass", 16, 197, 6);
  add("Shoulder", "Shade", "Enamel", 76, 192, 26);
  add("Collar", "Cylinder", "Brass", 89, 119, 12);
  add("Diffuser", "Capsule", "Amber", 182, 125, 194);
  for (const s of [-1, 1]) {
    add(s < 0 ? "Left guard" : "Right guard", "Cylinder", "Enamel", 189, 17, 230, 17, 93 * s);
    add("Pivot", "Sphere", "Brass", 282, 27, 27, 27, 95 * s);
    add("Stay", "Cylinder", "Brass", 180, 6, 197, 6, 47 * s, 59);
    add("Stay", "Cylinder", "Brass", 180, 6, 197, 6, 47 * s, -59);
  }
  add("Guard ring", "Cylinder", "Brass", 129, 164, 5);
  add("Upper guard", "Cylinder", "Brass", 243, 164, 5);
  add("Lip", "Cylinder", "Brass", 275, 264, 7);
  add("Chimney", "Cylinder", "Iron", 350, 86, 32);
  add("Crown", "Shade", "Enamel", 371, 121, 21);
  add("Finial", "Cylinder", "Brass", 386, 44, 12);
  add("Bail", "Ring", "Brass", 378, 232, 240, 12);
  add("Switch", "Sphere", "Brass", 43, 34, 34, 26, 0, 91);
  add("Knob", "Cylinder", "Iron", 398, 18, 17);
  return { version: 1, parts, next: parts.length + 1 };
}
export function decodeDraft(raw: string): Model {
  return readDraft(raw).model;
}

// Reuse exactly this read's checked edits for the size and triangle budgets.
// Never keep cages between reads. An editor can mutate a part in place.
export function readDraft(raw: string) {
  const meshes = new Map<Part, Cage>();
  const bad = () => {
    throw Error("Invalid Studio draft.");
  };
  if (raw.length > maxFull) throw Error("Studio draft exceeds " + maxFull + " characters. Simplify some parts.");
  const m = JSON.parse(raw);
  const full = m?.version === 2;
  if (!full && raw.length > maxDraft) throw Error("Studio draft exceeds " + maxDraft + " characters. Simplify some parts or layer recipes.");
  if (
    !m ||
    (m.version !== 1 && !full) ||
    !Number.isSafeInteger(m.next) ||
    m.next < 2 ||
    m.next > 1e8 ||
    !Array.isArray(m.parts) ||
    !m.parts.length ||
    m.parts.length > limit ||
    Object.keys(m).length !== 3 + Number(m.grip !== undefined) + Number(m.glaze !== undefined) +
      (full ? kitKeys.reduce((n, k) => n + Number(m[k] !== undefined), 0) : 0)
  )
    bad();
  const version = { needs35: full || raw.length > 12000 || m.parts.length > 64 };
  let points = 0, triangles = 0;
  if (m.glaze !== undefined) coatings({ finishes: { gray: m.glaze } });
  const seen = new Set<number>();
  for (const p of m.parts) {
    if (
      !p ||
      !Number.isInteger(p.id) ||
      p.id < 1 ||
      p.id >= m.next ||
      seen.has(p.id) ||
      typeof p.name !== "string" ||
      !/^[A-Za-z0-9 -]{1,28}$/.test(p.name) ||
      (p.shape === "Mesh" ? !full || !p.mesh || p.edits || p.recipe : !forms.includes(p.shape) || p.mesh !== undefined) ||
      !finishes.includes(p.finish) ||
      Object.keys(p).length !==
        11 +
          Number(p.edits !== undefined) +
          Number(p.path !== undefined) +
          Number(p.recipe !== undefined) +
          Number(p.stamp !== undefined) +
          (full ? Number(p.mesh !== undefined) + Number(p.tilt !== undefined) + Number(p.nudge !== undefined) + Number(p.material !== undefined) : 0)
    )
      bad();
    for (const [key, [low, high]] of Object.entries(dimensions))
      if (!Number.isInteger(p[key]) || p[key] < low || p[key] > high) bad();
    if (!original.includes(p.finish) || Math.max(p.width,p.height,p.depth) > 600 ||
        Math.abs(p.x) > 400 || Math.abs(p.z) > 400 || p.y > 800) version.needs35 = true;
    if (p.edits !== undefined) {
      if (!p.edits?.length) bad();
      meshes.set(p, cage(p.shape, p.edits, version));
    }
    if (full) {
      const three = (v: unknown, most: number[]) => {
        if (v !== undefined && (!Array.isArray(v) || v.length !== 3 || v.every((n) => !n) ||
            v.some((n, i) => !Number.isInteger(n) || Object.is(n, -0) || Math.abs(n) > most[i]!))) bad();
      };
      three(p.tilt, [9000, 99, 18000]);
      three(p.nudge, [9, 9, 9]);
      const known = (id: unknown) => m.materials?.some?.((o: { id?: unknown }) => o?.id === id);
      if (p.material !== undefined && !known(p.material)) bad();
      if (p.recipe && (p.tilt || p.nudge)) throw Error("Expand a live solid before turning it freely.");
      if (p.mesh) {
        const { mesh, triangles: n } = meshOf(p.mesh, finishOf(p));
        if ((points += mesh.points.length) > meshLimits.points || (triangles += n) > meshLimits.triangles)
          throw Error("Keep the meshes of a model to " + meshLimits.points.toLocaleString("en-US") + " points and " + meshLimits.triangles.toLocaleString("en-US") + " triangles.");
        if (p.mesh.slots?.some((s: string) => !(/^#[1-9]\d{0,8}$/.test(s) ? known(Number(s.slice(1))) : finishes.includes(s as Finish)))) throw Error("A mesh wears a finish that isn't known here.");
      }
    }
    if (
      p.stamp !== undefined &&
      (!Array.isArray(p.stamp) ||
        p.stamp.length !== 5 ||
        !bursts.includes(p.stamp[0]) ||
        p.stamp.slice(1, 4).some((n: number) => !Number.isInteger(n) || Math.abs(n) > 2000) ||
        !Number.isInteger(p.stamp[4]) ||
        p.stamp[4] < -1 ||
        p.stamp[4] > 3599)
    )
      bad();
    if (
      p.path !== undefined &&
      (!Array.isArray(p.path) ||
        !p.path.length ||
        p.path.length > 8 ||
        p.path.some((n: number) => !Number.isSafeInteger(n) || n < 1 || n >= m.next) ||
        new Set(p.path).size !== p.path.length)
    )
      bad();
    if (p.recipe !== undefined) {
      if (
        !Array.isArray(p.recipe) ||
        p.recipe.length !== 3 ||
        !operations.includes(p.recipe[0]) ||
        p.recipe[1]?.recipe !== undefined ||
        p.recipe[2]?.recipe !== undefined ||
        p.recipe[1]?.id !== p.id ||
        p.edits?.length !== 1 ||
        p.edits[0][0] !== "Mesh"
      )
        bad();
      if (readDraft(JSON.stringify({ version: 1, next: m.next, parts: p.recipe.slice(1) })).needs35) version.needs35 = true;
    }
    seen.add(p.id);
  }
  if (m.parts.filter((p: Part) => p.stamp).length > 8) throw Error("Use up to eight particle stamps per model.");
  if (m.grip !== undefined && !seen.has(m.grip)) bad();
  if (full) {
    readKit(m);
    if (versionOf(m) !== 2) bad();
  }
  // A rotated board or a moved face can reach beyond the part's nominal
  // dimensions. Leave legacy drafts on exactly their original read path.
  if (full || furniture && m.parts.some((p: Part) => Math.max(p.width, p.height, p.depth) > 600 ||
      Math.abs(p.x) > 400 || Math.abs(p.z) > 400 || p.y > 800)) bodyBounds(m, 100, meshes);
  return { model: m as Model, meshes, needs35: version.needs35, needs39: full };
}
type Snapshot = { model: Model; index: number; name: string; source: string };
export class Draft {
  model = lantern();
  index = 0;
  /** What the thing is called; "" until somebody names it. It is no part of the model (studio-names.ts). */
  name = "";
  /** The version in the world this one is a change of, by its hash; "" for one of its own. Undo gives it back with the model. */
  source = "";
  readonly selection = new Selection();
  get members() {
    return this.selection.members(this.model, this.part);
  }
  transform(pose: Pose) {
    const edits = this.selection.transform(this.model, this.part, pose);
    if (!edits) throw Error("Group would exceed Studio dimensions. Try a smaller adjustment.");
    this.change((m) => {
      for (const p of edits)
        Object.assign(
          m.parts.find((q) => q.id === p.id)!,
          p,
        );
    });
  }
  group() {
    this.change((m, p) => this.selection.group(m, p));
    this.selection.depth = 1;
    this.selection.marked = [];
  }
  combine(kind: Operation, id: number) {
    this.change((m, p) => {
      const cutter = m.parts.find((q) => q.id === id);
      if (!cutter || cutter === p) throw Error("Mark a different box mesh to use as the tool.");
      if (m.grip === id) throw Error("Move the grip to another part first.");
      if (p.stamp || cutter.stamp) throw Error("Remove particle stamps before joining solids.");
      if (p.recipe || cutter.recipe) throw Error("Expand each solid to a mesh first.");
      const result = solid(kind, p, cutter);
      result.recipe = [kind, p, cutter];
      m.parts[this.index] = result;
      m.parts.splice(m.parts.indexOf(cutter), 1);
      return m.parts.indexOf(result);
    });
    this.selection.depth = 9;
    this.selection.marked = [];
    this.selection.extra = [];
  }
  recombine(kind: Operation) {
    this.change((m, p) => {
      if (!p.recipe) return;
      const [, a, b] = p.recipe;
      const previous = solid(p.recipe[0], a, b);
      const result = solid(kind, a, b);
      // Keep adjustments made after joining when changing the operation.
      const angle = (p.yaw * Math.PI) / 180;
      const dx = ((result.x - previous.x) * p.width) / previous.width;
      const dz = ((result.z - previous.z) * p.depth) / previous.depth;
      result.x = Math.round(p.x + Math.cos(angle) * dx + Math.sin(angle) * dz);
      result.z = Math.round(p.z - Math.sin(angle) * dx + Math.cos(angle) * dz);
      result.y = Math.round(p.y + ((result.y - previous.y) * p.height) / previous.height);
      for (const axis of ["width", "height", "depth"] as const)
        result[axis] = Math.round((result[axis] * p[axis]) / previous[axis]);
      result.yaw = p.yaw;
      if (p.path) result.path = p.path;
      else delete result.path;
      if (p.stamp) throw Error("Remove the particle stamp before changing the solid.");
      result.recipe = [kind, a, b];
      result.finish = p.finish;
      m.parts[this.index] = result;
    });
  }
  separate() {
    this.change((m, p) => {
      if (!p.recipe) return;
      if (p.stamp) throw Error("Remove the particle stamp before restoring the sources.");
      if (m.parts.length >= limit) throw Error("Make room for the two source parts.");
      const [, a, b] = p.recipe;
      if (m.parts.some((q) => q.id === b.id)) b.id = m.next++;
      m.parts[this.index] = a;
      m.parts.push(b);
    });
  }
  past: Snapshot[] = [];
  future: Snapshot[] = [];
  get part() {
    return this.model.parts[this.index];
  }
  private snapshot() {
    return { model: this.model, index: this.index, name: this.name, source: this.source };
  }
  history(redo = false) {
    const state = (redo ? this.future : this.past).pop();
    if (!state) return;
    (redo ? this.past : this.future).push(this.snapshot());
    Object.assign(this, state);
    this.selection.marked = [];
    this.selection.extra = [];
  }
  change(edit: (model: Model, part: Part) => number | void) {
    const next = structuredClone(this.model);
    const i = edit(next, next.parts[this.index]);
    const raw = JSON.stringify(tidy(next));
    if (raw === JSON.stringify(this.model)) return;
    const checked = decodeDraft(raw);
    this.step();
    this.model = checked;
    this.index = i ?? this.index;
  }
  /** A change to the change just made: one undo takes back both. */
  amend(edit: (model: Model, part: Part) => number | void) {
    const past = this.past;
    this.past = [];
    try { this.change(edit); } finally { this.past = past; }
  }
  private step() {
    this.past.push(this.snapshot());
    if (this.past.length > 32) this.past.shift();
    this.future = [];
  }
  /** Undo gives the name before it back. */
  rename(name: string) {
    if (name === this.name) return;
    this.step();
    this.name = name;
  }
  add(shape?: (typeof forms)[number]) {
    if (this.model.next >= 1e8) throw Error("No more part IDs available.");
    if (this.model.parts.length >= limit) throw Error("All " + limit + " parts in use.");
    this.change((m, p) => {
      const part = shape
        ? {
            name: shape,
            shape,
            finish: "Brass" as const,
            x: 150,
            y: 220,
            z: 0,
            yaw: 0,
            width: 60,
            height: 60,
            depth: 60,
          }
        : { ...p, x: p.x > reach - 40 ? p.x - 40 : p.x + 40 };
      const copy = structuredClone({ ...part, id: m.next++ });
      if ("recipe" in copy && copy.recipe) copy.recipe[1].id = copy.id;
      return m.parts.push(copy) - 1;
    });
    this.selection.depth = 9;
  }
  remove() {
    if (this.model.parts.length === 1) return;
    this.change((m) => {
      if (m.grip === m.parts[this.index].id) delete m.grip;
      m.parts.splice(this.index, 1);
      return Math.max(this.index - 1, 0);
    });
  }
  /** `name`: what that one is called. Another thing's name never stays on it. */
  restore(raw: string, name = "", source = "") {
    const next = decodeDraft(raw);
    this.change((m) => {
      for (const k of Object.keys(m)) delete (m as Partial<Model>)[k as keyof Model];
      Object.assign(m, next);
      return 0;
    });
    // One undo brings back the thing that was here and its name together.
    this.name = name;
    this.source = source;
    this.selection.depth = 0;
    this.selection.marked = [];
    this.selection.extra = [];
  }
}
