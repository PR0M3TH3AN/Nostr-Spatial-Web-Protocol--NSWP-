// A look made from a model of one's own, on a page (`makeLook`, docs/backlog/forge-makes-items-and-looks.md), and the
// note a signer builds from a `look` ask (NSWP-05, "Changing a look"), pinned against the looks vectors.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildLookNote, finalizeEvent, getPublicKey, isLookAsked, isLookAskModel, LOOK_BUDGET, lookAskPartsOf, makeLook, readLookModel } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const vectors = JSON.parse(readFileSync(join(root, "vectors", "looks.json"), "utf8")) as { avatarEvents: { event: { kind: number; tags: string[][]; content: string } }[] };
const KEY = new Uint8Array(32).fill(7);
const ME = getPublicKey(KEY);

/** A binary glTF of one box, with the extensions it says it uses. */
const glb = (extensionsUsed?: string[]): Uint8Array => {
  const json = {
    asset: { version: "2.0" },
    ...(extensionsUsed ? { extensionsUsed } : {}),
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ count: 8, min: [-0.3, 0, -0.2], max: [0.3, 1.8, 0.2] }, { count: 36 }],
    buffers: [{ byteLength: 0 }],
  };
  const text = new TextEncoder().encode(JSON.stringify(json));
  const head = new Uint8Array(text.length + ((4 - (text.length % 4)) % 4)).fill(0x20);
  head.set(text);
  const out = new Uint8Array(20 + head.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, out.length, true);
  v.setUint32(12, head.length, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(head, 20);
  return out;
};
const webp = () => {
  const b = new Uint8Array(40);
  b.set(new TextEncoder().encode("RIFF"), 0);
  b.set(new TextEncoder().encode("WEBP"), 8);
  return b;
};
const H = (c: string) => c.repeat(64);

describe("the look note a signer builds", () => {
  it("is the vectors' look note, tag for tag, from its parts", () => {
    for (const v of vectors.avatarEvents) {
      const parts = lookAskPartsOf(v.event);
      expect(buildLookNote(parts, undefined, 1794430800).tags).toEqual(v.event.tags);
    }
  });

  it("writes the model after the parts, with its height to two decimals and its picture, and the model reads back", () => {
    const model = { url: "https://files.example/look.vrm", format: "vrm" as const, sha256: H("c"), height: 1.9, thumb: { url: "https://files.example/look.webp", sha256: H("d") } };
    const note = buildLookNote({ color: "#112233" }, model, 1794430800.7);
    expect(note.created_at).toBe(1794430800);
    expect(note.tags).toEqual([
      ["d", "default"],
      ["simple", "color", "#112233"],
      ["model", model.url, "vrm", H("c")],
      ["height", "1.90"],
      ["thumb", model.thumb.url, H("d")],
      ["alt", "Avatar preference"],
    ]);
    expect(readLookModel(note)).toEqual({ ...model, height: 1.9 });
  });

  it("takes back only what was asked: the asker's key, the very tags, no site mark, nothing added", () => {
    const parts = { color: "#112233", head: "tall" };
    const signed = finalizeEvent(buildLookNote(parts, undefined, 1794430800), KEY);
    expect(isLookAsked(signed, { pubkey: ME, parts })).toBe(true);
    expect(isLookAsked(signed, { pubkey: "0".repeat(64), parts })).toBe(false);
    expect(isLookAsked(signed, { pubkey: ME, parts: { ...parts, head: "flat" } })).toBe(false);
    const marked = finalizeEvent({ ...buildLookNote(parts, undefined, 1794430800), tags: [...buildLookNote(parts, undefined, 0).tags, ["nswp:world", "https://world.example"]] }, KEY);
    expect(isLookAsked(marked, { pubkey: ME, parts })).toBe(false);
  });

  it("keeps a current look's parts on their lists, and drops anything off them", () => {
    const note = { kind: 37301, tags: [["d", "default"], ["simple", "color", "#AABBCC"], ["simple", "head", "spiky"], ["simple", "eye", "🙂"], ["simple", "mark", "1234"], ["simple", "chest", "banner"]] };
    expect(lookAskPartsOf(note)).toEqual({ color: "#aabbcc", eye: "🙂", chest: "banner" });
    expect(lookAskPartsOf({ kind: 1, tags: note.tags })).toEqual({});
  });

  it("names a model a signer could take: https, a real hash, a format, a height to two decimals within range", () => {
    const ok = { url: "https://blossom.example/x", format: "glb" as const, sha256: H("a") };
    expect(isLookAskModel(ok)).toBe(true);
    expect(isLookAskModel({ ...ok, url: "http://blossom.example/x" })).toBe(false);
    expect(isLookAskModel({ ...ok, sha256: "abc" })).toBe(false);
    expect(isLookAskModel({ ...ok, height: 1.234 })).toBe(false);
    expect(isLookAskModel({ ...ok, height: 3 })).toBe(false);
    expect(isLookAskModel({ ...ok, thumb: { url: "https://blossom.example/t", sha256: H("b") } })).toBe(true);
  });
});

describe("makeLook", () => {
  it("checks a GLB against the look budget, hashes it, and reads its format from the file", () => {
    const made = makeLook(glb());
    expect(made.ok && made.model.format).toBe("glb");
    expect(made.ok && made.model.sha256).toMatch(/^[0-9a-f]{64}$/);
    const vrm = makeLook(glb(["VRMC_vrm"]));
    expect(vrm.ok && vrm.model.format).toBe("vrm");
  });

  it("refuses a file that isn't a model, one over the look budget, and a GLB called a VRM, with words why", () => {
    const notGlb = makeLook(new Uint8Array(100));
    expect(notGlb).toMatchObject({ ok: false, why: "model" });
    expect(!notGlb.ok && notGlb.words).toContain("binary glTF");
    const big = new Uint8Array(LOOK_BUDGET.bytes + 1);
    big.set(glb());
    new DataView(big.buffer).setUint32(8, big.length, true);
    expect(makeLook(big)).toMatchObject({ ok: false, why: "model" });
    const called = makeLook(glb(), { format: "vrm" });
    expect(called).toMatchObject({ ok: false, why: "format" });
    expect(!called.ok && called.words).toContain("VRMC_vrm");
  });

  it("rounds a height to two decimals and keeps it within the kit's range", () => {
    const made = makeLook(glb(), { height: 1.918 });
    expect(made.ok && made.height).toBe(1.92);
    expect(makeLook(glb(), { height: 0.5 })).toMatchObject({ ok: false, why: "height" });
    expect(makeLook(glb(), { height: Number.NaN })).toMatchObject({ ok: false, why: "height" });
  });

  it("takes a picture by what its bytes say it is, up to its limit", () => {
    const made = makeLook(glb(), { thumb: { bytes: webp() } });
    expect(made.ok && made.thumb?.type).toBe("image/webp");
    expect(makeLook(glb(), { thumb: { bytes: new Uint8Array(40) } })).toMatchObject({ ok: false, why: "thumb" });
    const huge = new Uint8Array(200_001);
    huge.set(webp());
    expect(makeLook(glb(), { thumb: { bytes: huge } })).toMatchObject({ ok: false, why: "thumb" });
  });
});
