// Offline rendering only. Run in the world's dedicated worker, never on an XR or audio callback.
import { writeGestures, GESTURE_RECORD, LAYOUT_VERSION } from "../assets/chimera/60ae9f9/wire.js";
import type { Plan, Phrase } from "../assets/chimera/60ae9f9/types.js";
import { checkLine, type SpeechLine } from "./chimera-profile.js";

type Engine = { memory: WebAssembly.Memory } & Record<string, (...args: number[]) => number>;
export const SAMPLE_RATE = 24000;

export async function synthesizer(bytes: ArrayBuffer, dictionary: string) {
  const module = await WebAssembly.compile(bytes);
  if (WebAssembly.Module.imports(module).length) throw Error("Unexpected Chimera imports");
  const x = (await WebAssembly.instantiate(module, {})).exports as Engine;
  if (x.chimera_layout_version() !== LAYOUT_VERSION || x.chimera_gesture_record_size() !== GESTURE_RECORD)
    throw Error("Incompatible Chimera engine");
  const enc = new TextEncoder(),
    dec = new TextDecoder();
  function call<T>(fn: string, args: object): T {
    const data = enc.encode(JSON.stringify({ fn, ...args }));
    const ptr = x.chimera_alloc(data.length);
    try {
      new Uint8Array(x.memory.buffer, ptr, data.length).set(data);
      if (x.chimera_call(ptr, data.length)) throw Error("Chimera failed at " + fn);
      return JSON.parse(dec.decode(new Uint8Array(x.memory.buffer, x.chimera_result_ptr(), x.chimera_result_len())));
    } finally {
      x.chimera_free(ptr, data.length);
    }
  }
  call("g2pLoad", { text: dictionary });
  return (request: SpeechLine) => {
    const { text, voice, mood } = checkLine(request);
    const body = { female: voice.shape / 100, child: 0 };
    const urgent = mood === "urgent";
    const phrases = call<Phrase[]>("g2pPhrases", { text });
    const plan = call<Plan>("planPhrases", {
      phrases,
      options: {
        body,
        t0: 0.02,
        f0: voice.pitch * (urgent ? 1.12 : 1),
        rate: (voice.pace / 100) * (urgent ? 1.12 : 1),
        accent: urgent ? 0.32 : 0.2,
      },
    });
    if (!plan.gestures.length || plan.gestures.length > 4000 || !(plan.end > 0 && plan.end <= 10))
      throw Error("Voice line outside the playback budget");
    const h = x.engine_new(SAMPLE_RATE);
    try {
      x.engine_set_body(h, body.female, 0);
      const params = new Float64Array(x.memory.buffer, x.engine_values(h), 32);
      params.fill(NaN);
      params[3] = voice.breath / 100;
      params[6] = voice.roughness / 100;
      x.engine_set_source(h);
      const at = x.engine_records(h);
      const count = writeGestures(x.memory.buffer, at, plan.gestures, 4000);
      x.engine_schedule(h, count, 0, 1);
      const samples = new Float32Array(Math.ceil((plan.end + 0.18) * SAMPLE_RATE));
      let peak = 0;
      for (let i = 0; i < samples.length; i += 4096) {
        const n = Math.min(4096, samples.length - i);
        const offset = x.engine_render(h, n);
        const block = new Float32Array(x.memory.buffer, offset, n);
        samples.set(block, i);
        for (let j = 0; j < n; j++) peak = Math.max(peak, Math.abs(block[j]!));
      }
      if (!(peak > 0.00001 && Number.isFinite(peak))) throw Error("Invalid Chimera output");
      const gain = Math.min(4, 0.8 / peak);
      for (let i = 0; i < samples.length; i++) samples[i] *= gain;
      return samples;
    } finally {
      x.engine_free(h);
    }
  };
}
