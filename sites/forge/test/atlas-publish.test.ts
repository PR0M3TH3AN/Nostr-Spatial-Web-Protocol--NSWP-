import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, prepareForWorld } from "@nswp/core";
import { PublicAtlas, type PublicDistrict } from "../src/atlas-publish.js";
import { eventRef, headRef, publicNote } from "../src/cloud.js";
import { checked, thumbnail, type Document } from "../src/library.js";
import { branches, split, type Pending, type Pin } from "../src/release-codec.js";
import { readPin, releaseOf } from "../src/release.js";
import { stageAtlas } from "../src/atlas-network.js";
import { sha256Hex } from "../src/voxel/canonical.js";
import { newRecipe, stateRoot } from "../src/voxel/recipe.js";
import { studio } from "../src/voxel/studio.js";
import { WorldAtlas, type AtlasStore } from "../src/world-atlas.js";

const key = crypto.getRandomValues(new Uint8Array(32));
const author = getPublicKey(key);
const origin = "https://forge.bitblocks.network";
const files = "https://files.example.org/";

beforeEach(() => vi.stubGlobal("fetch", vi.fn(() => { throw Error("Unexpected network request."); })));
afterEach(() => {
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

function fixture() {
  const nodes = new Map<string, Uint8Array>();
  const store: AtlasStore = {
    async read(hash) {
      const bytes = nodes.get(hash);
      if (!bytes) throw Error("Missing atlas node.");
      return bytes;
    },
    put: vi.fn(async (bytes: Uint8Array) => {
      const hash = await sha256Hex(bytes);
      nodes.set(hash, bytes);
      return hash;
    }),
  };
  const parts = new Map<string, Uint8Array>();
  const read = vi.fn(async (p: Pin) => {
    const bytes = parts.get(p.hash);
    if (!bytes) throw Error("Missing file.");
    return bytes;
  });

  async function district(x: number, options: {
    seed?: number; raised?: boolean; planted?: boolean; standalone?: boolean;
    local?: Pin["slot"]; world?: string;
  } = {}) {
    const at: [number, number] = [x, -3];
    const source = newRecipe(options.seed ?? 0, 640);
    if (!options.standalone) source.district = at;
    if (options.raised) source.terrain.baseMm++;
    if (options.planted) source.studio = { ...studio(), plants: [{ kind: "pine", x: 3000, z: 4000 }] };
    const recipe = checked(source);
    const doc: Document = { recipe, info: {
      name: "Hill", world: options.world ?? (x < 0 ? "a" : "b").repeat(24), seed: recipe.seed,
      date: 1, parent: null, thumb: thumbnail([], recipe), root: await stateRoot(recipe), count: 0,
    } };
    function pin({ body, ...p }: Pending): Pin {
      parts.set(p.hash, body);
      return { ...p, url: (p.slot === options.local ? "https://forge-local.INVALID/" : files) + p.hash };
    }
    const pins = (await split(doc, true)).map(pin);
    pins.push(...(await branches(pins)).map(pin));
    async function signed(input = doc, supplied: Pin[] | undefined = pins, secret = key): Promise<PublicDistrict> {
      const note = await publicNote(input, undefined, supplied);
      const event = finalizeEvent(prepareForWorld(note, origin, 1700000000)!, secret);
      return { at, event, ref: eventRef(event.id, event.pubkey, 1) };
    }
    return { selection: await signed(), signed, doc, pins, release: releaseOf(doc, pins) };
  }
  return { store, read, district, empty: new PublicAtlas(store, author) };
}

it("checks every address, exact creator reference and signature before reading any public files", async () => {
  const { store, read, district, empty } = fixture();
  const first = (await district(-1)).selection;
  const { selection, signed, doc, pins } = await district(0);
  const { event } = selection;
  expect(() => new PublicAtlas(store, "bad")).toThrow(/creator/);
  await expect(empty.update([], read)).rejects.toThrow(/256/);
  await expect(empty.update(Array(257).fill(selection), read)).rejects.toThrow(/256/);
  for (const at of [first.at, [1.5, 0], [0, 2147483648], new Array(2)] as PublicDistrict["at"][])
    await expect(empty.update([first, { ...selection, at }], read)).rejects.toThrow(/address/);
  for (const ref of [first.ref, eventRef(event.id, author), headRef("forge", author)])
    await expect(empty.update([first, { ...selection, ref }], read)).rejects.toThrow(/exact/);
  const outsider = await signed(doc, pins, crypto.getRandomValues(new Uint8Array(32)));
  await expect(empty.update([first, outsider], read)).rejects.toThrow(/exact/);
  const altered = { ...selection, event: { ...event, content: "Changed" } };
  await expect(empty.update([first, altered], read)).rejects.toThrow(/signed/);
  const inline = finalizeEvent(prepareForWorld(await publicNote(doc), origin, 1700000000)!, key);
  await expect(empty.update([{ ...selection, event: inline, ref: eventRef(inline.id, author, 1) }], read))
    .rejects.toThrow(/file pins/);
  expect(read).not.toHaveBeenCalled();
  expect(store.put).not.toHaveBeenCalled();
});

it("blocks .invalid direct pins across the batch and hidden .invalid tile pins before any tile request", async () => {
  const { store, read, district, empty } = fixture();
  const first = await district(-1);
  const local = await district(0, { local: "terrain" });
  await expect(empty.update([first.selection, local.selection], read)).rejects.toThrow(/Local/);
  expect(read).not.toHaveBeenCalled();
  // A remote atlas may have been assembled without the publisher's checks.
  await expect(readPin(local.pins[0])).rejects.toThrow(/Local/);
  const nested = await district(0, { planted: true, local: "tile" });
  await expect(readPin(nested.pins.find(p => p.slot === "tile")!)).rejects.toThrow(/Local/);
  await expect(empty.update([nested.selection], read)).rejects.toThrow(/Local/);
  expect(read.mock.calls.map(([p]) => p.slot)).toContain("branch");
  expect(read.mock.calls.every(([p]) => p.slot !== "tile" && p.url.startsWith(files))).toBe(true);
  expect(store.put).not.toHaveBeenCalled();
});

it("stages multiple authored districts, snapshots the review and preserves old roots and unchanged neighbours", async () => {
  const { store, read, district, empty } = fixture();
  const west = await district(-1), east = await district(0);
  const pending = empty.update([west.selection, east.selection], async p => {
    const bytes = await read(p);
    p.url = "https://forge-local.invalid/" + p.hash;
    return bytes;
  });
  east.selection.event.tags.length = 0;
  const first = await pending;
  expect(empty.root).toBeNull();
  expect(empty.seed).toBeUndefined();
  expect(first.seed).toBe(0);
  first.terrain!.baseMm++;
  expect(first.terrain).toEqual(west.doc.recipe.terrain);
  const revised = await district(0, { planted: true });
  const second = await first.update([revised.selection], read);
  expect(second.root).not.toBe(first.root);
  const old = new WorldAtlas(store, first.root), next = new WorldAtlas(store, second.root);
  expect(await old.get(0, -3)).toEqual(east.release);
  expect(await next.get(0, -3)).toEqual(revised.release);
  expect(await next.get(-1, -3)).toEqual(west.release);
  vi.mocked(store.put).mockClear();
  expect(await second.update([revised.selection], read)).toBe(second);
  expect(store.put).not.toHaveBeenCalled();
});

it("rejects incompatible seed, terrain, address, world and unsigned file changes without writing a partial atlas", async () => {
  const { store, read, district, empty } = fixture();
  const west = await district(-1), east = await district(0);
  const wrongSeed = await district(0, { seed: 1 });
  await expect(empty.update([west.selection, wrongSeed.selection], read)).rejects.toThrow(/seed/);
  expect(read).not.toHaveBeenCalled();
  const raised = await district(0, { raised: true });
  await expect(empty.update([west.selection, raised.selection], read)).rejects.toThrow(/terrain/);
  const standalone = await district(0, { standalone: true });
  await expect(empty.update([standalone.selection], read)).rejects.toThrow(/address/);
  await expect(empty.update([{ ...east.selection, at: [1, -3] }], read)).rejects.toThrow(/address/);
  const wrongRoot = await east.signed(west.doc);
  await expect(empty.update([wrongRoot], read)).rejects.toThrow(/hash/);
  await expect(empty.update([east.selection], async p => new Uint8Array(p.bytes))).rejects.toThrow(/hash/);
  await expect(empty.update([east.selection], async () => new Uint8Array())).rejects.toThrow(/Missing/);
  expect(store.put).not.toHaveBeenCalled();

  const current = await empty.update([west.selection], read);
  vi.mocked(store.put).mockClear();
  read.mockClear();
  const other = await district(-1, { world: "e".repeat(24) });
  await expect(current.update([other.selection], read)).rejects.toThrow(/different world/);
  await expect(current.update([wrongSeed.selection], read)).rejects.toThrow(/seed/);
  expect(read).not.toHaveBeenCalled();
  await expect(current.update([raised.selection], read)).rejects.toThrow(/terrain/);
  expect(store.put).not.toHaveBeenCalled();
});

it("stops staging when the original account session ends during a file read", async () => {
  const { district, read } = fixture();
  const first = await district(-1), second = await district(0);
  let session = Symbol();
  const initial = session;
  await expect(stageAtlas(author, [first.selection, second.selection], async p => {
    const bytes = await read(p);
    session = Symbol(); // The same author signed back in.
    return bytes;
  }, () => {
    if (initial !== session) throw Error("Account changed.");
  })).rejects.toThrow(/Account changed/);
  expect(read).toHaveBeenCalledTimes(1);
});
