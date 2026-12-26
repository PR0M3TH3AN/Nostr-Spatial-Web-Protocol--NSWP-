import { landscapePitch, DEFAULTS, WIDE_BOUNDS, LARGE_BOUNDS } from "./strokes.js";
import type { Recipe } from "./recipe.js";
import { strokeReach } from "./district.js";
import { strokeBox } from "./field.js";

export const MAX_BYTES = 1024 * 1024;
// Old signed scenes reserve path × volume. Keep that calculation exact.
type Accounting = "volume" | "columns" | "surface" | "strip";
// Live editing and unsigned recipes use the same model on every device.
// Keep the old defaults for verifying signed reservations byte for byte.
export const sculptBudget = (r:Recipe) => checkBudget(r,"surface");
/**
 * What a world may hold to be opened: every stroke counted by the strip it brushed, and ten times as much of it. Reading goes
 * ahead of writing: a new stroke is still held to `SCULPT_BUDGET` until every open page can read what it makes (forge.ts `begin`).
 */
export const READ_BUDGET=6_000_000_000;
export const readBudget = (r:Recipe) => checkBudget(r,"strip",READ_BUDGET);
/** The same sum, for whoever only wants to know it: nothing is refused. */
export const countWork = (r:Recipe,model:Accounting="surface") => checkBudget(r,model,Infinity);
export const sculptWork = (r:Recipe,s:Recipe["edits"][number]) => strokeWork(r,s,"surface");
// A streaming overlay can contain only local strokes while its pitched
// parent remains in the base recipe. Validate both exact vertical bands.
const grids=[DEFAULTS.boundsMm,WIDE_BOUNDS,LARGE_BOUNDS,
  ...[WIDE_BOUNDS,LARGE_BOUNDS].map(([x,,z,X,,Z])=>[x,-128000,z,X,384000,Z])].map(String);
export function checkBudget(r: Recipe, model: Accounting = "columns", most = SCULPT_BUDGET) {
  if (!grids.includes(String(r.boundsMm)) || r.grid.cellMm !== 250 || r.grid.chunkCells !== 32)
    throw Error("This world needs a different terrain grid.");
  let work = 0;
  for (const s of r.edits) {
    const one = strokeWork(r,s,model);
    work += one;
    // However much a world may hold, one stroke is never more than it was.
    if (work > most || (most !== Infinity && one > SCULPT_BUDGET)) throw Error(SCULPT_LIMIT);
  }
  return work;
}

/** What a new stroke in this world may still cost, and how it is counted. */
export function strokeRoom(r:Recipe,more:boolean,spent?:number):{model:Accounting;left:number} {
  return more ? {model:"strip",left:Math.min(SCULPT_BUDGET,READ_BUDGET-countWork(r,"strip"))}
              : {model:"surface",left:SCULPT_BUDGET-(spent ?? countWork(r))};
}
/** How long a world's drawing may be, with room for what a save adds. The worker holds the same line. */
export const TEXT_ROOM=MAX_BYTES-4096;
export const SCULPT_BUDGET=600_000_000;
export const SCULPT_LIMIT="This map can't take more of this brush. Use a smaller one, or undo some strokes to make room.";
export function strokeWork(r:Recipe,s:Recipe["edits"][number],model: Accounting = "columns") {
  const b = strokeBox(s);
  if(model==="strip" && !s.profile && s.pointsMm.length>1){
    // The ground its brush came near, and the few parts of it that each block of samples asks (field.ts `nearestParts`).
    const span=(i:number)=>1+Math.ceil(Math.max(0,Math.min(r.boundsMm[i+3],b[i+3])-Math.max(r.boundsMm[i],b[i]))/250);
    const side=3+Math.ceil(2*strokeReach(s)/250);
    let travel=0;
    for(let i=1;i<s.pointsMm.length;i++)travel+=Math.abs(s.pointsMm[i][0]-s.pointsMm[i-1][0])+Math.abs(s.pointsMm[i][2]-s.pointsMm[i-1][2]);
    const columns=Math.min(span(0)*span(2),side*(side+Math.ceil(travel/250)));
    return Math.min(legacyWork(r,s,b,"columns"),columns*span(1)*(s.op==="smooth"?2:4));
  }
  if((model==="surface" || model==="strip") && s.profile){
    const legacy=legacyWork(r,s,b,"columns");
    const p=s.profile;
    const n=s.pointsMm.length;
    // Preserve the single-operation guard for explicit full-detail volume
    // expansions. Smooth and Level blend toward a target, even on tall maps.
    if(!p.pitchMm && s.radiusMm>=64000 && p.curve!=="level" && (s.op==="add" || s.op==="dig") &&
       legacyWork(r,s,b,"volume")/n>SCULPT_BUDGET/4)return legacy;
    // Estimate projected samples, not the empty vertical space around a
    // surface. This pitch is for accounting only. No brush data is resampled.
    const step=p.pitchMm ?? Math.min(4000,landscapePitch(s.radiusMm)??250);
    const width=(i:number)=>Math.min(r.boundsMm[i+3],b[i+3])-Math.max(r.boundsMm[i],b[i]);
    const sites=(pitch:number)=>(3+Math.ceil(width(0)/pitch))*(3+Math.ceil(width(2)/pitch));
    // Bound a swept corridor by a starting square plus strips along each
    // axis. Include interpolation and normal halos. Still charge the whole
    // bounding rectangle at overview resolution for patch selection.
    const side=3+Math.ceil(2*strokeReach(s)/step);
    let travel=0;
    for(let i=1;i<n;i++){
      const a=s.pointsMm[i-1],d=s.pointsMm[i];
      travel+=Math.abs(a[0]-d[0])+Math.abs(a[2]-d[2]);
    }
    const area=Math.min(sites(step),side*(side+Math.ceil(travel/step)));
    const projection=n+(p.pitchMm?32:12)+(p.noise || p.form || s.op==="erode"?8:0);
    return Math.min(legacy,area*projection+sites(4000)*4);
  }
  return legacyWork(r,s,b,model==="volume"?"volume":"columns");
}

function legacyWork(r:Recipe,s:Recipe["edits"][number],b:ReturnType<typeof strokeBox>,model:"volume"|"columns"){
  if(s.profile?.pitchMm) {
    // Reserve projected work at each lattice site including interpolation halos.
    // Include a fixed per-column cost for fine reconstruction and revision indexing.
    const pitch=s.profile.pitchMm;
    const sites=(i:number)=>3+Math.ceil((Math.min(r.boundsMm[i+3],b[i+3])-Math.max(r.boundsMm[i],b[i]))/pitch);
    const projection = sites(0)*sites(2)*(32+s.pointsMm.length);
    const columns=(i:number)=>1+Math.ceil((Math.min(r.boundsMm[i+3],b[i+3])-Math.max(r.boundsMm[i],b[i]))/1000);
    return projection+columns(0)*columns(2)*8;
  }
  // A broad stroke must not inflate the cost of the existing history.
  // Preserve the original vertical reservation for old-band point sets.
  const fixedBand=r.boundsMm[1]===-128000 && s.pointsMm.every(([,y])=>y>=-8000 && y<=24000);
  const samples = (i: number) => 1 + Math.ceil((Math.min(i===1&&fixedBand?24000:r.boundsMm[i+3], b[i+3]) -
    Math.max(i===1&&fixedBand?-8000:r.boundsMm[i], b[i])) / 250);
  const n = s.pointsMm.length, depth = samples(1), volume = n * depth;
  const columns=samples(0)*samples(2);
  // Volumetric tools evaluate every segment per voxel. Keep the old guard
  // for them and for single footprints covering over 1/4 of the work limit.
  if(model==="volume" || !s.profile || columns*depth>SCULPT_BUDGET/4)return columns*volume;
  // Surface paths project once per column. Weight the simpler inner vertical
  // updates in groups of eight and reserve extra work for procedural noise.
  // Cap the saving at 20x and never increase an existing stroke's cost.
  const projected=n+Math.ceil(depth/8)+(s.profile.noise || s.profile.form || s.op==="erode" ? 8 : 0);
  return Math.min(columns*volume, Math.max(Math.ceil(columns*volume/20), columns*projected));
}
