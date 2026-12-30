import { Vector3 } from "three";
import { finishShape, type FinishChange } from "./room-material.js";
import { MOST_CUTS, shapeKinds, type FreeShape, type ShapeKind, type ShapeSide } from "./voxel/free-shapes.js";
import { angleFrame, shifted } from "./voxel/frame.js";
import { asRound, changeCut, cutShape, firstShape, layOn, middleOf, roundest, sizeShape } from "./voxel/shape-edit.js";
import type { Block } from "./voxel/studio.js";
import type { Content } from "./workshop-names.js";

// A piece that stands by itself, in an agent's words: the same things as the rows in shape-tools.ts, in metres and degrees.

const metres = (description: string) => ({ type: "number", description }), spot = (description: string) => ({ type: "array", items: { type: "number" }, minItems: 3, maxItems: 3, description });
const whole = (minimum: number, maximum: number, description: string) => ({ type: "integer", minimum, maximum, description });
const object = (properties: object, required: string[], description: string) => ({ type: "object", description, properties, required, additionalProperties: false }) as { type: string };
/** What only a shape takes, besides its place, size, turn, finish, color and surfaces. */
export const shapeFields = {
  shape: { type: "string", enum: shapeKinds, description: "What it is. A wedge rises toward +X before turning, an arch spans its width and one walks through along Z." },
  lean: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2, description: "[forward, sideways] in degrees, about its own X and then its own Z. [0, 0] stands straight." },
  sides: whole(2, 64, "Cylinder and arch: in how many flat pieces the curve is made."),
  taper: whole(0, 100, "Cylinder: width at the top in percent of the foot. 0 is a cone."),
  column: object({ foot: metres("Height."), head: metres("Height."), shaft: whole(20, 100, "Width of the shaft in percent.") }, ["foot", "head"], "Cylinder: a wider foot and head. Both 0: a plain one."),
  opening: { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2, description: "Arch: [width, height] of the opening, metres." },
  top: { type: "string", enum: ["round", "pointed", "flat"], description: "Arch: the top of the opening." },
  rise: metres("Arch: how much of the opening's height is curve. Left out it is a half circle, or as much as fits."),
  filled: { type: "boolean", description: "Arch: whether the wall over it is filled up to a rectangle, or it is a band." },
  layOn: object({ at: spot("A point on the face, [x, y, z] metres."), normal: spot("The way the face looks.") }, ["at", "normal"], "Stands its foot on a face, leaning as the face does. Alone, or with the size and look."),
  cut: object({ at: spot("A point on the cut, [x, y, z] metres."), way: spot("What lies on this side of it goes.") }, ["at", "way"], `Cuts straight through, once more each time, up to ${MOST_CUTS} times.`),
  lastCut: { type: "string", enum: ["other", "remove"], description: "Keep the other side of the last cut, or take the cut back." },
};
const mm = (v: unknown) => Math.round((v as number) * 1000) || 0, m = (v: number) => v / 1000;
const hundredths = (v: unknown) => ((Math.round((v as number) * 100) % 36000) + 36000) % 36000;
const vector = (v: unknown, by = 1) => new Vector3(...(v as [number, number, number])).multiplyScalar(by);

/** The shape an agent asked for, or an old one with what it asked to change. Sizes keep the middle of the foot. */
export function shapeFrom(old: Block | undefined, set: Content, y: number, finish: Block["finish"], paint: (color: unknown) => number): Block {
  const has = (k: string) => set[k] !== undefined, w = has("w") ? mm(set.w) : old?.w ?? 0, d = has("d") ? mm(set.d) : old?.d ?? 0, h = has("h") ? mm(set.h) : old?.h ?? 2000;
  const kind = (set.shape ?? old?.shape?.kind) as ShapeKind, foreign = Object.entries({ sides: ["cylinder", "arch"], taper: ["cylinder"], column: ["cylinder"], opening: ["arch"], top: ["arch"], rise: ["arch"], filled: ["arch"] }).find(([k, of]) => has(k) && !of.includes(kind));
  if (foreign) throw Error(`A ${kind} has no ${foreign[0]}.`);
  if (has("layOn") && ["x", "y", "z", "lean"].some((k) => has(k) && old)) throw Error("Use layOn without x, y, z and lean.");
  let b: Block = old ? sizeShape(old, { w, h, d }) : { type: "shape", x: Math.round(mm(set.x) - w / 2), y, z: Math.round(mm(set.z) - d / 2), w, d, h, thickness: 200, finish, shape: firstShape(kind, { w, h, d }) };
  let s: FreeShape = old && kind !== old.shape!.kind ? { ...firstShape(kind, b), ...(old.shape!.lean ? { lean: old.shape!.lean } : {}) } : { ...b.shape! };
  if (has("sides")) s.sides = set.sides as number;
  if (has("taper")) s.taper = set.taper as number;
  if (has("column")) {
    const { foot, head, shaft } = set.column as Record<string, number>, { base: _, cap: __, shaft: was, ...plain } = s;
    s = foot || head ? { ...plain, base: mm(foot), cap: mm(head), ...((shaft ?? was) === undefined ? {} : { shaft: shaft ?? was }) } : plain;
  }
  if (kind === "arch" && ["opening", "top", "rise"].some(has)) {
    const { rise, ...rest } = s;
    s = { ...rest, ...(has("opening") ? { open: (set.opening as number[]).map(mm) as [number, number] } : {}), ...(has("top") ? { crown: set.top as FreeShape["crown"] } : {}) };
    if (s.crown !== "flat") s.rise = has("rise") ? mm(set.rise) : roundest(s);
    else if (has("rise")) throw Error("A flat top has no rise.");
  }
  if (has("filled")) { if (set.filled) s.fill = true; else delete s.fill; }
  if (has("lean")) s.lean = (set.lean as number[]).map(hundredths) as [number, number];
  b = has("sides") ? { ...b, shape: s } : asRound(b, { ...b, shape: s });
  if (has("finish")) b.finish = set.finish as Block["finish"];
  if (has("color")) { if (set.color === "none") delete b.tint; else b.tint = paint(set.color); }
  if (has("y")) b.y = mm(set.y);
  if (has("x") || has("z")) { const c = middleOf(b); b = shifted(b, has("x") ? mm(set.x) - Math.round(c.x) : 0, has("z") ? mm(set.z) - Math.round(c.z) : 0); }
  if (has("turn")) {
    const c = middleOf(b);
    delete b.frame;
    b.x = Math.round(c.x - b.w / 2); b.z = Math.round(c.z - b.d / 2);
    const frame = angleFrame(b, Math.round((set.turn as number) * 100));
    if (frame) b.frame = frame;
  }
  if (has("layOn")) { const { at, normal } = set.layOn as Content, n = vector(normal); if (n.length() < .001) throw Error("Say which way the face looks."); b = layOn(b, vector(at, 1000), n); }
  if (has("lastCut")) { if (!b.shape!.cuts) throw Error("It has no cut."); b = changeCut(b, set.lastCut as "other" | "remove"); }
  if (has("cut")) { const { at, way } = set.cut as Content, n = vector(way); if (n.length() < .001) throw Error("Say which side of the cut goes."); b = cutShape(b, vector(at, 1000), n); }
  for (const { on, side, color, ...edit } of (set.surfaces ?? []) as ({ on: ShapeSide; side?: string; color?: string } & FinishChange)[]) {
    if (side !== undefined) throw Error("Only a wall takes a side.");
    if (color !== undefined) edit.tint = paint(color);
    for (const k of ["x", "y"] as const) if (edit[k] !== undefined) edit[k] = mm(edit[k]);
    b = finishShape(b, on, edit);
  }
  return b;
}
/** What `look` says of a shape beyond any other piece. `shapeFrom` takes it back as it is, all but the number of cuts. */
export function shownShape({ shape: s }: Block): Content {
  if (!s) return {};
  const signed = (n: number) => (n > 18000 ? n - 36000 : n) / 100;
  return { shape: s.kind, ...(s.lean ? { lean: s.lean.map(signed) } : {}), ...(s.sides ? { sides: s.sides } : {}), ...(s.taper === undefined ? {} : { taper: s.taper }),
    ...(s.base || s.cap ? { column: { foot: m(s.base ?? 0), head: m(s.cap ?? 0), shaft: s.shaft ?? 75 } } : {}),
    ...(s.open ? { opening: s.open.map(m), top: s.crown, ...(s.rise ? { rise: m(s.rise) } : {}), filled: !!s.fill } : {}), ...(s.cuts ? { cutsThrough: s.cuts.length } : {}),
    ...(s.skins ? { surfaces: s.skins.map((k) => ({ on: k.on, finish: k.finish, ...(k.tint === undefined ? {} : { color: "#" + k.tint.toString(16).padStart(6, "0") }), pattern: k.pattern ?? k.cladding ?? "plain", x: m(k.x ?? 0), y: m(k.y ?? 0), turn: k.turn ?? 0, scale: k.scale ?? 100 })) } : {}) };
}
