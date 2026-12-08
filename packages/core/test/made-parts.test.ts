// Parts a world serves made (protocol/18-performances.md, "Parts a world serves made"): `nswp music make` writes each
// singer's part as Opus in WebM, pinned in music/<work>/parts.json; a visitor's device fetches them, one voice of each
// section first, the nearest first. Here: the record read and refused, the order parts are fetched in, the WebM a part
// is written as, and the check that says when the made parts no longer match the work or the engine.
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { lagOf, madeEngineOf, madePartsProblems, musicRepin, piecesOf } from "../../cli/src/music-make.js";
import { opusHead, preSkipOf, vint, webmOpus } from "../../cli/src/webm-opus.js";
import { MADE_PART_FIRST_PIECE_S, MADE_PARTS_CODEC, MADE_PARTS_FORMAT, madePartIndex, madePartPieceEnds, madePartSoFar, madePartWindow, nextPart, parseMadeParts, type MadeParts } from "../src/index.js";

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

describe("a part in pieces", () => {
  // 108 s of 20 ms packets: clusters every 5 s.
  const packets = Array.from({ length: 5400 }, (_, i) => ({ timestamp: i * 20000, data: new Uint8Array([0xf8, i & 0xff, 1, 2]) }));
  const file = webmOpus({ channels: 1, rate: 48000, frames: 5400 * 960, packets });
  const CLUSTER = "\x1f\x43\xb6\x75";
  it("cut where clusters end: the header and the first 10 s, then each doubling the music so far, the last the file's end", () => {
    const ends = madePartPieceEnds(file);
    expect(ends.length).toBe(5);
    expect(ends.at(-1)).toBe(file.length);
    // The first piece holds two whole clusters (0 and 5 s), the next two more (to 20 s), then four (to 40 s), eight (to 80 s).
    const clustersIn = (end: number) => Buffer.from(file.subarray(0, end)).toString("latin1").split(CLUSTER).length - 1;
    expect(ends.slice(0, 4).map(clustersIn)).toEqual([2, 4, 8, 16]);
    // Each end is a cluster's: the next byte begins one.
    for (const end of ends.slice(0, -1)) expect(Buffer.from(file.subarray(end, end + 4)).toString("latin1")).toBe(CLUSTER);
    expect(MADE_PART_FIRST_PIECE_S).toBe(10);
  });
  it("one piece where the file is short, or isn't the WebM nswp music make writes", () => {
    const short = webmOpus({ channels: 1, rate: 48000, frames: 300 * 960, packets: packets.slice(0, 300) });
    expect(madePartPieceEnds(short)).toEqual([short.length]);
    expect(madePartPieceEnds(new Uint8Array([1, 2, 3]))).toEqual([3]);
    expect(madePartPieceEnds(file.subarray(0, 5000))).toEqual([5000]);
    expect(piecesOf(short)).toBe(null);
  });
  it("pinned piece by piece, adding up to the file; read back by parts.json, and refused where they don't add up", () => {
    const pieces = piecesOf(file)!;
    expect(pieces.reduce((n, x) => n + x.bytes, 0)).toBe(file.length);
    expect(pieces[0]!.sha256).toBe(sha(file.subarray(0, pieces[0]!.bytes)));
    const one = { singer: "S1", section: "S", file: "parts/S1.webm", bytes: file.length, sha256: sha(file), seconds: 108 };
    const r = parseMadeParts(made({ parts: [{ ...one, pieces }] }));
    expect(r.ok && r.value.parts[0]!.pieces).toEqual(pieces);
    expect(parseMadeParts(made({ parts: [{ ...one, pieces: pieces.slice(1) }] })).ok).toBe(false);
    expect(parseMadeParts(made({ parts: [{ ...one, pieces: [{ ...pieces[0]!, sha256: "x" }, ...pieces.slice(1)] }] })).ok).toBe(false);
    expect(parseMadeParts(made({ parts: [{ ...one, pieces: [] }] })).ok).toBe(false);
    // Left out, as before.
    expect(parseMadeParts(made({ parts: [one] })).ok && "pieces" in parseMadeParts(made({ parts: [one] })).value!.parts[0]!).toBe(false);
  });
  it("the file so far as a browser decodes it: the Segment to the end of the bytes, the work's whole length left out, every cluster as it was", () => {
    const end = madePartPieceEnds(file)[0]!;
    const soFar = madePartSoFar(file.subarray(0, end))!;
    const s = Buffer.from(soFar).toString("latin1");
    // The Segment's size unknown.
    expect(s).toContain("\x18\x53\x80\x67\x01\xff\xff\xff\xff\xff\xff\xff");
    // No Duration (0x4489) in Info; the clusters' bytes unchanged, at its end.
    expect(s.includes("\x44\x89\x88")).toBe(false);
    expect(Buffer.from(file).toString("latin1").includes("\x44\x89\x88")).toBe(true);
    const firstCluster = Buffer.from(file).toString("latin1").indexOf(CLUSTER);
    expect(Buffer.from(soFar.subarray(soFar.length - (end - firstCluster))).equals(Buffer.from(file.subarray(firstCluster, end)))).toBe(true);
    expect(madePartSoFar(new Uint8Array([1, 2, 3]))).toBe(null);
  });
  it("read a cluster at a time: each cluster's place and start, from the whole file or the file so far", () => {
    const all = madePartIndex(file)!;
    expect(all.clusters.length).toBe(22);
    expect(all.clusters.slice(0, 3).map((c) => c.ms)).toEqual([0, 5000, 10000]);
    expect(all.clusters.at(-1)!.end).toBe(file.length);
    // The header: what madePartSoFar makes of the bytes before the first cluster.
    expect(Buffer.from(all.header).equals(Buffer.from(madePartSoFar(file.subarray(0, all.clusters[0]!.at))!))).toBe(true);
    const first = madePartPieceEnds(file)[0]!;
    expect(madePartIndex(file.subarray(0, first))!.clusters.length).toBe(2);
    // A cluster cut short isn't one yet.
    expect(madePartIndex(file.subarray(0, first + 100))!.clusters.length).toBe(2);
    expect(madePartIndex(new Uint8Array([1, 2, 3]))).toBe(null);
  });
  it("a window: the header, the last second of the cluster before as pre-roll, the cluster, the first moment of the next", () => {
    const index = madePartIndex(file)!;
    const blocks = (b: Uint8Array) => Buffer.from(b).toString("latin1").split("\xa3").length - 1;
    const w = madePartWindow(file, index, 3, { preMs: 1000, postMs: 100 })!;
    expect(w.skip).toBe(1);
    const s = Buffer.from(w.bytes).toString("latin1");
    expect(s.startsWith(Buffer.from(index.header).toString("latin1"))).toBe(true);
    // Three clusters: the pre-roll at 14 s (the cluster before's own time, 10 s, and 4 s into it), cluster 3 as it was, 20 s.
    const parts = s.slice(index.header.length).split(CLUSTER).slice(1);
    expect(parts.length).toBe(3);
    // A cluster's time: after its size (EBML's own length), its first child (0xe7), a one-byte size, then the time.
    const time = (p: string) => {
      const b = Buffer.from(p, "latin1");
      let at = 1;
      while (!(b[0]! & (0x80 >> (at - 1)))) at++;
      expect(b[at]).toBe(0xe7);
      return b.readUIntBE(at + 2, b[at + 1]! & 0x7f);
    };
    expect(parts.map(time)).toEqual([14000, 15000, 20000]);
    const c3 = index.clusters[3]!;
    expect(s.includes(Buffer.from(file.subarray(c3.at, c3.end)).toString("latin1"))).toBe(true);
    // 50 packets of pre-roll (a second of 20 ms), 5 of post: each packet's own bytes, its time from its new cluster's.
    expect(blocks(Buffer.from(parts[0]!, "latin1"))).toBe(50);
    expect(blocks(Buffer.from(parts[2]!, "latin1"))).toBe(5);
    const firstBlock = parts[0]!.indexOf("\xa3");
    // a3, an 8-byte size, track 0x81, time 0, keyframe, then packet 200 (14 s / 20 ms) as written.
    expect([...Buffer.from(parts[0]!.slice(firstBlock + 9, firstBlock + 14), "latin1")]).toEqual([0x81, 0, 0, 0x80, 0xf8]);
    expect(Buffer.from(parts[0]!, "latin1")[firstBlock + 14]).toBe(700 & 0xff);
    // The first window has nothing before it, the file's own start; the last has nothing after.
    const w0 = madePartWindow(file, index, 0, { preMs: 1000, postMs: 100 })!;
    expect(w0.skip).toBe(0);
    expect(Buffer.from(w0.bytes).toString("latin1").slice(index.header.length).split(CLUSTER).slice(1).map(time)).toEqual([0, 5000]);
    const last = madePartWindow(file, index, 21, { preMs: 1000, postMs: 100 })!;
    expect(Buffer.from(last.bytes).toString("latin1").split(CLUSTER).length - 1).toBe(2);
    // Only the first moment of a cluster, after its pre-roll, and nothing after it: a short decode to line up by.
    const short = madePartWindow(file, index, 1, { preMs: 1000, postMs: 100, ownMs: 100 })!;
    expect(short.skip).toBe(1);
    const shortParts = Buffer.from(short.bytes).toString("latin1").slice(index.header.length).split(CLUSTER).slice(1);
    expect(shortParts.map(time)).toEqual([4000, 5000]);
    expect(blocks(Buffer.from(shortParts[1]!, "latin1"))).toBe(5);
    // A whole cluster of pre-roll where asked for as much.
    expect(madePartWindow(file, index, 3, { preMs: 5000, postMs: 0 })!.skip).toBe(5);
    expect(madePartWindow(file, index, 99, { preMs: 1000, postMs: 100 })).toBe(null);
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
  mkdirSync(join(kit, "engine"), { recursive: true });
  // A kit as the archive's is laid out: its engines, and the pin of each file it carries.
  const engines = { chimera: { wasm: "chimera_notes.wasm" }, fluidsynth: { js: "fluidsynth.js", wasm: "fluidsynth.wasm" }, "chimera-latest-1": { wasm: "chimera-latest-1/chimera_notes-latest-1.wasm" } };
  writeFileSync(join(kit, "engine", "engines.json"), JSON.stringify(engines));
  const carried = { "engine/chimera_notes.wasm": H("1"), "engine/chimera-latest-1/chimera_notes-latest-1.wasm": H("2"), "engine/fluidsynth.js": H("3"), "engine/fluidsynth.wasm": H("4"), "render/chimera-engine.js": H("5"), "render/chimera-worker.js": H("6"), "render/fluid-core.js": H("7"), "render/fluid-worker.js": H("8"), "render/renderer.js": H("c") };
  const provenance = (over: Record<string, string> = {}, more: Record<string, string> = {}) => writeFileSync(join(kit, "provenance.json"), JSON.stringify({ files: Object.entries({ ...carried, ...over, ...more }).map(([path, sha256]) => ({ path, sha256, bytes: 1, licence: "x", from: "x" })) }));
  provenance();
  // The work: a choir on chimera-latest, an organ by its soundfont.
  const render = (o: object) => writeFileSync(join(dir, "render.json"), JSON.stringify(o));
  const latest = { choir: { parts: [{ id: "S" }], engine: { wasm: "chimera-latest-1/chimera_notes-latest-1.wasm", sha256: H("2"), version: "1" } }, orchestra: { parts: [{ id: "org", instruments: ["msg-church-organ"] }] } };
  render(latest);
  const fetched = (organ = H("d")) => writeFileSync(join(dir, "fetched.json"), JSON.stringify({ files: [{ file: "render.json", sha256: H("a") }, { file: "data.json", sha256: H("b") }], soundfonts: [{ file: "music/kit/engine/instruments/msg-church-organ.sf2", sha256: organ }, { file: "music/kit/engine/instruments/MUSESCORE-GENERAL-LICENSE.txt", sha256: H("e") }] }));
  fetched();
  const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  writeFileSync(join(dir, "parts", "S1.webm"), bytes);
  const engine = madeEngineOf(kit, dir).pin;
  const one = (over: Partial<MadeParts> = {}) => writeFileSync(join(dir, "parts.json"), JSON.stringify(made({ from: { render: H("a"), data: H("b"), engine }, parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: sha(bytes), seconds: 1 }], ...over })));
  it("none where they match the work, the engine and their pins", () => {
    one();
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
  });
  it("says so where a file was changed, the work was brought in again, or the engine is another", () => {
    one({ parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: H("e"), seconds: 1 }] });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/not as pinned/);
    one({ from: { render: H("f"), data: H("b"), engine } });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/earlier copy of the work/);
    one({ from: { render: H("a"), data: H("b"), engine: H("9") } });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/another version of the music engine/);
    // Pieces that aren't the file's.
    one({ parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: sha(bytes), seconds: 1, pieces: [{ bytes: 4, sha256: sha(bytes.subarray(0, 4)) }, { bytes: 6, sha256: H("e") }] }] });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/not as pinned/);
    one({ parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: sha(bytes), seconds: 1, pieces: [{ bytes: 4, sha256: sha(bytes.subarray(0, 4)) }, { bytes: 6, sha256: sha(bytes.subarray(4)) }] }] });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
  });
  it("pins only what makes the work: another engine added or changed leaves it green; its own engine, FluidSynth or soundfont changed turns it red", () => {
    one();
    // The two engines NSWP 1301 added beside it, and the default one changed: none is this work's.
    provenance({ "engine/chimera_notes.wasm": H("9") }, { "engine/chimera_notes-score-pitch-v1.wasm": H("f") });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
    // Nor the render library's other files.
    provenance({ "render/renderer.js": H("9") });
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
    // Its own engine, the files that run it, FluidSynth, or its organ's soundfont: red.
    for (const changed of ["engine/chimera-latest-1/chimera_notes-latest-1.wasm", "render/chimera-worker.js", "engine/fluidsynth.wasm", "render/fluid-core.js"]) {
      provenance({ [changed]: H("9") });
      expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join(), changed).toMatch(/another version of the music engine/);
    }
    provenance();
    fetched(H("9"));
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/another version of the music engine/);
    fetched();
    // A kit without its engine says so.
    writeFileSync(join(kit, "provenance.json"), JSON.stringify({ files: Object.entries(carried).filter(([p]) => !p.includes("latest")).map(([path, sha256]) => ({ path, sha256 })) }));
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/carries none of engine\/chimera-latest-1\/chimera_notes-latest-1\.wasm/);
    provenance();
    // A choir with no engine of its own is made by the kit's `chimera`, and no orchestra uses FluidSynth.
    render({ choir: { parts: [{ id: "S" }] } });
    expect(madeEngineOf(kit, dir).files.map((f) => f[0])).toEqual(["engine/chimera_notes.wasm", "render/chimera-engine.js", "render/chimera-worker.js"]);
    render(latest);
    expect(madeEngineOf(kit, dir).files.map((f) => f[0])).toEqual(["engine/chimera-latest-1/chimera_notes-latest-1.wasm", "engine/fluidsynth.js", "engine/fluidsynth.wasm", "music/kit/engine/instruments/msg-church-organ.sf2", "render/chimera-engine.js", "render/chimera-worker.js", "render/fluid-core.js", "render/fluid-worker.js"]);
  });
  it("re-pins parts made before, as they are, and refuses unless every part is as pinned", () => {
    // Pinned the old way: the whole kit's provenance.json.
    writeFileSync(join(dir, "work.json"), "{}");
    writeFileSync(join(dir, "render.json"), JSON.stringify(latest));
    writeFileSync(join(dir, "data.json"), "{}");
    const files = ["work.json", "render.json", "data.json"].map((file) => ({ file, sha256: sha(new Uint8Array(readFileSync(join(dir, file)))), bytes: readFileSync(join(dir, file)).length, from: "x" }));
    mkdirSync(join(world, "music", "kit", "engine", "instruments"), { recursive: true });
    writeFileSync(join(world, "music", "kit", "engine", "instruments", "msg-church-organ.sf2"), "organ");
    writeFileSync(join(dir, "fetched.json"), JSON.stringify({ files, soundfonts: [{ file: "music/kit/engine/instruments/msg-church-organ.sf2", sha256: sha("organ") }] }));
    const pinned = (f: string) => files.find((x) => x.file === f)!.sha256;
    const old = sha(new Uint8Array(readFileSync(join(kit, "provenance.json"))));
    const write = (partSha: string) => writeFileSync(join(dir, "parts.json"), JSON.stringify(made({ from: { render: pinned("render.json"), data: pinned("data.json"), engine: old }, parts: [{ singer: "S1", section: "S", file: "parts/S1.webm", bytes: 10, sha256: partSha, seconds: 1 }] })));
    write(H("e"));
    const before = readFileSync(join(dir, "parts.json"), "utf8");
    const refused = musicRepin("hymns-a-line-of-ken", world, kit);
    expect(refused.ok).toBe(false);
    expect(refused.said.join()).toMatch(/not as pinned/);
    expect(readFileSync(join(dir, "parts.json"), "utf8")).toBe(before);
    write(sha(bytes));
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit).join()).toMatch(/another version of the music engine/);
    const r = musicRepin("hymns-a-line-of-ken", world, kit);
    expect(r.ok, r.said.join()).toBe(true);
    expect(r.said.join()).toMatch(/Nothing was made again/);
    expect(madePartsProblems("hymns-a-line-of-ken", world, kit)).toEqual([]);
    expect(JSON.parse(readFileSync(join(dir, "parts.json"), "utf8")).parts[0].sha256).toBe(sha(bytes));
    expect(musicRepin("hymns-a-line-of-ken", world, kit).said.join()).toMatch(/already pinned/);
    rmSync(world, { recursive: true, force: true });
  });
});

describe("where a part decoded back starts, against what was made", () => {
  const RATE = 48000;
  /** Decoded back `early` samples early (as Chrome trims a 6.5 ms codec delay as 7: 24), with a little coding noise. */
  const decoded = (made: Float32Array, early: number) => {
    let s = 7;
    return Float32Array.from({ length: made.length }, (_, i) => (made[i + early] ?? 0) + (((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1) * 0.002);
  };
  it("holds a held note that grows louder to its true start, not a period on (the Rose's A3: 85 was 24 early plus an alto's period)", () => {
    // 1.2 seconds of an alto's A (440 Hz, a period of 109 samples) with a little vibrato, swelling from soft to loud:
    // two whole windows, enough for the loudest alone to slip and for the sum of both to hold.
    const made = new Float32Array(RATE * 1.2);
    let phase = 0;
    for (let i = 0; i < made.length; i++) {
      const t = i / RATE;
      phase += (2 * Math.PI * 440 * (1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t))) / RATE;
      made[i] = 0.05 * (1 + 4 * (t / 1.2) ** 2) * (Math.sin(phase) + 0.3 * Math.sin(2 * phase) + 0.1 * Math.sin(3 * phase));
    }
    expect(lagOf(made, decoded(made, 24))).toBe(-24);
    expect(lagOf(made, decoded(made, 0))).toBe(0);
    // The one-window, unnormalised measure this replaces, for the record: it slips by whole periods.
    const oneWindow = (m: Float32Array, b: Float32Array) => {
      const win = 24000;
      const reach = 2400;
      let at = 0;
      let loud = 0;
      for (let i = reach; i + win + reach < m.length; i += win) {
        let e = 0;
        for (let k = 0; k < win; k += 8) e += m[i + k]! * m[i + k]!;
        if (e > loud) [loud, at] = [e, i];
      }
      let best = 0;
      let bestC = -Infinity;
      for (let lag = -reach; lag <= reach; lag++) {
        let c = 0;
        for (let k = 0; k < win; k += 4) c += m[at + k]! * (b[at + k + lag] ?? 0);
        if (c > bestC) [bestC, best] = [c, lag];
      }
      return best;
    };
    expect(Math.abs(oneWindow(made, decoded(made, 24)) + 24)).toBeGreaterThan(48);
  });
  it("finds a start late or early on broadband sound, and says 0 for a silent part", () => {
    let s = 3;
    // One whole window (24,000 samples) and its reach either side, and no longer: each lag is a sum over the window.
    const one = 24000 + 2 * 2400 + 1;
    const made = Float32Array.from({ length: one }, (_, i) => (Math.floor(i / 4800) % 2) * 0.3 * ((((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2) - 1));
    expect(lagOf(made, decoded(made, -30))).toBe(30);
    expect(lagOf(made, decoded(made, 24))).toBe(-24);
    expect(lagOf(new Float32Array(one), new Float32Array(one))).toBe(0);
    expect(lagOf(made.subarray(0, 1000), decoded(made.subarray(0, 1000), 0))).toBe(0);
  });
});
