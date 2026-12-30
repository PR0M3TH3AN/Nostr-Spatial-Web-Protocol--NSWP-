import { corners } from "./voxel/face-edit.js";
import { toPlan } from "./voxel/frame.js";
import { limits, type CutSkin, type FaceCut } from "./voxel/face-cuts.js";
import { seam } from "./voxel/joints.js";
import { coated } from "./voxel/shape-dots.js";
import { front, hosts, type Host } from "./voxel/openings.js";
import { basis, beside, isFlat, ownSkin, placing, placingLimits, putSkin, skinOf, type Flat, type Placing, type Side, type Skin } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";
import type { ShapeSide } from "./voxel/free-shapes.js";
import { coatShape } from "./voxel/shape-edit.js";
import { entranceSizes, wallMaterials } from "./new-kinds.js";

export type Surface = Host | Flat;
export type Target = { on: Surface; side?: Side | "both" };
export type FinishChange = Placing & {
  tint?: number;
  finish?: Skin["finish"];
  pattern?: Skin["cladding"] | "plain";
  lineUp?: boolean;
  reset?: boolean;
};

/** The contact is in world metres. Use the centre line of the actual wall, including on a turned trace. */
export function touched(b: Block, hit: { x: number; y: number; z: number }, wall?: Host): Target | undefined {
  if (b.type !== "room") return;
  const above = hit.y * 1000 - b.y;
  if (Math.abs(above) < 1) return { on: "floor" };
  if (wall === undefined) return b.roof && Math.abs(above - b.h) < 1 ? { on: "ceiling" } : undefined;
  const [x, z] = corners(b)[hosts(b).indexOf(wall)];
  const p = toPlan(b.frame, hit.x * 1000, hit.z * 1000, true), [dx, dz] = basis(b, wall).out;
  return { on: wall, side: (p.x - x) * dx + (p.z - z) * dz > 0 ? "out" : "in" };
}

export function sidesOf({ on, side }: Target): (Side | undefined)[] {
  return isFlat(on) ? [undefined] : side === "both" ? ["out", "in"] : [side];
}

/** Show the source before applying it. When already aligned, offer the next adjoining face. */
export function neighbor(s: Studio, index: number, on: Surface, side?: Side) {
  const all = beside(s, index, on, side), now = skinOf(s.blocks[index], on, side);
  if (!all.length) return;
  const match = now ? all.findIndex(n => JSON.stringify(placing(now, true)) === JSON.stringify(n.placing)) : -1;
  return all[(match + 1) % all.length];
}

/** A material after a change. */
export function finished<K extends Omit<Skin, "on" | "side">>(from: K, edit: FinishChange): K {
  const { x, y, turn, scale, ...look } = from, k = { ...look, ...placing({ x, y, turn, scale, ...edit }, true) } as K;
  if (edit.finish) { k.finish = edit.finish; delete k.tint; }
  if (edit.tint !== undefined) k.tint = edit.tint;
  if (edit.pattern) {
    delete k.pattern;
    delete k.joint;
    // Another material, so there is nothing to go on from: it begins at the face's own corner.
    if (Math.max(Math.abs(k.x ?? 0), Math.abs(k.y ?? 0)) > placingLimits.x[1]) { delete k.x; delete k.y; }
  }
  if (edit.pattern === "plain") delete k.cladding;
  else if (edit.pattern) k.cladding = edit.pattern;
  return k;
}

/** The inner sides or the front of a shape, and what they have until they get a material of their own: the wall's. */
export type CutPart = CutSkin["on"];
export const cutSkin = (b: Block, c: FaceCut, part: CutPart): Omit<Skin, "on" | "side"> => {
  const own = c.skins?.find(k => k.on === part);
  if (own) { const { on: _, ...look } = own; return look; }
  const { on: _on, side: _side, x: _x, y: _y, turn: _turn, ...look } = ownSkin(b, c.on, isFlat(c.on as Surface) ? undefined : "in");
  return look;
};
export function finishCut(b: Block, c: FaceCut, part: CutPart, edit: FinishChange): FaceCut {
  if (edit.lineUp) throw Error("A shape's material can't be lined up with a wall.");
  if (edit.reset && Object.keys(edit).length > 1) throw Error("Reset a surface on its own.");
  if (part === "front" && c.depth === -limits(b, c.on).thickness) throw Error("A hole has only its inner sides.");
  placing(edit);
  return coated(c, part, edit.reset ? undefined : finished(cutSkin(b, c, part), edit));
}

/** One side of a piece that stands by itself. */
export function finishShape(b: Block, on: ShapeSide, edit: FinishChange): Block {
  if (edit.lineUp) throw Error("A shape's material can't be lined up with a wall.");
  if (edit.reset && Object.keys(edit).length > 1) throw Error("Reset a surface on its own.");
  placing(edit);
  if (edit.reset) return coatShape(b, on);
  const now = b.shape!.skins?.find((k) => k.on === on) ?? { finish: b.finish, ...(b.tint === undefined ? {} : { tint: b.tint }), ...(b.cladding ? { cladding: b.cladding } : {}), ...b.look };
  const { on: _, ...coat } = { on, ...finished(now as Omit<Skin, "on" | "side">, edit) };
  return coatShape(b, on, coat);
}

/** Resolve a single request on the caller's draft. Only the finished numbers travel to another builder. */
export function finishFace(s: Studio, index: number, target: Target, edit: FinishChange) {
  const b = s.blocks[index], { on, side } = target;
  if (!wallMaterials.open || b.type !== "room") throw Error("Choose a room first.");
  if (isFlat(on)) {
    if (side !== undefined) throw Error("Only a wall takes a side.");
    if (on === "ceiling" && !b.roof) throw Error("Cover the room first.");
  } else if (!hosts(b).includes(on) || b.gone?.includes(on) || !side) throw Error("Choose a standing wall and a side.");
  if (edit.reset && Object.keys(edit).length > 1) throw Error("Reset a surface on its own.");
  if (edit.lineUp && Object.keys(edit).length > 1) throw Error("Line up a surface on its own.");
  // What somebody asks for keeps to the limits. What a face has from its room may lie further off, and stays there.
  placing(edit);
  let changed = false;
  for (const which of sidesOf(target)) {
    let k: Skin = ownSkin(b, on, which);
    if (edit.lineUp) {
      const next = neighbor(s, index, on, which);
      if (!next) continue;
      const { x, y, turn, scale, ...look } = skinOf(b, on, which) ?? next.skin;
      k = { ...look, on, ...(which ? { side: which } : {}), ...next.placing };
    } else k = finished(k, edit);
    putSkin(b, on, which, edit.reset ? undefined : k);
    changed = true;
  }
  if (!changed) throw Error(isFlat(on) ? "Give the room beside it a material there first." : "Give the wall beside it a material of its own first.");
}

export function ownEntrance(s: Studio, index: number) {
  const b = s.blocks[index], w = front(b);
  return entranceSizes.open && b.type === "room" && !b.gone?.includes(w) &&
    !s.joints?.some(pair => pair.includes(index) && seam(b, s.blocks[pair[0] === index ? pair[1] : pair[0]])?.face === w);
}

export function sizeEntrance(s: Studio, index: number, size: Pick<Block, "doorWidth" | "doorHeight" | "doorTop" | "doorRise">) {
  if (!ownEntrance(s, index)) throw Error("Choose a room with its own entrance. Shared passages keep their size.");
  Object.assign(s.blocks[index], size);
}
