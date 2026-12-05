// FluidSynth render core (v3 event feeding), an ES module shared by fluid-worker.js (module worker) and the Node test.
// site/engine/fluidsynth.js is an emscripten -sEXPORT_ES6 build (default export createFluidSynth).
  // Register one SF2 image in the module once; returns the slot (shared by every synth in this module).
export function registerSf2(M, bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const p = M._malloc(u.length); M.HEAPU8.set(u, p);
    const slot = M._fsw_register_sf2(p, u.length);
    if (slot < 0) { M._free(p); throw new Error('fsw_register_sf2 failed'); }
    return slot; // image stays allocated: samples are copied at sfload, but freeing is only safe after all synths loaded it
  }

  // Render one orchestra part to an interleaved stereo float32 stem (n_frames * 2), exactly as the verified v3 path:
  // for each event render up to min(sample, nFrames) with write_float in chunks of at most `chunk` frames, then apply it.
  // slots: SF2 slots in render.json instrument order (first via fsw_new, the rest via fsw_add_sf2).
export function renderPart(M, { slots, events, nFrames, rate = 48000, synth = {}, onProgress = null }) {
    if (!slots || !slots.length) throw new Error('renderPart: no SF2 slot');
    if (synth.reverb || synth.chorus) throw new Error('renderPart: reverb/chorus are disabled in the wasm wrapper (v3 renders dry)');
    const CH = synth.chunk || 4096, gain = synth.gain ?? 0.4, poly = synth.polyphony ?? 256, cc1 = synth.remove_cc1_vibrato === false ? 0 : 1;
    const h = M._fsw_new(slots[0], rate, gain, poly, cc1);
    if (!h) throw new Error('fsw_new failed');
    const bufPtr = M._malloc(CH * 2 * 4);
    try {
      for (let i = 1; i < slots.length; i++) {
        if (typeof M._fsw_add_sf2 !== 'function') throw new Error('engine lacks fsw_add_sf2 (needed for a part with several instruments)');
        if (M._fsw_add_sf2(h, slots[i]) < 0) throw new Error('fsw_add_sf2 failed for slot ' + slots[i]);
      }
      const stem = new Float32Array(nFrames * 2);
      let cur = 0, lastReport = 0;
      const renderTo = (target) => {
        while (cur < target) {
          const n = Math.min(CH, target - cur);
          if (M._fsw_write(h, bufPtr, n) !== 0) throw new Error('write_float failed');
          stem.set(M.HEAPF32.subarray(bufPtr >> 2, (bufPtr >> 2) + 2 * n), 2 * cur);
          cur += n;
          if (onProgress && cur - lastReport >= rate * 10) { lastReport = cur; onProgress(cur / nFrames); }
        }
      };
      for (const [smp, kind, ch, a, b] of events) {
        renderTo(Math.min(smp, nFrames));
        if (kind === 0) { if (M._fsw_noteon(h, ch, a, b) !== 0) throw new Error('noteon failed'); }
        else if (kind === 1) M._fsw_noteoff(h, ch, a);
        else if (kind === 2) { if (M._fsw_cc(h, ch, a, b) !== 0) throw new Error('cc failed'); }
        else if (kind === 3) { if (M._fsw_program_change(h, ch, a) !== 0) throw new Error('pc failed'); }
      }
      renderTo(nFrames);
      return stem;
    } finally { M._free(bufPtr); M._fsw_delete(h); }
  }

