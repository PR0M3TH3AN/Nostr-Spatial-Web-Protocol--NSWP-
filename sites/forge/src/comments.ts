// What a comment is, and its form as a review file. Where comments are kept is in comment-book.ts. Neither is part of the playable recipe.
import { validId } from "./library.js";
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
export const limits = { marks: 12, points: 384, text: 500, chars: 240000 };
/** The words of a comment that is only lines or a pin. */
export const DRAWING_ONLY = "Drawing only";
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
  /** What was pointed at, only where the Forge knew it. It stays on this device and in what goes to an agent, not in a review. */
  object?: { name: string; id?: string };
}
const point = (p: unknown): p is Point =>
  Array.isArray(p) && p.length === 3 && p.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= 1000000);
const numbers = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(Number.isFinite);
const word = (s: unknown, most: number) => typeof s === "string" && s.length > 0 && s.length <= most;
export function validComment(c: Comment, root: string, world: string | null) {
  return (
    !!c &&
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
    ) &&
    (c.object === undefined ||
      (!!c.object && word(c.object.name, 80) && (c.object.id === undefined || word(c.object.id, 80))))
  );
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

// An attachment is untrusted input. Bound it before computing geometry or reporting the author's text.
export function fromFeedback(raw: string): Comment {
  if (raw.length > limits.chars) throw Error("Feedback too large.");
  const record = JSON.parse(raw);
  const ink = (Object.keys(inks) as Ink[]).find((k) => "#" + inks[k].toString(16).padStart(6, "0") === record?.color);
  const c: Comment = { ...record, ink };
  delete c.object;
  if (
    record?.type !== "forge-review" ||
    record.version !== 1 ||
    record.frame !== "recipe-mm-y-up" ||
    !isHex64(c.root) ||
    !(c.world === null || validId(c.world)) ||
    !validComment(c, c.root, c.world) ||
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
