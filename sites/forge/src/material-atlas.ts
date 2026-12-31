import * as T from "three";
import { slots, type FinishLayer, type Finishes } from "./environment.js";
import { side, bakeRows } from "./material-bake.js";
import { questBudget } from "./quest-budget.js";

// One array shared by construction and both terrain variants. No worker or
// backing array for ordinary worlds. Keep only the latest request per slot.
const count = slots.indexOf("water"),
  stride = side * side * 8;
function array(n: number, depth: number) {
  const t = new T.DataArrayTexture(new Uint8Array(n * n * 4 * depth), n, n, depth);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = n > 1;
  t.magFilter = T.LinearFilter;
  t.minFilter = n > 1 ? T.LinearMipmapLinearFilter : T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export function bakeKey(f: FinishLayer) {
  return JSON.stringify([f.color, f.bump, f.rough, f.shine, f.reflect, f.layers]);
}
type Job = { key: string; finish: FinishLayer; index: number };
export class MaterialAtlas {
  readonly texture = { value: array(1, 1) };
  readonly ready = new Float32Array(slots.length);
  private wanted = new Map<number, Job>();
  private loaded = new Map<number, string>();
  private worker?: Worker;
  private failed = false;
  private busy?: Job;
  private timer?: ReturnType<typeof setTimeout>;
  private entries = new Map<string, Uint8Array>();
  private queue = new Map<number, Job>();
  private redraw?: () => void;
  private tile?: Uint8Array;
  // Keep the builder's image in the last slice. Until a paint stack comes
  // along a single 16² slice suffices. Both sizes have the same wrap and mips.
  setTile(bytes: Uint8Array) {
    if (!questBudget) return;
    this.tile = bytes;
    if (this.texture.value.image.width === 1) {
      this.texture.value.dispose();
      this.texture.value = array(16, 1);
    }
    const t = this.texture.value, { width, depth, data } = t.image;
    const start = (depth - 1) * width * width;
    // Nibbles scaled by 16 instead of 17. Even the mean of a 4×4 block
    // fits exactly in a byte. The shader restores 240 to white.
    for (let y = 0; y < width; y++) for (let x = 0; x < width; x++) {
      data![4 * (start + x + y * width)] = bytes[(x & 15) + 16 * (y & 15)]! / 17 * 16;
    }
    t.addLayerUpdate(depth - 1);
    t.needsUpdate = true;
  }
  // The current finish and library sphere share the world bake. A library-only
  // preview uses one replaceable queue entry and never allocates a GPU slice.
  sample(f: FinishLayer, notify: () => void) {
    const key = bakeKey(f);
    const hit = this.entries.get(key);
    if (hit) return hit;
    for (const [i, loaded] of this.loaded)
      if (loaded === key) return this.texture.value.image.data!.subarray(i * stride, (i + 1) * stride) as Uint8Array;
    this.redraw = notify;
    if (this.busy?.key !== key && !Array.from(this.queue.values()).some((job) => job.key === key)) {
      this.queue.set(-1, { index: -1, key, finish: f });
      this.next();
    }
    return undefined;
  }
  apply(p: Finishes) {
    for (let i = 0; i < count; i++) {
      const f = p.finishes?.[slots[i]];
      if (!f?.layers?.some((l) => !l.off && l.opacity)) {
        this.wanted.delete(i);
        this.queue.delete(i);
        this.ready[i] = 0;
        continue;
      }
      const key = bakeKey(f);
      if (this.wanted.get(i)?.key === key) continue;
      const job = { key, index: i, finish: f };
      this.wanted.set(i, job);
      this.queue.delete(i);
      if (this.loaded.get(i) === key) {
        this.ready[i] = 1;
        continue;
      }
      const hit = this.entries.get(key);
      if (hit) {
        this.upload(i, key, hit);
        continue;
      }
      this.ready[i] = 0;
      if (this.busy?.key !== key) this.queue.set(i, job);
    }
    this.next();
  }
  private upload(i: number, key: string, pixels: Uint8Array) {
    if (this.texture.value.image.width < side) {
      this.texture.value.dispose();
      this.texture.value = array(side, count * 2 + Number(questBudget));
      if (this.tile) this.setTile(this.tile);
    }
    const t = this.texture.value;
    t.image.data!.set(pixels, i * stride);
    t.addLayerUpdate(i * 2);
    t.addLayerUpdate(i * 2 + 1);
    t.needsUpdate = true;
    this.loaded.set(i, key);
    this.ready[i] = 1;
  }
  private finish(job: Job, pixels: Uint8Array) {
    if (this.busy !== job) return;
    this.busy = undefined;
    this.entries.set(job.key, pixels);
    if (this.entries.size > 4) this.entries.delete(this.entries.keys().next().value!);
    for (const [i, current] of this.wanted)
      if (current.key === job.key) {
        this.queue.delete(i);
        this.upload(i, job.key, pixels);
      }
    if (this.queue.get(-1)?.key === job.key) this.queue.delete(-1);
    const notify = this.redraw;
    this.redraw = undefined;
    this.next();
    notify?.();
  }
  private next() {
    if (this.busy) return;
    clearTimeout(this.timer);
    const job = this.queue.values().next().value;
    if (!job) {
      if (this.worker)
        this.timer = setTimeout(() => {
          this.worker?.terminate();
          this.worker = undefined;
        }, 12000);
      return;
    }
    this.busy = job;
    this.queue.delete(job.index);
    const fallback = () => {
      if (this.busy !== job) return;
      this.worker?.terminate();
      this.worker = undefined;
      this.failed = true;
      const pixels = new Uint8Array(stride);
      let row = 0;
      const step = () => {
        if (this.busy !== job) return;
        const deadline = performance.now() + 2;
        do {
          bakeRows(job.finish, pixels, row, 2);
          row += 2;
        } while (row < side && performance.now() < deadline);
        if (row < side) setTimeout(step, 0);
        else this.finish(job, pixels);
      };
      setTimeout(step, 0);
    };
    if (this.failed || typeof Worker === "undefined") return fallback();
    try {
      const worker = (this.worker ??= new Worker(new URL("./material-worker.js", document.baseURI), { type: "module" }));
      worker.onmessage = ({ data }: MessageEvent<Uint8Array>) => this.finish(job, data);
      worker.onerror = (e) => {
        e.preventDefault();
        fallback();
      };
      worker.postMessage(job.finish);
    } catch {
      fallback();
    }
  }
}
