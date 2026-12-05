// Chimera notes engine loader (browser, Web Worker and Node). The wasm has no imports.
// render(jsonText, voice) -> { samples: Float32Array (copy, mono 48 kHz), rate, sounding, memBytes }
export const VOICES = { male: 0, female: 1, child: 2 };

export async function loadEngine(wasmBytesOrModule) {
  const mod = wasmBytesOrModule instanceof WebAssembly.Module ? wasmBytesOrModule : await WebAssembly.compile(wasmBytesOrModule);
  const inst = await WebAssembly.instantiate(mod, {});
  const x = inst.exports;
  const version = x.cn_version();
  function render(jsonText, voice = 0) {
    const bytes = new TextEncoder().encode(jsonText);
    const p = x.cn_alloc(bytes.length);
    new Uint8Array(x.memory.buffer, p, bytes.length).set(bytes);
    const r = x.cn_render(p, bytes.length, voice);
    x.cn_free(p, bytes.length);
    const h = new DataView(x.memory.buffer, r, 32);
    const u = (o) => h.getUint32(o, true);
    if (u(0) !== 0x4e4d4843) throw new Error('bad magic');
    const status = u(8), rate = u(12), n = u(20), sounding = u(24);
    if (status !== 0) {
      const msg = new TextDecoder().decode(new Uint8Array(x.memory.buffer, r + 32, n).slice());
      x.cn_result_free(r);
      throw new Error('chimera: ' + msg);
    }
    // copy out (little-endian f32; r+32 is 8-aligned)
    const samples = new Float32Array(x.memory.buffer.slice(r + 32, r + 32 + n * 4));
    x.cn_result_free(r);
    return { samples, rate, sounding, memBytes: x.memory.buffer.byteLength };
  }
  return { version, render, memory: x.memory };
}
