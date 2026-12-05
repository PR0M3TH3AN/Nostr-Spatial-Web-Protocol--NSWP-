import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canOpus, compress, expand, fromPcm16, inOrder, keptBytes, PCM_RATE, sectionsFirst, toMono, toPcm16, WORKERS_DEFAULT, WORKERS_MOST } from "../src/music.js";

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

describe("the order the singers are made in", () => {
  const satb = ["S", "A", "T", "B"].map((id) => ({ id, singerList: [1, 2, 3].map((n) => `${id}${n}`) }));

  it("one voice of each section first, so a whole chord is the choir's own soonest", () => {
    expect(sectionsFirst(satb).map((x) => x.singer)).toEqual(["S1", "A1", "T1", "B1", "S2", "A2", "T2", "B2", "S3", "A3", "T3", "B3"]);
    // A section with fewer singers drops out of the rounds it has none for.
    const uneven = [{ singerList: ["S1", "S2", "S3"] }, { singerList: ["B1"] }];
    expect(sectionsFirst(uneven).map((x) => x.singer)).toEqual(["S1", "B1", "S2", "S3"]);
    expect(sectionsFirst([])).toEqual([]);
  });

  describe("begun strictly in that order, within the budget", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());
    /** Jobs that each end when told; what was begun, in order. */
    const jobs = () => {
      const begun: string[] = [];
      const end = new Map<string, () => void>();
      const make = (j: string) => new Promise<void>((ok) => (begun.push(j), end.set(j, ok)));
      return { begun, end, make };
    };
    const ids = sectionsFirst(satb).map((x) => x.singer);

    it("two at once: as either ends, the next in the list begins, never one further on", async () => {
      const { begun, end, make } = jobs();
      const all = inOrder(ids, () => 2, make);
      expect(begun).toEqual(["S1", "A1"]);
      // The second ends first: the next in the list, T1, takes its place.
      end.get("A1")!();
      await vi.advanceTimersByTimeAsync(0);
      expect(begun).toEqual(["S1", "A1", "T1"]);
      end.get("S1")!();
      await vi.advanceTimersByTimeAsync(0);
      expect(begun).toEqual(["S1", "A1", "T1", "B1"]);
      for (const id of ids) {
        end.get(id)?.();
        await vi.advanceTimersByTimeAsync(0);
      }
      for (const id of ids) end.get(id)!();
      await all;
      expect(begun).toEqual(ids);
    });

    it("a budget of 0 holds every one not begun; when it rises, they begin in order within half a second", async () => {
      const { begun, end, make } = jobs();
      let budget = 0;
      const all = inOrder(ids.slice(0, 4), () => budget, make);
      await vi.advanceTimersByTimeAsync(2000);
      expect(begun).toEqual([]);
      budget = 3;
      await vi.advanceTimersByTimeAsync(500);
      expect(begun).toEqual(["S1", "A1", "T1"]);
      for (const id of ["S1", "A1", "T1"]) end.get(id)!();
      await vi.advanceTimersByTimeAsync(0);
      expect(begun).toEqual(["S1", "A1", "T1", "B1"]);
      end.get("B1")!();
      await all;
    });

    it("the first failure ends it, and nothing more is begun", async () => {
      const begun: string[] = [];
      const all = inOrder(ids, () => 2, (j) => (begun.push(j), j === "A1" ? Promise.reject(new Error("A1 failed")) : new Promise<void>(() => {})));
      await expect(all).rejects.toThrow("A1 failed");
      await vi.advanceTimersByTimeAsync(5000);
      expect(begun).toEqual(["S1", "A1"]);
    });
  });
});
