import { afterEach, describe, expect, it } from "vitest";
import type { Item } from "@nswp/core";
import { createItemKeep } from "../src/item-keep.js";
import type { ItemPreviews } from "../src/item-preview.js";
import { forgetItemsSwitch, setShowsItems } from "../src/item-store.js";
import { keptStills } from "../src/kept-stills.js";

/**
 * The Bag's pictures kept on the device (docs/backlog/item-pictures-fast.md, PR B): by the model's hash and the tints,
 * shown before anything is asked to draw, and only for the hash the item's current note names.
 */
type Picture = HTMLCanvasElement & { says: string };
const picture = (says: string) => ({ says }) as Picture;
const decode = async (blob: Blob) => picture(await blob.text());
const encode = async (still: HTMLCanvasElement) => new Blob([(still as Picture).says]);
/** Kept at once, rather than when the page is idle. */
const idle = (fn: () => void) => fn();
const settle = () => new Promise((ok) => setTimeout(ok, 10));

const LANTERN = `37303:${"b".repeat(64)}:brass-lantern`;
const lantern = (sha: string, thumb?: string): Item => ({ id: LANTERN, title: "Brass lantern", model: { url: `https://items.example/${sha}.glb`, sha256: sha }, thumb: thumb ? { url: `https://items.example/${thumb}.webp`, sha256: thumb } : null }) as unknown as Item;
const ONE = "1".repeat(64);
const TWO = "2".repeat(64);

/** What draws pictures: a still for each model it is asked for, once it has "drawn" it (after one ask). */
const drawer = () => {
  const asked: string[] = [];
  const done = new Set<string>();
  const inner: ItemPreviews = {
    still(item, tints) {
      const key = `${item.model.sha256}${JSON.stringify(tints ?? {})}`;
      asked.push(key);
      if (done.has(key)) return picture(`drawn ${item.model.sha256.slice(0, 1)} ${JSON.stringify(tints ?? {})}`);
      done.add(key);
      return null;
    },
    turning: () => null,
    onChange: () => {},
  };
  return { inner, asked };
};

afterEach(() => {
  setShowsItems(true);
  forgetItemsSwitch();
});

describe("the Bag's pictures, kept on the device", () => {
  it("shows a kept still before anything is asked to draw, and never asks", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepStill(ONE, {}, new Blob(["kept 1"]));
    const { inner, asked } = drawer();
    let told = 0;
    const stills = keptStills(inner, { keep, decode, encode, idle });
    stills.onChange(() => told++);
    expect(stills.still(lantern(ONE))).toBeNull();
    await settle();
    expect([(stills.still(lantern(ONE)) as Picture)?.says, told, asked]).toEqual(["kept 1", 1, []]);
  });

  it("on a device that has kept no still, draws at once, and keeps what is drawn for next time", async () => {
    const keep = createItemKeep({ memory: true });
    const { inner, asked } = drawer();
    const stills = keptStills(inner, { keep, decode, encode, idle });
    expect(keep.mayHaveStills()).toBe(false);
    // Nothing waits for the keep: it has nothing.
    expect(stills.still(lantern(ONE), { body: "#ff0000" })).toBeNull();
    expect(asked.length).toBe(1);
    expect((stills.still(lantern(ONE), { body: "#ff0000" }) as Picture).says).toBe('drawn 1 {"body":"#ff0000"}');
    await settle();
    expect(keep.mayHaveStills()).toBe(true);
    // The next visit: another page, the same device. Shown from the keep, by the model's hash and the tints.
    const next = drawer();
    const again = keptStills(next.inner, { keep, decode, encode, idle });
    again.still(lantern(ONE), { body: "#ff0000" });
    await settle();
    expect([(again.still(lantern(ONE), { body: "#ff0000" }) as Picture).says, next.asked]).toEqual(['drawn 1 {"body":"#ff0000"}', []]);
    // In other tints it is another still.
    expect(await keep.still(ONE, {})).toBeNull();
  });

  it("where stills are kept, asks for one not kept to be drawn only once the keep has answered", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepStill(ONE, {}, new Blob(["kept 1"]));
    const { inner, asked } = drawer();
    const stills = keptStills(inner, { keep, decode, encode, idle });
    expect(stills.still(lantern(TWO))).toBeNull();
    expect(asked).toEqual([]);
    await settle();
    stills.still(lantern(TWO));
    expect((stills.still(lantern(TWO)) as Picture).says).toBe("drawn 2 {}");
    // Cleared (items turned off): the keep says at once that it has none.
    await keep.clear();
    expect(keep.mayHaveStills()).toBe(false);
  });

  it("shows a kept still only for the hash the current note names: a newer model shows its thumb, then its own still", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepStill(ONE, {}, new Blob(["kept 1"]));
    const { inner } = drawer();
    const thumbsAsked: string[] = [];
    const stills = keptStills(inner, { keep, decode, encode, idle, thumb: async (item) => (thumbsAsked.push(item.thumb!.sha256), new TextEncoder().encode("thumb 2")) });
    stills.still(lantern(ONE));
    await settle();
    expect((stills.still(lantern(ONE)) as Picture).says).toBe("kept 1");
    // A newer note names another model: the old still goes at once, and the item's own small picture shows meanwhile.
    expect(stills.still(lantern(TWO, "t".repeat(64)))).toBeNull();
    await settle();
    expect((stills.still(lantern(TWO, "t".repeat(64))) as Picture).says).toBe("thumb 2");
    expect((stills.still(lantern(TWO, "t".repeat(64))) as Picture).says).toBe("drawn 2 {}");
    // Asked for once; never kept in place of the drawn still.
    await settle();
    expect([thumbsAsked.length, ((await keep.still(TWO, {})) && "kept") || null]).toEqual([1, "kept"]);
    expect(await (await keep.still(TWO, {}))!.text()).toBe("drawn 2 {}");
  });

  it("never holds up a first picture for a slow keep: drawn anyway after a moment, and kept once the page is idle", async () => {
    const memory = createItemKeep({ memory: true });
    await memory.keepStill(TWO, {}, new Blob(["kept 2"]));
    const keep = { ...memory, still: async (m: string, t: Record<string, string>) => (await new Promise((ok) => setTimeout(ok, 300)), memory.still(m, t)) };
    const { inner, asked } = drawer();
    const later: (() => void)[] = [];
    let told = 0;
    const stills = keptStills(inner, { keep, decode, encode, graceMs: 40, idle: (fn) => later.push(fn) });
    stills.onChange(() => told++);
    stills.still(lantern(ONE));
    expect(asked).toEqual([]);
    await new Promise((ok) => setTimeout(ok, 60));
    // Told when the moment is up, and asked to draw then.
    expect(told).toBe(1);
    stills.still(lantern(ONE));
    expect((stills.still(lantern(ONE)) as Picture).says).toBe("drawn 1 {}");
    expect(await memory.still(ONE, {})).toBeNull();
    later.forEach((fn) => fn());
    await settle();
    expect(await (await memory.still(ONE, {}))!.text()).toBe("drawn 1 {}");
  });

  it("with no thumb, shows nothing until it is drawn: the tile shows the item's letters", async () => {
    const { inner } = drawer();
    const stills = keptStills(inner, { keep: createItemKeep({ memory: true }), decode, encode, idle });
    expect(stills.still(lantern(TWO))).toBeNull();
  });

  it("shows a thumb only while the model may yet be drawn: given up on, refused, or past its time, the letters", async () => {
    const thumb = async () => new TextEncoder().encode("thumb");
    const never: ItemPreviews = { still: () => null, turning: () => null, onChange: () => {} };
    const withThumb = lantern(TWO, "t".repeat(64));
    // Past its time.
    let told = 0;
    const timed = keptStills(never, { keep: null, decode, encode, idle, thumb, thumbMs: 40 });
    timed.onChange(() => told++);
    timed.still(withThumb);
    await settle();
    expect((timed.still(withThumb) as Picture).says).toBe("thumb");
    await new Promise((ok) => setTimeout(ok, 60));
    expect([timed.still(withThumb), told >= 2]).toEqual([null, true]);
    // Drawing it given up on.
    const gaveUp = keptStills({ ...never, gaveUp: () => true }, { keep: null, decode, encode, idle, thumb });
    gaveUp.still(withThumb);
    await settle();
    expect(gaveUp.still(withThumb)).toBeNull();
    // Its model refused for where it is kept.
    const refused = keptStills(never, { keep: null, decode, encode, idle, thumb, refused: () => true });
    refused.still(withThumb);
    await settle();
    expect(refused.still(withThumb)).toBeNull();
  });

  it("reads and keeps nothing, and shows nothing, while items are off", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepStill(ONE, {}, new Blob(["kept 1"]));
    const { inner, asked } = drawer();
    const stills = keptStills(inner, { keep, decode, encode, idle });
    setShowsItems(false);
    expect([stills.still(lantern(ONE)), stills.turning(lantern(ONE))]).toEqual([null, null]);
    await settle();
    expect([stills.still(lantern(ONE)), asked]).toEqual([null, []]);
  });

  it("with nothing to keep in, draws as before", async () => {
    const { inner, asked } = drawer();
    const stills = keptStills(inner, { keep: null, decode, encode, idle });
    expect(stills.still(lantern(ONE))).toBeNull();
    expect((stills.still(lantern(ONE)) as Picture).says).toBe("drawn 1 {}");
    expect(asked.length).toBe(2);
  });

  it("shows the chosen thing still, as kept, until it can be drawn turning", async () => {
    const keep = createItemKeep({ memory: true });
    await keep.keepStill(ONE, {}, new Blob(["kept 1"]));
    const { inner } = drawer();
    const stills = keptStills({ ...inner, turning: () => null }, { keep, decode, encode, idle });
    stills.still(lantern(ONE));
    await settle();
    expect((stills.turning(lantern(ONE)) as Picture).says).toBe("kept 1");
  });
});
