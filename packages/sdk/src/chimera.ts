/** A single local voice channel. A world supplies the kit's mix and draws its subtitles synchronously. */
import { checkLine, type SpeechLine } from "./chimera-profile.js";
export { speechVoice, voiceRanges, type SpeechLine, type SpeechVoice } from "./chimera-profile.js";
export interface SpeechMix {
  context: BaseAudioContext;
  voices: AudioNode;
  audible(): boolean;
  holdMusicBack(reason: string): () => void;
}
// Optional spatial route for a single line. Connect the supplied node to the voices bus.
export interface Speaker {
  output: AudioNode;
  speaking(seconds: number): void;
}
type Result = "played" | "silent" | "unavailable" | "cancelled";
const MAX_PCM = 2 * 1024 * 1024;

// Nothing is requested until speak(). The worker is the only owner of the dictionary and wasm instance.
export function createChimera(
  mix: SpeechMix,
  createWorker = () => new Worker("/chimera/60ae9f9/worker.js", { type: "module" }),
) {
  const ctx = mix.context;
  const cache = new Map<string, AudioBuffer>();
  let size = 0,
    generation = 0,
    worker: Worker | undefined,
    stopSource: (() => void) | undefined;
  let pending:
    | { key: string; done: (buf?: AudioBuffer) => void; promise: Promise<AudioBuffer | undefined> }
    | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const audible = () => ctx.state === "running" && mix.audible();
  function retire() {
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
    pending?.done();
    pending = undefined;
  }
  function load(request: SpeechLine): Promise<AudioBuffer | undefined> {
    const line = checkLine(request),
      key = JSON.stringify(line);
    if (pending?.key === key) return pending.promise;
    if (pending) retire();
    const hit = cache.get(key);
    if (hit) {
      cache.delete(key);
      cache.set(key, hit);
      return Promise.resolve(hit);
    }
    const w = (worker ??= createWorker());
    let done!: (buf?: AudioBuffer) => void;
    const promise = new Promise<AudioBuffer | undefined>((resolve) => {
      done = resolve;
    });
    const job = (pending = { key, done, promise });
    const fail = () => {
      if (pending === job) retire();
    };
    timer = setTimeout(fail, 6000);
    w.onerror = w.onmessageerror = fail;
    w.onmessage = ({ data }) => {
      if (pending !== job) return;
      try {
        const { samples, rate } = data;
        if (!(samples instanceof Float32Array) || rate !== 24000 || !samples.length || samples.length > rate * 11)
          return fail();
        const buf = ctx.createBuffer(1, samples.length, rate);
        buf.getChannelData(0).set(samples);
        while (size + samples.byteLength > MAX_PCM) {
          const first = cache.keys().next().value!;
          size -= cache.get(first)!.length * 4;
          cache.delete(first);
        }
        cache.set(key, buf);
        size += samples.byteLength;
        clearTimeout(timer);
        pending = undefined;
        done(buf);
      } catch {
        fail();
      }
    };
    try {
      w.postMessage(line);
    } catch {
      fail();
    }
    return promise;
  }
  function stop() {
    generation++;
    stopSource?.();
    if (pending) retire();
  }
  function dispose() {
    stop();
    retire();
    cache.clear();
    size = 0;
  }
  async function speak(line: SpeechLine, next?: SpeechLine, speaker?: Speaker): Promise<Result> {
    const id = ++generation;
    stopSource?.();
    if (!audible()) {
      if (pending) retire();
      return "silent";
    }
    try {
      const buf = await load(line);
      if (id !== generation) return "cancelled";
      if (!buf) return "unavailable";
      if (!audible()) return "silent";
      const source = ctx.createBufferSource();
      source.buffer = buf;
      source.connect(speaker?.output ?? mix.voices);
      const lift = mix.holdMusicBack("character");
      function end() {
        if (stopSource !== halt) return;
        stopSource = undefined;
        source.onended = null;
        source.disconnect();
        lift();
        speaker?.speaking(0);
      }
      function halt() {
        end();
        try {
          source.stop();
        } catch {
          /* The context already closed. */
        }
      }
      stopSource = halt;
      source.onended = end;
      source.start();
      speaker?.speaking(buf.duration);
      if (next)
        void Promise.resolve()
          .then(() => {
            if (id === generation && audible()) return load(next);
          })
          .catch(() => {});
      return "played";
    } catch {
      if (id === generation) stop();
      return "unavailable";
    }
  }
  return {
    speak,
    stop,
    dispose,
    get speaking() {
      return !!stopSource;
    },
    get cachedBytes() {
      return size;
    },
  };
}
