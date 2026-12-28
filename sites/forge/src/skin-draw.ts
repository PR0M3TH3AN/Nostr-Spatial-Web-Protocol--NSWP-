import * as T from "three";
import { baseColor } from "./appearance-tools.js";
import { original, type Paint } from "./catalog.js";
import type { Part } from "./voxel/architecture.js";
import { walls, type Host } from "./voxel/openings.js";
import { basis, isFlat, onFace, patternAt, patterns, pieceBasis, skinOf, wallSlots, worldBasis, type Basis, type Flat, type Side, type Skin } from "./voxel/skins.js";
import { toPlan } from "./voxel/frame.js";
import { distance, knots, rail, type Point, type Solid } from "./voxel/sketch.js";
import type { Block, Studio } from "./voxel/studio.js";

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
  readonly users: T.Material[] = [];
  private sheet(lines: number) {
    return new T.DataTexture(new Float32Array(width * lines * 4), width, lines, T.RGBAFormat, T.FloatType);
  }
  install(rows?: SkinRows) {
    const { skinRows } = this.uniforms, on = !!rows && rows.count > 1, own = on && rows!.own;
    if (on !== this.on || own !== this.own) {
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

/** The rows of one build. Row 0 stays empty: it means the room's own material. */
export class SkinRows {
  readonly data: number[] = new Array(12).fill(0);
  /** Whether one of them has a pattern of its own. */
  own = false;
  get count() { return this.data.length / 12; }
  private readonly color = new T.Color();
  constructor(private readonly paint: Paint = original) {}
  /** `u` and `v` are the face's own millimetres, each as a sum of X, Y, Z in metres and 1. */
  add(k: Skin, u: Sum, v: Sum) {
    if (this.count > 65534) return 0;
    // The placing is a straight sum itself, so three points say all of it.
    const o = patternAt(k, [0, 0]), a = patternAt(k, [1, 0]), b = patternAt(k, [0, 1]);
    for (const i of [0, 1] as const) for (let j = 0; j < 4; j++) this.data.push((a[i] - o[i]) * u[j]! + (b[i] - o[i]) * v[j]! + (j === 3 ? o[i] : 0));
    this.color.setHex(k.tint ?? baseColor(this.paint, k.finish));
    this.data.push(this.color.r, this.color.g, this.color.b, k.pattern ? -kindOf(k) : kindOf(k));
    if (!k.pattern) return this.count - 1;
    this.own = true;
    if (k.joint === undefined) this.color.multiplyScalar(0.4); else this.color.setHex(k.joint);
    this.data.push(this.color.r, this.color.g, this.color.b, patterns.indexOf(k.pattern) + 1, 0, 0, 0, 0, 0, 0, 0, 0);
    return this.count - 2;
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

/** The six ways a box faces, in the order of `box`. */
const sixWays = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, 0, 0], [0, -1, 0], [0, 0, -1]] as const;
/** Trim and roofs of a traced piece, and the stone under a finished house, stay as they are. */
const ownPart = (b: Block, { role }: Solid) => role !== "trim" && role !== "band" && role !== "roof" && !(b.profile && (role === "foundation" || role === "step"));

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
    this.faces(p, out);
    // Trim, doors and the finished steps of a stair keep what they are made of.
    return this.b.look && !p.detail && !p.accent && !p.glow && p.slide === undefined && !p.fitting && !p.banister && !p.nosing ? this.rest(out) : out;
  }
  private rest(out: number[]) {
    for (let i = 0; i < 6; i++) out[i] ||= this.whole(sixWays[i]!);
    return out;
  }
  /** The row of the whole piece's own pattern on a face that looks this way. */
  whole(way: readonly [number, number, number], line?: { from: Point; at: number; stretch: number }) {
    const { b } = this;
    if (!b.look) return 0;
    const { tint, finish, look } = b, k: Skin = { on: "floor", finish, ...look, ...(tint !== undefined ? { tint } : {}) };
    const f = pieceBasis([...way]);
    let u = sum(f, f.right[0], 0, f.right[1]);
    if (line) u = [u[0] * line.stretch, 0, u[2] * line.stretch, line.at - onFace(f, [line.from[0], 0, line.from[1]])[0] * line.stretch];
    return this.once("whole" + way.map((v) => v.toFixed(4)) + (line ? line.from + "/" + line.at : ""), () => this.rows.add(k, this.drawn(u), this.drawn(sum(f, ...f.up))));
  }
  /** Traced pieces are drawn in the world, so what is measured in the piece's plan is turned with it. */
  private drawn(s: Sum): Sum {
    if (!this.b.sketch || !this.b.frame) return s;
    const at = (x: number, z: number) => { const p = toPlan(this.b.frame, x, z, true); return s[0] * p.x / 1000 + s[2] * p.z / 1000 + s[3]; }, o = at(0, 0);
    return [at(1000, 0) - o, s[1], at(0, 1000) - o, o];
  }
  private along?: { points: Point[]; far: number[] };
  /** Along a traced wall the pattern goes on round every bend: what it measures is how far along the wall a place lies. */
  private farOn(p: Point) {
    const { b } = this;
    this.along ??= (() => {
      const points = b.type === "room" ? knots(b) : rail(b);
      if (b.type === "room") points.push(points[0]!);
      const far = [0];
      points.slice(1).forEach((q, i) => far.push(far[i]! + distance(points[i]!, q)));
      return { points, far };
    })();
    const { points, far } = this.along;
    let best = Infinity, at = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, c = points[i]!, long = far[i]! - far[i - 1]! || 1;
      const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (c[0] - a[0]) + (p[1] - a[1]) * (c[1] - a[1])) / long ** 2)), off = Math.hypot(a[0] + t * (c[0] - a[0]) - p[0], a[1] + t * (c[1] - a[1]) - p[1]);
      if (off < best - 0.5) { best = off; at = far[i - 1]! + t * long; }
    }
    return { at, end: far[far.length - 1]! };
  }
  private faces(p: Part, out: number[]) {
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
    return this.b.look ? this.rest(out) : out;
  }
  /** One side of a part of a traced piece, by the way it faces, between two corners of its plan. */
  side(solid: Solid, nx: number, nz: number, p: Point, q: Point) {
    return this.faceOf(solid, nx, nz) || (this.b.look && ownPart(this.b, solid) ? this.sideOf(p, q, nx, nz) : 0);
  }
  private sideOf(p: Point, q: Point, nx: number, nz: number) {
    const { b } = this;
    const turned = toPlan(b.frame, nx * 1000 + (b.frame?.x ?? 0), nz * 1000 + (b.frame?.z ?? 0), true);
    const n: [number, number, number] = [(turned.x - (b.frame?.x ?? 0)) / 1000, 0, (turned.z - (b.frame?.z ?? 0)) / 1000];
    // The low edge of a floor or a path: straight on from one side to the next.
    if (b.type === "floor") return this.whole(Math.abs(n[0]) > Math.abs(n[2]) ? [Math.sign(n[0]), 0, 0] : [0, 0, Math.sign(n[2])]);
    const f = pieceBasis(n), long = onFace(f, [q[0] - p[0], 0, q[1] - p[1]])[0], a = this.farOn(p), c = this.farOn(q);
    let by = c.at - a.at;
    // Across the place where a room's outline begins.
    if (b.type === "room" && Math.abs(by) > a.end / 2) by -= Math.sign(by) * a.end;
    const stretch = by / long, back = Math.sign(stretch);
    // A wall's end, and a corner so sharp that its outside is much longer than its middle.
    if (!(Math.abs(stretch) > 0.75 && Math.abs(stretch) < 1.3)) return this.whole(n);
    return this.whole(n, { from: p, at: a.at * back, stretch: Math.abs(stretch) });
  }
  private faceOf(solid: Solid, nx: number, nz: number) {
    if (solid.wall === undefined) return 0;
    const { out, right } = this.basis(solid.wall, "out"), facing = nx * out[0] + nz * out[1], along = nx * right[0] + nz * right[1];
    return facing > 0.9 ? this.face(solid.wall, "out") : facing < -0.9 ? this.face(solid.wall, "in") : Math.abs(along) > 0.9 ? this.reveal(solid.wall, Math.sign(along)) : 0;
  }
  cap(solid: Solid, top: boolean) {
    return this.capOf(solid, top) || (this.b.look && ownPart(this.b, solid) ? this.whole([0, top ? 1 : -1, 0]) : 0);
  }
  private capOf(solid: Solid, top: boolean) {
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
