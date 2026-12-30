import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// A name the build forgets is no error anywhere: the page takes it for a page without a build and leaves the thing out. A join once lost
// `__plantStart` that way, and every world stood there with its old trees.
it("the build says every name that the editor asks it for", () => {
  const src = new URL("../src/", import.meta.url), build = readFileSync(new URL("../build.mjs", import.meta.url), "utf8");
  const asked = new Set<string>();
  for (const file of readdirSync(src, { recursive: true, encoding: "utf8" })) if (file.endsWith(".ts"))
    for (const [, name] of readFileSync(new URL(file, src), "utf8").matchAll(/^\s*declare (?:const|let|var) (__\w+)/gm)) asked.add(name);
  expect(asked.size).toBeGreaterThan(20);
  expect([...asked].filter((name) => !new RegExp("\\b" + name + "\\s*:").test(build))).toEqual([]);
});
