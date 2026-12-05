// Worker pool: `size` slots (default navigator.hardwareConcurrency - 1, min 1). Each slot lazily owns one worker per
// kind ('chimera' and 'fluid', both module workers); at most `size` jobs run at once. Per-worker `meta` lets the
// caller remember what a worker already holds (e.g. registered SF2s) so it is sent only once.
export const defaultPoolSize = () => Math.max(1, ((globalThis.navigator && navigator.hardwareConcurrency) || 2) - 1);
const URLS = { chimera: new URL('./chimera-worker.js', import.meta.url), fluid: new URL('./fluid-worker.js', import.meta.url) };

export class WorkerPool {
  constructor(size = defaultPoolSize()) { this.size = size; this.slots = Array.from({ length: size }, () => ({ busy: false, w: {} })); this.queue = []; this.seq = 0; this.inflight = new Map(); }
  // build(meta) -> { msg, transfer } is called when the job starts on a concrete worker.
  run(kind, build) { return new Promise((resolve, reject) => { this.queue.push({ kind, build, resolve, reject }); this._pump(); }); }
  _worker(slot, kind) {
    if (!slot.w[kind]) {
      const worker = new Worker(URLS[kind], { type: 'module' });
      slot.w[kind] = { worker, meta: {} };
    }
    return slot.w[kind];
  }
  _pump() {
    for (const slot of this.slots) {
      if (slot.busy || !this.queue.length) continue;
      const job = this.queue.shift(); slot.busy = true;
      let ww; try { ww = this._worker(slot, job.kind); } catch (e) { slot.busy = false; job.reject(e); continue; }
      const id = ++this.seq; let built;
      try { built = job.build(ww.meta); } catch (e) { slot.busy = false; job.reject(e); continue; }
      const done = (fn, v) => { this.inflight.delete(id); slot.busy = false; ww.worker.onmessage = ww.worker.onerror = null; fn(v); this._pump(); };
      ww.worker.onmessage = (e) => (e.data.ok ? done(job.resolve, e.data) : done(job.reject, new Error(e.data.error)));
      ww.worker.onerror = (e) => { e.preventDefault?.(); delete slot.w[job.kind]; ww.worker.terminate(); done(job.reject, new Error('worker error: ' + (e.message || e))); };
      this.inflight.set(id, { job, slot });
      ww.worker.postMessage({ ...built.msg, id }, built.transfer || []);
    }
  }
  // Terminate everything (running renders cannot be interrupted any other way) and reject all jobs.
  cancel(reason = 'cancelled') {
    const err = Object.assign(new Error(reason), { name: 'AbortError' });
    for (const j of this.queue.splice(0)) j.reject(err);
    for (const { job } of this.inflight.values()) job.reject(err);
    this.inflight.clear();
    for (const slot of this.slots) { for (const k of Object.keys(slot.w)) slot.w[k].worker.terminate(); slot.w = {}; slot.busy = false; }
  }
  terminate() { this.cancel('pool terminated'); }
}
