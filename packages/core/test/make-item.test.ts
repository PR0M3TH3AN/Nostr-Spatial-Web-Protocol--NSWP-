// An item made from a model's bytes, on a page or at a terminal (`makeItem`, docs/backlog/forge-makes-items-and-looks.md):
// the CLI's own checks, as the Forge will call them. Real models from the starter set, and small ones made here.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildItem, filesAt, HAT_BUDGET, itemWithFiles, makeItem, parseItem, finalizeEvent, readGlb } from "../src/index.js";

const root = join(import.meta.dirname, "../../..");
const items = JSON.parse(readFileSync(join(root, "sites", "items", "items.json"), "utf8")) as { d: string; model: { sha256: string } }[];
const hats = JSON.parse(readFileSync(join(root, "sites", "items", "hats.json"), "utf8")) as { d: string; model: { sha256: string } }[];
const model = (sha: string) => new Uint8Array(readFileSync(join(root, "sites", "items", "models", `${sha}.glb`)));
const mug = model(items.find((i) => i.d === "tin-mug")!.model.sha256);
const horns = model(hats.find((h) => h.d === "horns")!.model.sha256);
const KEY = new Uint8Array(32).fill(9);

/** A binary glTF of one box, `w` × `h` × `d` metres, standing on the floor. */
const boxGlb = (w: number, h: number, d: number): Uint8Array => {
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [{ count: 8, min: [-w / 2, 0, -d / 2], max: [w / 2, h, d / 2] }, { count: 36 }],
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
const png = (n = 64, side = 64) => {
  const b = new Uint8Array(n);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, side >> 8, side & 255, 0, 0, side >> 8, side & 255]);
  return b;
};

/** What a signer would sign for a made item, kept at a host by hash: built, signed with a test key, and read back. */
const signedBack = (made: Extract<ReturnType<typeof makeItem>, { ok: true }>) => {
  const built = buildItem({ ...itemWithFiles(made.item, filesAt("https://files.example/", made.files)), now: 1794430800 });
  return built ? parseItem(finalizeEvent(built, KEY)) : null;
};

describe("makeItem: an item from a model's bytes", () => {
  it("makes a held thing as nswp make-item does: holdable, placed or in either hand, one box round it", () => {
    const made = makeItem(mug, { title: "My mug" });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.item).toMatchObject({ d: "my-mug", title: "My mug", behaviors: ["holdable"], fits: ["place", "hand-left", "hand-right"] });
    expect(made.item.colliders).toEqual([{ shape: "box", centre: [0, Math.round((made.size[1] / 2) * 1000) / 1000, 0], size: made.size }]);
    expect(made.files.model).toMatchObject({ sha256: items.find((i) => i.d === "tin-mug")!.model.sha256, type: "model/gltf-binary" });
    expect(made.files.model.bytes).toBe(mug);
    // Nothing in the description names a file: the files go apart, to be kept wherever its signer keeps them.
    expect(JSON.stringify(made.item)).not.toMatch(/https:/);
    const item = signedBack(made);
    expect(item?.model).toEqual({ url: `https://files.example/${made.files.model.sha256}.glb`, sha256: made.files.model.sha256 });
    expect(item?.size).toEqual(made.size);
  });

  it("says how a held thing is held where that is a guess, and never refuses it for that", () => {
    const made = makeItem(mug, { title: "My mug" });
    expect(made.ok && made.notes.join(" ")).toMatch(/My mug says no grip: held by a guess/);
  });

  it("makes a placed thing: in a room only, a box to bump into, nothing to hold", () => {
    const made = makeItem(mug, { title: "Mug on a shelf", kind: "placed" });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.item.fits).toEqual(["place"]);
    expect(made.item.behaviors).toBeUndefined();
    expect(made.item.colliders).toHaveLength(1);
    expect(made.notes).toEqual([]);
    expect(signedBack(made)?.behaviors).toEqual([]);
  });

  it("makes a worn thing within a hat's limits: wearable, on the head, its colours left to its wearer, nothing to bump into", () => {
    const made = makeItem(horns, { title: "Horns" });
    const worn = makeItem(horns, { title: "Horns", kind: "worn" });
    expect(made.ok && worn.ok).toBe(true);
    if (!worn.ok) return;
    expect(worn.item).toMatchObject({ d: "horns", behaviors: ["wearable"], fits: ["head"] });
    expect(worn.item.colliders).toBeUndefined();
    expect(worn.item.tints?.map((t) => t.slot)).toEqual(["horns", "collars"]);
    const item = signedBack(worn);
    expect(item && item.behaviors.includes("wearable") && item.fits.includes("head")).toBe(true);
  });

  it("refuses to make worn what is over a hat's limits, saying which", () => {
    const big = model(items.find((i) => i.d === "dart-blaster")?.model.sha256 ?? items[0]!.model.sha256);
    expect(readGlb(big, HAT_BUDGET).ok).toBe(false);
    const made = makeItem(big, { title: "Blaster hat", kind: "worn" });
    expect(made).toMatchObject({ ok: false, why: "over-hat" });
    expect(!made.ok && made.words).toMatch(/^It can't be worn: it has .*at most/);
  });

  it("refuses a file that isn't a binary glTF, and a model longer than four metres on a side, in words for its maker", () => {
    const notGlb = makeItem(new TextEncoder().encode("solid cube\nendsolid"), { title: "Cube" });
    expect(notGlb).toMatchObject({ ok: false, why: "not-glb" });
    expect(!notGlb.ok && notGlb.words).toMatch(/isn't a binary glTF \(\.glb\)/);
    expect(makeItem(boxGlb(0.5, 1, 0.5), { title: "Crate", kind: "placed" }).ok).toBe(true);
    const tall = makeItem(boxGlb(0.5, 5, 0.5), { title: "Mast" });
    expect(tall).toMatchObject({ ok: false, why: "too-large" });
    expect(!tall.ok && tall.words).toMatch(/0\.5 × 5 × 0\.5 metres, and no side of an item may be longer than 4/);
  });

  it("names it from its title, from its model's hash where the title has no letters for one, or as its maker says", () => {
    const starred = makeItem(mug, { title: "★ ★" });
    expect(starred.ok && starred.item.d).toMatch(/^item-[0-9a-f]{8}$/);
    expect(starred.ok && signedBack(starred)?.d).toBe(starred.ok && starred.item.d);
    expect(makeItem(mug, { title: "  The Tin   Mug!  " }).ok && makeItem(mug, { title: "  The Tin   Mug!  " })).toMatchObject({ item: { d: "the-tin-mug" } });
    expect(makeItem(mug, { title: "Mug", d: "kitchen-mug-2" })).toMatchObject({ ok: true, item: { d: "kitchen-mug-2" } });
    const badName = makeItem(mug, { title: "Mug", d: "My Mug" });
    expect(badName).toMatchObject({ ok: false, why: "item" });
    expect(!badName.ok && badName.words).toMatch(/^That doesn't make an item: d /);
  });

  it("takes a picture of it, a PNG, JPEG or WebP within what a world fetches of one, and its animations by moment", () => {
    const withThumb = makeItem(mug, { title: "My mug", summary: "  Holds tea.  ", thumb: { bytes: png(), type: "image/png" }, clips: { use: "Sip" } });
    expect(withThumb.ok).toBe(true);
    if (!withThumb.ok) return;
    expect(withThumb.item.summary).toBe("Holds tea.");
    expect(withThumb.item.clips).toEqual({ use: "Sip" });
    expect(withThumb.files.thumb).toMatchObject({ type: "image/png" });
    expect(signedBack(withThumb)?.thumb).toEqual({ url: `https://files.example/${withThumb.files.thumb!.sha256}.png`, sha256: withThumb.files.thumb!.sha256 });
    expect(makeItem(mug, { title: "My mug", thumb: { bytes: new Uint8Array(64), type: "image/png" } })).toMatchObject({ ok: false, why: "thumb" });
    expect(makeItem(mug, { title: "My mug", thumb: { bytes: png(), type: "image/webp" } })).toMatchObject({ ok: false, why: "thumb" });
    expect(makeItem(mug, { title: "My mug", thumb: { bytes: png(250_000), type: "image/png" } })).toMatchObject({ ok: false, why: "thumb" });
    expect(makeItem(mug, { title: "My mug", thumb: { bytes: png(64, 1024), type: "image/png" } })).toMatchObject({ ok: true });
    const wide = makeItem(mug, { title: "My mug", thumb: { bytes: png(64, 1025), type: "image/png" } });
    expect(wide).toMatchObject({ ok: false, why: "thumb" });
    expect(!wide.ok && wide.words).toContain("1025 × 1025 pixels");
  });

  it("takes a script, as text within what a world fetches of one, kept as a file by its hash like the model (the owner, 2026-12-16)", () => {
    const code = "export default (item) => item.on('use', () => item.say('Hello'));\n";
    const made = makeItem(mug, { title: "Talking mug", script: code });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.files.script).toMatchObject({ type: "text/javascript" });
    expect(new TextDecoder().decode(made.files.script!.bytes)).toBe(code);
    expect(JSON.stringify(made.item)).not.toMatch(/script/);
    expect(signedBack(made)?.script).toEqual({ url: `https://files.example/${made.files.script!.sha256}.js`, sha256: made.files.script!.sha256 });
    expect(makeItem(mug, { title: "Mug", script: new TextEncoder().encode(code) }).ok).toBe(true);
    expect(makeItem(mug, { title: "Mug", script: "   " })).toMatchObject({ ok: false, why: "script" });
    expect(makeItem(mug, { title: "Mug", script: new Uint8Array([0xff, 0xfe, 0x00]) })).toMatchObject({ ok: false, why: "script" });
    // Run only while held: on a placed or a worn thing it would never run, so it is refused, saying so.
    for (const kind of ["placed", "worn"] as const) {
      const idle = makeItem(kind === "worn" ? horns : mug, { title: "Idle", kind, script: code });
      expect(idle).toMatchObject({ ok: false, why: "script" });
      expect(!idle.ok && idle.words).toMatch(new RegExp(`runs only while its item is held, and a ${kind} thing is never in a hand`));
    }
    const long = makeItem(mug, { title: "Mug", script: "x".repeat(64_001) });
    expect(!long.ok && long.words).toMatch(/65 KB, and a world fetches 64 KB at most/);
  });

  it("puts the files back in the order nswp make-item always wrote them", () => {
    const made = makeItem(mug, { title: "My mug", summary: "Tea.", thumb: { bytes: png(), type: "image/png" } });
    if (!made.ok) throw new Error("not made");
    expect(Object.keys(itemWithFiles(made.item, filesAt("https://me.example/items", made.files)))).toEqual(["d", "title", "summary", "model", "thumb", "size", "colliders", "behaviors", "fits"]);
    expect(filesAt("https://me.example/items", made.files).model.url).toBe(`https://me.example/items/${made.files.model.sha256}.glb`);
  });
});
