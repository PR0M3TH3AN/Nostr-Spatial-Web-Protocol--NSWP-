import * as T from "three";
import { baseColor } from "./appearance-tools.js";
import { original, type Paint } from "./catalog.js";
import type { BoxPart } from "./voxel/architecture.js";
import type { Host } from "./voxel/openings.js";
import { ownSkins, patterns, skinOf, wallSlots, type Skin } from "./voxel/skins.js";
import { Rows } from "./voxel/skin-rows.js";
import type { Block, Studio } from "./voxel/studio.js";
export { RoomSkins } from "./voxel/skin-rows.js";

// How a material on one wall reaches the screen: every face that has one names a row of a small table. The vertex shader
// reads that row and hands the pattern's coordinates, the color and the kind of finish to the same varyings as before. So
// the pixel's work stays the same and there is no draw call more. A world without such a wall keeps the program it always had.

/** Three pixels a row: the pattern's two coordinates as sums of X, Y, Z and 1, then color and kind. */
const rowsInLine = 64, width = rowsInLine * 3;
/** Kinds are 8 a material, counted from the gray brush on: an old world's 0–15 stay what they were. */
const gray = wallSlots.indexOf("gray"), many = wallSlots.length;
export const kindOf = (k: Skin) =>
  8 * ((wallSlots.indexOf(k.finish) - gray + many) % many) + (k.cladding ? { boards: 3, stone: 4, panels: 5 }[k.cladding] : !k.pattern && (k.finish === "gray" || k.finish === "orange") ? 0 : 1);
export const slotGLSL = `int coatSlot=int(surfaceKind*.125+.0625)+${gray};
        if(coatSlot>${many - 1})coatSlot-=${many};`;
/** After `coord`, `axis` and `surfaceKind` are set as ever. `row` is the face's own number, 0 for the room's material. */
export const skinPars = (boxes: boolean) => `uniform highp sampler2D skinRows;
  ${boxes ? "attribute vec3 skinUp,skinDown;" : "attribute float skinRow;"}
`;
export const skinVertex = (boxes: boolean, own = false) => `
        ${own ? "ownLook=vec4(0.);" : ""}
        float skin=${boxes ? "dot(normal.x+normal.y+normal.z>0.?skinUp:skinDown,abs(normal))" : "skinRow"};
        if(skin>.5){
          int row=int(skin+.5);
          ivec2 at=ivec2((row%${rowsInLine})*3,row/${rowsInLine});
          vec4 here=vec4(coord,1.),look=texelFetch(skinRows,at+ivec2(2,0),0);
          coord=vec3(dot(texelFetch(skinRows,at,0),here),dot(texelFetch(skinRows,at+ivec2(1,0),0),here),0.);
          axis=vec3(0.,0.,1.);
          surfaceKind=look.a;
          ${own ? `// A pattern of its own: the next row says which, and the color of its joints.
          if(look.a<0.){surfaceKind=-look.a;row++;ownLook=texelFetch(skinRows,ivec2((row%${rowsInLine})*3,row/${rowsInLine}),0);}` : ""}
          #if defined(USE_COLOR)||defined(USE_COLOR_ALPHA)||defined(USE_INSTANCING_COLOR)
          vColor.rgb=look.rgb;
          #endif
        }`;

/** The table on the graphics card, one for all buildings. */
export class SkinTable {
  readonly uniforms = { skinRows: { value: this.sheet(1) } };
  /** Whether this world has such a wall. The materials that ask get another program with it (see gridMaterial). */
  on = false;
  /** Whether one of them has a pattern of its own (format 47). That is a third program, so a world without one keeps its own. */
  own = false;
  /** Whether something in this world is measured along a curve. Then every corner of the traced pieces' mesh says where it lies in the pattern. */
  laid = false;
  readonly users: T.Material[] = [];
  private sheet(lines: number) {
    return new T.DataTexture(new Float32Array(width * lines * 4), width, lines, T.RGBAFormat, T.FloatType);
  }
  install(rows?: SkinRows, laid = false) {
    const { skinRows } = this.uniforms, on = !!rows && rows.count > 1, own = on && rows!.own;
    if (on !== this.on || own !== this.own || laid !== this.laid) {
      this.laid = laid;
      this.on = on;
      this.own = own;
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

/** The rows of one build, as the table on the graphics card takes them. Row 0 stays empty: it means the room's own material. */
export class SkinRows extends Rows {
  readonly data: number[] = new Array(12).fill(0);
  private readonly color = new T.Color();
  constructor(private readonly paint: Paint = original) { super(); }
  protected write(k: Skin, lies: readonly number[]) {
    this.data.push(...lies);
    this.color.setHex(k.tint ?? baseColor(this.paint, k.finish));
    this.data.push(this.color.r, this.color.g, this.color.b, k.pattern ? -kindOf(k) : kindOf(k));
    if (!k.pattern) return;
    if (k.joint === undefined) this.color.multiplyScalar(0.4); else this.color.setHex(k.joint);
    this.data.push(this.color.r, this.color.g, this.color.b, patterns.indexOf(k.pattern) + 1, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  /** A world from before the patterns was never counted, and has to open: what is too much there shows the room's material, as it always did. */
  protected full(k: Skin) { return this.own || k.pattern ? super.full(k) : 0; }
}

/** What one block's colors depend on beyond its own list. Empty for a world without such a wall, so its key stays as it was. */
export function skinColors(s: Studio) {
  const used = new Set(s.blocks.flatMap((b) => ownSkins(b).map((k) => k.finish)));
  return [...used].map((slot) => baseColor(s.paint ?? original, slot));
}

/** How far the panel of a ceiling with a material hangs below the roof slab, in mm. */
const panel = 10;

/**
 * The roof slab is drawn with the roofs, which have no materials. A ceiling with one is a thin panel under it, drawn by the
 * box that the slab leaves unused here.
 */
export function ceilingPanel(b: Block): BoxPart {
  const inset = (w: Host) => (b.gone?.includes(w) ? panel : b.thickness);
  const x = b.x + inset("-X"), z = b.z + inset("-Z");
  return { x, z, y: b.y + b.h - panel, w: b.x + b.w - inset("+X") - x, d: b.z + b.d - inset("+Z") - z, h: panel };
}
export const hasCeiling = (b: Block) => !!b.roof && !b.sketch && !!skinOf(b, "ceiling");
