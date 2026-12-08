import { describe, expect, it } from "vitest";
import { LoudnessMeter, partLoudness, playerLevel, PLAYER_LEVEL_MOST, PLAYER_LOUDNESS, SINGER_LEVEL, singerLevel } from "../src/music.js";

/**
 * A made part's loudness (BS.1770, as `ffmpeg -af ebur128` reads it: the carols' organ -40.4 LUFS, peak -26.0 dBFS, the
 * same here), and the kit's level for a player's part from it (NSWP-18, "Parts a world serves made").
 */
const sine = (amp: number, seconds: number, rate = 48000, hz = 997) => Float32Array.from({ length: seconds * rate }, (_, i) => amp * Math.sin((2 * Math.PI * hz * i) / rate));

describe("a part's loudness", () => {
  it("a 997 Hz sine at full scale is -3.01 LUFS, and -20 dB of it -23.01; its peak is its top", () => {
    expect(partLoudness(sine(1, 5), 48000).lufs).toBeCloseTo(-3.01, 1);
    const l = partLoudness(sine(0.1, 5), 48000);
    expect(l.lufs).toBeCloseTo(-23.01, 1);
    expect(l.peak).toBeCloseTo(-20, 1);
  });
  it("at another rate the same", () => {
    expect(partLoudness(sine(0.1, 5, 24000), 24000).lufs).toBeCloseTo(-23.01, 1);
  });
  it("silence is -Infinity, and the kit leaves it as it is", () => {
    const l = partLoudness(new Float32Array(48000 * 3), 48000);
    expect(l.lufs).toBe(Number.NEGATIVE_INFINITY);
    expect(playerLevel(l)).toBe(0);
  });
  it("quiet seconds are gated out: a part's rests don't make it quieter", () => {
    const x = new Float32Array(48000 * 20);
    x.set(sine(0.1, 5), 0);
    expect(partLoudness(x, 48000).lufs).toBeCloseTo(-23.01, 0);
  });
  it("fed a little at a time, as a part grows, it reads as fed at once", () => {
    const x = sine(0.05, 12);
    const m = new LoudnessMeter(48000);
    for (const upTo of [10007, 48000 * 3, 48000 * 3, 48000 * 7 + 13]) m.feed(x.subarray(0, upTo));
    m.feed(x);
    expect(m.fed).toBe(x.length);
    expect(m.now.lufs).toBeCloseTo(partLoudness(x, 48000).lufs, 6);
  });
  it("the kit's level for a player: up to a section's loudness, never more than PLAYER_LEVEL_MOST", () => {
    expect(playerLevel({ lufs: -40.4, peak: -26 })).toBeCloseTo(PLAYER_LOUDNESS + 40.4, 6);
    expect(playerLevel({ lufs: -90, peak: -70 })).toBe(PLAYER_LEVEL_MOST);
    expect(playerLevel({ lufs: -5, peak: 0 })).toBe(PLAYER_LOUDNESS + 5);
  });
  it("the kit's level for a choir's singers: -6 dB at twelve, 3 dB less each doubling, never above its parts as made", () => {
    expect(singerLevel(12)).toBe(SINGER_LEVEL);
    expect(singerLevel(24)).toBeCloseTo(SINGER_LEVEL - 3.01, 2);
    expect(singerLevel(6)).toBeCloseTo(SINGER_LEVEL + 3.01, 2);
    expect(singerLevel(3)).toBe(0);
    expect(singerLevel(1)).toBe(0);
    expect(singerLevel(0)).toBe(0);
  });
});
