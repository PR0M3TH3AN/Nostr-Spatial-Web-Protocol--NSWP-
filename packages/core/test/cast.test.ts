/**
 * The cast (cast.ts): the places a choir built for a work holds, and what of another work it has no place for. The
 * kit's one rule, which `Choir.perform` and `nswp music check` both keep.
 */
import { describe, expect, it } from "vitest";
import { castMisfits, castOf, type Performance, type PerformancePart } from "../src/index.js";

const voice = { notes: [], syllables: [] };
const part = (id: string, label: string, singers: number, sound = "voice"): PerformancePart => ({ id, label, kind: "singer", sound, performers: Array.from({ length: singers }, (_, k) => ({ id: `${id}${k + 1}`, ...voice })) });
const player = (id: string, label: string, sound: string, players = 1): PerformancePart => ({ id, label, kind: "instrument", sound, performers: Array.from({ length: players }, (_, k) => ({ id: `${id}${k + 1}`, ...voice })) });
const work = (title: string, parts: PerformancePart[]): Performance => ({ format: "x", work: { id: title, title, composer: "", credits: [] }, seconds: 1, timeline: { beatsPerBar: 4, barStarts: [0], tempo: [[0, 0, 0.5]] }, parts });

describe("the cast", () => {
  const first = work("Doxology", [part("S", "Soprano", 2), part("A", "Alto", 2), player("organ", "Organ", "church-organ", 2)]);

  it("holds a singer for each of a part's performers, and one player for an instrument part", () => {
    expect(castOf(first.parts)).toEqual([
      { kind: "singer", part: "S" },
      { kind: "singer", part: "S" },
      { kind: "singer", part: "A" },
      { kind: "singer", part: "A" },
      { kind: "player", part: "organ", instrument: "church-organ" },
    ]);
    expect(castOf([player("harp", "Harp", "harp", 0)])).toEqual([]);
  });

  it("fits a work with the same parts, or fewer, or fewer singers", () => {
    expect(castMisfits(castOf(first.parts), first)).toEqual([]);
    expect(castMisfits(castOf(first.parts), work("Old Hundredth", [part("S", "Soprano", 1)]))).toEqual([]);
  });

  it("says each part it has no place for, by name: a part it wasn't built with, more singers, another instrument", () => {
    const next = work("Old Hundredth", [part("S", "Soprano", 3), part("T", "Tenor", 1), player("organ", "Organ", "harp")]);
    expect(castMisfits(castOf(first.parts), next)).toEqual([
      "Soprano (S) has 3 singers in Old Hundredth, and this choir has places for 2",
      "Tenor (T) has 1 singer in Old Hundredth, and this choir has no place",
      "Organ (organ) plays harp in Old Hundredth, and this choir's organ is a church-organ",
    ]);
  });

  it("names instruments as it is told", () => {
    const of = (sound: string) => (sound === "pipe-organ" ? "church-organ" : sound);
    expect(castMisfits(castOf(first.parts, of), work("Hymn", [player("organ", "Organ", "pipe-organ")]), of)).toEqual([]);
  });
});
