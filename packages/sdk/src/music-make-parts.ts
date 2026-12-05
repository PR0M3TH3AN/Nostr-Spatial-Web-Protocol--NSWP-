/**
 * Each singer's own part, made on the visitor's device from the score (the owner of the archive: "generate the parts then
 * play them from cache"), by the Thesaurus Musicae Sacrae's own render library and Chimera notes engine, served from
 * the world's own site (the kit's `music/kit/`, packages/sdk/assets/music/, with their provenance).
 *
 * Only the singers are made, one by one in the library's own workers, with the library's own input for each; not its
 * mix (the choir places each singer itself) and not its own keeping (it would keep 15.7 MB of float a singer). Each
 * part is handed to the choir as soon as it is made, then kept small in our own store (`keep.ts`: Opus, or 16-bit at
 * 24 kHz), by the archive's own key for it (the hash of the singer's inputs and the engine). A second hearing reads
 * every kept part at once. Where the browser refuses the space, the part is used this visit and made again next time.
 *
 * The library is the owner's own code, read before it runs (provenance.json lists every line that reaches outside a
 * file). It is loaded by address at run time from the world, not bundled. Its internals used here (`_ctx`, `_input`,
 * `_chimeraModule`, `choirParts`) are its own names at the hash in provenance.json.
 */
import { compress, expand, keep, keptBytes, recall, type Kept } from "./music-keep.js";

/** Where the library and its engine are served in the world, and where a work's files are. */
export interface MakeFrom {
  /** The library's renderer, e.g. "/music/kit/render/renderer.js"; its other files beside it. */
  library: string;
  /** The engines' folder, e.g. "/music/kit/engine/". */
  engineBase: string;
  /** The work's folder, holding its render.json and data.json, e.g. "/music/<work>/". */
  workBase: string;
  /**
   * How many singers may be made at once, asked again and again as it goes (making all twelve
   * with six workers slowed a page's frames five times over, a visitor who could not walk). A number, or a function a
   * world answers from where the visitor is: more while they only watch by the stage, none while they fight. Left
   * out: `WORKERS_DEFAULT`. At 0 nothing new is begun until it rises again; a singer begun finishes.
   */
  workers?: number | (() => number);
}

export interface MakeProgress {
  /** Singers ready so far (read from what is kept, or made now), and in all. */
  made: number;
  total: number;
  /** How many were read from what this browser kept. */
  fromKept: number;
  /** The bytes kept for this work in this browser, and how (Opus, or 16-bit where there is no Opus encoder). */
  keptBytes: number;
  codec: Kept["codec"] | null;
  /** False once the browser refused to keep a part: those are used this visit only. */
  keptHere: boolean;
}

/** Singers made at once by default: two, so the page keeps its cores for drawing (one review's rule: six at once slowed a page's frames five times over). */
export const WORKERS_DEFAULT = 2;
/** The most made at once whatever a world asks (more helped little past three or four, measured on one laptop). */
export const WORKERS_MOST = 4;

interface Library {
  choirParts: { id: string; voice: number; singerList: { id: string }[] }[];
  _ctx(settings: unknown, parts: string[]): { voice: unknown; K: { singer: Record<string, string> } };
  _input(s: { id: string }): Promise<{ text: string; json: unknown }>;
  _chimeraModule(): Promise<WebAssembly.Module>;
}

/**
 * Makes (or reads back) every singer's part of the work, handing each to `onPart` as it is ready. Resolves when all
 * are ready. Throws if the library cannot be had or a singer fails to be made.
 */
export async function makeSingerParts(
  from: MakeFrom,
  onPart: (singer: string, samples: Float32Array, rate: number) => void,
  onProgress: (p: MakeProgress) => void = () => {},
): Promise<void> {
  const base = from.library.replace(/[^/]*$/, "");
  const [lib, core, pool, store] = await Promise.all([
    import(/* @vite-ignore */ from.library) as Promise<{ Renderer: { open(o: object): Promise<Library> } }>,
    import(/* @vite-ignore */ `${base}core.js`) as Promise<{ applyOverrides(text: string, json: unknown, voice: unknown): string }>,
    import(/* @vite-ignore */ `${base}pool.js`) as Promise<{ WorkerPool: new (size: number) => { run(kind: string, build: (wm: { module?: boolean }) => { msg: object }): Promise<{ samples: Float32Array; rate: number }>; cancel(): void } }>,
    import(/* @vite-ignore */ `${base}store.js`) as Promise<{ StemStore: { open(o: { memory: boolean }): Promise<unknown> } }>,
  ]);
  // The library's own store in memory only: it keeps nothing in this browser.
  const r = await lib.Renderer.open({ workBase: from.workBase, engineBase: from.engineBase, store: await store.StemStore.open({ memory: true }) });
  const ids = r.choirParts.map((p) => p.id);
  const ctx = r._ctx(undefined, ids);
  // One voice of each section first, so a whole chord is the choir's own soonest (the Worlds session: "a whole real
  // chord sounds better than real sopranos over buzzing lower parts").
  const singers = sectionsFirst(r.choirParts).map(({ part, singer }) => ({ s: singer, voice: part.voice }));
  const threads = (globalThis.navigator?.hardwareConcurrency as number | undefined) ?? 2;
  const budget = (): number => {
    const asked = typeof from.workers === "function" ? from.workers() : (from.workers ?? WORKERS_DEFAULT);
    return Math.max(0, Math.min(WORKERS_MOST, threads - 1, Math.floor(asked)));
  };
  const state: MakeProgress = { made: 0, total: singers.length, fromKept: 0, keptBytes: 0, codec: null, keptHere: true };
  const tell = () => onProgress({ ...state });

  // What this browser kept, read first: a second hearing starts with every voice it has.
  const todo: typeof singers = [];
  for (const one of singers) {
    const kept = await recall(ctx.K.singer[one.s.id]);
    if (!kept) {
      todo.push(one);
      continue;
    }
    const { samples, rate } = await expand(kept);
    onPart(one.s.id, samples, rate);
    Object.assign(state, { made: state.made + 1, fromKept: state.fromKept + 1, keptBytes: state.keptBytes + keptBytes(kept), codec: kept.codec });
    tell();
  }
  tell();
  if (!todo.length) return;

  const mod = await r._chimeraModule();
  const workerPool = new pool.WorkerPool(Math.max(1, Math.min(WORKERS_MOST, threads - 1)));
  try {
    await inOrder(todo, budget, async ({ s, voice }) => {
      const inp = await r._input(s);
      const jsonText = core.applyOverrides(inp.text, inp.json, ctx.voice);
      const res = await workerPool.run("chimera", (wm) => {
        const msg: Record<string, unknown> = { jsonText, voice };
        if (!wm.module) {
          msg.module = mod;
          wm.module = true;
        }
        return { msg };
      });
      onPart(s.id, res.samples, res.rate);
      state.made++;
      tell();
      const kept = await compress(res.samples, res.rate);
      const ok = await keep(ctx.K.singer[s.id], kept);
      state.keptHere &&= ok;
      if (ok) state.keptBytes += keptBytes(kept);
      state.codec = kept.codec;
      tell();
    });
  } finally {
    workerPool.cancel();
  }
}

/**
 * The singers in the order they are made: the first of each section, then the second of each, and so on, the sections
 * in the work's own order (S1 A1 T1 B1 S2 A2 …). A section with fewer singers is left out of the rounds it has none for.
 */
export function sectionsFirst<P extends { singerList: readonly unknown[] }>(parts: readonly P[]): { part: P; singer: P["singerList"][number] }[] {
  const out: { part: P; singer: P["singerList"][number] }[] = [];
  const most = Math.max(0, ...parts.map((p) => p.singerList.length));
  for (let i = 0; i < most; i++) for (const part of parts) if (i < part.singerList.length) out.push({ part, singer: part.singerList[i]! });
  return out;
}

/**
 * Runs `make` on each job, beginning them strictly in the list's order, never more at once than `budget()` says (asked
 * again as each ends, and every half second while one waits, so a budget that rises lets more begin, and one at 0
 * holds every job not yet begun). Resolves when all have ended; rejects with the first failure, beginning no more.
 */
export function inOrder<J>(jobs: readonly J[], budget: () => number, make: (job: J) => Promise<void>): Promise<void> {
  return new Promise((done, fail) => {
    let next = 0;
    let running = 0;
    let failed = false;
    let waiting: ReturnType<typeof setTimeout> | null = null;
    const pump = () => {
      if (failed) return;
      while (next < jobs.length && running < budget()) {
        const job = jobs[next++]!;
        running++;
        make(job).then(
          () => {
            running--;
            pump();
          },
          (e: unknown) => {
            failed = true;
            if (waiting) clearTimeout(waiting);
            fail(e);
          },
        );
      }
      if (next >= jobs.length) {
        if (!running) done();
        return;
      }
      if (!waiting) {
        waiting = setTimeout(() => {
          waiting = null;
          pump();
        }, 500);
      }
    };
    pump();
  });
}
