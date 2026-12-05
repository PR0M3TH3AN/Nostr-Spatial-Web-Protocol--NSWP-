// Chimera singer worker (module worker). Message: { id, module?: WebAssembly.Module, wasm?: ArrayBuffer, jsonText, voice }
// Reply: { id, ok: true, samples: Float32Array (transferred), rate, renderMs } | { id, ok: false, error }.
// A fresh instance per job, so the wasm heap of one long singer is released before the next.
import { loadEngine } from './chimera-engine.js';

let mod = null;
self.onmessage = async (e) => {
  const { id, module, wasm, jsonText, voice } = e.data;
  try {
    if (module) mod = module; else if (wasm && !mod) mod = await WebAssembly.compile(wasm);
    if (!mod) throw new Error('chimera worker: no engine');
    const eng = await loadEngine(mod);
    const t = performance.now();
    const r = eng.render(jsonText, voice);
    self.postMessage({ id, ok: true, samples: r.samples, rate: r.rate, renderMs: performance.now() - t }, [r.samples.buffer]);
  } catch (err) { self.postMessage({ id, ok: false, error: String(err && err.message || err) }); }
};
