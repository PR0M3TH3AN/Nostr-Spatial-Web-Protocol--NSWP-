// What the hand has drawn is the finished ground. A piece made while a stroke was drawn is kept when the hand lets go, if
// nothing that came later reaches it. test/drawn.test.ts holds that making it again gives the same ground to the last bit.
import { strokeBox } from "./field.js";
import { pieceHalo, solid, type Tile } from "./residency.js";
import type { Recipe, Stroke } from "./recipe.js";

type Ground = Pick<Recipe, "edits" | "studio" | "terrain">;
/** Of which ground a piece was made: the world with the strokes before, and the one in the hand with the points it had. */
export type Drawn = { base: Ground; stroke: Stroke };

/** Whether any part of this path from point `from` on reaches the piece, its normals or its seams. A stroke on the land in any height: it lifts all that is there. */
function reaches(tile: Tile, s: Stroke, from = 0) {
  // As far as `previewTiles` looks: what a later part of the line reaches was asked for again with it.
  const halo = pieceHalo(tile, s), low = tile.cy * tile.span * 1000 - halo, tall = tile.span * 1000 + 2 * halo, layered = !s.profile && solid(tile), x = tile.x * 1000 - halo, z = tile.z * 1000 - halo, side = tile.span * 1000 + 2 * halo;
  const last = s.pointsMm.length - 1;
  for (let i = Math.min(Math.max(0, from), last); i <= last; i++) {
    const b = strokeBox({ ...s, pointsMm: s.pointsMm.slice(i, i + 2) });
    if (b[0] <= x + side && b[3] >= x && b[2] <= z + side && b[5] >= z && !(layered && (b[1] > low + tall || b[4] < low))) return true;
  }
  return false;
}

/** Whether the piece is what these strokes make of it. `pierced`: a tunnel may run through it, and any hill drawn since could lift that. */
export function stillRight({ base, stroke }: Drawn, tile: Tile, world: Ground, pierced = false): boolean {
  // A road painted, a bank or a sea changed meanwhile, here or by somebody else: the piece carries the old one.
  if (world.studio !== base.studio || world.terrain !== base.terrain) return false;
  const edits = world.edits, n = base.edits.length, now = edits[n];
  // A stroke stays the same object for as long as it is part of the world, so the last one stands for all before it.
  if (!now || now.id !== stroke.id || (n && edits[n - 1] !== base.edits[n - 1])) return false;
  if (pierced && edits.slice(n).some((s) => s.profile)) return false;
  // A streamed stroke can be resampled at identical coordinates after the
  // detail loads. Never retain a piece drawn with the old surface.
  if (now.skin || stroke.skin) {
    if (!now.skin || !stroke.skin) return false;
    for (const [i,patch] of stroke.skin.patches.entries()) {
      const saved=now.skin.patches[i];
      if(!saved || (patch!==saved && patch.some((v,j)=>saved[j]!==v)))return false;
    }
  }
  const was = stroke.pointsMm, is = now.pointsMm;
  let same = 0;
  while (same < was.length && same < is.length && was[same]!.every((v, k) => v === is[same]![k])) same++;
  if (!same) return false;
  // The end of a ridge can move while it is drawn: both the way it had and the way it has.
  if (same < was.length && reaches(tile, stroke, same - 1)) return false;
  if (same < is.length && reaches(tile, now, same - 1)) return false;
  return edits.slice(n + 1).every((s) => !reaches(tile, s));
}
