/**
 * Every row that is typed into opens, in a headset, with what it holds now (`holds`), so that one letter or one number
 * of it is changed without typing it all again. The ones named here have nothing to hold: they always start empty.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const START_EMPTY = [
  "team-connect", "visit-ask", // an invite, a question
  "fg-comment-save", // flat only, and it has its own box
  "fg-hud-import", "fg-kit-import", "fg-mat-import", // a code pasted in
  "fg-kit-create", "fg-mat-save", "fg-as", "fg-seed", // a new thing's name or number
  "fg-atlas-open", "fg-reference", // a link pasted in
  "-entry", // flat only
];

it("a typed row says what it holds, or is known to start empty", () => {
  const src = join(import.meta.dirname, "../src");
  const without: string[] = [];
  let fields = 0;
  for (const file of readdirSync(src).filter((f) => f.endsWith(".ts"))) {
    const text = readFileSync(join(src, file), "utf8");
    for (const { index } of text.matchAll(/kind: ?"field"/g)) {
      fields++;
      if (/holds ?:/.test(text.slice(index, index + 60))) continue;
      without.push(`${file}: ${text.slice(Math.max(0, index - 420), index + 90)}`);
    }
  }
  expect(fields).toBeGreaterThan(40);
  const unknown = without.filter((w) => !START_EMPTY.some((id) => w.includes(id) || w.includes(`"${id.replace(/^fg-(hud|comment)-/, "")}"`)));
  expect(unknown).toEqual([]);
  expect(without).toHaveLength(START_EMPTY.length);
});
