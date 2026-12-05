// WebAssembly, on for one of our worlds by one word in sites/sites.json (scripts/site-webassembly.mjs): it adds
// 'wasm-unsafe-eval' to that site's script-src and nothing else, and every other site's rules are what they were.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error: a script of the repository's, plain JavaScript
import { scriptSrc, webassemblyOf } from "../../../scripts/site-webassembly.mjs";

const root = join(__dirname, "..", "..", "..");

describe("WebAssembly for one of our worlds", () => {
  it("is off where a site says nothing or false: its script-src is exactly what it was", () => {
    expect(scriptSrc(webassemblyOf("gallery", {}))).toBe("script-src 'self'");
    expect(scriptSrc(webassemblyOf("gallery", { webassembly: false }))).toBe("script-src 'self'");
    expect(scriptSrc(webassemblyOf("airlock", undefined))).toBe("script-src 'self'");
  });
  it("adds 'wasm-unsafe-eval' and nothing else where a site says true; 'unsafe-eval' stays refused", () => {
    const said = scriptSrc(webassemblyOf("cathedral", { webassembly: true }));
    expect(said).toBe("script-src 'self' 'wasm-unsafe-eval'");
    expect(said).not.toMatch(/'unsafe-eval'/);
  });
  it("refuses anything but true or false", () => {
    for (const bad of ["yes", 1, null, {}]) expect(() => webassemblyOf("cathedral", { webassembly: bad })).toThrow(/true or false/);
  });
  it("is on, in our sites.json, for the Cathedral alone", () => {
    const sites = JSON.parse(readFileSync(join(root, "sites", "sites.json"), "utf8")) as { worlds: Record<string, { webassembly?: unknown }>; elsewhere: Record<string, { webassembly?: unknown }> };
    const on = Object.entries({ ...sites.worlds, ...sites.elsewhere }).filter(([name, place]) => webassemblyOf(name, place)).map(([name]) => name);
    expect(on).toEqual(["cathedral"]);
  });
});
