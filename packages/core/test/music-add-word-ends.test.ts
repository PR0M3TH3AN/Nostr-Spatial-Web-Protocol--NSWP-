// Where a held syllable's word ends (`nswp music add`, packages/cli/src/music-add.ts, `wordEndsFromText`): the archive's
// works lose it before each `~`, so "greet ~ with" read as one word on screen ("greetwith"). The work's text says.
import { describe, expect, it } from "vitest";
import type { PerformanceSyllable } from "../src/index.js";
import { wordEndsFromText } from "../../cli/src/music-add.js";

const sung = (...texts: [string, boolean][]): PerformanceSyllable[] =>
  texts.map(([text, wordEnd], i) => ({ text, vowel: "a", start: i, end: i + 1, wordEnd, phraseEnd: false, stress: 0 }));
const ends = (s: PerformanceSyllable[]) => s.map((x) => x.wordEnd);

describe("wordEndsFromText", () => {
  it("ends a word before its hold where the next syllable begins none of the text's words", () => {
    const text = "Whom angels greet with anthems sweet";
    const out = wordEndsFromText(sung(["greet", false], ["~", false], ["with", true]), text);
    expect(ends(out)).toEqual([true, false, true]);
  });

  it("keeps a word whole over its hold where the next syllable goes on with it", () => {
    const text = "O come O come Emmanuel And ransom captive Israel";
    expect(ends(wordEndsFromText(sung(["Em", false], ["man", false], ["~", false], ["~", false], ["u", false], ["el", true]), text))).toEqual([false, false, false, false, false, true]);
    // A syllable that is a word itself, held, then the rest of a longer word: "in" ~ "fants" is "infants".
    expect(ends(wordEndsFromText(sung(["in", false], ["~", false], ["fants", true]), "the infants in such"))).toEqual([false, false, true]);
  });

  it("changes nothing the archive says elsewhere, nor anything but word ends", () => {
    const given = sung(["Praise", true], ["God", true], ["bless", false], ["ings", true]);
    const out = wordEndsFromText(given, "Praise God from whom all blessings flow");
    expect(out).toEqual(given);
    expect(out[0]).not.toBe(given[0]);
  });

  it("ends a held word at the work's end, and leaves the syllables alone where the work has no text", () => {
    expect(ends(wordEndsFromText(sung(["Amen", false], ["~", false]), "Amen"))).toEqual([true, false]);
    expect(ends(wordEndsFromText(sung(["greet", false], ["~", false], ["with", true]), ""))).toEqual([false, false, true]);
  });

  it("matches letters only, as the text writes them, accents and apostrophes included", () => {
    expect(ends(wordEndsFromText(sung(["Si", false], ["~", false], ["nai's", true]), "On Sinai's height"))).toEqual([false, false, true]);
    expect(ends(wordEndsFromText(sung(["bless", false], ["~", false], ["èd", true]), "blessèd"))).toEqual([false, false, true]);
  });
});
