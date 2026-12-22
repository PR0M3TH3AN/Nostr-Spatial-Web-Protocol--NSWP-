// An item made on a page, put to the visitor's signer to save and sign at one press (BitLogin's `item` ask): the
// ask's body from `makeItem`'s result, and the check that what came back signed is exactly that item.
import { describe, expect, it } from "vitest";
import { buildItem, filesAt, finalizeEvent, getPublicKey, isItemAsked, itemAskOf, itemWithFiles, makeItem } from "../src/index.js";

const KEY = new Uint8Array(32).fill(5);
const ME = getPublicKey(KEY);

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
const png = () => {
  const b = new Uint8Array(64);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 64, 0, 0, 0, 64]);
  return b;
};
const made = (() => {
  const m = makeItem(boxGlb(0.1, 0.3, 0.1), { title: "Lantern", thumb: { bytes: png(), type: "image/png" }, script: "export default () => {};" });
  if (!m.ok) throw new Error(m.words);
  return m;
})();
/** What a signer would sign, having saved the files at a host that keeps them by hash. */
const signedAt = (host: string, o: { key?: Uint8Array; now?: number; title?: string } = {}) => {
  const built = buildItem({ ...itemWithFiles(o.title ? { ...made.item, title: o.title } : made.item, filesAt(host, made.files)), now: o.now ?? 1794430800 });
  return finalizeEvent(built!, o.key ?? KEY);
};

describe("the item ask", () => {
  it("carries the description with the script's bytes in it, and the model's and picture's beside it", () => {
    const body = itemAskOf(made);
    expect(body.model.bytes).toBe(made.files.model.bytes);
    expect(body.thumb?.bytes).toBe(made.files.thumb!.bytes);
    expect(body.item.script?.bytes).toBe(made.files.script!.bytes);
    expect(body.item).not.toHaveProperty("model");
    expect(body.item.title).toBe("Lantern");
  });

  it("takes back exactly the item asked for, and says where each file was saved", () => {
    const signed = signedAt("https://blossom.example/");
    const files = isItemAsked(signed, { pubkey: ME, item: made.item, files: made.files });
    expect(files?.model).toEqual({ url: `https://blossom.example/${made.files.model.sha256}.glb`, sha256: made.files.model.sha256 });
    expect(files?.thumb?.sha256).toBe(made.files.thumb!.sha256);
    expect(files?.script?.sha256).toBe(made.files.script!.sha256);
  });

  it("refuses another key, another title, a missing file, and an address that doesn't name its file", () => {
    const asked = { pubkey: ME, item: made.item, files: made.files };
    expect(isItemAsked(signedAt("https://blossom.example/", { key: new Uint8Array(32).fill(6) }), asked)).toBeNull();
    expect(isItemAsked(signedAt("https://blossom.example/", { title: "Lamp" }), asked)).toBeNull();
    const { script: _s, ...noScript } = made.files;
    const without = finalizeEvent(buildItem({ ...itemWithFiles(made.item, filesAt("https://blossom.example/", noScript)), now: 1794430800 })!, KEY);
    expect(isItemAsked(without, asked)).toBeNull();
    const elsewhere = finalizeEvent(
      buildItem({ ...itemWithFiles(made.item, { ...filesAt("https://blossom.example/", made.files), model: { url: "https://blossom.example/lantern.glb", sha256: made.files.model.sha256 } }), now: 1794430800 })!,
      KEY,
    );
    expect(isItemAsked(elsewhere, asked)).toBeNull();
  });
});
