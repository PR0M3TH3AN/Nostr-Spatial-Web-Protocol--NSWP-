/**
 * The Forge's recipe: what a world is, as an editable list, not as triangles (the owner's hash-to-world design, v0.2,
 * sections 3 and 5). A seed and a base terrain, then sculpt strokes in order. Every number is a whole millimetre or a
 * whole count. Its state root is the SHA-256 of its canonical form, every default written out (`normalize`).
 *
 * No world, kit or DOM dependency: this file can move into the kit as it is.
 */
import { DISTRICT_MM, strokeReach, touchesDistrict } from "./district.js";
export {DISTRICT_MM,strokeReach,touchesDistrict} from "./district.js";
import {physical,limit,N,flowPoints,type Process} from "./flow.js";
import {landforms,type Landform} from "./forms.js";
import { layout, type Studio } from "./studio.js";
import { canonical, sha256Hex } from "./canonical.js";

export const SCHEMA = "bp.forge/0";
/**
 * World format: the newest feature level this editor reads. A recipe states `format` only when it uses a feature from
 * after level 0, so every older world keeps its bytes and hash. Raise it with each feature older editors can't read,
 * and say which in `formatNeeded`. An editor refuses a world whose format is newer than its own, by name.
 *   1: painted ground layer regions (`paint.regions`, `region` strokes), 2026-12-19.
 *   2: an ocean to the horizon (`ocean`) and lakes drawn as closed outlines (`closed` ponds), 2026-12-20.
 */
export const FORMAT = 2;
export function formatNeeded(studio?: Studio) {
  if (studio?.ocean || studio?.marks?.some((m) => m.closed)) return 2;
  return studio?.paint?.regions || studio?.marks?.some((m) => m.kind === "region") ? 1 : 0;
}

// Absence means the original swept sphere / weather pass. Keep old roots intact.
export interface BrushProfile {
  curve: "round" | "ridge" | "linear" | "level";
  form?:Landform;
  core: number; // percent of the radius at full influence
  height: number; // millimetres per pass, bounded by the brush depth
  noise: number; // percent
  scale: number; // noise wavelength, mm
}

/** One stroke: a swept brush that adds, digs or weathers the field. */
export interface Stroke {
  /** Stable, increasing: the n-th stroke made in this world's history. */
  id: number;
  op: "add" | "dig" | "erode" | "smooth";
  profile?: BrushProfile;
  pattern?: "runoff" | "strata" | "gullies" | "scree" | Process;
  flow?:number[];
  // Absent on legacy strokes, which also exposed material.
  shapeOnly?:true;
  /** Sculpt after water in saves created before marks recorded their stroke order. */
  bank?:true;
  strength?: number;
  radiusMm: number;
  /** Integer millimetres, in order; consecutive equal points are one. */
  pointsMm: [number, number, number][];
}

export interface Recipe {
  schema: typeof SCHEMA;
  /** The feature level this world needs, when above 0 (see FORMAT). Written by `normalize`. */
  format?: number;
  seed: number;
  /** Optional signed X/Z address, on the 640 m grid only. */
  district?: [number,number];
  units: "mm";
  /** [minX, minY, minZ, maxX, maxY, maxZ]: nothing is made or edited outside. */
  boundsMm: [number, number, number, number, number, number];
  grid: { cellMm: number; chunkCells: number; fieldEncoding: "i16-mm-v1" };
  terrain: { preset: "rolling-hills"; baseMm: number; heightMm: number };
  edits: Stroke[];
  studio?: Studio;
}

/**
 * What every recipe says unless it says otherwise: a 64 × 32 × 64 m patch, 250 mm cells, 32-cell chunks, and hills
 * from 1.5 to 6.5 m high, inside one layer of chunks (0 to 8 m), so a column needs one chunk, not two.
 */
export const DEFAULTS: Omit<Recipe, "seed" | "edits"> = {
  schema: SCHEMA,
  units: "mm",
  boundsMm: [-32000, -8000, -32000, 32000, 24000, 32000],
  grid: { cellMm: 250, chunkCells: 32, fieldEncoding: "i16-mm-v1" },
  terrain: { preset: "rolling-hills", baseMm: 4000, heightMm: 4000 },
};

/** The most strokes, points in one stroke, and the widest brush a recipe may hold (a bound before hashing). */
export const LIMITS = { strokes: 8192, points: 512, radiusMm: 1_000_000 };

const int = (v: unknown, what: string, lo = Number.MIN_SAFE_INTEGER, hi = Number.MAX_SAFE_INTEGER): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < lo || v > hi) throw new Error(`${what}: ${JSON.stringify(v)} is not a whole number from ${lo} to ${hi}`);
  return v;
};

/**
 * The recipe with every default written out, checked, and its strokes made canonical: consecutive equal points
 * merged, and a stroke that changes nothing (no points, or a radius of 0) left out. Throws on anything out of bounds,
 * fractional or unknown. Two recipes that make the same world by these rules normalize to the same bytes.
 */
export function normalize(input: unknown): Recipe {
  if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Error("a recipe is an object");
  const r = input as Record<string, unknown>;
  for (const k of Object.keys(r)) if (!["schema", "format", "seed", "district", "units", "boundsMm", "grid", "terrain", "edits", "studio"].includes(k)) throw new Error(`unknown key "${k}"`);
  const schema = r.schema ?? SCHEMA;
  if (schema !== SCHEMA) throw new Error(`schema "${String(schema)}" is not ${SCHEMA}`);
  if (r.format !== undefined) {
    const format = int(r.format, "format", 1);
    if (format > FORMAT) throw new Error(`This world needs a newer Forge: world format ${format}, and this editor reads up to ${FORMAT}.`);
  }
  if ((r.units ?? "mm") !== "mm") throw new Error("units must be mm");
  const seed = int(r.seed, "seed", 0, 0xffffffff);
  const b = (r.boundsMm ?? DEFAULTS.boundsMm) as unknown[];
  if (!Array.isArray(b) || b.length !== 6) throw new Error("boundsMm is six whole numbers");
  const boundsMm = b.map((v, i) => int(v, `boundsMm[${i}]`, -1_000_000, 1_000_000)) as Recipe["boundsMm"];
  if (!(boundsMm[0] < boundsMm[3] && boundsMm[1] < boundsMm[4] && boundsMm[2] < boundsMm[5])) throw new Error("boundsMm: each min below its max");
  const g = (r.grid ?? {}) as Record<string, unknown>;
  const grid: Recipe["grid"] = {
    cellMm: int(g.cellMm ?? DEFAULTS.grid.cellMm, "grid.cellMm", 50, 2000),
    chunkCells: int(g.chunkCells ?? DEFAULTS.grid.chunkCells, "grid.chunkCells", 4, 64),
    fieldEncoding: "i16-mm-v1",
  };
  if ((g.fieldEncoding ?? "i16-mm-v1") !== "i16-mm-v1") throw new Error("grid.fieldEncoding must be i16-mm-v1");
  for (const v of boundsMm) if (v % (grid.cellMm * grid.chunkCells) !== 0) throw new Error("boundsMm must fall on chunk borders");
  let district:Recipe["district"];
  if(r.district!==undefined){
    if(!Array.isArray(r.district)||r.district.length!==2||boundsMm.some((v,i)=>v!==LARGE_BOUNDS[i])||
      grid.cellMm!==250||grid.chunkCells!==32)throw Error("District requires two coordinates and a 640 m landscape.");
    district=[int(r.district[0],"district X",-2147483648,2147483647)||0,
      int(r.district[1],"district Z",-2147483648,2147483647)||0];
  }
  const t = (r.terrain ?? {}) as Record<string, unknown>;
  if ((t.preset ?? "rolling-hills") !== "rolling-hills") throw new Error("terrain.preset must be rolling-hills");
  const terrain: Recipe["terrain"] = {
    preset: "rolling-hills",
    baseMm: int(t.baseMm ?? DEFAULTS.terrain.baseMm, "terrain.baseMm", boundsMm[1], boundsMm[4]),
    heightMm: int(t.heightMm ?? DEFAULTS.terrain.heightMm, "terrain.heightMm", 0, 16000),
  };
  const e = (r.edits ?? []) as unknown[];
  if (!Array.isArray(e) || e.length > LIMITS.strokes) throw new Error(`edits: a list of at most ${LIMITS.strokes}`);
  const edits: Stroke[] = [];
  let lastId = 0;
  e.forEach((s, i) => {
    const o = s as Record<string, unknown>;
    if (typeof o !== "object" || o === null) throw new Error(`edits[${i}] is an object`);
    for (const k of Object.keys(o)) if (!["id", "op", "radiusMm", "pointsMm", "profile", "bank"].includes(k) && !(o.op === "smooth" && k==="strength") && !(o.op === "erode" && (k === "shapeOnly" || k === "flow" || k === "pattern" || k === "strength"))) throw new Error(`edits[${i}]: unknown key "${k}"`);
    const id = int(o.id, `edits[${i}].id`, 1);
    if (id <= lastId) throw new Error(`edits[${i}].id: ids rise in order`);
    lastId = id;
    if (o.op !== "add" && o.op !== "dig" && o.op !== "erode" && o.op !== "smooth") throw new Error(`edits[${i}].op: add, dig, smooth or erode`);
    const weather: Pick<Stroke, "pattern" | "strength" | "profile" | "flow" | "shapeOnly"> = {};
    if (o.profile !== undefined) {
      const p = o.profile as Partial<BrushProfile>;
      if (!p || typeof p !== "object" || Array.isArray(p) ||
          Object.keys(p).some(k => !["curve","core","height","noise","scale","form"].includes(k)) ||
          !(p.curve === "round" || p.curve === "ridge" || p.curve === "linear" ||
            p.curve === "level" && (o.op === "add" || o.op === "dig"))) throw Error("Unknown brush profile.");
      if(p.form!==undefined && (!landforms.includes(p.form)||p.curve==="level"||!(o.op==="add"||o.op==="dig")))throw Error("Unsupported landform.");
      weather.profile = {
        ...(p.form?{form:p.form}:{}),
        curve: p.curve, core: int(p.core, "brush core", 0, 85),
        height: int(p.height, "brush height", 10, 2000), noise: int(p.noise, "brush texture", 0, 100),
        scale: int(p.scale, "brush wavelength", 500, 8000),
      };
    }
    if(o.op==="smooth")weather.strength=int(o.strength,"smooth strength",1,3);
    if (o.op === "erode") {
      if (o.pattern !== "runoff" && o.pattern !== "strata" && !(weather.profile && (physical(o.pattern) || o.pattern === "scree" || o.pattern === "gullies"))) throw Error("Unknown erosion pattern.");
      if (o.shapeOnly !== undefined) {
        if (o.shapeOnly !== true) throw Error("Invalid erosion setting.");
        weather.shapeOnly = true;
      }
      weather.pattern = o.pattern;
      weather.strength = int(o.strength, "erosion strength", 1, 3);
    }
    const radiusMm = int(o.radiusMm, `edits[${i}].radiusMm`, 0, LIMITS.radiusMm);
    const pts = o.pointsMm as unknown[];
    if (!Array.isArray(pts) || pts.length > LIMITS.points) throw new Error(`edits[${i}].pointsMm: at most ${LIMITS.points} points`);
    if(physical(weather.pattern)){
      if(!Array.isArray(o.flow)||o.flow.length!==N*N||pts.length>flowPoints)throw Error("Invalid transport patch.");
      weather.flow=o.flow.map(v=>int(v,"transport displacement",-limit(radiusMm),limit(radiusMm)));
    }else if(o.flow!==undefined)throw Error("Unexpected transport patch.");
    // Preserve the original trajectory on both sides of a shared boundary.
    // Authored transport samples keep their clipped, local simulation grid.
    // An endpoint on the outer edge may touch the second district when
    // the radius plus its normal halo spans an entire 640 m district.
    const reach=strokeReach({op:o.op,profile:weather.profile,radiusMm});
    const margin=district && !weather.flow ? (reach>=DISTRICT_MM?2:1)*DISTRICT_MM : 0;
    const pointsMm: Stroke["pointsMm"] = [];
    pts.forEach((p, j) => {
      if (!Array.isArray(p) || p.length !== 3) throw new Error(`edits[${i}].pointsMm[${j}]: three whole numbers`);
      const q = p.map((v, k) => int(v, `edits[${i}].pointsMm[${j}][${k}]`, boundsMm[k]!-(k===1?0:margin), boundsMm[k+3]!+(k===1?0:margin))) as [number, number, number];
      const last = pointsMm[pointsMm.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1] || last[2] !== q[2]) pointsMm.push(q);
    });
    // A stroke that changes nothing is not part of the world.
    if (radiusMm === 0 || pointsMm.length === 0) return;
    if (o.bank !== undefined && o.bank !== true) throw Error("Invalid bank setting.");
    const stroke:Stroke={ id, op: o.op, ...weather, ...(o.bank ? {bank:true as const} : {}), radiusMm, pointsMm };
    if(margin && !touchesDistrict(pointsMm,strokeReach(stroke)))throw Error("Stroke misses this district.");
    edits.push(stroke);
  });
  const studio = r.studio === undefined ? undefined : layout(r.studio, boundsMm[3] === 320000 || boundsMm[3] === 160000 ? boundsMm[3] : 32000);
  const format = formatNeeded(studio);
  return { schema: SCHEMA, ...(format ? { format } : {}), seed, ...(district?{district}:{}), units: "mm", boundsMm, grid, terrain, edits, ...(studio ? { studio } : {}) };
}

/** The recipe's canonical bytes (UTF-8 of its JCS text), normalized first. */
export function recipeText(r: unknown): string {
  return canonical(normalize(r));
}

/** SHA-256 of the recipe's canonical bytes: the name of exactly this world. */
export function stateRoot(r: unknown): Promise<string> {
  return sha256Hex(recipeText(r));
}

/** A new, empty recipe from a seed, every default written. */
export const WIDE_BOUNDS: Recipe["boundsMm"] = [-160000,-8000,-160000,160000,24000,160000];
export const LARGE_BOUNDS: Recipe["boundsMm"] = [-320000,-8000,-320000,320000,24000,320000];
export function newRecipe(seed: number, side:64|320|640=64): Recipe {
  return normalize({ seed, boundsMm:side===640 ? LARGE_BOUNDS : side===320 ? WIDE_BOUNDS : DEFAULTS.boundsMm });
}
