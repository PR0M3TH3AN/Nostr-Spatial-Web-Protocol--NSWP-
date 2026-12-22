/**
 * A fault log as the menu shows it: a world's own (world-log.ts), and the client's above it (ui/client-log.ts), which
 * is one log to whoever reads it, in two parts. Nothing here can send anything.
 */
import { MENU_LOG_PARTS, type MenuLogPart } from "@nswp/core";
import { checkReport, checkSchema, describe, type Report, type Schema } from "./debug-log.js";

/** One report of a client's fault log, with the fixed words it is written in (`MenuLogPart`, checked). */
export interface ClientLogPart {
  which: MenuLogPart["which"];
  words: Schema;
  report: Report;
}

/** The newest lines of one report, newest first. What was drawn, and the line about the browser, are for the copy. */
export const newestLines = (part: string, most: number): string[] =>
  part.split("\n").slice(1).filter((l) => /^\d/.test(l)).reverse().slice(0, most).map((l) => l.replace(/ · \d+ draws( · \d+ triangles)?$/, ""));

/** Each report's heading, in the menu and in the copy, and how many of its lines the menu shows. */
const PARTS = {
  now: { title: "", copied: "", most: 4 },
  before: { title: "The page before this one:", copied: ", the page before this one", most: 3 },
  door: { title: "The last door:", copied: ", the last door", most: 3 },
} as const;
/** The most rows a client's part takes: every report's lines, and two headings. */
export const CLIENT_LOG_LINES = PARTS.now.most + PARTS.before.most + PARTS.door.most + 2;

/** A client's part, for the menu and for Copy. `name` is whose it is. */
export function clientLogShown(name: string, parts: readonly ClientLogPart[]): { lines: string[]; copy: string } {
  const lines: string[] = [];
  const copy: string[] = [];
  for (const { which, words, report } of parts) {
    const { title, copied, most } = PARTS[which];
    const text = describe(report, words, which === "now" ? "ago" : "before it closed");
    const newest = newestLines(text, most);
    if (newest.length) lines.push(...(title ? [title] : []), ...newest);
    copy.push(`${name}${copied}\n${text}`);
  }
  return { lines: lines.length ? lines : ["Nothing has been noted yet."], copy: copy.join("\n\n") };
}

/** What a client answered, with every report that isn't in the log's own words and numbers left out. */
export function checkedParts(said: readonly MenuLogPart[]): ClientLogPart[] {
  const parts = said.flatMap(({ which, words, report }): ClientLogPart[] => {
    try {
      const schema = words as unknown as Schema;
      checkSchema(schema); // throws at anything but a list of fixed words
      return checkReport(report, schema) ? [{ which, words: schema, report }] : [];
    } catch {
      return [];
    }
  });
  return MENU_LOG_PARTS.flatMap((which) => parts.filter((p) => p.which === which));
}
