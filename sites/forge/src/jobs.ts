import type { Tile } from "./voxel/residency.js";
import { studio as defaults } from "./voxel/studio.js";
import {channel} from "./voxel/basins.js";
import type { Recipe,Stroke } from "./voxel/recipe.js";
import type { MeshAnswer, MeshJob,PaintInput } from "./voxel/worker.js";

declare const __terrainVersion: string;

type Batch = {
  pending: Set<string>;
  answers: MeshAnswer[];
  resolve: (answers: MeshAnswer[]) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  // Keys not yet handed to a worker, one list per worker (its own chunks first).
  lists: string[][];
  sent: Map<Worker,number>;
  send: (worker: Worker, keys: string[]) => void;
};

// Pool size. A headset keeps one core for the page and one for its compositor,
// so stay at three workers there until a device run shows a fourth is free.
export function poolSize(cores: number, agent = "") {
  const headset = /OculusBrowser|Quest|Wolvic|Pico|BitBrowser/i.test(agent);
  return Math.max(1, Math.min(headset ? 3 : 6, (cores || 2) - 1));
}

// Keys a worker may hold at once. Two keep it busy across a round trip.
const AHEAD = 2;
// The chunk cache inside each worker is worth keeping: send a chunk back to
// the worker that made it last, unless another worker would sit idle.
const OWNERS = 8192;

/** A partial batch never reaches the scene. Late and duplicate answers have no effect. */
export class MeshJobs {
  private readonly workers: Worker[] = [];
  private readonly running = new Map<number, Batch>();
  // Each worker retains just one immutable spatial revision. Walking and
  // hovering over the same world only transfer keys and border descriptors.
  private readonly residents = new Map<Worker,{recipe:Recipe; revision:number}>();
  private readonly owners = new Map<string,number>();
  private jobs = 0;
  private stopped = false;

  constructor(private size: number) {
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
        worker.onmessage = (e: MessageEvent<MeshAnswer>) => this.answer(e.data, worker);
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
    this.owners.clear();
  }

  /**
   * Make `keys` across the pool. Chunks are handed out a few at a time as
   * workers finish, so one slow corner of a stroke never leaves the others idle.
   * Repainting and transport go out in one message per worker, as before.
   */
  run(recipe: Recipe, keys: string[], digest = false,transport?:Stroke,repaint?: (key:string)=>PaintInput,preview=false,tiles?:ReadonlyMap<string,Tile>): Promise<MeshAnswer[]> {
    if (this.stopped) return Promise.reject(new Error("Ground maker stopped. Reload to restart."));
    if (!keys.length) return Promise.resolve([]);
    const job = ++this.jobs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop("Ground maker timed out"), 60000);
      const pending = new Set(keys);
      const streamed = !repaint && !transport;
      const lists: string[][] = this.workers.map(() => []);
      let i = 0;
      for (const k of pending) {
        const owner = streamed ? this.owners.get(k) : undefined;
        lists[owner !== undefined && owner < lists.length ? owner : i++ % lists.length]!.push(k);
      }
      const marks=recipe.studio?.marks?.filter(m=>channel(m)||m.kind==="drain"||m.facing)??[];
      const blocks=recipe.studio?.blocks.filter(b=>b.blend)??[];
      const studio=blocks.length||marks.length||transport&&recipe.studio?.wind?
        {...defaults(),blocks,marks,sea:recipe.studio?.sea,wind:recipe.studio?.wind}:undefined;
      const sent = new Map<Worker,number>();
      const send = (worker: Worker, p: string[]) => {
        // Only clone the touched chunks into the paint worker. Keep the
        // displayed buffers live until every replacement is ready.
        const inputs=repaint?Object.fromEntries(p.map(key=>[key,repaint(key)])):undefined;
        const patches=tiles?Object.fromEntries(p.map(key=>[key,tiles.get(key)!])):undefined;
        const saved=streamed ? this.residents.get(worker) : undefined;
        const reuse=saved?.recipe===recipe;
        const revision=streamed ? (reuse ? saved.revision : job) : undefined;
        worker.postMessage({job,patches,revision,
          recipe:reuse ? undefined : {...recipe,edits:repaint?[]:recipe.edits,studio},
          keys:p,digest,transport,repaint:inputs,preview} satisfies MeshJob);
        if(revision!==undefined)this.residents.set(worker,{recipe,revision});
        else this.residents.delete(worker);
        sent.set(worker,(sent.get(worker)??0)+p.length);
      };
      const batch: Batch = { pending, answers: [], resolve, reject, timer, lists, sent, send };
      this.running.set(job, batch);
      try {
        if (!streamed) {
          lists.forEach((p,n)=>{ if(p.length) send(this.workers[n]!, p.splice(0)); });
        } else {
          for (let n = 0; n < this.workers.length; n++) this.feed(batch, n, AHEAD);
        }
      } catch (e) {
        this.stop(String(e));
      }
    });
  }

  // Hand worker n up to `room` more keys: its own first, then the far end of the longest other list.
  private feed(batch: Batch, n: number, room: number) {
    const worker = this.workers[n]!;
    const take: string[] = [];
    const own = batch.lists[n]!;
    // Larger handfuls early, single chunks near the end of the batch.
    const left = batch.lists.reduce((sum,l)=>sum+l.length,0);
    const handful = Math.max(1, Math.min(8, Math.floor(left / (this.workers.length * 4))));
    while (take.length < room * handful && own.length) take.push(own.shift()!);
    while (take.length < room * handful) {
      let longest: string[] | undefined;
      for (const l of batch.lists) if (l !== own && l.length > (longest?.length ?? 1)) longest = l;
      // A list with one key left is its owner's next: only take it when that is all there is.
      if (!longest) for (const l of batch.lists) if (l !== own && l.length) longest = l;
      if (!longest) break;
      take.push(longest.pop()!);
    }
    if (take.length) batch.send(worker, take);
  }

  private answer(a: MeshAnswer, worker?: Worker): void {
    const batch = this.running.get(a.job);
    if (!batch || !batch.pending.delete(a.key)) return;
    if (!a.error) batch.answers.push(a);
    const n = worker ? this.workers.indexOf(worker) : -1;
    if (!a.error && n >= 0 && a.mesh !== undefined && !a.weights && !a.flow) {
      this.owners.delete(a.key);
      this.owners.set(a.key, n);
      if (this.owners.size > OWNERS) this.owners.delete(this.owners.keys().next().value!);
    }
    if (!a.error && batch.pending.size) {
      if (n >= 0 && worker) {
        const left = (batch.sent.get(worker) ?? 1) - 1;
        batch.sent.set(worker, left);
        if (left < AHEAD) {
          try { this.feed(batch, n, 1); } catch (e) { this.stop(String(e)); }
        }
      }
      return;
    }
    this.running.delete(a.job);
    clearTimeout(batch.timer);
    batch.lists.forEach(l => l.length = 0);
    if (a.error) batch.reject(new Error("Chunk " + a.key + " failed. " + a.error));
    else batch.resolve(batch.answers);
  }
}
