// Where the music is (`beatAt`): a metered work's bars as they always were, and a work with no fixed bar length counted
// by each bar's own beats (NSWP-18, "A performance": `barBeats`).
import { describe, expect, it } from "vitest";
import { beatAt } from "../src/music.js";

describe("where the music is", () => {
  it("metered: four beats to every bar, the last beat held to the bar's end", () => {
    const tl = { beatsPerBar: 4, barStarts: [0, 3.6], tempo: [[0, 0, 0.9]] as const };
    expect(beatAt(tl, 0.95)).toMatchObject({ bar: 1, beat: 2 });
    expect(beatAt(tl, 3.7)).toMatchObject({ bar: 2, beat: 1 });
    expect(beatAt(tl, 9)).toMatchObject({ bar: 2, beat: 4 });
  });

  it("no fixed bar length: each bar counts its own beats, a part-beat bar to the beat begun in it", () => {
    const tl = { beatsPerBar: null, barStarts: [0, 1.8, 4.5], barBeats: [2, 3, 0.5], tempo: [[0, 0, 0.9]] as const };
    expect(beatAt(tl, 1.7)).toMatchObject({ bar: 1, beat: 2 });
    expect(beatAt(tl, 4.4)).toMatchObject({ bar: 2, beat: 3 });
    expect(beatAt(tl, 4.6)).toMatchObject({ bar: 3, beat: 1 });
    expect(beatAt(tl, 6)).toMatchObject({ bar: 3, beat: 1 });
    expect(beatAt(tl, 4.6).phase).toBeCloseTo(0.111, 2);
  });
});
