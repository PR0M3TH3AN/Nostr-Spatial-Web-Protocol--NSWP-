// An item's own picture, a stranger's file, checked before anything unpacks it (item-picture.ts). The cases are
// vectors/item-pictures.json, so that a shop with its own copy of these rules runs the same ones.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { checkItemPicture, itemPictureAddresses, itemPictureSize } from "../src/index.js";

const vectors = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../../../vectors/item-pictures.json"), "utf8")) as {
  checking: { name: string; bytes: string; padTo?: number; sha256: string; expect: unknown }[];
  asking: { name: string; url: string; sha256: string; expect: string[] }[];
};
const bytesOf = (c: { bytes: string; padTo?: number }) => {
  const b = Buffer.from(c.bytes, "base64");
  const out = new Uint8Array(c.padTo ?? b.length);
  out.set(b);
  return out;
};

describe("an item's picture (vectors/item-pictures.json)", () => {
  for (const c of vectors.checking) it(`checking: ${c.name}`, () => expect(checkItemPicture(bytesOf(c), c.sha256)).toEqual(c.expect));
  for (const a of vectors.asking) it(`asking: ${a.name}`, () => expect(itemPictureAddresses({ url: a.url, sha256: a.sha256 })).toEqual(a.expect));

  it("asks a visitor's own hosts where they are given", () => {
    const h = "b".repeat(64);
    expect(itemPictureAddresses({ url: `https://maker.example/${h}.png`, sha256: h }, ["https://mine.example/"])).toEqual([`https://mine.example/${h}.png`, `https://maker.example/${h}.png`]);
  });

  it("never throws, whatever a real picture is cut to", () => {
    for (const c of vectors.checking.slice(0, 6)) {
      const whole = bytesOf(c);
      for (let n = 0; n <= whole.length; n++) expect(() => itemPictureSize(whole.subarray(0, n))).not.toThrow();
    }
  });

  it("reads a JPEG's size past a long note before it, and never loops on a broken one", () => {
    const jpeg = bytesOf(vectors.checking.find((c) => c.name === "a_jpeg")!);
    const note = new Uint8Array(2 + 60_000);
    note.set([0xff, 0xe1, 60_000 >> 8, 60_000 & 255]);
    const long = new Uint8Array(jpeg.length + note.length);
    long.set(jpeg.subarray(0, 2));
    long.set(note, 2);
    long.set(jpeg.subarray(2), 2 + note.length);
    expect(itemPictureSize(long)).toEqual({ type: "image/jpeg", width: 8, height: 6 });
    // Filling before a marker.
    const u16 = (n: number) => [n >> 8, n & 255];
    const frame = (side: number) => [0xff, 0xc0, 0, 11, 8, ...u16(side), ...u16(side), 1, 1, 0x11, 0];
    const filled = new Uint8Array(60_000);
    filled.set([0xff, 0xd8, 0xff, ...frame(50_000)]);
    filled.set(frame(8), 3 + 0xc000 + 2);
    filled.set(frame(8), 2 + 0xc000 + 2);
    expect(itemPictureSize(filled)).toEqual({ type: "image/jpeg", width: 50_000, height: 50_000 });
    expect(itemPictureSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0xff, 0xe0, 0, 0]))).toBeNull();
    expect(itemPictureSize(new Uint8Array(5000).fill(0xff).fill(0xd8, 1, 2))).toBeNull();
  });
});
