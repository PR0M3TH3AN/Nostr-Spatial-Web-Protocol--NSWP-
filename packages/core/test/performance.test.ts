/**
 * A performance (protocol/18-performances.md, NSWP-18), read as the vectors say: each one's validity, its sorted
 * error and warning codes, and what a reader makes of a valid one.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parsePerformance, PERFORMANCE_FORMAT } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const file = JSON.parse(readFileSync(join(root, "vectors/performances.json"), "utf8")) as {
  format: string;
  vectors: { name: string; performance: unknown; expect: { valid: boolean; errors: string[]; warnings: string[]; read?: unknown } }[];
};
const codes = (xs: { code: string }[]) => xs.map((x) => x.code).sort();

describe("performances, as the vectors say", () => {
  it("are named as this format is", () => {
    expect(file.format).toBe(PERFORMANCE_FORMAT);
    expect(file.vectors.length).toBeGreaterThan(10);
  });
  for (const v of file.vectors) {
    it(v.name, () => {
      const r = parsePerformance(v.performance);
      expect(r.ok).toBe(v.expect.valid);
      expect(r.ok ? [] : codes(r.errors)).toEqual(v.expect.errors);
      expect(codes(r.warnings)).toEqual(v.expect.warnings);
      if (r.ok) expect(JSON.parse(JSON.stringify(r.value))).toEqual(v.expect.read);
    });
  }
});
