import { describe, expect, it } from "vitest";
import { canOpus, compress, expand, fromPcm16, keptBytes, PCM_RATE, toMono, toPcm16, WORKERS_DEFAULT, WORKERS_MOST } from "../src/music.js";

/**
 * Making each part on the visitor's device, and keeping it small there (nswp-sdk/music, NSWP-18, "Where the sound
 * comes from"). The making itself needs a browser's workers and the archive's engine, served from the world's own
 * music/kit/; here, what a part is kept as and given back as, which needs neither.
 */
describe("a part, kept small in the visitor's browser", () => {
  it("without an Opus encoder: 16-bit, mono, 24 kHz, about 5.2 MB for 108 s; back close to what it was", async () => {
    const rate = 48000;
    const samples = new Float32Array(rate * 108);
    for (let i = 0; i < samples.length; i++) samples[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / rate);
    expect(await canOpus(rate)).toBe(false); // no WebCodecs here, as in a browser without them
    const kept = await compress(samples, rate);
    expect(kept.codec).toBe("pcm16");
    expect(kept.rate).toBe(PCM_RATE);
    expect(keptBytes(kept)).toBe(108 * PCM_RATE * 2);
    const back = await expand(kept);
    expect(back.rate).toBe(PCM_RATE);
    // Every other sample, averaged in pairs.
    for (const i of [1000, 50000, 1000000]) expect(Math.abs(back.samples[i]! - (samples[2 * i]! + samples[2 * i + 1]!) / 2)).toBeLessThan(1e-3);
  });

  it("16-bit clips what is past full scale and keeps silence silent", () => {
    const p = toPcm16(new Float32Array([0, 0, 2, 2, -3, -3]), 48000);
    expect(Array.from(p.data)).toEqual([0, 32767, -32767]);
    expect(Array.from(fromPcm16(new Int16Array([0, 32767])))).toEqual([0, 1]);
  });

  it("an instrument's part, made in stereo, heard from where its player sits: the two sides averaged", () => {
    expect(Array.from(toMono(new Float32Array([1, 0, 0.5, 0.5, -1, 1])))).toEqual([0.5, 0.5, 0]);
  });

  it("is made gently: two at once by default, never more than four, whatever a world asks", () => {
    expect(WORKERS_DEFAULT).toBe(2);
    expect(WORKERS_MOST).toBe(4);
  });
});
