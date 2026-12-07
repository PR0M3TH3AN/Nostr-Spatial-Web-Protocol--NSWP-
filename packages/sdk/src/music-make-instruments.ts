/**
 * Each instrument part, made on the visitor's device (the orchestra): as the archive's own library makes it,
 * by FluidSynth (LGPL-2.1, its own unmodified files, loaded by path from the world) in the library's own worker, with
 * the part's own events and the soundfont its instrument names (MuseScore General, MIT), each checked by the library
 * against the hashes the site gives. The part comes back in stereo; its player is heard from where it sits, so it is
 * folded to mono here. Kept small like a singer's (`keep.ts`), by the library's own key for it.
 *
 * Instruments take seconds where singers take most of a minute (the site's own words, and its calibration), so they
 * are made first: a programme's organ or strings can be heard while the voices are still being made.
 */
import { compress, expand, keep, keptBytes, recall } from "./music-keep.js";

export interface MakeInstrumentsFrom {
  library: string;
  engineBase: string;
  workBase: string;
}

interface OrchLibrary {
  orchParts: { id: string; instruments: string[]; evIndex: number }[];
  events: { n_frames: number; parts: { events: unknown }[] } | null;
  render: { orchestra?: { synth?: object } };
  engines: { fluidsynth: { js: string } };
  engineBase: string;
  rate: number;
  _ctx(settings: unknown, parts: string[]): { K: { orch: Record<string, string> } };
  _fluidWasm(): Promise<ArrayBuffer>;
  _sf2(id: string): Promise<ArrayBuffer>;
}

/** Interleaved stereo to mono: the two sides averaged. */
export function toMono(stereo: Float32Array): Float32Array {
  const out = new Float32Array(stereo.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = 0.5 * (stereo[2 * i] + stereo[2 * i + 1]);
  return out;
}

/**
 * Makes (or reads back) every instrument part of the work, one at a time (they are quick), handing each to `onPart`.
 * Resolves when all are ready; a work with no orchestra resolves at once. `skip`: parts already had (served made).
 */
export async function makeInstrumentParts(from: MakeInstrumentsFrom, onPart: (part: string, samples: Float32Array, rate: number) => void, o: { skip?: ReadonlySet<string> } = {}): Promise<number> {
  const base = from.library.replace(/[^/]*$/, "");
  const [lib, pool, store] = await Promise.all([
    import(/* @vite-ignore */ from.library) as Promise<{ Renderer: { open(o: object): Promise<OrchLibrary> } }>,
    import(/* @vite-ignore */ `${base}pool.js`) as Promise<{ WorkerPool: new (size: number) => { run(kind: string, build: (meta: { sent?: Set<string>; init?: boolean }) => { msg: object }): Promise<{ stem: Float32Array }>; cancel(): void } }>,
    import(/* @vite-ignore */ `${base}store.js`) as Promise<{ StemStore: { open(o: { memory: boolean }): Promise<unknown> } }>,
  ]);
  const r = await lib.Renderer.open({ workBase: from.workBase, engineBase: from.engineBase, store: await store.StemStore.open({ memory: true }) });
  if (!r.orchParts.length || !r.events) return 0;
  const ctx = r._ctx(undefined, r.orchParts.map((p) => p.id));
  const workerPool = new pool.WorkerPool(1);
  let bytes = 0;
  try {
    for (const p of r.orchParts) {
      // One the world served made, had already.
      if (o.skip?.has(p.id)) continue;
      const key = ctx.K.orch[p.id];
      const kept = await recall(key);
      if (kept) {
        const { samples, rate } = await expand(kept);
        onPart(p.id, samples, rate);
        bytes += keptBytes(kept);
        continue;
      }
      const [wasm, sf2s] = await Promise.all([r._fluidWasm(), Promise.all(p.instruments.map((i) => r._sf2(i)))]);
      const ev = r.events.parts[p.evIndex];
      const res = await workerPool.run("fluid", (meta) => {
        meta.sent = meta.sent ?? new Set();
        const sf2: Record<string, ArrayBuffer> = {};
        p.instruments.forEach((i, k) => {
          if (!meta.sent!.has(i)) {
            sf2[i] = sf2s[k];
            meta.sent!.add(i);
          }
        });
        const msg: Record<string, unknown> = { engineJs: r.engineBase + r.engines.fluidsynth.js, sf2, instruments: p.instruments, events: ev.events, nFrames: r.events!.n_frames, rate: r.rate, synth: r.render.orchestra?.synth ?? {} };
        if (!meta.init) {
          msg.wasm = wasm;
          meta.init = true;
        }
        return { msg };
      });
      const mono = toMono(res.stem);
      onPart(p.id, mono, r.rate);
      const small = await compress(mono, r.rate);
      if (await keep(key, small)) bytes += keptBytes(small);
    }
  } finally {
    workerPool.cancel();
  }
  return bytes;
}
