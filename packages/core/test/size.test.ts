import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildSize, cleanSettings, decodeSettings, encodeSettings, parseSize, reportedSettings, SIZE_LIMITS } from "../src/index.js";

/** A visitor's size (docs/plans/docent-figure.md, phase 2): the room word `size`, and the settings `size` and `ownSize`. */
describe("a visitor's size, said to a room", () => {
  it("is their eye height and reach to the centimetre, and whether they are seated; `size:` alone is none", () => {
    expect(buildSize({ eye: 1.6234, reach: 0.5871, sitting: false })).toBe("size:1.62,0.59,0");
    expect(buildSize({ eye: 1.2, reach: 0.6, sitting: true })).toBe("size:1.20,0.60,1");
    expect(buildSize(null)).toBe("size:");
    expect(parseSize("size:1.62,0.59,0")).toEqual({ eye: 1.62, reach: 0.59, sitting: false });
    expect(parseSize("size:")).toBe("");
  });
  it("is nothing at all where it is anything else, or outside what any body is", () => {
    for (const bad of ["size:1.6,0.59,0", "size:1.62,0.59,2", "size:9.99,0.59,0", "size:1.62,0.05,0", "size:1.62,0.59,0,4", "size:-1.62,0.59,0", "eye:1.62", 162]) expect(parseSize(bad)).toBeNull();
    expect(buildSize({ eye: 3, reach: 0.5, sitting: false })).toBe("size:");
    expect(SIZE_LIMITS).toEqual({ eye: [0.5, 2.5], reach: [0.2, 1.2] });
  });
});

describe("a visitor's size, as a setting", () => {
  const size = { eye: 1.72, reach: 0.61, sitting: false };
  it("is kept, and is never put on a link nor taken from one", () => {
    expect(cleanSettings({ size, ownSize: true })).toEqual({ size, ownSize: true });
    expect(cleanSettings({ size: "" })).toEqual({ size: "" });
    expect(cleanSettings({ size: { eye: 7, reach: 0.6 } })).toEqual({});
    const sent = encodeSettings({ text: 1.2, size, ownSize: false });
    expect(decodeSettings(sent)).toEqual({ text: 1.2, ownSize: false });
    // A link that says one, written by anyone: not taken.
    const forged = Buffer.from(JSON.stringify({ size })).toString("base64url");
    expect(decodeSettings(forged)).toEqual({});
  });
  it("goes from a world to its client, and 'Drawn at my own size' only ever as off", () => {
    expect(reportedSettings({ size, ownSize: true, text: 1.1 })).toEqual({ text: 1.1, size });
    expect(reportedSettings({ ownSize: false })).toEqual({ ownSize: false });
  });
});

describe("a visitor's size, by the examples", () => {
  const v = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/sizes.json"), "utf8")) as {
    limits: unknown;
    said: { name: string; size: unknown; word: string }[];
    read: { name: string; word: string; expect: unknown }[];
    links: { name: string; link: string; expect: unknown }[];
    reported: { name: string; settings: unknown; expect: unknown }[];
  };
  it("has the limits the core has", () => expect(v.limits).toEqual(SIZE_LIMITS));
  for (const c of v.said) it(`said: ${c.name}`, () => expect(buildSize(c.size as never)).toBe(c.word));
  for (const c of v.read) it(`read: ${c.name}`, () => expect(parseSize(c.word)).toEqual(c.expect));
  for (const c of v.links) it(`a link: ${c.name}`, () => expect(decodeSettings(c.link)).toEqual(c.expect));
  for (const c of v.reported) it(`reported: ${c.name}`, () => expect(reportedSettings(c.settings)).toEqual(c.expect));
});
