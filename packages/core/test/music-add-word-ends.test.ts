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

  it("mends a word sung on one more syllable than it is written with, its last letters written twice", () => {
    // Messiah No. 4: "re-veal-ed" in the archive is "re" "vealed" "led", which read "revealed led" or "revealedled".
    const text = "And the glory of the Lord shall be revealed, and all flesh shall see it together";
    const held = wordEndsFromText(sung(["re", false], ["~", false], ["vealed", false], ["~", false], ["~", false], ["led", true]), text);
    expect(held.map((x) => x.text).join("")).toBe("re~vea~~led");
    expect(ends(held)).toEqual([false, false, false, false, false, true]);
    const close = wordEndsFromText(sung(["re", false], ["vealed", false], ["led", true]), text);
    expect(close.map((x) => x.text)).toEqual(["re", "vea", "led"]);
    expect(close.map((x) => x.vowel)).toEqual(["a", "a", "a"]);
  });

  it("holds a syllable written again on its next note, inside the archive's word, as a ~", () => {
    // The Doxology: "Ho" "ly" "ly", "Ho" "Ho" "ly" and "and" "and", read "Holyly", "Hoholy" and "andand".
    const text = "Praise Father, Son, and Holy Ghost.";
    const said = (s: PerformanceSyllable[]) => s.map((x) => [x.text, x.wordEnd]);
    const out = wordEndsFromText(sung(["Ho", false], ["ly", false], ["ly", true], ["Ghost", true]), text);
    expect(said(out)).toEqual([["Ho", false], ["ly", false], ["~", true], ["Ghost", true]]);
    expect(out.map((x) => x.vowel)).toEqual(["a", "a", "a", "a"]);
    expect(said(wordEndsFromText(sung(["Ho", false], ["Ho", false], ["ly", true]), text))).toEqual([["Ho", false], ["~", false], ["ly", true]]);
    expect(said(wordEndsFromText(sung(["and", false], ["and", true], ["Ho", false], ["ly", true]), text))).toEqual([["and", false], ["~", true], ["Ho", false], ["ly", true]]);
    // A word the archive ends between ("the glory, the glory"), or two syllables that begin a word of the text's, stay.
    expect(said(wordEndsFromText(sung(["glo", false], ["ry", true], ["glo", false], ["ry", true]), "the glory, the glory"))).toEqual([["glo", false], ["ry", true], ["glo", false], ["ry", true]]);
    expect(said(wordEndsFromText(sung(["mur", false], ["mur", true]), "a murmur"))).toEqual([["mur", false], ["mur", true]]);
  });

  it("leaves a word alone where the next syllable is a word of the text's, or its letters aren't written twice", () => {
    // "that" ~ "at": both the text's words, so two words.
    expect(wordEndsFromText(sung(["that", false], ["~", false], ["at", true]), "that at the door").map((x) => [x.text, x.wordEnd])).toEqual([["that", true], ["~", false], ["at", true]]);
    expect(wordEndsFromText(sung(["greet", false], ["~", false], ["with", true]), "Whom angels greet with anthems").map((x) => x.text)).toEqual(["greet", "~", "with"]);
  });

  it("matches letters only, as the text writes them, accents and apostrophes included", () => {
    expect(ends(wordEndsFromText(sung(["Si", false], ["~", false], ["nai's", true]), "On Sinai's height"))).toEqual([false, false, true]);
    expect(ends(wordEndsFromText(sung(["bless", false], ["~", false], ["èd", true]), "blessèd"))).toEqual([false, false, true]);
  });
});
