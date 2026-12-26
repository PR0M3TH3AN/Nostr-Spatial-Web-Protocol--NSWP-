import type { StrokeRequest } from "./voxel/stroke-job.js";
import type { Tile } from "./voxel/residency.js";
import { studio as defaults } from "./voxel/studio.js";
import {channel} from "./voxel/basins.js";
import type { Recipe,Stroke } from "./voxel/recipe.js";
import type { ShoreGround } from "./voxel/shore-ground.js";
import type { MeshAnswer, MeshJob,PaintInput } from "./voxel/worker.js";

declare const __terrainVersion: string;

type Batch = {
  pending: Set<string>;
  answers: MeshAnswer[];
  resolve: (answers: MeshAnswer[]) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * Which worker makes which piece. An 8 m piece and a piece of open surface up to 32 m always go to the same one, by their
 * place on the map, because that worker keeps what the older strokes made of them (BrushCache, KeptHeights) and the hills of the whole column. Everything else, and every
 * other question, goes where the least is waiting. Coarser columns stay together too: they sample the same hills.
 */
export function meshParts(keys: Set<string>, count: number, tiles?: ReadonlyMap<string, Tile>) {
  const parts: string[][] = Array.from({ length: count }, () => []), rest: string[] = [];
  for (const key of keys) {
    const tile = tiles?.get(key), at = tile ? tile.span === 8 || tile.span < 64 && !tile.volume ? [tile.x / tile.span, tile.z / tile.span] : undefined : /^(-?\d+),-?\d+,(-?\d+)$/.exec(key)?.slice(1).map(Number);
    if (at) parts[(((at[0]! + at[1]!) % count) + count) % count]!.push(key);
    else rest.push(key);
  }
  let next = 0;
  let previous: Tile | undefined;
  for (const key of rest) {
    const tile = tiles?.get(key);
    if (!tile || !previous || tile.x !== previous.x || tile.z !== previous.z || tile.span !== previous.span) {
      next = 0;
      for (let i = 1; i < count; i++) if (parts[i]!.length < parts[next]!.length) next = i;
    }
    parts[next]!.push(key);
    previous = tile;
  }
  return parts;
}

/** A partial batch never reaches the scene. Late and duplicate answers have no effect. */
export class MeshJobs {
  private readonly workers: Worker[] = [];
  private readonly running = new Map<number, Batch>();
  // Each worker retains just one immutable spatial revision. Walking and
  // hovering over the same world only transfer keys and border descriptors.
  private readonly residents = new Map<Worker,{recipe:Recipe; revision:number}>();
  private jobs = 0;
  private stopped = false;

  /** `visit`: whether nobody can sculpt just now, asked at every job. */
  constructor(private size: number, private readonly visit = () => false) {
    this.start(false);
  }

  get count() { return this.size; }
  get failed() { return this.stopped; }

  // One fresh fetch and a smaller pool on a failed initial load. Never replay an edit.
  retryStartup(): boolean {
    if (!this.stopped || this.retried) return false;
    this.retried = true;
    this.size = 1;
    this.stopped = false;
    this.start(true);
    return !this.stopped;
  }

  private retried = false;
  private start(retry: boolean) {
    const url = new URL("./forge-worker.js", document.baseURI);
    if (typeof __terrainVersion !== "undefined") url.searchParams.set("v", __terrainVersion);
    if (retry) url.searchParams.set("retry", "1");
    try {
      for (let i = 0; i < this.size; i++) {
        const worker = new Worker(url, { type: "module" });
        this.workers.push(worker);
        worker.onmessage = (e: MessageEvent<MeshAnswer>) => this.answer(e.data);
        worker.onerror = (e) => this.stop(e.message || "worker stopped");
        worker.onmessageerror = () => this.stop("unreadable worker answer");
      }
    } catch {
      this.stop("Cannot start the ground maker");
    }
  }

  private stop(reason: string): void {
    this.stopped = true;
    for (const worker of this.workers) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
    }
    this.workers.length = 0;
    for (const batch of this.running.values()) {
      clearTimeout(batch.timer);
      batch.reject(new Error(reason + ". Reload to restart the ground maker."));
    }
    this.running.clear();
    this.residents.clear();
  }

  /** The workers give back the ground of older strokes they keep. It costs time once, at the next stroke, and changes nothing. */
  forget() {
    for (const worker of this.workers) worker.postMessage({ forget: true });
  }

  async prepare(recipe: Recipe, request: StrokeRequest) {
    const [answer] = await this.dispatch(recipe, ["stroke"], { prepare: request });
    if (!answer?.prepared) throw Error("Missing terrain preparation. Reload the editor.");
    return answer.prepared;
  }

  // A drag replaces only its tip. Pin the immutable base, so the next
  // pointer move does not clone the entire stroke history into each worker.
  preview(base: Recipe, tip: Stroke, keys: string[], tiles?: ReadonlyMap<string, Tile>) {
    return this.dispatch(base, keys, { preview: true, tip, tiles });
  }

  /**
   * The exact ground under these columns of the shore, for the update that follows. Every worker takes a share: the plants
   * near a stroke wait behind it, and one worker alone would hold them up. A whole map goes in small parts, behind the
   * ground that they are making for the same world. A handful of columns isn't worth waking them all. `known`: where none is
   * asked for, that is an answer too: all the ground there is known already.
   */
  async shore(recipe: Recipe, columns: number[], known = false): Promise<ShoreGround | undefined> {
    if (!columns.length) return known ? { columns: new Int32Array(0), tops: new Float32Array(0), hollow: new Uint8Array(0) } : undefined;
    const size = Math.min(128, Math.max(8, Math.ceil(columns.length / Math.max(1, this.workers.length)))), shores: Record<string, number[]> = {};
    for (let i = 0; i < columns.length; i += size) shores["shore" + i] = columns.slice(i, i + size);
    const parts = (await this.dispatch(recipe, Object.keys(shores), { shores })).map((a) => a.shore!);
    if (parts.length === 1) return parts[0];
    const out = { columns: new Int32Array(columns.length), tops: new Float32Array(columns.length * 64), hollow: new Uint8Array(columns.length) };
    let at = 0;
    for (const p of parts) {
      out.columns.set(p.columns, at); out.tops.set(p.tops, at * 64); out.hollow.set(p.hollow, at);
      at += p.columns.length;
    }
    return out;
  }

  /** The exact ground at these places (x and z in turn, mm), by `x * 1048576 + z`. In small parts, for every worker the same. */
  async heights(recipe: Recipe, places: number[]): Promise<Map<number, number>> {
    const parts: Record<string, number[]> = {}, out = new Map<number, number>();
    for (let i = 0; i < places.length; i += 256) parts["places" + i] = places.slice(i, i + 256);
    for (const { key, heights } of await this.dispatch(recipe, Object.keys(parts), { places: parts }))
      heights!.forEach((y, i) => out.set(parts[key]![i * 2]! * 1048576 + parts[key]![i * 2 + 1]!, y));
    return out;
  }

  run(recipe: Recipe, keys: string[], digest = false,transport?:Stroke,repaint?: (key:string)=>PaintInput,preview=false,tiles?:ReadonlyMap<string,Tile>): Promise<MeshAnswer[]> {
    return this.dispatch(recipe, keys, { digest, transport, repaint, preview, tiles });
  }

  private dispatch(recipe: Recipe, keys: string[], options: {
    prepare?: StrokeRequest; tip?: Stroke; digest?: boolean; transport?: Stroke; repaint?: (key: string) => PaintInput;
    preview?: boolean; tiles?: ReadonlyMap<string, Tile>; shores?: Record<string, number[]>; places?: Record<string, number[]>;
  }): Promise<MeshAnswer[]> {
    const { prepare, tip, digest, transport, repaint, preview, tiles, shores, places } = options, exact = shores ?? places;
    if (this.stopped) return Promise.reject(new Error("Ground maker stopped. Reload to restart."));
    if (!keys.length) return Promise.resolve([]);
    const job = ++this.jobs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop("Ground maker timed out"), 60000);
      const pending = new Set(keys);
      this.running.set(job, { pending, answers: [], resolve, reject, timer });
      const parts = meshParts(pending, this.workers.length, tiles);
      try {
        const marks=recipe.studio?.marks?.filter(m=>channel(m)||m.kind==="drain"||m.facing)??[];
        const blocks=recipe.studio?.blocks.filter(b=>b.blend)??[];
        const studio=blocks.length||marks.length||transport&&recipe.studio?.wind?
          {...defaults(),blocks,marks,sea:recipe.studio?.sea,wind:recipe.studio?.wind}:undefined;
        parts.forEach((p,n)=>{
          if(!p.length)return;
          // Only clone the touched chunks into the paint worker. Keep the
          // displayed buffers live until every replacement is ready.
          const inputs=repaint?Object.fromEntries(p.map(key=>[key,repaint(key)])):undefined;
          const patches=tiles?Object.fromEntries(p.map(key=>[key,tiles.get(key)!])):undefined;
          const worker=this.workers[n]!;
          const saved=(tiles || tip || exact) && this.residents.get(worker);
          const reuse=saved?.recipe===recipe;
          const revision=tiles || tip || exact ? (reuse ? saved.revision : job) : undefined;
          worker.postMessage({job,...(this.visit()?{visit:true as const}:{}),patches,shores:shores && Object.fromEntries(p.map(key=>[key,shores[key]!])),places:places && Object.fromEntries(p.map(key=>[key,places[key]!])),revision,prepare,tip,
            recipe:reuse ? undefined : {...recipe,edits:repaint?[]:recipe.edits,studio},
            keys:p,digest,transport,repaint:inputs,preview} satisfies MeshJob);
          if(prepare)return;
          if(revision!==undefined)this.residents.set(worker,{recipe,revision});
          else this.residents.delete(worker);
        });
      } catch (e) {
        this.stop(String(e));
      }
    });
  }

  private answer(a: MeshAnswer): void {
    const batch = this.running.get(a.job);
    if (!batch || !batch.pending.delete(a.key)) return;
    if (!a.error) batch.answers.push(a);
    if (!a.error && batch.pending.size) return;
    this.running.delete(a.job);
    clearTimeout(batch.timer);
    if (a.error) batch.reject(new Error(a.key === "stroke" ? a.error : "Chunk " + a.key + " failed. " + a.error));
    else batch.resolve(batch.answers);
  }
}
