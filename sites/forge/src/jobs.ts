import type { StrokeRequest } from "./voxel/stroke-job.js";
import type { Tile } from "./voxel/residency.js";
import { studio as defaults } from "./voxel/studio.js";
import {channel} from "./voxel/basins.js";
import type { Recipe,Stroke } from "./voxel/recipe.js";
import type { ShoreGround } from "./voxel/shore-ground.js";
import type { MeshAnswer, MeshJob,PaintInput } from "./voxel/worker.js";
import { quality } from "./quality-trials.js";
import { fullSizeCuts, reducedTerrain, speedTerrain } from "./quest-budget.js";
import { groundAhead } from "./voxel/ahead.js";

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

/** What the ground depends on besides the strokes: water, and rooms that shape it. */
function lean(recipe: Recipe, wind = false) {
  const { studio } = recipe, marks = studio?.marks?.filter((m) => channel(m) || m.kind === "drain" || m.facing) ?? [], blocks = studio?.blocks.filter((b) => b.blend) ?? [];
  return blocks.length || marks.length || wind && studio?.wind ? { ...defaults(), blocks, marks, sea: studio?.sea, wind: studio?.wind } : undefined;
}

/** A partial batch never reaches the scene. Late and duplicate answers have no effect. */
export class MeshJobs {
  private readonly workers: Worker[] = [];
  private readonly running = new Map<number, Batch>();
  // Each worker retains just one immutable spatial revision. Walking and
  // hovering over the same world only transfer keys and border descriptors.
  private readonly residents = new Map<Worker,{recipe:Recipe; revision:number}>();
  /** How many pieces each worker still has to make, and what it makes ahead: nothing, while it has any. */
  private readonly owes: number[] = [];
  /** Of each job, which worker makes which piece: also after the job failed, while the others are still at theirs. */
  private readonly makers = new Map<number, Map<string, number>>();
  private readonly filling = new Map<number, { worker: number; seen: Set<string> }>();
  /** What the next stroke is likely to touch, nearest first, on this ground. `seen`: what was asked for already, since when. */
  private next?: { recipe: Recipe; tiles: ReadonlyMap<string, Tile>; most: number };
  private seen = { recipe: undefined as Recipe | undefined, keys: new Set<string>(), since: 0 };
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
        this.owes[i] = 0;
        worker.onmessage = (e: MessageEvent<MeshAnswer>) => this.answer(e.data);
        worker.onerror = (e) => this.stop(e.message || "worker stopped");
        worker.onmessageerror = () => this.stop("unreadable worker answer");
      }
    } catch {
      this.stop("Cannot start the ground maker");
    }
  }

  dispose() { this.stop("Preview closed"); }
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
    this.filling.clear();
    this.makers.clear();
    this.next = undefined;
  }

  /** The workers give back the ground of older strokes they keep. It costs time once, at the next stroke, and changes nothing. */
  forget() {
    this.next = this.seen.recipe = undefined;
    for (const worker of this.workers) worker.postMessage({ forget: true });
  }

  /**
   * Workers with nothing else to do make these ready for a stroke that hasn't begun. Without a list it ends. Asked again and
   * again while somebody aims: a whole world goes to one worker at a time, because sending it takes the page a moment.
   * `most`: how many workers at once.
   */
  ahead(recipe?: Recipe, tiles?: ReadonlyMap<string, Tile>, most = 2) {
    this.next = groundAhead.open && recipe && tiles?.size && !this.stopped && !this.visit() ? { recipe, tiles, most } : undefined;
    if (!this.next) return;
    // Ground the hand has left may have had to give way to other ground: it is asked for again once the hand comes back.
    for (const key of this.seen.keys) if (!tiles!.has(key)) this.seen.keys.delete(key);
    let told = false;
    this.workers.forEach((worker, n) => {
      const knows = this.residents.get(worker)?.recipe === recipe;
      if (knows || !told) told = this.fill(n) && !knows || told;
    });
  }
  private fill(n: number) {
    if (!this.next || this.owes[n] || this.filling.size >= this.next.most || [...this.filling.values()].some(f => f.worker === n)) return false;
    const { recipe, tiles } = this.next, now = performance.now();
    // The workers give everything back after five minutes of rest.
    if (this.seen.recipe !== recipe || now - this.seen.since > 240000) this.seen = { recipe, keys: new Set(), since: now };
    for (const [key, tile] of tiles) {
      if (this.seen.keys.has(key) || !meshParts(new Set([key]), this.workers.length, tiles)[n]!.length) continue;
      this.seen.keys.add(key);
      const job = ++this.jobs, worker = this.workers[n]!;
      this.filling.set(job, { worker: n, seen: this.seen.keys });
      try {
        worker.postMessage({ job, ahead: true, keys: [key], patches: { [key]: tile }, ...this.told(worker, recipe, job) } satisfies MeshJob);
      } catch (e) { this.stop(String(e)); }
      return true;
    }
    return false;
  }
  /** The same for one that has just finished something and still has this world. */
  private goOn(n: number) {
    if (this.next && this.residents.get(this.workers[n]!)?.recipe === this.next.recipe) this.fill(n);
  }

  async prepare(recipe: Recipe, request: StrokeRequest) {
    const [answer] = await this.dispatch(recipe, ["stroke"], { prepare: request });
    if (!answer?.prepared) throw Error("Missing terrain preparation. Reload the editor.");
    return answer.prepared;
  }

  // A drag replaces only its tip. Pin the immutable base, so the next
  // pointer move does not clone the entire stroke history into each worker.
  preview(base: Recipe, tip: Stroke, keys: string[], tiles?: ReadonlyMap<string, Tile>, checkpoint?: number) {
    return this.dispatch(base, keys, { preview: true, tip, tiles, checkpoint });
  }

  /**
   * The exact ground under these columns of the shore, for the update that follows. Every worker takes a share: the plants
   * near a stroke wait behind it, and one worker alone would hold them up. A whole map goes in small parts, behind the
   * ground that they are making for the same world. A handful of columns isn't worth waking them all. `known`: where none is
   * asked for, that is an answer too: all the ground there is known already.
   */
  async shore(recipe: Recipe, columns: number[], known = false): Promise<ShoreGround | undefined> {
    if (!columns.length) return known ? { columns: new Int32Array(0), tops: new Float32Array(0), hollow: new Uint8Array(0) } : undefined;
    // Each column costs 64 vertical searches. A tunnel often touches just 8–12
    // columns, enough to keep the existing workers busy even on a small stroke.
    const size = columns.length <= 5 ? columns.length : Math.min(128, Math.ceil(columns.length / Math.max(1, this.workers.length))), shores: Record<string, number[]> = {};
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

  run(recipe: Recipe, keys: string[], digest = false,transport?:Stroke,repaint?: (key:string)=>PaintInput,preview=false,tiles?:ReadonlyMap<string,Tile>,volumeCommit=false): Promise<MeshAnswer[]> {
    return this.dispatch(recipe, keys, { digest, transport, repaint, preview, tiles, volumeCommit });
  }

  /** The ground a question is about: whole the first time a worker hears of it, by its number afterwards. */
  private told(worker: Worker, recipe: Recipe, job: number, edits = recipe.edits, studio = lean(recipe)) {
    const saved = this.residents.get(worker), reuse = saved?.recipe === recipe, revision = reuse ? saved!.revision : job;
    this.residents.set(worker, { recipe, revision });
    return { revision, recipe: reuse ? undefined : { ...recipe, edits, studio } };
  }

  private dispatch(recipe: Recipe, keys: string[], options: {
    prepare?: StrokeRequest; tip?: Stroke; checkpoint?: number; digest?: boolean; transport?: Stroke; repaint?: (key: string) => PaintInput;
    volumeCommit?: boolean; preview?: boolean; tiles?: ReadonlyMap<string, Tile>; shores?: Record<string, number[]>; places?: Record<string, number[]>;
  }): Promise<MeshAnswer[]> {
    const { prepare, tip, digest, transport, repaint, preview, tiles, shores, places } = options, exact = shores ?? places;
    if (this.stopped) return Promise.reject(new Error("Ground maker stopped. Reload to restart."));
    if (!keys.length) return Promise.resolve([]);
    const job = ++this.jobs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop("Ground maker timed out"), 60000);
      const pending = new Set(keys);
      const parts = meshParts(pending, this.workers.length, tiles), by = new Map(parts.flatMap((p, n) => p.map((key) => [key, n] as const)));
      this.makers.set(job, by);
      this.running.set(job, { pending, answers: [], resolve, reject, timer });
      parts.forEach((p, n) => { this.owes[n]! += p.length; });
      try {
        const studio=lean(recipe,!!transport);
        parts.forEach((p,n)=>{
          if(!p.length)return;
          // Only clone the touched chunks into the paint worker. Keep the
          // displayed buffers live until every replacement is ready.
          const inputs=repaint?Object.fromEntries(p.map(key=>[key,repaint(key)])):undefined;
          const patches=tiles?Object.fromEntries(p.map(key=>[key,tiles.get(key)!])):undefined;
          const worker=this.workers[n]!;
          // The worker keeps the ground of a question that may come again. Any other one makes it forget which it had.
          const about=tiles || tip || exact ? this.told(worker,recipe,job,repaint?[]:recipe.edits,studio) :
            {revision:undefined,recipe:{...recipe,edits:repaint?[]:recipe.edits,studio}};
          worker.postMessage({job,...(this.visit()?{visit:true as const}:{}),patches,shores:shores && Object.fromEntries(p.map(key=>[key,shores[key]!])),places:places && Object.fromEntries(p.map(key=>[key,places[key]!])),prepare,tip,checkpoint:options.checkpoint,...about,
            keys:p,landTrial:quality.land,reducedTerrain,speedTerrain,fullSizeCuts,digest,transport,repaint:inputs,preview,volumeCommit:options.volumeCommit} satisfies MeshJob);
          if(!prepare && about.revision===undefined)this.residents.delete(worker);
        });
      } catch (e) {
        this.stop(String(e));
      }
    });
  }

  private answer(a: MeshAnswer): void {
    const ahead = this.filling.get(a.job);
    if (ahead !== undefined) {
      this.filling.delete(a.job);
      if (a.interrupted) ahead.seen.delete(a.key);
      // The nearest piece still missing may be another worker's.
      for (let i = 0; i < this.workers.length; i++) this.goOn((ahead.worker + 1 + i) % this.workers.length);
      return;
    }
    const by = this.makers.get(a.job), n = by?.get(a.key);
    if (n !== undefined) {
      by!.delete(a.key);
      if (!by!.size) this.makers.delete(a.job);
      // Only once whoever waits for this answer has asked for more.
      if (!--this.owes[n]! && this.next) setTimeout(() => this.goOn(n));
    }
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
