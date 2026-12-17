// Local, editable object recipe. All lengths in mm, yaw in degrees, pivot at the floor.
import {cage,type Op} from "./studio-cage.js";
export const forms = ["Box", "Cylinder", "Sphere", "Capsule", "Cone", "Plane", "Ring", "Shade"] as const;
export const finishes = ["Brass", "Enamel", "Amber", "Iron", "Porcelain"] as const;
export const dimensions = {
  x: [-400, 400],
  y: [0, 800],
  z: [-400, 400],
  width: [1, 600],
  height: [1, 600],
  depth: [1, 600],
  yaw: [0, 359],
} as const;
export type Field = keyof typeof dimensions;
type Shape = (typeof forms)[number];
type Finish = (typeof finishes)[number];
export type Part = Record<Field, number> & { id: number; name: string; shape: Shape; finish: Finish; edits?: Op[] };
export type Model = { version: 1; parts: Part[]; next: number; grip?: number };
export const limit = 64;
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
  const bad = () => {
    throw Error("Invalid Studio draft.");
  };
  if (raw.length > 12000) bad();
  const m = JSON.parse(raw);
  if (
    !m ||
    m.version !== 1 ||
    !Number.isSafeInteger(m.next) ||
    m.next < 2 ||
    m.next > 1e8 ||
    !Array.isArray(m.parts) ||
    !m.parts.length ||
    m.parts.length > limit ||
    Object.keys(m).length !== (m.grip === undefined ? 3 : 4)
  )
    bad();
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
      !forms.includes(p.shape) ||
      !finishes.includes(p.finish) ||
      Object.keys(p).length !== (p.edits === undefined ? 11 : 12)
    )
      bad();
    for (const [key, [low, high]] of Object.entries(dimensions))
      if (!Number.isInteger(p[key]) || p[key] < low || p[key] > high) bad();
    if (p.edits !== undefined) {
      if (!p.edits?.length) bad();
      cage(p.shape, p.edits);
    }
    seen.add(p.id);
  }
  if (m.grip !== undefined && !seen.has(m.grip)) bad();
  return m;
}
type Snapshot = { model: Model; index: number };
export class Draft {
  model = lantern();
  index = 0;
  past: Snapshot[] = [];
  future: Snapshot[] = [];
  get part() {
    return this.model.parts[this.index];
  }
  private snapshot() {
    return { model: this.model, index: this.index };
  }
  history(redo = false) {
    const state = (redo ? this.future : this.past).pop();
    if (!state) return;
    (redo ? this.past : this.future).push(this.snapshot());
    Object.assign(this, state);
  }
  change(edit: (model: Model, part: Part) => number | void) {
    const next = structuredClone(this.model);
    const i = edit(next, next.parts[this.index]);
    const raw = JSON.stringify(next);
    if (raw === JSON.stringify(this.model)) return;
    const checked = decodeDraft(raw);
    this.past.push(this.snapshot());
    if (this.past.length > 32) this.past.shift();
    this.future = [];
    this.model = checked;
    this.index = i ?? this.index;
  }
  add(shape?: Shape) {
    if (this.model.next >= 1e8) throw Error("No more part IDs available.");
    if (this.model.parts.length >= limit) throw Error("All 64 parts in use.");
    this.change((m, p) => {
      const part = shape
        ? { name: shape, shape, finish: "Brass" as const, x: 150, y: 220, z: 0, yaw: 0, width: 60, height: 60, depth: 60 }
        : { ...p, x: p.x > 360 ? p.x - 40 : p.x + 40 };
      return m.parts.push({ ...part, id: m.next++ }) - 1;
    });
  }
  remove() {
    if (this.model.parts.length === 1) return;
    this.change((m) => {
      if (m.grip === m.parts[this.index].id) delete m.grip;
      m.parts.splice(this.index, 1);
      return Math.max(this.index - 1, 0);
    });
  }
  restore(raw: string) {
    const next = decodeDraft(raw);
    this.change((m) => {
      delete m.grip;
      Object.assign(m, next);
      return 0;
    });
  }
}
