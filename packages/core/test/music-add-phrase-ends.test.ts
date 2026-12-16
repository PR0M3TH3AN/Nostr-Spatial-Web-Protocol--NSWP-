// Where a singer's phrases end, for one the archive gave none (`nswp music add`, packages/cli/src/music-add.ts,
// `phraseEndsFromText`): Messiah No. 4 and No. 7 had none, so each part's words were one line on screen for the whole
// work. A phrase ends at a rest, at the text's stops, and where the singer goes back to the start of one of its clauses.
import { describe, expect, it } from "vitest";
import type { PerformanceSyllable } from "../src/index.js";
import { phraseEndsFromText } from "../../cli/src/music-add.js";

/** Syllables one after another, a second each; a number in the list is a rest of that many seconds before the next. */
const sung = (...items: ([string, boolean] | number)[]): PerformanceSyllable[] => {
  const out: PerformanceSyllable[] = [];
  let t = 0;
  for (const item of items) {
    if (typeof item === "number") {
      t += item;
      continue;
    }
    out.push({ text: item[0], vowel: "a", start: t, end: t + 1, wordEnd: item[1], phraseEnd: false, stress: 0 });
    t += 1;
  }
  return out;
};
const lines = (s: PerformanceSyllable[]) => {
  const said: string[] = [];
  let line = "";
  for (const x of s) {
    if (x.text.trim() !== "~") line += x.text + (x.wordEnd ? " " : "");
    if (x.phraseEnd) (said.push(line.trim()), (line = ""));
  }
  if (line.trim()) said.push(line.trim());
  return said;
};
const words = (line: string): [string, boolean][] => line.split(" ").map((w) => [w, true]);

describe("phraseEndsFromText", () => {
  const purify = "And He shall purify the sons of Levi, that they may offer unto the Lord an offering in righteousness.";

  it("ends a phrase at each rest", () => {
    const out = phraseEndsFromText(sung(...words("the sons of Levi"), 0.5, ...words("that they may offer")), "");
    expect(lines(out)).toEqual(["the sons of Levi", "that they may offer"]);
  });

  it("ends a phrase at the text's stops, where the singer is in the text", () => {
    expect(lines(phraseEndsFromText(sung(...words("the sons of Levi that they may offer")), purify))).toEqual(["the sons of Levi", "that they may offer"]);
    // "it" ends the text, after "spoken"; earlier, "see it together" goes on.
    const glory = "and all flesh shall see it together: for the mouth of the Lord hath spoken it.";
    expect(lines(phraseEndsFromText(sung(...words("shall see it together for the mouth of the Lord hath spoken it and all flesh")), glory))).toEqual([
      "shall see it together",
      "for the mouth of the Lord hath spoken it",
      "and all flesh",
    ]);
  });

  it("ends a phrase where the singer goes back to where a clause begins, not where a few words come again", () => {
    expect(lines(phraseEndsFromText(sung(...words("and He shall purify and He shall purify the sons")), purify))).toEqual(["and He shall purify", "and He shall purify the sons"]);
    // "the glory, the glory": the second "the" begins no clause, so the line goes on.
    const glory = "And the glory of the Lord shall be revealed, and all flesh shall see it together";
    expect(lines(phraseEndsFromText(sung(...words("and the glory the glory of the Lord")), glory))).toEqual(["and the glory the glory of the Lord"]);
  });

  it("puts the end on a word's last syllable, after the notes it is held on", () => {
    const out = phraseEndsFromText(sung(["pu", false], ["ri", false], ["fy", true], ["~", false], ["~", false], 1, ["and", true]), purify);
    // And the singer's last word ends one too.
    expect(out.map((x) => x.phraseEnd)).toEqual([false, false, false, false, true, true]);
  });

  it("keeps the archive's phrase ends where it has any, and changes nothing but phrase ends", () => {
    const given = sung(...words("What Child is this"), 1, ...words("who laid to rest"));
    given[1]!.phraseEnd = true;
    const out = phraseEndsFromText(given, "What Child is this who laid to rest");
    expect(out).toEqual(given);
    expect(out[0]).not.toBe(given[0]);
    const plain = sung(...words("the sons of Levi"));
    const ended = phraseEndsFromText(plain, purify);
    expect(ended.map(({ phraseEnd: _p, ...x }) => x)).toEqual(plain.map(({ phraseEnd: _p, ...x }) => x));
  });
});
