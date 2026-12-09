/**
 * Each singer's own part: fetched where the world serves it made (`music-served.ts`, `nswp music make`), else made on
 * the visitor's device from the score (the owner of the archive: "generate the parts then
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
import type { MadeParts } from "@nswp/core";
import { fetchServedParts, type OnPartSamples } from "./music-served.js";
import { makeInstrumentParts } from "./music-make-instruments.js";
import { heldFromKept, holdMade, SamplesPart, type HeldPart, type PartTaker } from "./music-windows.js";

/**
 * A part made on this device, handed to a player: at once as made (heard as soon as it is), then held small in its place
 * (`holdMade`: Opus where this browser encodes it, else 16-bit at its own rate), and what to keep of it returned.
 */
async function handMade(to: PartTaker, id: string, samples: Float32Array, rate: number, signal?: AbortSignal): Promise<Kept> {
  to.usePart(id, new SamplesPart(samples, rate));
  const { held, kept } = await holdMade(samples, rate);
  // Aborted while it was being made small: not handed on again.
  if (!signal?.aborted) to.usePart(id, held);
  return kept;
}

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
  /**
   * How far each singer is from the visitor now, by its id (`Choir.distanceTo`): of the parts the world serves made,
   * the nearest of each section are fetched first. Asked before each fetch.
   */
  distance?: (singer: string) => number;
  /** Whether to fetch the parts the world serves made (`music/<work>/parts.json`) before making any here. Left out: yes. */
  served?: boolean;
  /**
   * The work's parts list, asked for already (`askServedList`, beside the work's performance): no list is asked for
   * again, and the first parts are asked for at once. Left out: asked for when called.
   */
  servedList?: Promise<MadeParts | null>;
}

export interface MakeProgress {
  /** Singers ready so far (read from what is kept, or made now), and in all. */
  made: number;
  total: number;
  /** How many were read from what this browser kept of those it made. */
  fromKept: number;
  /** How many came made from the world (fetched now, or kept here from an earlier visit's fetch). */
  fromWorld: number;
  /** The bytes kept for this work in this browser, and how (as the world served it, Opus, or 16-bit where there is no Opus encoder). */
  keptBytes: number;
  /**
   * The bytes of whole parts fetched from the world by this call (none read back from what was kept): over the time
   * since it was called, how fast the visitor's link brings a work's parts (`leadFor`).
   */
  fetchedBytes: number;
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
 * Fetches (or makes, or reads back) every singer's part of the work, handing each to `onPart` as it is ready: a player
 * (pass the `Choir` itself: its `usePart`), which holds each small and decodes it a window at a time; or a function, given
 * samples (a part the world pins in pieces first as its opening so far, `early`, then whole). Resolves
 * when all are ready. Where the world serves every part made, the music engine isn't loaded at all. Throws if a part
 * has to be made here and the library cannot be had, or a singer fails to be made. `o.onOpenings`: called once, when
 * the first round of served parts has each handed on its opening (or failed), or at once where none are fetched
 * (`fetchServedParts`). `o.beforeMaking`: awaited before any singer is made on this device. `o.signal`: once
 * aborted (a choir let go, a visitor gone), nothing more is fetched (a fetch on its way is aborted with it), read back,
 * begun or decoded, no part is handed on, the singers being made are stopped, and it rejects with the signal's reason.
 */
export async function makeSingerParts(
  from: MakeFrom,
  onPart: PartTaker | OnPartSamples,
  onProgress: (p: MakeProgress) => void = () => {},
  o: { onOpenings?: () => void; beforeMaking?: () => Promise<void>; signal?: AbortSignal } = {},
): Promise<void> {
  const signal = o.signal;
  const halt = () => {
    if (signal?.aborted) throw signal.reason ?? new Error("aborted");
  };
  halt();
  const state: MakeProgress = { made: 0, total: 0, fromKept: 0, fromWorld: 0, keptBytes: 0, fetchedBytes: 0, codec: null, keptHere: true };
  const tell = () => onProgress({ ...state });
  // The parts the world serves made, first: each as it comes, in place of its stand-in.
  if (from.served === false) o.onOpenings?.();
  const served = from.served === false ? null : await fetchServedParts(from.workBase, onPart, {
    kind: "singer",
    ...(o.onOpenings ? { onOpenings: o.onOpenings } : {}),
    ...(from.distance ? { distance: from.distance } : {}),
    ...(from.servedList ? { list: from.servedList } : {}),
    ...(signal ? { signal } : {}),
    onEach: (r) => {
      Object.assign(state, { made: r.got.size, total: Math.max(state.total, r.total), fromWorld: r.got.size, keptBytes: r.keptBytes, fetchedBytes: r.fetchedBytes, codec: r.got.size ? "webm" : state.codec, keptHere: r.keptHere });
      tell();
    },
  });
  halt();
  const got = served?.got ?? new Set<string>();
  if (served?.listed && served.total > 0 && !served.failed.length && got.size === served.total) return;
  await o.beforeMaking?.();
  halt();

  const base = from.library.replace(/[^/]*$/, "");
  const [lib, core, pool, store] = await Promise.all([
    import(/* @vite-ignore */ from.library) as Promise<{ Renderer: { open(o: object): Promise<Library> } }>,
    import(/* @vite-ignore */ `${base}core.js`) as Promise<{ applyOverrides(text: string, json: unknown, voice: unknown): string }>,
    import(/* @vite-ignore */ `${base}pool.js`) as Promise<{ WorkerPool: new (size: number) => { run(kind: string, build: (wm: { module?: boolean }) => { msg: object }): Promise<{ samples: Float32Array; rate: number }>; cancel(): void } }>,
    import(/* @vite-ignore */ `${base}store.js`) as Promise<{ StemStore: { open(o: { memory: boolean }): Promise<unknown> } }>,
  ]);
  // The library's own store in memory only: it keeps nothing in this browser.
  halt();
  const r = await lib.Renderer.open({ workBase: from.workBase, engineBase: from.engineBase, store: await store.StemStore.open({ memory: true }) });
  halt();
  const ids = r.choirParts.map((p) => p.id);
  const ctx = r._ctx(undefined, ids);
  // One voice of each section first, so a whole chord is the choir's own soonest (the Worlds session: "a whole real
  // chord sounds better than real sopranos over buzzing lower parts").
  const all = sectionsFirst(r.choirParts).map(({ part, singer }) => ({ s: singer, voice: part.voice }));
  // Those the world served are had; the rest are made here.
  const singers = all.filter((x) => !got.has(x.s.id));
  const threads = (globalThis.navigator?.hardwareConcurrency as number | undefined) ?? 2;
  const budget = (): number => {
    const asked = typeof from.workers === "function" ? from.workers() : (from.workers ?? WORKERS_DEFAULT);
    return Math.max(0, Math.min(WORKERS_MOST, threads - 1, Math.floor(asked)));
  };
  state.total = all.length;

  // What this browser kept, read first: a second hearing starts with every voice it has.
  const todo: typeof singers = [];
  for (const one of singers) {
    const kept = await recall(ctx.K.singer[one.s.id]);
    halt();
    if (!kept) {
      todo.push(one);
      continue;
    }
    if (typeof onPart === "function") {
      const { samples, rate } = await expand(kept);
      halt();
      onPart(one.s.id, samples, rate);
    } else onPart.usePart(one.s.id, heldFromKept(kept));
    Object.assign(state, { made: state.made + 1, fromKept: state.fromKept + 1, keptBytes: state.keptBytes + keptBytes(kept), codec: kept.codec });
    tell();
  }
  tell();
  if (!todo.length) return;

  const mod = await r._chimeraModule();
  halt();
  const workerPool = new pool.WorkerPool(Math.max(1, Math.min(WORKERS_MOST, threads - 1)));
  try {
    await inOrder(todo, budget, async ({ s, voice }) => {
      halt();
      const inp = await r._input(s);
      halt();
      const jsonText = core.applyOverrides(inp.text, inp.json, ctx.voice);
      const res = await workerPool.run("chimera", (wm) => {
        const msg: Record<string, unknown> = { jsonText, voice };
        if (!wm.module) {
          msg.module = mod;
          wm.module = true;
        }
        return { msg };
      });
      halt();
      let kept: Kept;
      if (typeof onPart === "function") {
        onPart(s.id, res.samples, res.rate);
        state.made++;
        tell();
        kept = await compress(res.samples, res.rate);
      } else {
        const made = handMade(onPart, s.id, res.samples, res.rate, signal);
        state.made++;
        tell();
        kept = await made;
      }
      halt();
      const ok = await keep(ctx.K.singer[s.id], kept);
      state.keptHere &&= ok;
      if (ok) state.keptBytes += keptBytes(kept);
      state.codec = kept.codec;
      tell();
    }, signal);
  } finally {
    workerPool.cancel();
  }
}

/** Where a work's parts come from, for `makeParts`. */
export interface MakePartsFrom extends MakeFrom {
  /**
   * The work's instrument parts, by id (`Choir.players`). Told, a world that serves them all made loads no engine for
   * them, and one with none asks for none; left out, the library is opened to find them where not all are served.
   */
  instruments?: readonly string[];
}

/** `makeParts`' progress: the singers', as `makeSingerParts` says it, and the players'. */
export interface MakePartsProgress extends MakeProgress {
  players: { made: number; total: number };
}

/**
 * Every part of the work, its singers' (`makeSingerParts`) and its instruments', each handed to `onPart` by its
 * performer's id as it is ready (pass the `Choir` itself, which holds each small; or a function, given samples): fetched where the world serves it made, else read back from what
 * this browser kept, else made here. The instruments' served parts are fetched once the singers' first round has its
 * openings (one voice of every section), so the first chord never waits on a player's file; an instrument made here
 * is made before any singer is (quick, and heard at once: the organ under a carol). An instrument part that can't be
 * had is said (rejected) only once the singers are done: they are never held up by it. `o.signal`: once aborted (a
 * work let go), the singers' parts are stopped as `makeSingerParts` stops them, no player's part is fetched further or
 * made, nothing more is handed on, and it rejects with the signal's reason.
 */
export async function makeParts(
  from: MakePartsFrom,
  onPart: PartTaker | OnPartSamples,
  onProgress: (p: MakePartsProgress) => void = () => {},
  o: { signal?: AbortSignal } = {},
): Promise<void> {
  const signal = o.signal;
  let singers: MakeProgress = { made: 0, total: 0, fromKept: 0, fromWorld: 0, keptBytes: 0, fetchedBytes: 0, codec: null, keptHere: true };
  const players = { made: 0, total: from.instruments?.length ?? 0 };
  const tell = () => onProgress({ ...singers, players: { ...players } });
  const had = new Set<string>();
  const got = (id: string) => {
    had.add(id);
    players.made = had.size;
    players.total = Math.max(players.total, had.size);
    tell();
  };
  // Each player's part, once: served (an opening so far is played, and the part is had only once it is whole), else made.
  const take: PartTaker | OnPartSamples =
    typeof onPart === "function"
      ? (id: string, samples: Float32Array, rate: number, early?: boolean) => {
          if (had.has(id)) return;
          if (early) return onPart(id, samples, rate, true);
          onPart(id, samples, rate);
          got(id);
        }
      : {
          usePart: (id: string, part: HeldPart) => {
            if (had.has(id)) return false;
            const ok = onPart.usePart(id, part);
            if (part.whole) got(id);
            return ok;
          },
        };
  const made = (id: string, samples: Float32Array, rate: number) => {
    if (had.has(id) || signal?.aborted) return;
    got(id);
    if (typeof onPart === "function") onPart(id, samples, rate);
    else void handMade(onPart, id, samples, rate);
  };
  let failed: unknown = null;
  // The players' parts, begun once (never rejects: a failure is said after the singers).
  let playing: Promise<void> | null = null;
  const play = (): Promise<void> =>
    (playing ??= (async () => {
      if ((from.instruments !== undefined && !from.instruments.length) || signal?.aborted) return;
      const served = from.served === false ? null : await fetchServedParts(from.workBase, take, { kind: "instrument", ...(from.servedList ? { list: from.servedList } : {}), ...(signal ? { signal } : {}) });
      if (signal?.aborted) return;
      if (served) players.total = Math.max(players.total, served.total);
      const all = from.instruments ? from.instruments.every((id) => had.has(id)) : !!served?.listed && served.total > 0 && !served.failed.length && had.size === served.total;
      if (!all) {
        try {
          await makeInstrumentParts({ library: from.library, engineBase: from.engineBase, workBase: from.workBase }, made, { skip: had });
        } catch (e) {
          failed = e;
        }
      }
      tell();
    })());
  try {
    await makeSingerParts(
      from,
      onPart,
      (p) => {
        singers = p;
        tell();
      },
      { onOpenings: () => void play(), beforeMaking: play, ...(signal ? { signal } : {}) },
    );
  } finally {
    // Its players' parts too, whether or not the singers' fetch began them.
    await play();
  }
  if (signal?.aborted) throw signal.reason ?? new Error("aborted");
  if (failed) throw failed;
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
 * `signal`: once aborted, it begins no more and rejects with its reason at once, even while every job waits on a budget
 * of 0; a job begun is left to its own end (`make` says what aborting does to it).
 */
export function inOrder<J>(jobs: readonly J[], budget: () => number, make: (job: J) => Promise<void>, signal?: AbortSignal): Promise<void> {
  return new Promise((done, fail) => {
    let next = 0;
    let running = 0;
    let failed = false;
    let waiting: ReturnType<typeof setTimeout> | null = null;
    const stop = () => {
      if (failed) return;
      failed = true;
      if (waiting) clearTimeout(waiting);
      fail(signal!.reason ?? new Error("aborted"));
    };
    if (signal?.aborted) return stop();
    signal?.addEventListener("abort", stop, { once: true });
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
            if (failed) return;
            failed = true;
            if (waiting) clearTimeout(waiting);
            signal?.removeEventListener("abort", stop);
            fail(e);
          },
        );
      }
      if (next >= jobs.length) {
        if (!running) {
          signal?.removeEventListener("abort", stop);
          done();
        }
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
