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

  it("no bars' starts, only the tempo map: its bars counted from the map's own beats, so the sway goes side to side", () => {
    const tl = { beatsPerBar: 4, barStarts: [], tempo: [[0, 0, 0.625], [8, 5, 0.5]] as const };
    expect(beatAt(tl, 0.7)).toMatchObject({ bar: 1, beat: 2 });
    expect(beatAt(tl, 3.2)).toMatchObject({ bar: 2, beat: 2 });
    // Past the tempo's change: beat 8 at 5 s, then half a second each, so 5.6 s is the map's beat 9.2.
    expect(beatAt(tl, 5.6)).toMatchObject({ bar: 3, beat: 2 });
    // The sway (music-sing.ts: sin π(beat − 1 + phase)) leans both ways over the work, not one.
    const sway = [...Array(40)].map((_, i) => beatAt(tl, 0.1 + i * 0.25)).map((b) => Math.sin(Math.PI * (b.beat - 1 + b.phase)));
    expect(Math.min(...sway)).toBeLessThan(-0.5);
    expect(Math.max(...sway)).toBeGreaterThan(0.5);
  });
});
