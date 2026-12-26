import type { Measure } from "./menu-drawing.js";

/**
 * Words wrapped to `width`, never cut: at spaces where they can be, and inside a word that is wider than the line
 * on its own, after a "/", ".", "?", "&" or "=" where there is one, else anywhere. Every letter is kept. Never after
 * a "-": a line ending in one reads as a wrap hyphen, and "the-long-hall-of-" / "pictures" as "ofpictures". Where a
 * break would fall just after one, it moves before it, so the next line starts with the hyphen.
 */
export function wrapWhole(measure: Measure, text: string, f: string, width: number): string[] {
  const out: string[] = [];
  const fits = (s: string) => measure(s, f) <= width + 0.01;
  const breakWord = (word: string): string[] => {
    const parts: string[] = [];
    let rest = word;
    while (rest && !fits(rest)) {
      let n = 1;
      while (n < rest.length && fits(rest.slice(0, n + 1))) n++;
      const soft = Math.max(...["/", ".", "?", "&", "="].map((c) => rest.slice(0, n).lastIndexOf(c)));
      let cut = soft > 0 && soft + 1 < n ? soft + 1 : n;
      // No line ends with a hyphen: the break goes before the hyphens instead (or, all hyphens, as it fell).
      while (cut > 1 && rest[cut - 1] === "-") cut--;
      if (rest[cut - 1] === "-") cut = n;
      parts.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest) parts.push(rest);
    return parts;
  };
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (fits(next)) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      const pieces = breakWord(word);
      line = pieces.pop() ?? "";
      out.push(...pieces);
    }
    out.push(line);
  }
  return out;
}
