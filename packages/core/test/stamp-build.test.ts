import { it, expect } from "vitest";
import { stampBuild } from "../src/stamp.js";

it("identifies the running bytes across routes, independent of build order and restamping", () => {
  const files: Record<string, string> = { "index.html": "<head></head>", "walk/index.html": "<head></head>", "chunk.js": "v1" };
  function stamp() {
    stampBuild(Object.keys(files).reverse(), name => new TextEncoder().encode(files[name]), (name, data) => { files[name] = data; });
    return JSON.parse(files["nswp-build.json"]).build;
  }
  const mark = stamp();
  expect(mark).toMatch(/^[a-f0-9]{32}$/);
  expect(stamp()).toBe(mark);
  for (const page of ["index.html", "walk/index.html"]) expect(files[page]).toContain(mark);
  files["chunk.js"] = "v2";
  expect(stamp()).not.toBe(mark);
});
