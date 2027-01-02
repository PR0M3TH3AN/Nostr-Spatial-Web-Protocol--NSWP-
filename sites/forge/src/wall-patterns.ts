import type { Material } from "three";
import { slots, textures, type Finishes } from "./environment.js";

// Bits 0..12 match the k.x values written to the finish table. Even a wall
// out of view may pick a land or road finish through a face assignment.
export const wallImage = 1 << textures.indexOf("image");
export const wallWarp = 1 << 13, wallOctave = 1 << 14, wallStack = 1 << 15;
export const allPatterns = 0xffff;

export function wallMask(p: Finishes) {
  const list = p.finishes;
  if (!list || textures.length !== 13 || Object.keys(list).some(k => !slots.some(s => s === k))) return allPatterns;
  let mask = 1; // grain is the default, including for slots with just a tint
  for (const slot of slots) {
    const f = list[slot];
    if (f === undefined) continue;
    if (!f || typeof f !== "object" || Array.isArray(f)) return allPatterns;
    const i = textures.indexOf(f.pattern ?? "grain");
    if (i < 0 || !Number.isFinite(f.warp ?? 0) || !Number.isFinite(f.octave ?? 0)) return allPatterns;
    mask |= 1 << i;
    if ((f.warp ?? 0) > 0) mask |= wallWarp;
    if ((f.octave ?? 0) > 0) mask |= wallOctave;
    // Match MaterialAtlas.apply, including layers whose bake is in flight.
    if (f.layers !== undefined) {
      if (!Array.isArray(f.layers)) return allPatterns;
      for (const layer of f.layers) {
        if (!layer || !Number.isFinite(layer.opacity)) return allPatterns;
        if (!layer.off && layer.opacity) mask |= wallStack;
      }
    }
  }
  return mask;
}

/** One budget per CoatingShader, shared by boxes, sketches and nearby walls.
 * The generic path handles late edits without evicting a known program. */
export class WallPatterns {
  private current = allPatterns;
  private readonly known = new Set<number>();
  private readonly users = new Map<Material, { own: boolean }>();
  register(material: Material, skins: { own: boolean }) {
    this.users.set(material, skins);
    material.addEventListener("dispose", () => this.users.delete(material));
    this.define(material);
  }
  mask(skins: { own: boolean } | undefined, defines: Material["defines"]) {
    // A staged copy may still be compiling a previous palette. Read the
    // mask from the same defines Three used to name that program.
    const mask = defines?.FG_WALL_PATTERNS;
    return skins?.own === false && typeof mask === "number" && this.known.has(mask) ? mask : allPatterns;
  }
  // Like LightPrograms, use a define for Three's program key. Preparation
  // copies inherit it, and the existing skin key still chooses ownPattern.
  private define(m: Material) {
    const defines = { ...m.defines };
    if (this.current === allPatterns) delete defines.FG_WALL_PATTERNS;
    else defines.FG_WALL_PATTERNS = this.current;
    m.defines = Object.keys(defines).length ? defines : undefined;
  }
  apply(p: Finishes, detailed: boolean) {
    // With no finishes, coatOn is false. Keep the current program through
    // the reset so clearing the palette costs no compilation. The ordinary
    // grid already has a program for its default grain.
    if (p.finishes === undefined) return;
    let mask = wallMask(p);
    if (!detailed && mask === 1) mask = allPatterns;
    if (mask !== allPatterns && !this.known.has(mask)) {
      if (this.known.size < 4) this.known.add(mask);
      else mask = allPatterns;
    }
    if (mask === this.current) return;
    this.current = mask;
    for (const [m, skins] of this.users) {
      this.define(m);
      // A change to own itself already invalidates the grid via SkinTable.
      if (!skins.own) m.needsUpdate = true;
    }
  }
}
