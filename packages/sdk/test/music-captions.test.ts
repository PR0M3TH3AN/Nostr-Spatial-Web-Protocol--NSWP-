import { describe, expect, it, vi } from "vitest";
import { ACOUSTICS, CAPTION_GONE_DB, Captions, captionAt, captionedPerformer, captionLines, captionStrength, captionStrengthOfLevel, LEAD_IN, levelAt, LINGER, type Performance, type Syllable } from "../src/music.js";
import { ToldEvery } from "../src/music-captions.js";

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

describe("the words follow the sound (the owner: \"visible anywhere the music is heard and fade out with the sound\")", () => {
  it("full wherever the voices are heard well (−12 dB, the room's heardTo), fading on their decibels, gone 36 dB down", () => {
    expect(captionStrengthOfLevel(1)).toBe(1);
    expect(captionStrengthOfLevel(10 ** (-12 / 20))).toBe(1);
    expect(captionStrengthOfLevel(10 ** (-24 / 20))).toBeCloseTo(0.5, 5);
    expect(captionStrengthOfLevel(10 ** (CAPTION_GONE_DB / 20))).toBe(0);
    expect(captionStrengthOfLevel(0)).toBe(0);
    for (let db = -12; db > -36; db -= 0.5) expect(captionStrengthOfLevel(10 ** ((db - 0.5) / 20))).toBeLessThanOrEqual(captionStrengthOfLevel(10 ** (db / 20)));
  });
  it("by the room's own fall-off: the back of a cathedral's nave, its echo on (heardTo 160 m), sees every word", () => {
    const nave = { ...ACOUSTICS.cathedral, heardTo: 160 };
    for (const d of [10, 40, 80, 120, 160]) expect(captionStrengthOfLevel(levelAt(nave, d))).toBe(1);
    // Where the old rule had them gone (24 m), the voices are heard well, in the open too: the words are there.
    expect(captionStrength(24)).toBe(0);
    expect(captionStrengthOfLevel(levelAt(ACOUSTICS.open, 24))).toBe(1);
    // Never a shorter range than the sound: where the voices are still above the floor, so are the words.
    for (let d = 2; d < 600; d += 7) if (20 * Math.log10(levelAt(ACOUSTICS.open, d)) > CAPTION_GONE_DB) expect(captionStrengthOfLevel(levelAt(ACOUSTICS.open, d))).toBeGreaterThan(0);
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

describe("captions changing works (Choir.perform)", () => {
  it("follow another work's words, shown again from nothing, the visitor's switch kept; none, and none show", () => {
    const el = () => ({ setAttribute: () => {}, style: {} as Record<string, string>, remove: () => {} });
    vi.stubGlobal("document", { createElement: el, body: { append: () => {} } });
    try {
      const sounds = { levels: { words: false }, onChange: () => () => {} };
      const first = { id: "s", syllables: sung([["Praise"], ["God"]], 0) } as never;
      const next = { id: "s", syllables: sung([["All"], ["people"]], 0) } as never;
      const c = new Captions(first, undefined, { sounds });
      const inside = c as unknown as { lines: unknown; shown: unknown; off: boolean };
      c.follow(next);
      expect(inside.lines).toEqual(captionLines(next));
      expect(inside.shown).toBeNull();
      expect(inside.off).toBe(true);
      c.follow(null);
      expect(inside.lines).toEqual([]);
      c.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("the words let go of a place that stopped telling them, not of one told only on its turn", () => {
  /** Told every `gap` ms from 0 to `until`; then, at each of `at` past the last tell, whether it has let go. */
  const run = (gap: number, until: number, at: number[]) => {
    const t = new ToldEvery();
    let last = 0;
    for (let ms = 0; ms <= until; ms += gap) t.tell((last = ms));
    return at.map((d) => t.stale(last + d));
  };

  it("never told: let go", () => {
    expect(new ToldEvery().stale(0)).toBe(true);
  });

  it("told every frame (60 a second): held for a second untold, let go after", () => {
    expect(run(1000 / 60, 3000, [400, 990, 1010])).toEqual([false, false, true]);
  });

  it("a far place's turn every 0.75 s (about 16 frames a second): held between turns, the blink gone", () => {
    // The half second let go 0.25 s before each turn came: the words blinked about once a second.
    expect(run(750, 10000, [600, 749, 1400])).toEqual([false, false, false]);
    expect(run(750, 10000, [1510])).toEqual([true]);
  });

  it("a far place's turn every 2.5 s, on a very slow device: held; let go once it stops, within 5 s", () => {
    expect(run(2500, 30000, [2400, 4900, 5100])).toEqual([false, false, true]);
  });

  it("from every frame to every 0.75 s, as the visitor walks out of the near zone: held from the first long gap", () => {
    const t = new ToldEvery();
    let ms = 0;
    for (; ms < 2000; ms += 16) t.tell(ms);
    const out: boolean[] = [];
    for (let i = 0; i < 6; i++) {
      out.push(t.stale(ms + 700)); // just before the next turn
      t.tell((ms += 750));
    }
    expect(out).toEqual([false, false, false, false, false, false]);
  });

  it("a gap counted up to 3 s: a place quiet for a minute and told again lets go within 6 s, not 2 minutes", () => {
    const t = new ToldEvery();
    t.tell(0);
    t.tell(60000);
    expect(t.stale(60000 + 5900)).toBe(false);
    expect(t.stale(60000 + 6100)).toBe(true);
  });
});

describe("a held note's syllable in the words on screen", () => {
  // As the archive's works write a melisma: one `~` syllable for each further note the syllable before it is held on.
  const s = (text: string, start: number, wordEnd = false, phraseEnd = false): Syllable => ({ text, vowel: "a", start, end: start + 1, wordEnd, phraseEnd, stress: 0 });
  const performer = (syllables: Syllable[]) => ({ id: "S1", notes: [], syllables });

  it("adds no letters inside a word, and holds the syllable before it until it ends", () => {
    const lines = captionLines(performer([s("Em", 0), s("man", 1), s("~", 2), s("~", 3), s("u", 4), s("el", 5, true, true)]));
    expect(lines.map((l) => l.words.map((w) => w.text))).toEqual([["Emmanuel"]]);
    expect(lines[0]!.words[0]!.syllables.map((x) => [x.start, x.end])).toEqual([[0, 1], [1, 4], [4, 5], [5, 6]]);
  });

  it("holds a word already ended, and the line, where it comes after the word's last syllable", () => {
    const lines = captionLines(performer([s("O", 0, true), s("come", 1, true), s("~", 2, true), s("all", 3, true, true), s("ye", 4, true, true), s("~", 5, true, true)]));
    expect(lines.map((l) => l.words.map((w) => w.text))).toEqual([["O", "come", "all"], ["ye"]]);
    expect(lines[0]!.words[1]!.end).toBe(3);
    expect(lines[1]!.end).toBe(6);
    expect(captionAt(lines, 2.5)!.words.map((w) => w.state)).toEqual(["sung", "now", "coming"]);
  });

  it("is left out where nothing comes before it", () => {
    expect(captionLines(performer([s("~", 0), s("Glo", 1), s("ry", 2, true, true)])).map((l) => l.words.map((w) => w.text))).toEqual([["Glory"]]);
  });
});
