import type { Tile } from "./voxel/residency.js";
import {channel} from "./voxel/basins.js";
import type { Recipe,Stroke } from "./voxel/recipe.js";
import type { MeshAnswer, MeshJob,PaintInput } from "./voxel/worker.js";

type Batch = {
  pending: Set<string>;
  answers: MeshAnswer[];
  resolve: (answers: MeshAnswer[]) => void;
  reject: (reason: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};

/** A partial batch never reaches the scene. Late and duplicate answers have no effect. */
export class MeshJobs {
  private readonly workers: Worker[] = [];
  private readonly running = new Map<number, Batch>();
  private jobs = 0;
  private stopped = false;

  constructor(readonly count: number) {
    for (let i = 0; i < count; i++) {
      const worker = new Worker(new URL("./forge-worker.js", document.baseURI), { type: "module" });
      worker.onmessage = (e: MessageEvent<MeshAnswer>) => this.answer(e.data);
      worker.onerror = (e) => this.stop(e.message || "worker stopped");
      worker.onmessageerror = () => this.stop("unreadable worker answer");
      this.workers.push(worker);
    }
  }

  private stop(reason: string): void {
    this.stopped = true;
    for (const worker of this.workers) worker.terminate();
    for (const batch of this.running.values()) {
      clearTimeout(batch.timer);
      batch.reject(new Error(reason + ". Reload to restart the ground maker."));
    }
    this.running.clear();
  }

  run(recipe: Recipe, keys: string[], digest = false,transport?:Stroke,repaint?: (key:string)=>PaintInput,preview=false,tiles?:ReadonlyMap<string,Tile>): Promise<MeshAnswer[]> {
    if (this.stopped) return Promise.reject(new Error("Ground maker stopped. Reload to restart."));
    if (!keys.length) return Promise.resolve([]);
    const job = ++this.jobs;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop("Ground maker timed out"), 60000);
      const pending = new Set(keys);
      this.running.set(job, { pending, answers: [], resolve, reject, timer });
      const parts: string[][] = this.workers.map(() => []);
      let i = 0;
      for (const k of pending) parts[i++ % parts.length]!.push(k);
      try {
        const marks=recipe.studio?.marks?.filter(m=>channel(m)||m.kind==="drain"||m.facing)??[];
        const blocks=recipe.studio?.blocks.filter(b=>b.blend)??[];
        const studio=blocks.length||marks.length||transport&&recipe.studio?.wind?{...recipe.studio!,blocks,lights:[],plants:undefined,backdrop:undefined,marks}:undefined;
        parts.forEach((p,n)=>{
          if(!p.length)return;
          // Only clone the touched chunks into the paint worker. Keep the
          // displayed buffers live until every replacement is ready.
          const inputs=repaint?Object.fromEntries(p.map(key=>[key,repaint(key)])):undefined;
          const patches=tiles?Object.fromEntries(p.map(key=>[key,tiles.get(key)!])):undefined;
          this.workers[n]!.postMessage({job,patches,recipe:{...recipe,edits:repaint?[]:recipe.edits,studio},keys:p,digest,transport,repaint:inputs,preview} satisfies MeshJob);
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
    if (a.error) batch.reject(new Error("Chunk " + a.key + " failed. " + a.error));
    else batch.resolve(batch.answers);
  }
}
