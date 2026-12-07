// Parts a world serves made (protocol/18-performances.md, "Parts a world serves made"): `nswp music make` writes each
// singer's part as Opus in WebM, pinned in music/<work>/parts.json; a visitor's device fetches them, one voice of each
// section first, the nearest first. Here: the record read and refused, the order parts are fetched in, the WebM a part
// is written as, and the check that says when the made parts no longer match the work or the engine.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { madePartsProblems } from "../../cli/src/music-make.js";
import { opusHead, preSkipOf, vint, webmOpus } from "../../cli/src/webm-opus.js";
import { MADE_PARTS_CODEC, MADE_PARTS_FORMAT, nextPart, parseMadeParts, type MadeParts } from "../src/index.js";

const sha = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");
const H = (c: string) => c.repeat(64);
const made = (over: Partial<MadeParts> = {}): MadeParts => ({
  format: MADE_PARTS_FORMAT,
  work: "hymns-a-line-of-ken",
  ...MADE_PARTS_CODEC,
  bitrate: 48000,
  from: { render: H("a"), data: H("b"), engine: H("c") },
  kit: "0.139.0",
  parts: ["S1", "A1", "T1", "B1", "S2", "A2"].map((singer) => ({ singer, section: singer[0]!, file: `parts/${singer}.webm`, bytes: 10, sha256: H("d"), seconds: 108.4 })),
  ...over,
});

describe("parts.json", () => {
  it("reads as nswp music make writes it", () => {
    const r = parseMadeParts(made());
    expect(r.ok).toBe(true);
    expect(r.ok && r.value.parts.map((p) => p.singer)).toEqual(["S1", "A1", "T1", "B1", "S2", "A2"]);
  });
  it("refuses another codec, a file outside parts/, a part twice, a missing pin, and a bit rate out of range", () => {
    expect(parseMadeParts(made({ codec: "aac" as never })).ok).toBe(false);
    expect(parseMadeParts(made({ parts: [{ ...made().parts[0]!, file: "../x.webm" }] })).ok).toBe(false);
    expect(parseMadeParts(made({ parts: [made().parts[0]!, made().parts[0]!] })).ok).toBe(false);
    expect(parseMadeParts(made({ parts: [{ ...made().parts[0]!, sha256: "x" }] })).ok).toBe(false);
    expect(parseMadeParts(made({ bitrate: 8000 })).ok).toBe(false);
    expect(parseMadeParts(made({ from: { render: H("a"), data: H("b"), engine: "" } })).ok).toBe(false);
    expect(parseMadeParts("parts").ok).toBe(false);
    expect(parseMadeParts(made({ parts: [{ ...made().parts[0]!, kind: "drum" as never }] })).ok).toBe(false);
  });
  it("lists an instrument's part beside the singers', said as such; a singer's says no kind", () => {
    const organ = { singer: "organ", section: "organ", kind: "instrument" as const, file: "parts/organ.webm", bytes: 10, sha256: H("e"), seconds: 108.4 };
    const r = parseMadeParts(made({ parts: [organ, ...made().parts] }));
    expect(r.ok && r.value.parts[0]).toEqual(organ);
    expect(r.ok && "kind" in r.value.parts[1]!).toBe(false);
  });
});

describe("the order a device fetches them in", () => {
  const parts = made().parts;
  const order = (distance?: (s: string) => number) => {
    const left = [...parts];
    const begun: typeof parts = [];
    for (let p = nextPart(left, begun, distance); p; p = nextPart(left, begun, distance)) {
      left.splice(left.indexOf(p), 1);
      begun.push(p);
    }
    return begun.map((p) => p.singer);
  };
  it("one voice of each section first, in the work's order, where nothing says how near", () => {
    expect(order()).toEqual(["S1", "A1", "T1", "B1", "S2", "A2"]);
  });
  it("still one of each section first, the nearest of them first, and the nearest of a section's own", () => {
    const near: Record<string, number> = { S1: 9, S2: 2, A1: 8, A2: 1, T1: 5, B1: 3 };
    expect(order((s) => near[s]!)).toEqual(["A2", "S2", "B1", "T1", "A1", "S1"]);
  });
  it("none left: none", () => {
    expect(nextPart([], parts)).toBe(null);
  });
});

describe("a part as WebM", () => {
  it("sizes in EBML's own form, as short as each can be", () => {
    expect([...vint(0)]).toEqual([0x80]);
    expect([...vint(126)]).toEqual([0xfe]);
    expect([...vint(127)]).toEqual([0x40, 0x7f]);
    expect([...vint(16382)]).toEqual([0x7f, 0xfe]);
    expect([...vint(16383)]).toEqual([0x20, 0x3f, 0xff]);
  });
  it("its Opus head: mono, 48 kHz, the encoder's delay, which the file states as its codec delay", () => {
    const head = opusHead(1, 48000);
    expect(new TextDecoder().decode(head.subarray(0, 8))).toBe("OpusHead");
    expect(head.length).toBe(19);
    expect(preSkipOf(head)).toBe(312);
  });
  it("a WebM header, one Opus track, and every packet in clusters of at most five seconds", () => {
    const packets = Array.from({ length: 600 }, (_, i) => ({ timestamp: i * 20000, data: new Uint8Array([0xf8, i & 0xff, 1, 2]) }));
    const file = webmOpus({ channels: 1, rate: 48000, frames: 600 * 960, packets });
    const s = Buffer.from(file).toString("latin1");
    expect([...file.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
    expect(s).toContain("webm");
    expect(s).toContain("A_OPUS");
    expect(s).toContain("OpusHead");
    // 12 s of 20 ms packets: clusters at 0, 5 and 10 s.
    expect(s.split("\x1f\x43\xb6\x75").length - 1).toBe(3);
    // Each packet once, as a block of track 1, a keyframe.
    expect(file.length).toBeGreaterThan(600 * 4);
    expect(() => webmOpus({ channels: 1, rate: 48000, frames: 0, packets: [] })).toThrow();
  });
});

describe("nswp music check, of made parts", () => {
  const world = mkdtempSync(join(tmpdir(), "made-parts-"));
  const dir = join(world, "music", "hymns-a-line-of-ken");
  const kit = join(world, "kit");
  mkdirSync(join(dir, "parts"), { recursive: true });
  mkdirSync(kit, { recursive: true });
  writeFileSync(join(kit, "provenance.json"), "{}");
  writeFileSync(join(dir, "fetched.json"), JSON.stringify({ files: [{ file: "render.json", sha256: H("a") }, { file: "data.json", sha256: H("b") }] }));
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  writeFileSync(join(dir, "parts", "S1.webm"), bytes);
  const one = (over: Partial<MadeParts> = {}) => writeFileSync(join(dir, "parts.json"), JSON.stringify(made({ from: { render: H("a"), data: H("b"), engine: sha("{}") }, parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: sha(bytes), seconds: 1 }], ...over })));
  it("none where they match the work, the engine and their pins", () => {
    one();
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
  });
  it("says so where a file was changed, the work was brought in again, or the engine is another", () => {
    one({ parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: H("e"), seconds: 1 }] });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/not as pinned/);
    one({ from: { render: H("f"), data: H("b"), engine: sha("{}") } });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/earlier copy of the work/);
    one({ from: { render: H("a"), data: H("b"), engine: H("9") } });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/another version of the music engine/);
    rmSync(world, { recursive: true, force: true });
  });
});
