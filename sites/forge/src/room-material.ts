import { corners } from "./voxel/face-edit.js";
import { toPlan } from "./voxel/frame.js";
import { seam } from "./voxel/joints.js";
import { front, hosts, type Host } from "./voxel/openings.js";
import { basis, beside, isFlat, ownSkin, patterns, placing, placingLimits, putSkin, skinOf, type Flat, type Look, type Pattern, type Placing, type Side, type Skin } from "./voxel/skins.js";
import type { Block, Studio } from "./voxel/studio.js";
import { entranceSizes, ownLooks, wallMaterials } from "./new-kinds.js";

export type Surface = Host | Flat;
export type Target = { on: Surface; side?: Side | "both" };
export type FinishChange = Placing & {
  tint?: number;
  finish?: Skin["finish"];
  pattern?: Skin["cladding"] | "plain" | Pattern;
  /** The color between the bricks. "none": a darker shade of the color again. */
  joint?: number | "none";
  lineUp?: boolean;
  reset?: boolean;
};

/** What a building piece is in when Boards, Stone or Panels is chosen for it, and in brick. Nobody chose these colors themselves. */
export const claddingColors = { boards: 0xb78a61, stone: 0xa59e93, panels: 0x788795 } as const;
export const brickStart = { tint: 0x9a4f3a, joint: 0xcfc6b8, /** A brick 25 cm wide and 12.5 high. */ scale: 50 } as const;
const given = (tint?: number) => tint === undefined || tint === brickStart.tint || (Object.values(claddingColors) as number[]).includes(tint);
export const isOwn = (p: unknown): p is Pattern => patterns.includes(p as Pattern);
const closed = "Patterns for a single piece come with the next update.";
/** Another pattern: brick begins in brick's colors and size, and takes them along again when it goes. What somebody chose stays. */
function begin(k: { tint?: number; joint?: number; scale?: number }, was: Pattern | undefined, next?: Pattern) {
  if (given(k.tint)) { if (next === "brick") k.tint = brickStart.tint; else delete k.tint; }
  for (const key of ["joint", "scale"] as const) {
    if (next === "brick") k[key] ??= brickStart[key];
    else if (was === "brick" && k[key] === brickStart[key]) delete k[key];
  }
}
export type LookChange = Placing & { pattern?: Pattern | "none"; joint?: number | "none" };
/** Changes the pattern of a whole piece, on the caller's own copy of it. Only the finished numbers travel to another builder. */
export function finishPiece(b: Block, edit: LookChange) {
  const { pattern, joint, ...lies } = edit;
  if (pattern !== "none" && !ownLooks.open) throw Error(closed);
  placing(lies);
  if (pattern === "none") {
    if (joint !== undefined || Object.keys(lies).length) throw Error("A piece without a pattern has nothing to place.");
    if (b.look && given(b.tint)) delete b.tint;
    delete b.look;
    return;
  }
  const kind = pattern ?? b.look?.pattern;
  if (!kind) throw Error("Choose a pattern first.");
  const { pattern: was, ...now } = b.look ?? ({} as Partial<Look>), next: Partial<Look> & { tint?: number } = { ...now, ...(b.tint === undefined ? {} : { tint: b.tint }) };
  if (kind !== was) begin(next, was, kind);
  if (joint === "none") delete next.joint;
  else if (joint !== undefined) next.joint = joint;
  delete b.cladding;
  if (next.tint === undefined) delete b.tint; else b.tint = next.tint;
  b.look = { pattern: kind, ...(next.joint === undefined ? {} : { joint: next.joint }), ...placing({ x: next.x, y: next.y, turn: next.turn, scale: next.scale, ...lies }) };
}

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
    let k = ownSkin(b, on, which);
    if (edit.lineUp) {
      const next = neighbor(s, index, on, which);
      if (!next) continue;
      const { x, y, turn, scale, ...look } = skinOf(b, on, which) ?? next.skin;
      k = { ...look, on, ...(which ? { side: which } : {}), ...next.placing };
    } else {
      const { x, y, turn, scale, ...look } = k;
      k = { ...look, ...placing({ x, y, turn, scale, ...edit }, true) };
      if (edit.finish) { k.finish = edit.finish; delete k.tint; }
      if (edit.tint !== undefined) k.tint = edit.tint;
      if (edit.pattern) {
        const was = k.pattern, own = isOwn(edit.pattern) ? edit.pattern : undefined;
        if (own && !ownLooks.open) throw Error(closed);
        if (own !== was) {
          const { tint, scale } = edit;
          begin(k, was, own);
          if (tint !== undefined) k.tint = tint;
          if (scale !== undefined) Object.assign(k, { scale: undefined }, placing({ scale }));
          if (k.scale === undefined) delete k.scale;
        }
        if (own) { k.pattern = own; delete k.cladding; }
        else { delete k.pattern; delete k.joint; }
        // Another material, so there is nothing to go on from: it begins at the face's own corner.
        if (Math.max(Math.abs(k.x ?? 0), Math.abs(k.y ?? 0)) > placingLimits.x[1]) { delete k.x; delete k.y; }
      }
      if (edit.pattern === "plain") delete k.cladding;
      else if (edit.pattern && !isOwn(edit.pattern)) k.cladding = edit.pattern;
      if (edit.joint !== undefined) {
        if (!k.pattern) throw Error("Only a pattern has a color between its parts. Choose a pattern first.");
        if (edit.joint === "none") delete k.joint; else k.joint = edit.joint;
      }
    }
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

export function sizeEntrance(s: Studio, index: number, size: Pick<Block, "doorWidth" | "doorHeight">) {
  if (!ownEntrance(s, index)) throw Error("Choose a room with its own entrance. Shared passages keep their size.");
  Object.assign(s.blocks[index], size);
}

/** The reach of one of a pattern's sliders. A place in the world can be hundreds of metres: its slider covers a few around where it lies. */
export function slideRange(key: "x" | "y" | "turn" | "scale", reach: number, value: () => number) {
  const [low, high] = placingLimits[key];
  return {
    high: () => (reach ? Math.min(high, Math.max(0, Math.ceil(value() / reach) * reach) + reach) : high),
    low: () => (reach ? Math.max(low, Math.min(0, Math.floor(value() / reach) * reach) - reach) : low),
  };
}
/** A color as it is drawn at two fifths of its light: what shows between the bricks where nobody chose another color (skin-draw.ts). */
export const shade = (color: number) => [16, 8, 0].reduce((all, at) => {
  const c = ((color >> at) & 255) / 255, light = 0.4 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return all | (Math.round(255 * (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055)) << at);
}, 0);
