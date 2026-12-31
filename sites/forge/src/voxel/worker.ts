/**
 * The Forge's mesher, off the page's thread: given a recipe and chunk names, each chunk's field and surface, timed.
 * Each answer names its job. The page stages the full batch and ignores canceled previews. Transfer exposure and two packed material attributes per vertex.
 * The palette stays on the page so repainting never needs a field job.
 *
 * No world, kit or DOM dependency beyond a worker's own `postMessage`: this file can move into the kit as it is.
 */
import { groundAhead } from "./ahead.js";
import { landscapeBounds } from "./strokes.js";
import { border,heightsAhead,hillGrid,solid,volumeField,type Tile } from "./residency.js";
import {terrainLevels,type Levels} from "./distant.js";
import {surfaceWeights} from "./surface.js";
import { sha256Hex } from "./canonical.js";
import { BasinCache } from "./basins.js";
import { type ChunkKey, BrushCache, HALO, KEEP_BYTES, fieldReader, forgetLifts, parseKey, previewBasin, sculptedBasin } from "./field.js";
import { KeptHeights } from "./kept-heights.js";
import { meshChunk } from "./mc.js";
import {transport} from "./transport.js";
import { shoreGround, type ShoreGround } from "./shore-ground.js";
import { prepareStroke, type PreparedStroke, type StrokeRequest } from "./stroke-job.js";
import type { Recipe,Stroke } from "./recipe.js";

export type PaintInput={positions:Float32Array;normals:Float32Array};
export interface MeshJob {
  /** Only this: give back what is kept of older strokes. No answer comes. */
  forget?: true;
  /** Nobody sculpts where this comes from: nothing is kept of older strokes. */
  visit?: true;
  prepare?: StrokeRequest;
  /** Nobody draws yet: works out what the strokes made of these pieces, in small parts, for whoever begins there next. */
  ahead?: true;
  /** Interrupt just the idle slices. Keep the resident world and all completed work. */
  cancelAhead?: true;
  tip?: Stroke;
  /** Number of edits already displayed when a preview overtakes a commit. */
  checkpoint?: number;
  /** An edit to solid ground is finishing, as distinct from a load or LOD update. */
  volumeCommit?: boolean;
  repaint?:Record<string,PaintInput>;
  /** The columns of the shore to read the exact ground of, for each key. */
  shores?: Record<string,number[]>;
  /** Places to read the exact ground at, for each key: x and z in turn, in mm. */
  places?: Record<string,number[]>;
  job: number;
  recipe?: Recipe;
  revision?: number;
  transport?:Stroke;
  keys: string[];
  /** Also give each chunk's field digest (SHA-256 of its samples): for a trial comparing two loads. */
  digest?: boolean;
  preview?: boolean;
  patches?: Record<string,Tile>;
}

export interface MeshAnswer {
  job: number;
  key: string;
  interrupted?: boolean;
  atCapacity?: boolean;
  /** Null where the chunk holds no surface. */
  mesh: Levels & { bounds: number[]; positions: Float32Array; normals: Float32Array; wear: Uint8Array; paint:Uint8Array; worn: boolean; fullCount: number; } | null;
  prepared?: PreparedStroke;
  shore?: ShoreGround;
  /** The ground's height at each of the places asked for; NaN where there is none. */
  heights?: Float64Array;
  flow?:number[];
  weights?:Uint8Array;
  hillHit?: boolean;
  fieldMs: number;
  meshMs: number;
  digest: string | null;
  /** Why a preview had to cut every stream, on the first answer only. The ground is right, only late. */
  slow?: string;
  /** Why this chunk couldn't be made, where it couldn't: the answer still comes, so nothing waits for it forever. */
  error?: string;
}

// When comparing preparation, share the field allowance between the two
// representations. Converting a height grid can need both at once.
const fields: BrushCache = new BrushCache(undefined,undefined,groundAhead.open ? () => surfaces.kept : undefined);
const surfaces: KeptHeights = new KeptHeights(undefined,groundAhead.open ? () => KEEP_BYTES-fields.kept : undefined);
// Five minutes without a change to the ground, and the memory goes back.
const REST = 300000;
let rest: ReturnType<typeof setTimeout> | undefined;
const forget = () => { given++; fields.forget(); surfaces.forget(); forgetLifts(); };
const later = () => { clearTimeout(rest); rest = setTimeout(forget, REST); };
const heights = () => { later(); return surfaces; };
/** As the last message said it: ground asked for while editing may be read only once they explore. */
let visit = false;
const beds = new BasinCache();

// Surface previews can slip between pieces. A tunnel preview can itself convert dozens
// of pieces to solid ground, so it waits behind already submitted work. Idle preparation
// stops at the next slice when a real request arrives.
const PART = 1;
const largeVolume = (stroke: Stroke | undefined, count: number) =>
  stroke !== undefined && !stroke.profile && count > 4;
const waiting: (() => void)[] = [];
let port: MessagePort | undefined;
/** Lets the messages in that came meanwhile. */
function pause() {
  if (!port) {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => waiting.shift()!();
    port = channel.port2;
  }
  return new Promise<void>((go) => { waiting.push(go); port!.postMessage(0); });
}
/** End of the last ordered batch on this worker. */
let turn = Promise.resolve();
/** Interrupt speculative work without discarding completed cache entries. */
let given = 0;
async function fill(recipe: Recipe, key: string, tile?: Tile) {
  const c = tile ? { cx: tile.x / tile.span, cy: tile.cy, cz: tile.z / tile.span, cellMm:tile.span*1000/32 } : parseKey(key), was = given;
  const parts = tile && !solid(tile) ? heightsAhead(recipe, tile, surfaces) : fields.ahead(recipe, c, true);
  for (;;) {
    for (const end = performance.now() + PART; performance.now() < end;) if (parts.next().done) return;
    await pause();
    if (visit || given !== was) return true;
  }
}

type Field = ReturnType<BrushCache["prepare"]>;
// Profile-only patches need no 3D chunk index or replay checkpoints.
// Keep this lazy even across revision reuse. A later zoom can request
// exact chunks from the same immutable recipe.
function deferredField(recipe:Recipe, settled:boolean, checkpoint?:number, batch?: ChunkKey[]):Field {
  let read:Field|undefined;
  return c=>{
    if(!read){
      read=fields.prepare(recipe,!visit,checkpoint,batch,settled);
      later();
    }
    return read(c);
  };
}
type Resident = { revision:number; recipe:Recipe; field:Field; top?:(x:number,z:number)=>number };
let resident:Resident|undefined;
const scope = self as unknown as { onmessage: ((e: MessageEvent<MeshJob>) => void) | null; postMessage(m: unknown, transfer: Transferable[]): void };

scope.onmessage = async (e) => {
  if (e.data.cancelAhead) { given++; return; }
  if (e.data.forget) { clearTimeout(rest); forget(); return; }
  if (!e.data.ahead) given++;
  visit = !!e.data.visit;
  if (visit) surfaces.forget();
  const { job, revision, keys, digest } = e.data;
  // A worker's message port is FIFO. Capture the revision before the first
  // await so a late simplification cannot swap in a newer recipe.
  const prior=revision!==undefined && resident?.revision===revision ? resident : undefined;
  const base=e.data.recipe??prior?.recipe;
  if (!base) {
    scope.postMessage({job,key:keys[0],error:"Missing terrain revision",mesh:null,fieldMs:0,meshMs:0,digest:null} satisfies MeshAnswer,[]);
    return;
  }
  const recipe = e.data.tip ? { ...base, edits: [...base.edits, e.data.tip], boundsMm:e.data.tip.profile?.pitchMm ? landscapeBounds(base.boundsMm,[e.data.tip]) : base.boundsMm } : base;
  // Preparation is independent of the mesh cache. A preview can still reuse
  // the previous revision while the commit waits on Web Crypto.
  if (e.data.prepare) {
    const answer = { job, key: keys[0], mesh: null, fieldMs: 0, meshMs: 0, digest: null };
    try {
      const prepared = await prepareStroke(recipe, e.data.prepare);
      scope.postMessage({ ...answer, prepared } satisfies MeshAnswer, []);
    } catch (error) {
      scope.postMessage({ ...answer, error: String((error as Error).message || error).slice(0, 200) } satisfies MeshAnswer, []);
    }
    return;
  }
  const cached = e.data.transport || e.data.repaint ? undefined : prior?.field ?? deferredField(base,true);
  resident = revision !== undefined && cached ? { recipe: base, revision, field: cached } : undefined;
  if (e.data.ahead) {
    later();
    const start = given;
    for (const key of keys) {
      const interrupted = visit || given !== start || await fill(base, key, e.data.patches?.[key]).catch(() => false) === true;
      const minimum = (base.grid.chunkCells+1+2*HALO)**3 * Int16Array.BYTES_PER_ELEMENT;
      const atCapacity = fields.kept + surfaces.kept + minimum > KEEP_BYTES;
      scope.postMessage({ job, key, interrupted, atCapacity, mesh: null, fieldMs: 0, meshMs: 0, digest: null } satisfies MeshAnswer, []);
    }
    return;
  }
  const batch = largeVolume(e.data.tip, keys.length) ? keys.flatMap(key => {
    const t = e.data.patches?.[key];
    if (!t) return [parseKey(key)];
    return !t.surface && t.span*1000/32 === recipe.grid.cellMm ? [{cx:t.x/t.span,cy:t.cy,cz:t.z/t.span}] : [];
  }) : undefined;
  const field = e.data.tip ? deferredField(recipe,false,e.data.checkpoint,batch) : cached, mine = resident;
  let done = () => {};
  if (!e.data.preview || largeVolume(e.data.tip, keys.length)) {
    const before = turn;
    turn = new Promise((go) => { done = go; });
    await before;
  }
  // Without these pages the first patch cuts every stream instead: slower, the same ground.
  let slow: string | undefined;
  if (e.data.tip && e.data.preview && e.data.patches) try {
    previewBasin(base, recipe, e.data.tip, Object.values(e.data.patches), beds);
  } catch (err) {
    slow = String((err as Error)?.message ?? err).slice(0, 200) || "Worker error";
  }
  // A large tunnel preview queues behind these blocks anyway. Posting a
  // separate message for each block only delays the next completed cut.
  const yieldBetween = groundAhead.open && !e.data.preview && !e.data.volumeCommit;
  let first = true;
  for (const key of keys) {
    if (yieldBetween && !first) await pause();
    first = false;
    try {
      const shore=e.data.shores?.[key], places=e.data.places?.[key];
      if(shore || places){
        const start=performance.now();
        sculptedBasin(recipe,beds);
        const top=mine?.top ?? fieldReader(recipe).top;
        if(mine)mine.top=top;
        if(places){
          const heights=Float64Array.from({length:places.length/2},(_,i)=>top(places[i*2]!,places[i*2+1]!));
          scope.postMessage({job,key,heights,mesh:null,fieldMs:performance.now()-start,meshMs:0,digest:null} satisfies MeshAnswer,[heights.buffer]);
          continue;
        }
        const read=shoreGround(recipe,top,shore!);
        scope.postMessage({job,key,shore:read,mesh:null,fieldMs:performance.now()-start,meshMs:0,digest:null} satisfies MeshAnswer,
          [read.columns.buffer as ArrayBuffer,read.tops.buffer as ArrayBuffer,read.hollow.buffer as ArrayBuffer]);
        continue;
      }
      const input=e.data.repaint?.[key];
      if(input){
        const weights=surfaceWeights(recipe.studio?.marks,parseKey(key),input.positions,input.normals);
        scope.postMessage({job,key,weights,mesh:null,fieldMs:0,meshMs:0,digest:null} satisfies MeshAnswer,[weights.buffer]);
        continue;
      }
      if(e.data.transport){
        const start=performance.now();
        const flow=transport(recipe,e.data.transport);
        scope.postMessage({job,key,flow,mesh:null,fieldMs:performance.now()-start,meshMs:0,digest:null} satisfies MeshAnswer,[]);
        continue;
      }
      const [answer, transfer] = await make(job, recipe, key, field!, digest, e.data.preview, e.data.patches?.[key]);
      if (slow) { answer.slow = slow; slow = undefined; }
      scope.postMessage(answer, transfer);
    } catch (err) {
      scope.postMessage({ job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null, error: String((err as Error)?.message ?? err).slice(0, 200) || "Worker error" } satisfies MeshAnswer, []);
    }
  }
  done();
};

/** One chunk: its field, its surface, timed, and what to hand over without copying. */
async function make(job: number, recipe: Recipe, key: string, field: Field, digest?: boolean, preview?:boolean, tile?: Tile): Promise<[MeshAnswer, Transferable[]]> {
  {
    const t0 = performance.now();
    // Prime both the exact and height-only field paths once per recipe.
    sculptedBasin(recipe, beds);
    const before = fields.hits;
    if (tile && digest) throw Error("Terrain digests require the original field.");
    const chunk = tile ? {cx:tile.x/tile.span,cy:tile.cy,cz:tile.z/tile.span} : parseKey(key);
    const cellMm = tile ? tile.span*1000/32 : recipe.grid.cellMm;
    // Coarse profiles use the same signed brush operations. Caves stay exact.
    const f = tile?.surface ? undefined : cellMm===recipe.grid.cellMm ? field(chunk)
      : !tile?.volume ? undefined : groundAhead.open && !visit && tile.span<=32 ? field({...chunk,cellMm}) : volumeField(recipe,tile,tile.cy);
    const t1 = performance.now();
    const m = !f && tile ? hillGrid(recipe,tile,visit ? undefined : heights()) : !digest && f?.crosses ? meshChunk(f, cellMm,true,tile?.volume ? recipe.boundsMm : undefined) : null;

    let mesh: MeshAnswer["mesh"] = null;
    const transfer: Transferable[] = [];
    if (m && m.indices.length) {
      if(f && tile && tile.edges.some(e=>e>.25)) border(recipe,tile,m);
      const wear = m.wear;
      const paint=surfaceWeights(recipe.studio?.marks,chunk,m.positions,m.normals,tile?.span,tile?.surface);
      if(m.relief)for(let i=0;i<m.relief.length;i+=2){
        paint[i*4+6]=m.relief[i]!;
        paint[i*4+7]=m.relief[i+1]!;
      }
      transfer.push(paint.buffer);
      const levels:Levels = preview ? {indices:m.indices} : await terrainLevels(m,paint,tile?.span,!!tile);
      const bounds = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i=0; i<m.positions.length; i+=3) for (let k=0; k<3; k++) {
        const v = m.positions[i+k]!;
        bounds[k] = Math.min(bounds[k]!, v);
        bounds[k+3] = Math.max(bounds[k+3]!, v);
      }
      mesh = { bounds, paint, positions: m.positions, normals: m.normals, wear, worn: !!f?.wear && wear.some(v => v > 0), ...levels, fullCount: m.indices.length };
      if (levels.bands) transfer.push(levels.bands.buffer);
      transfer.push(m.positions.buffer, m.normals.buffer, wear.buffer, levels.indices.buffer);
    }
    const t2=performance.now();
    const answer: MeshAnswer = { job, key, mesh, hillHit: fields.hits !== before, fieldMs: t1 - t0, meshMs: t2 - t1, digest: digest ? await sha256Hex(new Uint8Array(f!.values.buffer)) : null };
    return [answer, transfer];
  }
}
