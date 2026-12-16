/**
 * CHIMERA on the audio thread (moved from nswp-agents' `src/chimera-worklet.ts`): the pinned engine, made from the
 * module the page compiled, turns a line's plan into sound. Built into the world's `voice/kit/processor.js`
 * (scripts/voice-worklet.mjs); the kit's test checks the file shipped is what this builds.
 */
import { writeGestures } from "../chimera/60ae9f9/wire.js";
import type { Gesture } from "../chimera/60ae9f9/types.js";
declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
}
type Fn = (...args: number[]) => number;
type Exports = { memory: WebAssembly.Memory } & Record<string, Fn>;
class ChimeraProcessor extends AudioWorkletProcessor {
  private x: Exports;
  private h: number;
  private failed = false;
  private blocks = 0;
  private load = 0;
  constructor(options: { processorOptions: { module: WebAssembly.Module } }) {
    super();
    this.x = new WebAssembly.Instance(options.processorOptions.module, {})
      .exports as unknown as Exports;
    this.h = this.x.engine_new(sampleRate);
    this.port.onmessage = ({ data }) => {
      if (this.failed) return;
      try {
        this.handle(data);
      } catch (e) {
        this.fail(e);
      }
    };
    this.port.postMessage({ type: "ready", sampleRate });
  }
  private fail(e: unknown) {
    this.failed = true;
    this.port.postMessage({
      type: "error",
      message: `engine stopped: ${String(e)}`,
    });
  }
  private handle(m: any) {
    const x = this.x,
      h = this.h;
    if (m.type === "body") x.engine_set_body(h, m.body.female, m.body.child);
    else if (m.type === "source") {
      const keys = [
        "f0",
        "glide",
        "pressure",
        "breathiness",
        "tension",
        "fry",
        "roughness",
        "vibratoDepth",
        "vibratoRate",
        "drift",
        "voiced",
        "brightness",
      ];
      const values = new Float64Array(
        x.memory.buffer,
        x.engine_values(h),
        32,
      ).fill(NaN);
      for (const [key, value] of Object.entries(m.values)) {
        const i = keys.indexOf(key);
        if (i >= 0)
          values[i] = typeof value === "boolean" ? +value : Number(value);
      }
      x.engine_set_source(h);
    } else if (m.type === "schedule") {
      if (!Array.isArray(m.gestures) || m.gestures.length > 4000)
        throw new Error("Invalid CHIMERA plan");
      const n = writeGestures(
        x.memory.buffer,
        x.engine_records(h),
        m.gestures as Gesture[],
        4000,
      );
      const offset = x.engine_schedule(h, n, m.lead ?? 0.03, m.replace ? 1 : 0);
      this.port.postMessage({ type: "planned", id: m.id, end: m.end + offset });
    } else if (m.type === "stopSpeech") x.engine_stop_speech(h);
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const out = outputs[0];
    if (!out?.length) return true;
    const first = out[0];
    if (this.failed) {
      for (const channel of out) channel.fill(0);
      return true;
    }
    const started = Date.now();
    try {
      const ptr = this.x.engine_render(this.h, first.length);
      first.set(new Float32Array(this.x.memory.buffer, ptr, first.length));
      this.load +=
        0.05 *
        ((Date.now() - started) / ((first.length / sampleRate) * 1000) -
          this.load);
      // Only jaw, RMS and engine clock are consumed by this avatar. Avoid copying the upstream
      // spectrum, tract, scope and label arrays into every message (~31 Hz at 32 kHz).
      if (++this.blocks % 8 === 0) {
        const ptr = this.x.engine_telemetry(this.h);
        const t = new Float64Array(this.x.memory.buffer, ptr, 17);
        this.port.postMessage({
          type: "telemetry",
          load: this.load,
          t: { outRms: t[6], clock: t[10], artic: [t[16]] },
        });
      }
    } catch (e) {
      first.fill(0);
      this.fail(e);
    }
    for (let i = 1; i < out.length; i++) out[i].set(first);
    return true;
  }
}
registerProcessor("chimera", ChimeraProcessor);
