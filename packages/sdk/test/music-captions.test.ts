import { describe, expect, it, vi } from "vitest";
import { Captions, captionAt, captionedPerformer, captionLines, captionStrength, LEAD_IN, LINGER, type Performance, type Syllable } from "../src/music.js";

/**
 * The words being sung (NSWP-18, "The words on screen"), from a performance made here by hand: the first two lines of
 * Thomas Ken's Doxology (1674, in the public domain), a syllable a second, a beat of rest between the lines. The
 * times are made up; only the shape is the format's.
 */
function sung(words: string[][], from: number): Syllable[] {
  const out: Syllable[] = [];
  let t = from;
  words.forEach((w, wi) =>
    w.forEach((text, si) => {
      out.push({ text, vowel: "a", start: t, end: t + 1, wordEnd: si === w.length - 1, phraseEnd: wi === words.length - 1 && si === w.length - 1, stress: si === 0 ? 1 : 0 });
      t += 1;
    }),
  );
  return out;
}
const line1 = sung([["Praise"], ["God"], ["from"], ["whom"], ["all"], ["bless", "ings"], ["flow"]], 0);
const line2 = sung([["Praise"], ["Him"], ["all"], ["crea", "tures"], ["here"], ["be", "low"]], 9);
const syllables = [...line1, ...line2];
const notes = syllables.map((s) => [s.start, s.end - s.start, 67] as const);
const performance: Performance = {
  format: "nswp-performance/0.1",
  work: { id: "doxology", title: "Doxology", composer: "", credits: [{ role: "text", title: "Thomas Ken, 1674", license: "public domain" }] },
  seconds: 17,
  timeline: { beatsPerBar: 4, barStarts: [0, 4, 8, 12, 16], tempo: [[0, 0, 1]] },
  parts: [
    { id: "organ", label: "Organ", kind: "instrument", sound: "church-organ", performers: [{ id: "organ", notes, syllables: [] }] },
    { id: "S", label: "Soprano", kind: "singer", sound: "soprano", performers: [{ id: "S1", notes, syllables }] },
    { id: "A", label: "Alto", kind: "singer", sound: "alto", performers: [{ id: "A1", notes, syllables }] },
  ],
};

describe("the words being sung (nswp-sdk/music, NSWP-18)", () => {
  const lines = captionLines(captionedPerformer(performance)!);

  it("follows the first singing part's words unless a world names another; an instrument has none", () => {
    expect(captionedPerformer(performance)!.id).toBe("S1");
    expect(captionedPerformer(performance, "A")!.id).toBe("A1");
    expect(captionedPerformer(performance, "organ")).toBeNull();
  });

  it("makes lines of whole words from the syllables, a line a phrase", () => {
    expect(lines.map((l) => l.words.map((w) => w.text).join(" "))).toEqual(["Praise God from whom all blessings flow", "Praise Him all creatures here below"]);
    expect(lines[0].start).toBe(0);
    expect(lines[0].end).toBe(8);
  });

  it("follows along: words sung, the one being sung filling by its syllables, words to come", () => {
    // Halfway through "bless" (5 to 6 s): a quarter through "blessings", its first of two syllables half sung.
    const now = captionAt(lines, 5.5)!;
    expect(now.line).toBe(lines[0]);
    expect(now.words.slice(0, 5).map((w) => w.state)).toEqual(["sung", "sung", "sung", "sung", "sung"]);
    expect(now.words[5].state).toBe("now");
    expect(now.words[5].through).toBeCloseTo(0.25, 5);
    expect(now.words[6].state).toBe("coming");
  });

  it("comes up a moment before a line and stays a moment after; nothing long before or after", () => {
    expect(captionAt(lines, -LEAD_IN / 2)?.line).toBe(lines[0]);
    expect(captionAt(lines, -LEAD_IN - 0.5)).toBeNull();
    // Between the lines (a second's rest): the one just sung lingers until the next comes up, which then has the place.
    expect(captionAt(lines, 8 + 0.1)?.line).toBe(lines[0]);
    expect(captionAt(lines, 9 - LEAD_IN / 2)?.line).toBe(lines[1]);
    expect(captionAt(lines, 17 + LINGER + 0.5)).toBeNull();
  });

  it("is full near the singers, fades out further off, and is gone where they would hardly be heard", () => {
    expect(captionStrength(3)).toBe(1);
    expect(captionStrength(10)).toBe(1);
    expect(captionStrength(17)).toBeGreaterThan(0.2);
    expect(captionStrength(17)).toBeLessThan(0.8);
    expect(captionStrength(24)).toBe(0);
    for (let d = 10; d < 24; d += 0.5) expect(captionStrength(d + 0.5)).toBeLessThanOrEqual(captionStrength(d));
  });
});

describe("the visitor's switch, \"Words of what is sung\" (sound.words)", () => {
  it("is followed by the kit's captions, given the place's sounds: off hides them, on lets them show again", () => {
    const el = () => ({ setAttribute: () => {}, style: {} as Record<string, string>, remove: () => {} });
    vi.stubGlobal("document", { createElement: el, body: { append: () => {} } });
    try {
      const watchers = new Set<(levels: { words: boolean }) => void>();
      const sounds = { levels: { words: false }, onChange: (fn: (levels: { words: boolean }) => void) => (watchers.add(fn), () => void watchers.delete(fn)) };
      const singer = { id: "s", syllables: sung([["Praise"], ["God"]], 0) } as never;
      const c = new Captions(singer, undefined, { sounds });
      const off = () => (c as unknown as { off: boolean }).off;
      expect(off()).toBe(true);
      for (const fn of watchers) fn({ words: true });
      expect(off()).toBe(false);
      for (const fn of watchers) fn({ words: false });
      expect(off()).toBe(true);
      c.dispose();
      expect(watchers.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
