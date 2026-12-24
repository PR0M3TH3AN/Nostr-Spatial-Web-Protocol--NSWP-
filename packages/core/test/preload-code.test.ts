import { describe, expect, it } from "vitest";
import { loadedAtStart, preloadCode } from "../src/preload-code.js";

const loads = (...paths: string[]) => paths.map((path) => ({ path, kind: "import-statement" }));
const outputs = {
  "dist/app.js": { imports: [...loads("dist/chunks/a.js", "dist/chunks/b.js"), { path: "dist/chunks/later.js", kind: "dynamic-import" }, { path: "/x.js", kind: "import-statement", external: true }] },
  "dist/chunks/a.js": { imports: loads("dist/chunks/b.js", "dist/chunks/c.js") },
  "dist/chunks/b.js": { imports: loads("dist/chunks/a.js", "dist/app.js") },
  "dist/chunks/c.js": {},
  "dist/chunks/later.js": { imports: loads("dist/chunks/a.js") },
};

describe("a page's code files, named in the page", () => {
  it("are all it loads as it starts, once each, and nothing loaded only when it is needed", () => {
    expect(loadedAtStart(outputs, "dist/app.js")).toEqual(["dist/chunks/a.js", "dist/chunks/b.js", "dist/chunks/c.js"]);
    expect(() => loadedAtStart(outputs, "dist/gone.js")).toThrow(/Not built/);
  });
  it("stand right before the page's own script, with what is ahead of it still first", () => {
    const page = '<head><script src="./early.js"></script></head><body><script type="module" src="./app.js?v=1"></script></body>';
    expect(preloadCode(page, ["./chunks/a-ABCD1234.js"])).toBe(
      '<head><script src="./early.js"></script></head><body><link rel="modulepreload" href="./chunks/a-ABCD1234.js">\n<script type="module" src="./app.js?v=1"></script></body>',
    );
    expect(preloadCode(page, [])).toBe(page);
    expect(() => preloadCode("<body></body>", [])).toThrow(/no module script/);
    expect(() => preloadCode(page, ['x"onload="'])).toThrow(/address/);
  });
});
