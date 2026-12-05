// FluidSynth orchestra worker (module worker: site/engine/fluidsynth.js is an emscripten -sEXPORT_ES6 build whose
// default export is the createFluidSynth factory).
// Message: { id, engineJs (same-origin URL), wasm?: ArrayBuffer (first job), sf2: { instId: ArrayBuffer } (only images
// this worker has not registered yet), instruments: [instId...], events, nFrames, rate, synth }
// Reply: { id, ok: true, stem: Float32Array (interleaved stereo, transferred), renderMs } | { id, ok: false, error }.
import { registerSf2, renderPart } from './fluid-core.js';
let M = null; const slots = {};
self.onmessage = async (e) => {
  const d = e.data;
  try {
    if (!M) {
      const create = (await import(d.engineJs)).default;
      M = await create(d.wasm ? { wasmBinary: new Uint8Array(d.wasm) } : { locateFile: (f) => new URL(f, d.engineJs).href });
      if (M._fsw_quiet_logs) M._fsw_quiet_logs();
    }
    for (const [inst, bytes] of Object.entries(d.sf2 || {})) if (!(inst in slots)) slots[inst] = registerSf2(M, bytes);
    const missing = d.instruments.filter((i) => !(i in slots)); if (missing.length) throw new Error('SF2 not loaded in worker: ' + missing.join(', '));
    const t = performance.now();
    const stem = renderPart(M, { slots: d.instruments.map((i) => slots[i]), events: d.events, nFrames: d.nFrames, rate: d.rate, synth: d.synth });
    self.postMessage({ id: d.id, ok: true, stem, renderMs: performance.now() - t }, [stem.buffer]);
  } catch (err) { self.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) }); }
};
