// Edits of pieces that are fastened to a building (world format 23): what an edit of the building takes with it, letting go,
// and copying a building with what hangs on it. Where a piece stands is worked out in voxel/attach.ts.
import { removeFixture } from "./fx-tools.js";
import { deletePiece, deleteWall } from "./delete-chosen.js";
import { modelBounds, type Asset, type Pose } from "./studio-assets.js";
import type { Model } from "./studio-model.js";
import { carried, Seating, type Seat } from "./voxel/attach.js";
import { maxId, type Fit, type Fix, type Kind } from "./voxel/fastening.js";
import { shifted } from "./voxel/frame.js";
import type { Host } from "./voxel/openings.js";
import type { Studio } from "./voxel/studio.js";

const holds = (s: Studio) => !!s.models?.some((a) => a.poses.some((p) => p.fix));

/** A number no building piece has yet, nor a copy that came without its building. */
export function newId(s: Studio) {
  const used = new Set<number>();
  for (const b of s.blocks) if (b.id) used.add(b.id);
  for (const a of s.models ?? []) for (const p of a.poses) if (p.fix) used.add(p.fix.to);
  let id = 1;
  while (used.has(id)) id++;
  if (id > maxId) throw Error("Too many numbered building pieces.");
  return id;
}

/** Takes copies out, with the paint and particles on them, and keeps every other reference right. */
export function dropCopies(s: Studio, gone: ReadonlySet<Pose>) {
  if (!gone.size || !s.models) return;
  const effects = s.effects ? structuredClone(s.effects) : [];
  const slots = new Map(s.models.map((a) => { let next = 0; return [a.hash, a.poses.map((p) => (gone.has(p) ? -1 : next++))]; }));
  const slot = (e: (typeof effects)[number]) => { const ref = e.studioFace ?? e.studioBody; return ref && slots.get(ref.hash)?.[ref.copy]; };
  // One at a time: taking one out can take others with it.
  for (let i; (i = effects.findIndex((e) => slot(e) === -1)) >= 0; ) removeFixture(effects, i);
  for (const e of effects) { const to = slot(e); if (to !== undefined) (e.studioFace ?? e.studioBody)!.copy = to; }
  if (effects.length) s.effects = effects; else delete s.effects;
  s.models = s.models.map((a) => ({ ...a, poses: a.poses.filter((p) => !gone.has(p)) })).filter((a) => a.poses.length);
  if (!s.models.length) delete s.models;
}

/**
 * After any edit of a layout: what hangs on a building goes on hanging in the same place, and what lost its wall, its room
 * or its opening goes with it. All in the edit's own step, so one Undo brings all of it back. Returns the layout unchanged where
 * nothing is fastened.
 */
export function keepFastened(before: Studio, after: Studio): { studio: Studio; lost: number } {
  if (!holds(after)) return { studio: after.blocks.some((b) => b.id) ? untitled({ ...after }) : after, lost: 0 };
  const was = new Seating(before), now = new Seating(after), gone = new Set<Pose>();
  const same = before.joints === after.joints || JSON.stringify(before.joints) === JSON.stringify(after.joints);
  const still = new Map<number, boolean>();
  const unchanged = (id: number) => {
    let known = still.get(id);
    if (known === undefined) still.set(id, known = same && !!was.block(id) && JSON.stringify(was.block(id)) === JSON.stringify(now.block(id)));
    return known;
  };
  const studio = { ...after, models: after.models!.map((a) => ({ ...a, poses: a.poses.map((p) => {
    if (!p.fix || unchanged(p.fix.to)) return p;
    const fix = carried(was, now, a.model, p);
    if (!fix) gone.add(p);
    return !fix || fix === p.fix ? p : { ...p, fix };
  }) })) };
  dropCopies(studio, gone);
  return { studio: untitled(studio), lost: gone.size };
}
/** A number stays on a building piece only while something hangs on it. */
function untitled(s: Studio) {
  const used = new Set(s.models?.flatMap((a) => a.poses.flatMap((p) => (p.fix ? [p.fix.to] : []))));
  if (s.blocks.some((b) => b.id && !used.has(b.id))) s.blocks = s.blocks.map((b) => { if (!b.id || used.has(b.id)) return b; const { id: _, ...rest } = b; return rest; });
  return s;
}

/** What Delete would take along, by doing it on the side: a piece, one wall of a room, or one opening by its place in the list. */
export type Taking = { index: number; wall?: Host; opening?: number };
export function wouldLose(s: Studio, what: Taking) {
  if (!holds(s) || !s.blocks[what.index]?.id && !s.joints?.some((j) => j.includes(what.index))) return 0;
  const next: Studio = { ...s, blocks: s.blocks.slice(), signs: undefined, decals: undefined, effects: undefined }, b = next.blocks[what.index];
  try {
    if (what.opening !== undefined) {
      const openings = b.openings?.filter((_, i) => i !== what.opening), { openings: _, ...rest } = b;
      next.blocks[what.index] = openings?.length ? { ...rest, openings } : rest;
    } else if (what.wall !== undefined) deleteWall(next, what.index, what.wall);
    else deletePiece(next, what.index);
    return keepFastened(s, next).lost;
  } catch { return 0; }
}
export const pieces = (n: number) => n + (n === 1 ? " piece" : " pieces");
/** "3 pieces hang on this wall", or nothing where nothing does. */
export function hangingWords(n: number, on: string) {
  return n ? pieces(n) + (n === 1 ? " hangs on " : " hang on ") + on : "";
}

/** Ends the hold of a copy: free, standing where it is. A row becomes as many single copies. `ground` as for any free copy, in metres. */
export function letGo(s: Studio, pose: Pose, ground: (x: number, z: number, from: number) => number | null) {
  const asset = s.models?.find((a) => a.poses.includes(pose));
  if (!asset || !pose.fix) return;
  const free = new Seating(s).drawn(asset.model, pose).map((at: Seat): Pose => {
    // Free copies stand on what is below them, so the rest of the way up is their height above it.
    const floor = ground(at.x / 1000, at.z / 1000, at.y / 1000 + 0.08);
    if (floor === null) throw Error("There is no ground under this piece to measure its height from.");
    const lift = at.y - Math.round(floor * 1000);
    return { ...(pose.solid !== undefined ? { solid: pose.solid } : {}), ...(lift ? { liftMm: lift } : {}), x: at.x, y: at.y, z: at.z, yaw: Math.round(at.yaw / 100) % 360, scale: pose.scale };
  });
  if (!free.length) throw Error("This row has no pieces on its wall now.");
  const slot = asset.poses.indexOf(pose);
  // The first keeps the copy's number, for the paint on it. The others go last.
  asset.poses = [...asset.poses.map((p, i) => (i === slot ? free[0] : p)), ...free.slice(1)];
}

/**
 * Copies building pieces with everything fastened to them and the passages between them, moved over the plan. Returns the new
 * pieces' places in the list. Signs, marks and lights are not copied.
 */
export function copyBuilding(s: Studio, indexes: readonly number[], dx: number, dz: number) {
  const list = [...new Set(indexes)], first = s.blocks.length, ids = new Map<number, number>();
  for (const i of list) {
    const { id, ...rest } = structuredClone(s.blocks[i]);
    const copy = shifted(rest, dx, dz);
    if (id) { copy.id = newId(s); ids.set(id, copy.id); }
    s.blocks.push(copy);
  }
  const place = (i: number) => first + list.indexOf(i);
  const between = s.joints?.filter((j) => j.every((i) => list.includes(i)));
  if (between?.length) s.joints = [...s.joints!, ...between.map(([a, b]): [number, number] => [place(a), place(b)])];
  if (ids.size) s.models = s.models?.map((a): Asset => ({ ...a, poses: [...a.poses, ...a.poses.flatMap((p) => {
    const to = p.fix && ids.get(p.fix.to);
    return to ? [{ ...structuredClone(p), fix: { ...p.fix!, to } }] : [];
  })] }));
  return list.map(place);
}

/** Where a model touches when it fits this kind of place: the middle of the side that comes to lie against it. */
export function usualFit(model: Model, on: Kind, front = 0): Fit {
  const { min, max } = modelBounds(model), a = (front * Math.PI) / 180, nx = Math.sin(a), nz = Math.cos(a);
  const cx = (min[0] + max[0]) / 2, cz = (min[2] + max[2]) / 2, deep = (Math.abs(nx) * (max[0] - min[0]) + Math.abs(nz) * (max[2] - min[2])) / 2;
  const back = on === "wall" || on === "corner" || on === "edge" ? deep : 0;
  const y = on === "ceiling" ? max[1] : on === "wall" ? (min[1] + max[1]) / 2 : min[1];
  return { on, x: Math.round(cx - nx * back) || 0, y: Math.round(y) || 0, z: Math.round(cz - nz * back) || 0, front };
}

/** Fastens a new copy. Gives the building piece its number. The place comes from `snap`. */
export function fasten(s: Studio, index: number, fix: Fix, seats: Seat[], scale: number): { studio: Studio; pose: Pose } {
  const b = s.blocks[index], to = b.id ?? newId(s), blocks = b.id ? s.blocks : s.blocks.map((o, i) => (i === index ? { ...o, id: to } : o));
  const at = seats[seats.length >> 1];
  return { studio: { ...s, blocks }, pose: { x: at.x, y: at.y, z: at.z, yaw: Math.round(at.yaw / 100) % 360, scale, fix: { ...fix, to } } };
}
