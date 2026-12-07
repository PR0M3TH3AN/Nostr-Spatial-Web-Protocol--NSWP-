// The archive's packed JSON (`nswp music add`, packages/cli/src/music-add.ts, `unpack`), each packing as its own engine
// unpacks it (packages/sdk/assets/music/render/data.js, `decode`), and its timeline read as a performance's.
import { describe, expect, it } from "vitest";
// @ts-expect-error: the engine's own decoder, plain JavaScript with no types of its own
import { decode } from "../../sdk/assets/music/render/data.js";
import { timelineOf, unpack } from "../../cli/src/music-add.js";

const both = (x: unknown) => {
  const ours = unpack(x);
  expect(ours).toEqual(decode(x));
  return ours;
};

describe("the archive's packings, unpacked as its engine does", () => {
  it("a table: objects, as many as its shortest column", () => {
    expect(both({ $t: ["a", "b"], c: [[1, 2, 3], ["x", "y"]] })).toEqual([{ a: 1, b: "x" }, { a: 2, b: "y" }]);
  });
  it("columns: rows, as many as the shortest column", () => {
    expect(both({ $c: [[1, 2], [3, 4, 5]] })).toEqual([[1, 3], [2, 4]]);
  });
  it("running totals: the first, then each delta added", () => {
    expect(both({ $d: [5, 0, 3, 2] })).toEqual([5, 5, 8, 10]);
    expect(both({ $d: [] })).toEqual([]);
  });
  it("runs: each value as many times as it says, never itself unpacked", () => {
    expect(both({ $r: [0, 3, 1, 2] })).toEqual([0, 0, 0, 1, 1]);
    expect(both({ $r: [{ $d: [1, 1] }, 2] })).toEqual([{ $d: [1, 1] }, { $d: [1, 1] }]);
  });
  it("a column that is running totals, as an organ's events are packed", () => {
    expect(both({ $c: [{ $d: [0, 0, 96000] }, [0, 0, 1], [43, 55, 43]] })).toEqual([[0, 0, 43], [0, 0, 55], [96000, 1, 43]]);
  });
  it("a column that is itself a table, as a singer's automation is packed, nested to any depth", () => {
    const x = { $c: [{ $t: ["t", "v"], c: [{ $d: [0, 1, 1] }, { $r: [0.5, 3] }] }, [1, 2, 3]] };
    expect(both(x)).toEqual([[{ t: 0, v: 0.5 }, 1], [{ t: 1, v: 0.5 }, 2], [{ t: 2, v: 0.5 }, 3]]);
    expect(both({ outer: { $t: ["inner"], c: [[x]] } })).toEqual({ outer: [{ inner: decode(x) }] });
  });
  it("anything else as it is, its fields unpacked", () => {
    expect(both({ a: [1, { $d: [2, 1] }], b: null, c: "s" })).toEqual({ a: [1, [2, 3]], b: null, c: "s" });
  });
});

describe("the archive's timeline, as a performance's", () => {
  it("metered: as it always was", () => {
    expect(timelineOf({ beats_per_bar: 4, bar_starts: [0, 3.6], tempo: [[0, 0, 0.9]] })).toEqual({ beatsPerBar: 4, barStarts: [0, 3.6], tempo: [[0, 0, 0.9]] });
  });
  it("no fixed bar length: each bar's beats, its starts summed from its lengths, or as given", () => {
    expect(timelineOf({ beats_per_bar: null, bar_beats: [2, 3, 1], bar_durations: [1.8, 2.7, 0.9], tempo: [[0, 0, 0.9]] })).toEqual({ beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 1], tempo: [[0, 0, 0.9]] });
    expect(timelineOf({ beats_per_bar: null, bar_beats: [2, 3], bar_starts: [0.1, 2], tempo: [[0, 0, 0.9]] }).barStarts).toEqual([0.1, 2]);
  });
});
