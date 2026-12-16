// Local review notebook. This is deliberately independent of the playable recipe.
import { id, validId } from "./library.js";
import { isHex64 } from "@nswp/core";
import * as T from "three";
import { cameraPose } from "./overview.js";

export type Point = [number, number, number];
export type Mark = { mode: "surface" | "tip" | "plane"; pointsMm: Point[] };
export const inks = {
  Amber: 0xffbb32,
  Aqua: 0x1beaff,
  Rose: 0xff4380,
  Mint: 0x40ff86,
  Violet: 0xb68dff,
  White: 0xffffff,
};
export type Ink = keyof typeof inks;
export const limits = { saved: 32, marks: 12, points: 384, text: 500, chars: 240000 };
export const mm = (p: T.Vector3): Point => [Math.round(1000 * p.x), Math.round(1000 * p.y), Math.round(1000 * p.z)];

export function viewpoint(group: T.Group, camera: T.Camera, xr: boolean) {
  const position = new T.Vector3();
  const rotation = new T.Quaternion();
  cameraPose(camera, position, rotation);
  group.worldToLocal(position);
  rotation.premultiply(group.getWorldQuaternion(new T.Quaternion()).invert()).normalize();
  return {
    positionMm: mm(position),
    xyzw: rotation.toArray(),
    projection: camera.projectionMatrix.toArray(),
    scale: group.scale.x,
    xr,
  };
}

export interface Comment {
  id: string;
  root: string;
  world: string | null;
  created: number;
  ink: Ink;
  weight: number;
  view: ReturnType<typeof viewpoint>;
  marks: Mark[];
  text: string;
}
interface Page {
  draft: Comment | null;
  saved: Comment[];
}
const point = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 3 && p.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1000000);
const numbers = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
function valid(c: Comment, root: string, world: string | null) {
  return (
    c &&
    validId(c.id) &&
    c.root === root &&
    c.world === world &&
    Number.isSafeInteger(c.created) &&
    c.created > 0 &&
    typeof c.text === "string" &&
    c.text.length <= limits.text &&
    typeof c.ink === "string" &&
    Object.hasOwn(inks, c.ink) &&
    (c.weight === 1 || c.weight === 2) &&
    c.view &&
    point(c.view.positionMm) &&
    numbers(c.view.xyzw, 4) &&
    numbers(c.view.projection, 16) &&
    typeof c.view.xr === "boolean" &&
    Number.isFinite(c.view.scale) &&
    c.view.scale > 0 &&
    Array.isArray(c.marks) &&
    c.marks.length > 0 &&
    c.marks.length <= limits.marks &&
    c.marks.every(
      (m) =>
        m &&
        (m.mode === "surface" || m.mode === "tip" || m.mode === "plane") &&
        Array.isArray(m.pointsMm) &&
        m.pointsMm.length > 0 &&
        m.pointsMm.length <= limits.points &&
        m.pointsMm.every(point),
    )
  );
}
function decode(raw: string, root: string, world: string | null): Page {
  if (raw.length <= limits.chars) {
    const page: Page = JSON.parse(raw);
    if (
      page &&
      Array.isArray(page.saved) &&
      page.saved.length <= limits.saved &&
      (page.draft === null || valid(page.draft, root, world)) &&
      page.saved.every((c) => valid(c, root, world) && !!c.text.trim()) &&
      new Set(page.saved.map((c) => c.id)).size === page.saved.length
    )
      return page;
  }
  throw Error("Cannot read these comments. Original data kept.");
}

// Construct the handoff explicitly. Never copy browser storage, other notes or credentials.
export function feedback(c: Comment) {
  const { positionMm, xyzw, projection, scale, xr } = c.view;
  return JSON.stringify({
    type: "forge-review",
    version: 1,
    world: c.world,
    root: c.root,
    id: c.id,
    created: c.created,
    text: c.text,
    weight: c.weight,
    color: "#" + inks[c.ink].toString(16).padStart(6, "0"),
    frame: "recipe-mm-y-up",
    anchorMm: c.marks[0].pointsMm[0],
    view: { positionMm, xyzw, projection, scale, xr },
    marks: c.marks.map(({ mode, pointsMm }) => ({ mode, pointsMm })),
  });
}

export class Notebook {
  private key: string;
  private raw: string | null;
  private page: Page;
  private undone: Comment[] = [];
  get draft() {
    return this.page.draft;
  }
  get saved() {
    return this.page.saved;
  }
  get canRedo() {
    return this.undone.length > 0;
  }
  constructor(
    private store: Pick<Storage, "getItem" | "setItem">,
    prefix: string,
    readonly root: string,
    readonly world: string | null,
  ) {
    if (!isHex64(root) || (world !== null && !validId(world))) throw Error("No review target.");
    this.key = prefix + "comments:v1:" + (world ?? "local") + ":" + root;
    this.raw = store.getItem(this.key);
    this.page = this.raw === null ? { draft: null, saved: [] } : decode(this.raw, root, world);
  }
  private write(page: Page) {
    const raw = JSON.stringify(page);
    if (raw.length > limits.chars) throw Error("Review space full. Export and remove an older comment.");
    decode(raw, this.root, this.world);
    if (this.store.getItem(this.key) !== this.raw) throw Error("Comments changed in another tab. Reopen Comments.");
    this.store.setItem(this.key, raw);
    this.page = page;
    this.raw = raw;
  }
  append(mark: Mark, view: Comment["view"], ink: Ink, weight = 1) {
    const draft = this.draft ?? {
      id: id(),
      root: this.root,
      world: this.world,
      created: Date.now(),
      view,
      ink,
      weight,
      text: "",
      marks: [],
    };
    if (draft.marks.length >= limits.marks) throw Error("Save this drawing before adding more strokes.");
    this.write({ ...this.page, draft: { ...draft, marks: [...draft.marks, mark] } });
    this.undone = [];
  }
  recolor(ink: Ink) {
    if (!this.draft) return;
    this.write({ ...this.page, draft: { ...this.draft, ink } });
    this.undone = this.undone.map(c => ({ ...c, ink }));
  }
  undo() {
    const d = this.draft;
    if (!d) return;
    this.write({ ...this.page, draft: d.marks.length === 1 ? null : { ...d, marks: d.marks.slice(0, -1) } });
    this.undone.push(d);
  }
  redo() {
    const d = this.undone.at(-1);
    if (!d) return;
    this.write({ ...this.page, draft: d });
    this.undone.pop();
  }
  save(text: string) {
    if (!this.draft) throw Error("Place a pin or draw first.");
    if (!text.trim() || text.length > limits.text) throw Error("Enter 1–500 characters.");
    if (this.saved.length >= limits.saved) throw Error("Export and remove an older comment first.");
    this.write({ draft: null, saved: [{ ...this.draft, text: text.trim() }, ...this.saved] });
    this.undone = [];
  }
  import(comment: Comment) {
    const incoming = fromFeedback(feedback(comment));
    if (incoming.root !== this.root || incoming.world !== this.world)
      throw Error("Open the same world and revision before importing this review.");
    const prior = this.saved.find((c) => c.id === incoming.id);
    if (prior) {
      if (feedback(prior) !== feedback(incoming)) throw Error("A different local comment has this ID.");
      return;
    }
    if (incoming.id === this.draft?.id) throw Error("Finish your local draft first.");
    if (this.saved.length >= limits.saved) throw Error("Export and remove an older comment first.");
    this.write({ ...this.page, saved: [incoming, ...this.saved] });
  }
  remove(comment: Comment) {
    this.write({ ...this.page, saved: this.saved.filter((c) => c.id !== comment.id) });
  }
}

// An attachment is untrusted input. Bound it before computing geometry or reporting the author's text.
export function fromFeedback(raw: string): Comment {
  if (raw.length > limits.chars) throw Error("Feedback too large.");
  const record = JSON.parse(raw);
  const ink = (Object.keys(inks) as Ink[]).find((k) => "#" + inks[k].toString(16).padStart(6, "0") === record?.color);
  const c: Comment = { ...record, ink };
  if (
    record?.type !== "forge-review" ||
    record.version !== 1 ||
    record.frame !== "recipe-mm-y-up" ||
    !isHex64(c.root) ||
    !(c.world === null || validId(c.world)) ||
    !valid(c, c.root, c.world) ||
    !c.text.trim() ||
    !point(record.anchorMm) ||
    !record.anchorMm.every((n: number, i: number) => n === c.marks[0].pointsMm[0][i]) ||
    Math.abs(Math.hypot(...c.view.xyzw) - 1) > 1e-4
  )
    throw Error("Invalid spatial feedback.");
  // Strip unexpected fields from the envelope, view and marks before local storage.
  const { id, root, world, created, text, weight, view, marks } = JSON.parse(feedback(c));
  return { id, root, world, created, text, weight, view, marks, ink: c.ink };
}

export function readFeedback(raw: string) {
  const c = fromFeedback(raw);
  const low: Point = [Infinity, Infinity, Infinity],
    high: Point = [-Infinity, -Infinity, -Infinity];
  let count = 0;
  for (const mark of c.marks)
    for (const p of mark.pointsMm) {
      count++;
      for (let i = 0; i < 3; i++) {
        low[i] = Math.min(low[i], p[i]);
        high[i] = Math.max(high[i], p[i]);
      }
    }
  return { comment: JSON.parse(feedback(c)), boundsMm: [...low, ...high], count };
}
