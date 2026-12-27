import * as T from "three";
import { baseColor } from "./appearance-tools.js";
import { original, type Paint } from "./catalog.js";
import type { Part } from "./voxel/architecture.js";
import { walls, type Host } from "./voxel/openings.js";
import { basis, isFlat, patternAt, skinOf, wallSlots, worldBasis, type Basis, type Flat, type Side, type Skin } from "./voxel/skins.js";
import { knots, type Solid } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

// How a material on one wall reaches the screen: every face that has one names a row of a small table. The vertex shader
// reads that row and hands the pattern's coordinates, the color and the kind of finish to the same varyings as before. So
// the pixel's work stays the same and there is no draw call more. A world without such a wall keeps the program it always had.

/** Three pixels a row: the pattern's two coordinates as sums of X, Y, Z and 1, then color and kind. */
const rowsInLine = 64, width = rowsInLine * 3;
/** Kinds are 8 a material, counted from the gray brush on: an old world's 0–15 stay what they were. */
const gray = wallSlots.indexOf("gray"), many = wallSlots.length;
export const kindOf = (k: Skin) =>
  8 * ((wallSlots.indexOf(k.finish) - gray + many) % many) + (k.cladding ? { boards: 3, stone: 4, panels: 5 }[k.cladding] : k.finish === "gray" || k.finish === "orange" ? 0 : 1);
export const slotGLSL = `int coatSlot=int(surfaceKind*.125+.0625)+${gray};
        if(coatSlot>${many - 1})coatSlot-=${many};`;
/** After `coord`, `axis` and `surfaceKind` are set as ever. `row` is the face's own number, 0 for the room's material. */
export const skinPars = (boxes: boolean) => `uniform highp sampler2D skinRows;
  ${boxes ? "attribute vec3 skinUp,skinDown;" : "attribute float skinRow;"}
`;
export const skinVertex = (boxes: boolean) => `
        float skin=${boxes ? "dot(normal.x+normal.y+normal.z>0.?skinUp:skinDown,abs(normal))" : "skinRow"};
        if(skin>.5){
          int row=int(skin+.5);
          ivec2 at=ivec2((row%${rowsInLine})*3,row/${rowsInLine});
          vec4 here=vec4(coord,1.),look=texelFetch(skinRows,at+ivec2(2,0),0);
          coord=vec3(dot(texelFetch(skinRows,at,0),here),dot(texelFetch(skinRows,at+ivec2(1,0),0),here),0.);
          axis=vec3(0.,0.,1.);
          surfaceKind=look.a;
          #if defined(USE_COLOR)||defined(USE_COLOR_ALPHA)||defined(USE_INSTANCING_COLOR)
          vColor.rgb=look.rgb;
          #endif
        }`;

/** The table on the graphics card, one for all buildings. */
export class SkinTable {
  readonly uniforms = { skinRows: { value: this.sheet(1) } };
  /** Whether this world has such a wall. The materials that ask get another program with it (see gridMaterial). */
  on = false;
  readonly users: T.Material[] = [];
  private sheet(lines: number) {
    return new T.DataTexture(new Float32Array(width * lines * 4), width, lines, T.RGBAFormat, T.FloatType);
  }
  install(rows?: SkinRows) {
    const { skinRows } = this.uniforms, on = !!rows && rows.count > 1;
    if (on !== this.on) {
      this.on = on;
      for (const m of this.users) m.needsUpdate = true;
    }
    if (!on) return;
    const lines = Math.ceil(rows!.count / rowsInLine);
    if (skinRows.value.image.height < lines) {
      skinRows.value.dispose();
      skinRows.value = this.sheet(2 ** Math.ceil(Math.log2(lines)));
    }
    (skinRows.value.image.data as Float32Array).set(rows!.data);
    skinRows.value.needsUpdate = true;
  }
  get bytes() { return this.uniforms.skinRows.value.image.data!.byteLength; }
}

/** The rows of one build. Row 0 stays empty: it means the room's own material. */
export class SkinRows {
  readonly data: number[] = new Array(12).fill(0);
  get count() { return this.data.length / 12; }
  private readonly color = new T.Color();
  constructor(private readonly paint: Paint = original) {}
  /** `u` and `v` are the face's own millimetres, each as a sum of X, Y, Z in metres and 1. */
  add(k: Skin, u: Sum, v: Sum) {
    if (this.count > 65535) return 0;
    // The placing is a straight sum itself, so three points say all of it.
    const o = patternAt(k, [0, 0]), a = patternAt(k, [1, 0]), b = patternAt(k, [0, 1]);
    for (const i of [0, 1] as const) for (let j = 0; j < 4; j++) this.data.push((a[i] - o[i]) * u[j]! + (b[i] - o[i]) * v[j]! + (j === 3 ? o[i] : 0));
    this.color.setHex(k.tint ?? baseColor(this.paint, k.finish));
    this.data.push(this.color.r, this.color.g, this.color.b, kindOf(k));
    return this.count - 1;
  }
}
type Sum = readonly [number, number, number, number];
const sum = (k: Basis, x: number, y: number, z: number): Sum => [x * 1000, y * 1000, z * 1000, -(x * k.origin[0] + y * k.origin[1] + z * k.origin[2])];
const plus = (a: Sum, b: Sum, s: number): Sum => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2], a[3] + s * b[3]];

/** What one block's colors depend on beyond its own list. Empty for a world without such a wall, so its key stays as it was. */
export function skinColors(s: Studio) {
  const used = new Set(s.blocks.flatMap((b) => b.skins?.map((k) => k.finish) ?? []));
  return [...used].map((slot) => baseColor(s.paint ?? original, slot));
}

const opposite: Record<string, Host> = { "+X": "-X", "-X": "+X", "+Z": "-Z", "-Z": "+Z" };
/** How far the panel of a ceiling with a material hangs below the roof slab, in mm. */
const panel = 10;

/** One room's faces. Boxes are measured in the building's own plan, traced walls in the world, as each is drawn. */
export class RoomSkins {
  private readonly made = new Map<string, number>();
  constructor(private readonly b: Block, private readonly rows: SkinRows) {}
  private basis(on: Host | Flat, side?: Side) { return this.b.sketch ? worldBasis(this.b, on, side) : basis(this.b, on, side); }
  /** The row of a whole face, 0 where the room's own material shows. */
  face(on: Host | Flat, side?: Side) {
    const k = skinOf(this.b, on, side);
    if (!k) return 0;
    return this.once(on + (side ?? ""), () => {
      const f = this.basis(on, side);
      return this.rows.add(k, sum(f, f.right[0], 0, f.right[1]), sum(f, ...f.up));
    });
  }
  /**
   * The inside of an opening and the free end of a wall go with the outside, and its pattern is folded round their edge.
   * `along` faces right (1) or left (-1), `up` faces up or down.
   */
  reveal(on: Host, along: number, up = 0) {
    const k = skinOf(this.b, on, "out");
    if (!k || (!along && !up)) return 0;
    return this.once([on, along, up].join("|"), () => {
      const f = this.basis(on, "out"), { out } = f, b = this.b, t = typeof on === "number" ? b.thickness / 2 : on === "+X" ? b.w : on === "+Z" ? b.d : 0;
      const deep = plus(sum(f, -out[0], 0, -out[1]), [0, 0, 0, t], 1);
      return this.rows.add(k, plus(sum(f, f.right[0], 0, f.right[1]), deep, along), plus(sum(f, ...f.up), deep, up));
    });
  }
  private once(key: string, make: () => number) {
    let n = this.made.get(key);
    if (n === undefined) this.made.set(key, (n = make()));
    return n;
  }
  /** The six faces of one box of a rectangular room, +X +Y +Z and then -X -Y -Z. */
  box(p: Part, out: number[]) {
    const b = this.b, t = b.thickness;
    out.fill(0);
    if (p.detail) return out;
    if (p.support) {
      if ((b.cuts && p.y < b.y && p.y + p.h <= b.y && !p.ramp) || (p.y + p.h === b.y && p.x === b.x && p.z === b.z && p.w === b.w && p.d === b.d)) out[1] = this.face("floor");
      return out;
    }
    if (p.y >= b.y + b.h) { out[4] = this.face("ceiling"); return out; }
    const at = { "+X": p.x + p.w === b.x + b.w, "-X": p.x === b.x, "+Z": p.z + p.d === b.z + b.d, "-Z": p.z === b.z } as Record<string, boolean>;
    const on = walls.find((w) => {
      const span = w.endsWith("X") ? p.w : p.d;
      return at[w] && (span === t || b.cuts && span < t) && !b.gone?.includes(w);
    });
    if (!on || p.y < b.y) return out;
    const { right } = basis(b, on, "out");
    walls.forEach((w) => {
      const s = w[0] === "+" ? 1 : -1, x = w.endsWith("X");
      out[(x ? 0 : 2) + (s > 0 ? 0 : 3)] = at[w] && !b.gone?.includes(w) ? this.face(w, "out")
        : w === opposite[on as string] ? this.face(on, "in") : this.reveal(on, s * right[x ? 0 : 1]);
    });
    out[1] = this.reveal(on, 0, 1);
    out[4] = this.reveal(on, 0, -1);
    return out;
  }
  /** The one box a covered room is from far away. */
  shell(out: number[]) {
    out.fill(0);
    walls.forEach((w) => { out[(w.endsWith("X") ? 0 : 2) + (w[0] === "+" ? 0 : 3)] = this.face(w, "out"); });
    return out;
  }
  /** One side of a part of a traced room, by the way it faces. */
  side(solid: Solid, nx: number, nz: number) {
    if (solid.wall === undefined) return 0;
    const { out, right } = this.basis(solid.wall, "out"), facing = nx * out[0] + nz * out[1], along = nx * right[0] + nz * right[1];
    return facing > 0.9 ? this.face(solid.wall, "out") : facing < -0.9 ? this.face(solid.wall, "in") : Math.abs(along) > 0.9 ? this.reveal(solid.wall, Math.sign(along)) : 0;
  }
  cap(solid: Solid, top: boolean) {
    if (solid.wall !== undefined) return this.reveal(solid.wall, 0, top ? 1 : -1);
    return top ? (solid.role === "foundation" ? this.face("floor") : 0) : solid.role === "roof" ? this.face("ceiling") : 0;
  }
}
/**
 * The roof slab is drawn with the roofs, which have no materials. A ceiling with one is a thin panel under it, drawn by the
 * box that the slab leaves unused here.
 */
export function ceilingPanel(b: Block): Part {
  const inset = (w: Host) => (b.gone?.includes(w) ? panel : b.thickness);
  const x = b.x + inset("-X"), z = b.z + inset("-Z");
  return { x, z, y: b.y + b.h - panel, w: b.x + b.w - inset("+X") - x, d: b.z + b.d - inset("+Z") - z, h: panel };
}
export const hasCeiling = (b: Block) => !!b.roof && !b.sketch && !!skinOf(b, "ceiling");
