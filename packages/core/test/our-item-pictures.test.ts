// The pictures of our own items (scripts/item-pictures.mjs): one for each signed item, each the file its hash names and
// within what a picture may be (protocol/17-items.md, "An item's picture"), so a note signed with one is never refused.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { pictureSize } from "../src/index.js";

const items = join(__dirname, "..", "..", "..", "sites", "items");
const pictures = JSON.parse(readFileSync(join(items, "pictures.json"), "utf8")) as Record<string, { sha256: string; type: string; width: number; height: number; bytes: number }>;
const signed = readdirSync(items)
  .filter((f) => f.endsWith(".event.json"))
  .map((f) => (JSON.parse(readFileSync(join(items, f), "utf8")) as { tags: string[][] }).tags.find((t) => t[0] === "d")![1]!);

describe("the pictures of our items", () => {
  it("are one for each signed item, and none for anything else", () => {
    expect(Object.keys(pictures).sort()).toEqual([...signed].sort());
  });

  it.each(Object.entries(pictures))("%s: the file its hash names, a WebP within the limits", (_d, p) => {
    const bytes = readFileSync(join(items, "models", `${p.sha256}.webp`));
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(p.sha256);
    expect(bytes.length).toBe(p.bytes);
    expect(bytes.length).toBeLessThanOrEqual(200_000);
    expect(bytes.subarray(0, 4).toString() + bytes.subarray(8, 12).toString()).toBe("RIFFWEBP");
    expect(p).toMatchObject({ type: "image/webp", width: 1024, height: 768 });
    expect(pictureSize(new Uint8Array(bytes))).toEqual([1024, 768]);
  });
});
