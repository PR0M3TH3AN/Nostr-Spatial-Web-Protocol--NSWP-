// scripts/check-changed.mjs: a file no test imports but some tests read still runs those tests.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";

import { READ_BY, readTests } from "../../../scripts/check-changed.mjs";

const root = join(__dirname, "..", "..", "..");

describe("check:changed", () => {
  it("runs the kit's entries test when the kit's package.json changes (a new export is imported by nothing)", () => {
    expect(readTests(["packages/sdk/package.json", "docs/x.md"])).toContain("packages/sdk/test/entries.test.ts");
    expect(readTests(["docs/x.md", "packages/sdk/src/voice.ts"])).toEqual([]);
  });

  it("names only tests that are there and do read the file", () => {
    for (const [file, tests] of Object.entries(READ_BY)) {
      for (const test of tests) {
        expect(existsSync(join(root, test)), test).toBe(true);
        expect(readFileSync(join(root, test), "utf8"), `${test} reads ${file}`).toContain(basename(file));
      }
    }
  });
});
