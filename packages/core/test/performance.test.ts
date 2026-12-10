/**
 * A performance (protocol/18-performances.md, NSWP-18), read as the vectors say: each one's validity, its sorted
 * error and warning codes, and what a reader makes of a valid one.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsePerformance, PERFORMANCE_FORMAT, unheardPerformers, type PerformancePart } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const file = JSON.parse(readFileSync(join(root, "vectors/performances.json"), "utf8")) as {
  format: string;
  vectors: { name: string; performance: unknown; expect: { valid: boolean; errors: string[]; warnings: string[]; read?: unknown } }[];
};
const codes = (xs: { code: string }[]) => xs.map((x) => x.code).sort();

describe("performances, as the vectors say", () => {
  it("are named as this format is", () => {
    expect(file.format).toBe(PERFORMANCE_FORMAT);
    expect(file.vectors.length).toBeGreaterThan(10);
  });
  for (const v of file.vectors) {
    it(v.name, () => {
      const r = parsePerformance(v.performance);
      expect(r.ok).toBe(v.expect.valid);
      expect(r.ok ? [] : codes(r.errors)).toEqual(v.expect.errors);
      expect(codes(r.warnings)).toEqual(v.expect.warnings);
      if (r.ok) expect(JSON.parse(JSON.stringify(r.value))).toEqual(v.expect.read);
    });
  }
});

describe("a timeline with no fixed bar length", () => {
  it("reads each bar's own beats, its beats to a bar null", () => {
    const r = parsePerformance({
      format: PERFORMANCE_FORMAT,
      work: { id: "a-rose", title: "", composer: "", credits: [] },
      seconds: 6,
      timeline: { beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 1.5], tempo: [[0, 0, 0.9]] },
      parts: [{ id: "S", label: "Soprano", kind: "singer", sound: "soprano", performers: [{ id: "S1", notes: [[0, 1.8, 67]], syllables: [] }] }],
    });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (r.ok) expect(r.value.timeline).toEqual({ beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 1.5], tempo: [[0, 0, 0.9]] });
  });
});

describe("performers nobody would hear or see (`unheardPerformers`, nswp music check)", () => {
  // docs/backlog/music-check-refuses-silent-singers.md: three carols went live with every singer at no notes.
  const read = (name: string) => {
    const v = file.vectors.find((x) => x.name === name)!;
    const r = parsePerformance(v.performance);
    if (!r.ok) throw new Error(name);
    return r.value;
  };
  it("none in a work where everyone performs, and none for a performer that says it rests", () => {
    expect(unheardPerformers(read("a_singer_and_an_organ"))).toEqual([]);
    expect(unheardPerformers(read("a_singer_resting_the_whole_work"))).toEqual([]);
  });
  it("a singer with no notes, a singer with notes and no words, and an instrument with no notes", () => {
    const good = read("a_singer_and_an_organ");
    const [S, organ] = good.parts as [PerformancePart, PerformancePart];
    const silent = { ...good, parts: [{ ...S, performers: [{ ...S.performers[0]!, notes: [], syllables: [] }, { ...S.performers[0]!, id: "S2", syllables: [] }] }, { ...organ, performers: [{ ...organ.performers[0]!, notes: [] }] }] };
    expect(unheardPerformers(silent)).toEqual([
      { part: "S", performer: "S1", why: "no_notes" },
      { part: "S", performer: "S2", why: "no_syllables" },
      { part: "organ", performer: "organ", why: "no_notes" },
    ]);
  });
  it("a rests said another way is not resting: the performer is unheard", () => {
    expect(unheardPerformers(read("rests_said_another_way"))).toEqual([{ part: "S", performer: "S2", why: "no_notes" }]);
  });
});
