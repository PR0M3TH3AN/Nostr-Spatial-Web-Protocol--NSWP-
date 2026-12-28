import {readPatch} from "./skin-code.js";
// Keep stroke validation shared by imports and terrain jobs without pulling
// Studio, asset and game-layout validation into each mesher.
import type { BrushProfile, Recipe, Stroke } from "./recipe.js";
import { DISTRICT_MM, strokeReach, touchesDistrict } from "./district.js";
import {physical,limit,N,flowPoints} from "./flow.js";
import {landforms} from "./forms.js";

export const SCHEMA = "bp.forge/0";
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

export const int = (v: unknown, what: string, lo = Number.MIN_SAFE_INTEGER, hi = Number.MAX_SAFE_INTEGER): number => {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < lo || v > hi) throw new Error(`${what}: ${JSON.stringify(v)} is not a whole number from ${lo} to ${hi}`);
  return v;
};

export const WIDE_BOUNDS: Recipe["boundsMm"] = [-160000,-8000,-160000,160000,24000,160000];
export const LARGE_BOUNDS: Recipe["boundsMm"] = [-320000,-8000,-320000,320000,24000,320000];

// Persist a world-aligned sampling pitch with each broad additive stroke.
// All levels divide both the district stride and the 128 m region stride.
const pitches = [500,1000,2000,4000,8000,16000];
export function landscapePitch(radiusMm: number) {
  for (let i=pitches.length-1;i>=0;i--) if (radiusMm>=pitches[i]*32) return pitches[i];
}

/** The most numbers one Smooth from above may bring. */
export const LIFT_NUMBERS = 16384;
/**
 * A stroke as coarse as the ground it was drawn on (format 46). Every lift moves what is older and finer along with it. Before 46
 * only wide brushes that raise or dig were lifts, with sixteen points and more to their radius.
 */
export const coarse = ({ op, radiusMm, profile }: Pick<Stroke, "op" | "radiusMm" | "profile">) =>
  !!profile?.pitchMm && (op === "erode" || op === "smooth" || radiusMm < Math.max(16000, 16 * profile.pitchMm));

/** Each run in its order with a gap before the next, no zero at its ends: so the same lift is always written the same way. */
function readLift(v: unknown, pitch: number, radius: number, points: Stroke["pointsMm"]): number[][] {
  if (!Array.isArray(v)) throw Error("Invalid smooth lift.");
  const low = [0, 2].map((k) => Math.ceil((Math.min(...points.map((p) => p[k]!)) - radius) / pitch));
  const high = [0, 2].map((k) => Math.floor((Math.max(...points.map((p) => p[k]!)) + radius) / pitch));
  let left = LIFT_NUMBERS, row = -Infinity, end = 0;
  return v.map((run) => {
    if (!Array.isArray(run) || run.length < 3 || (left -= run.length - 2) < 0) throw Error("Invalid smooth lift.");
    const [i, j, ...values] = run.map((n) => int(n, "smooth lift", -320000, 320000) || 0) as [number, number, ...number[]];
    const last = i + values.length - 1;
    if (i < low[0]! || last > high[0]! || j < low[1]! || j > high[1]! || j < row || j === row && i <= end + 1 || !values[0] || !values.at(-1)) throw Error("Invalid smooth lift.");
    row = j;
    end = last;
    return [i, j, ...values];
  });
}

export function landscapeBounds(bounds: Recipe["boundsMm"], edits: unknown, generated=false): Recipe["boundsMm"] {
  const [x,y,z,X,Y,Z] = bounds;
  if ((X!==160000 && X!==320000) || x!==-X || z!==x || Z!==X ||
      !(y===-8000 && Y===24000 || y===-128000 && Y===384000)) return bounds;
  const coarse = Array.isArray(edits) && edits.length<=LIMITS.strokes &&
    edits.some(s=>s?.profile?.pitchMm!==undefined && s?.radiusMm && s?.pointsMm?.length);
  return coarse || generated ? [x,-128000,z,X,384000,Z] : [x,-8000,z,X,24000,Z];
}

/** Which way a surface faces, in thousandths. From one point to the next it turns by less than a right angle. */
function direction(v: unknown, before?: readonly number[]): [number, number, number] {
  if (!Array.isArray(v) || v.length !== 3) throw Error("Invalid smooth direction.");
  const d = v.map((n) => int(n, "smooth direction", -1000, 1000)) as [number, number, number];
  if (Math.abs(Math.hypot(...d) - 1000) > 2 || before && before[0]! * d[0] + before[1]! * d[1] + before[2]! * d[2] <= 0) throw Error("Invalid smooth direction.");
  return d;
}

/** Also used for a stroke-only revision of an already verified landscape. */
export function normalizeEdits(input: unknown, boundsMm: Recipe["boundsMm"], district?: Recipe["district"]): Stroke[] {
  const e = (input ?? []) as unknown[];
  if (!Array.isArray(e) || e.length > LIMITS.strokes) throw new Error(`edits: a list of at most ${LIMITS.strokes}`);
  const edits: Stroke[] = [];
  let lastId = 0;
  e.forEach((s, i) => {
    const o = s as Record<string, unknown>;
    if (typeof o !== "object" || o === null) throw new Error(`edits[${i}] is an object`);
    for (const k of Object.keys(o)) if (!["id", "op", "radiusMm", "pointsMm", "profile", "bank", "joins", "skin"].includes(k) && !(o.op === "smooth" && (k==="strength" || k==="along" || k==="lift")) && !(o.op === "erode" && (k === "shapeOnly" || k === "flow" || k === "pattern" || k === "strength"))) throw new Error(`edits[${i}]: unknown key "${k}"`);
    const id = int(o.id, `edits[${i}].id`, 1);
    if (id <= lastId) throw new Error(`edits[${i}].id: ids rise in order`);
    lastId = id;
    if (o.op !== "add" && o.op !== "dig" && o.op !== "erode" && o.op !== "smooth") throw new Error(`edits[${i}].op: add, dig, smooth or erode`);
    const radiusMm = int(o.radiusMm, `edits[${i}].radiusMm`, 0, LIMITS.radiusMm);
    const weather: Pick<Stroke, "pattern" | "strength" | "profile" | "flow" | "lift" | "shapeOnly"> = {};
    if (o.profile !== undefined) {
      const p = o.profile as Partial<BrushProfile>;
      if (!p || typeof p !== "object" || Array.isArray(p) ||
          Object.keys(p).some(k => !["curve","core","height","noise","scale","form","pitchMm"].includes(k)) ||
          !(p.curve === "round" || p.curve === "ridge" || p.curve === "linear" ||
            p.curve === "level" && (o.op === "add" || o.op === "dig"))) throw Error("Unknown brush profile.");
      if(p.form!==undefined && (!landforms.includes(p.form)||p.curve==="level"||!(o.op==="add"||o.op==="dig")))throw Error("Unsupported landform.");
      if(p.pitchMm!==undefined && (!pitches.includes(p.pitchMm) ||
        p.curve==="level" ||
        boundsMm[1]!==-128000 || boundsMm[4]!==384000 ||
        ![160000,320000].includes(boundsMm[3]) ||
        radiusMm<4*p.pitchMm || radiusMm>128*p.pitchMm))
        throw Error("Invalid landscape pitch or brush radius.");
      weather.profile = {
        ...(p.pitchMm ? {pitchMm:p.pitchMm} : {}),
        ...(p.form?{form:p.form}:{}),
        curve: p.curve, core: int(p.core, "brush core", 0, 85),
        height: int(p.height, "brush height", 10, p.pitchMm ? 320000 : 2000), noise: int(p.noise, "brush texture", 0, 100),
        scale: int(p.scale, "brush wavelength", 500, 8000),
      };
    }
    if(o.op==="smooth")weather.strength=int(o.strength,"smooth strength",1,3);
    if (o.op === "erode") {
      if (o.pattern !== "runoff" && o.pattern !== "strata" && !((weather.profile || o.skin) && (physical(o.pattern) || o.pattern === "scree" || o.pattern === "gullies"))) throw Error("Unknown erosion pattern.");
      if (o.shapeOnly !== undefined) {
        if (o.shapeOnly !== true) throw Error("Invalid erosion setting.");
        weather.shapeOnly = true;
      }
      weather.pattern = o.pattern;
      weather.strength = int(o.strength, "erosion strength", 1, 3);
      // The two that work the ground out bring a patch of their own. A lift paints nothing: that it does so is said, not implied.
      if (weather.profile?.pitchMm && (physical(o.pattern) || !weather.shapeOnly)) throw Error("Invalid landscape erosion.");
    }
    const pts = o.pointsMm as unknown[];
    if (!Array.isArray(pts) || pts.length > LIMITS.points) throw new Error(`edits[${i}].pointsMm: at most ${LIMITS.points} points`);
    if(physical(weather.pattern) && !o.skin){
      if(!Array.isArray(o.flow)||o.flow.length!==N*N||pts.length>flowPoints)throw Error("Invalid transport patch.");
      weather.flow=o.flow.map(v=>int(v,"transport displacement",-limit(radiusMm),limit(radiusMm)));
    }else if(o.flow!==undefined)throw Error("Unexpected transport patch.");
    // Preserve the original trajectory on both sides of a shared boundary.
    // Authored transport samples keep their clipped, local simulation grid.
    // An endpoint on the outer edge may touch the second district when
    // the radius plus its normal halo spans an entire 640 m district.
    const reach=strokeReach({op:o.op,profile:weather.profile,radiusMm});
    const margin=district && !weather.flow ? (reach>=DISTRICT_MM?2:1)*DISTRICT_MM : 0;
    const pointsMm: Stroke["pointsMm"] = [], along: NonNullable<Stroke["along"]> = [];
    const patches:string[]=[];
    const raw = (o.skin as Stroke["skin"])?.patches;
    if(o.skin!==undefined && (!o.skin || typeof o.skin!=="object" || Array.isArray(o.skin) || !Object.hasOwn(o.skin,"patches") || Object.keys(o.skin).length!==1 || !Array.isArray(raw) ||
        weather.profile || o.along!==undefined || !pts.length || pts.length!==raw.length))throw Error("Invalid surface stroke.");
    if (o.along !== undefined && (weather.profile || !Array.isArray(o.along) || !pts.length || o.along.length !== pts.length)) throw Error("Invalid smooth direction.");
    pts.forEach((p, j) => {
      if (!Array.isArray(p) || p.length !== 3) throw new Error(`edits[${i}].pointsMm[${j}]: three whole numbers`);
      const q = p.map((v, k) => int(v, `edits[${i}].pointsMm[${j}][${k}]`, boundsMm[k]!-(k===1?0:margin), boundsMm[k+3]!+(k===1?0:margin))) as [number, number, number];
      const patch=raw?.[j];
      if(raw)readPatch(raw,j);
      const last = pointsMm[pointsMm.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1] || last[2] !== q[2]) {
        pointsMm.push(q);
        if(patch)patches.push(patch);
        if (o.along) along.push(direction((o.along as unknown[])[j], along.at(-1)));
      }
    });
    // A stroke that changes nothing is not part of the world.
    if (radiusMm === 0 || pointsMm.length === 0) return;
    if (o.op === "smooth" && weather.profile?.pitchMm) {
      weather.lift = readLift(o.lift, weather.profile.pitchMm, radiusMm, pointsMm);
      if (!weather.lift.length) return;
    } else if (o.lift !== undefined) throw Error("Unexpected smooth lift.");
    if (o.bank !== undefined && o.bank !== true) throw Error("Invalid bank setting.");
    if (o.joins !== undefined && o.joins !== true) throw Error("Invalid water setting.");
    const stroke:Stroke={ id, op: o.op, ...weather, ...(raw?{skin:{patches}}:{}), ...(o.bank ? {bank:true as const} : {}), ...(o.joins ? {joins:true as const} : {}), ...(o.along ? {along} : {}), radiusMm, pointsMm };
    if(margin && !touchesDistrict(pointsMm,strokeReach(stroke)))throw Error("Stroke misses this district.");
    edits.push(stroke);
  });
  return edits;
}
