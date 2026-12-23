// scripts/check-changed.mjs: a file no test imports but some tests read still runs those tests.
import { existsSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { describe, expect, it } from "vitest";

import { PARITY_READS, READ_BY, readersOf, readTests } from "../../../scripts/check-changed.mjs";

const root = join(__dirname, "..", "..", "..");

describe("check:changed", () => {
  it("runs the kit's entries test when the kit's package.json changes (a new export is imported by nothing)", () => {
    expect(readTests(["packages/sdk/package.json", "docs/x.md"], [])).toEqual(READ_BY["packages/sdk/package.json"].slice().sort());
    expect(readTests(["docs/x.md", "packages/sdk/src/voice.ts"], [])).toEqual([]);
  });

  it("finds the tests that read a changed file's text, in each way they name it, and only those", () => {
    const tests = [
      { file: "a.test.ts", text: 'const src = (f) => readFileSync(join(here, "..", "src", f), "utf8");\nconst index = src("index.ts");' },
      { file: "b.test.ts", text: 'readFileSync(join(sdk, "src", "index.ts"), "utf8")' },
      { file: "c.test.ts", text: "readFileSync(new URL(`../src/index.ts`, import.meta.url))" },
      { file: "d.test.ts", text: 'import { go } from "../src/index.ts";' }, // imports it: vitest related's
      { file: "e.test.ts", text: 'readFileSync(join(root, "src", "reindex.ts"))' }, // another file
      { file: "f.test.ts", text: 'readFileSync(join(root, "browser", "spec.md"))' },
    ];
    expect(readersOf(["packages/sdk/src/index.ts"], tests).sort()).toEqual(["a.test.ts", "b.test.ts", "c.test.ts"]);
    expect(readersOf(["browser/spec.md"], tests)).toEqual(["f.test.ts"]);
    // A changed test is run by vitest itself.
    expect(readersOf(["packages/sdk/test/x.test.ts"], [{ file: "g.test.ts", text: 'readFileSync("x.test.ts")' }])).toEqual([]);
  });

  it("would have run bridge.test.ts for #1799's change to the kit's index.ts, from the repository's own tests", () => {
    expect(readTests(["packages/sdk/src/index.ts"])).toContain("packages/sdk/test/bridge.test.ts");
  });

  it("holds a pull request to the template's page for the files that check reads, each there and named in it", () => {
    const parity = readFileSync(join(root, "scripts/template-parity.mjs"), "utf8");
    expect(PARITY_READS).toContain("sites/shared/world.ts");
    for (const file of PARITY_READS) {
      expect(existsSync(join(root, file)), file).toBe(true);
      if (!file.endsWith("template-parity.mjs")) expect(parity, file).toContain(`"${basename(file)}"`);
    }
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
