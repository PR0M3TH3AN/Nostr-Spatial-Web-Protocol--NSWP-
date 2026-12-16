import { afterEach, expect, it, vi } from "vitest";
import { finalizeEvent, getPublicKey, prepareForWorld } from "@nswp/core";
import { woodland } from "../woodland.mjs";
import { woodlandDive } from "../src/dive.js";
import { checked, thumbnail, type Document } from "../src/library.js";
import { stateRoot } from "../src/voxel/recipe.js";
import { eventRef, inspectPost, openPost, publicNote, resolveWorld, share, storageSize } from "../src/cloud.js";
import { scan } from "../src/discovery.js";
import { assemble, readRelease } from "../src/release-codec.js";
import { openRelease, prepareParts, releaseOf, savePart } from "../src/release.js";
import * as hosts from "../../../packages/sdk/src/file-hosts.js";
import * as relays from "../../../packages/sdk/src/relay-book.js";

const key = crypto.getRandomValues(new Uint8Array(32)),
  pubkey = getPublicKey(key);
const origin = "https://forge.bitblocks.network",
  host = "https://files.example.org/";
const sign = (note: Awaited<ReturnType<typeof publicNote>>, when = 1700000000) =>
  finalizeEvent(prepareForWorld(note, origin, when)!, key);
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function dive(): Promise<Document> {
  const base = checked(woodland());
  woodlandDive(base.studio!);
  const recipe = checked(base);
  return {
    recipe,
    info: {
      name: "Woodland Dive",
      world: "7".repeat(24),
      root: await stateRoot(recipe),
      seed: recipe.seed,
      count: recipe.edits.length,
      parent: null,
      thumb: thumbnail([], recipe),
      date: 1700000000000,
    },
  };
}
async function fixture(input?: Document) {
  const game = input ?? (await dive()),
    parts = await prepareParts(game);
  const pins = parts.map(({ body, ...pin }) => ({ ...pin, url: host + pin.hash }));
  const files = new Map(parts.map((p) => [host + p.hash, p.body]));
  const get = vi.fn(async (url: string) =>
    files.has(url) ? new Response(files.get(url)) : new Response(null, { status: 404 }),
  );
  vi.stubGlobal("fetch", get);
  const saveFile = vi.fn(
    async (file: {
      bytes: Uint8Array;
    }): Promise<{ name: string; size: number; private: boolean; url: string | null } | null> => ({
      private: false,
      size: file.bytes.length,
      url: host + parts.find((p) => p.body === file.bytes)!.hash,
      name: "game.gz",
    }),
  );
  const signer = {
    pubkey,
    state: "unlocked" as const,
    guest: false,
    device: false,
    vr: [] as "files"[],
    saveFile,
    sign: vi.fn(async (note: Parameters<typeof sign>[0]) => sign(note)),
    open: vi.fn(),
    find: vi.fn(),
    save: vi.fn(),
  };
  const event = sign(await publicNote(game, undefined, pins));
  return { game, parts, pins, get, files, signer, event };
}

it("keeps Woodland Dive inline by default and never fetches a public file to browse an index", async () => {
  const { game, event, get } = await fixture();
  expect(await openPost(sign(await publicNote(game)))).toEqual(game);
  const rows = await scan([event], [], () => true);
  expect(rows[0]).toMatchObject({ name: game.info.name, category: "Blossom", root: game.info.root });
  expect(get).not.toHaveBeenCalled();
  expect(await rows[0].read()).toEqual(game);
  expect(get).toHaveBeenCalledTimes(2);
  expect(get).toHaveBeenCalledWith(
    expect.any(String),
    expect.objectContaining({
      credentials: "omit",
      referrerPolicy: "no-referrer",
      redirect: "error",
    }),
  );
});

it("signs only after verifying public files and reopens the exact post through a local relay double", async () => {
  const { game, pins, signer, event } = await fixture();
  vi.spyOn(relays, "askOwn").mockResolvedValue({ own: [], events: [event], relays: {}, state: "found" });
  const sent = vi.spyOn(relays, "sendWell").mockResolvedValue({ took: 1, relays: [], own: 0 });
  expect(await share(game, signer, undefined, pins)).toMatch(/^nevent1/);
  expect(sent.mock.calls[0][0].id).toBe(event.id);
  expect(signer.sign).toHaveBeenCalledTimes(1);
});

it("does not republish terrain on a journal edit and still verifies its public copy", async () => {
  const { game, pins, parts, signer, get } = await fixture();
  game.recipe.studio!.game!.pieces.find((p) => p.label === "Field journal")!.label = "Dive log";
  game.info.root = await stateRoot(game.recipe);
  const changed = await prepareParts(game);
  expect(changed[0].hash).toBe(parts[0].hash);
  expect(changed[1].hash).not.toBe(parts[1].hash);
  expect(await savePart(changed[0], signer, () => true, pins[0])).toEqual(pins[0]);
  expect(get).toHaveBeenCalledOnce();
  expect(signer.saveFile).not.toHaveBeenCalled();
});

it("round trips an editable game beyond the inline cap", async () => {
  const game = await dive();
  let x = 87;
  const number = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) % 1000;
  for (let i = 0; i < 80; i++)
    game.recipe.edits.push({
      op: "dig",
      radiusMm: 250,
      id: game.recipe.edits.at(-1)!.id + 1,
      pointsMm: Array.from({ length: 50 }, () => [number(), 4000 + number(), number()]),
    });
  game.info.count = game.recipe.edits.length;
  game.info.root = await stateRoot(game.recipe);
  expect((await storageSize(game)).message).toBeNull();
  const { event } = await fixture(game);
  expect(await openPost(event)).toEqual(game);
});

it("rejects malformed references and signed identity mismatch before a fetch", async () => {
  const { game, pins, event, get } = await fixture();
  await expect(inspectPost({ ...event, content: "wrong" })).rejects.toThrow();
  const bad = await publicNote(game, undefined, pins);
  bad.tags.find((t) => t[0] === "x")![1] = "b".repeat(64);
  await expect(openPost(sign(bad))).rejects.toThrow();
  const index = releaseOf(game, pins);
  for (const update of [
    { url: "https://localhost/" + pins[0].hash },
    { url: pins[0].url + "?token=x" },
    { bytes: -1 },
    { decoded: 1024 * 1024 },
    { slot: "script" },
    { hash: "0".repeat(64) },
  ]) {
    expect(() => readRelease({ ...index, parts: [{ ...pins[0], ...update }, pins[1]] })).toThrow();
  }
  expect(() => readRelease({ ...index, parts: [...pins, pins[1]] })).toThrow();
  expect(get).not.toHaveBeenCalled();
});

it("bounds decompression, checks the final root and refuses incomplete or altered content before signing", async () => {
  const { game, pins, parts, files, signer } = await fixture();
  const index = releaseOf(game, pins),
    bodies = parts.map((p) => p.body);
  await expect(assemble(index, bodies.slice(1))).rejects.toThrow();
  await expect(assemble({ ...index, info: { ...index.info, root: "0".repeat(64) } }, bodies)).rejects.toThrow(/hash/);
  index.parts[0].decoded--;
  await expect(assemble(index, bodies)).rejects.toThrow(/budget/);
  for (const body of [new Uint8Array(parts[0].bytes), new Uint8Array(parts[0].bytes + 1), undefined]) {
    if (body) files.set(pins[0].url, body);
    else files.delete(pins[0].url);
    await expect(share(game, signer, undefined, pins)).rejects.toThrow(/verify terrain/);
  }
  expect(signer.sign).not.toHaveBeenCalled();
});

it("accepts only a verified public return, including a URL-less VR save on the creator's own host", async () => {
  const { parts, pins, signer, get } = await fixture();
  const p = parts[0],
    save = () => savePart(p, signer, () => true);
  signer.saveFile.mockResolvedValueOnce(null);
  await expect(save()).rejects.toThrow(/not confirmed/);
  const result = { private: true, size: p.bytes, url: pins[0].url, name: "terrain.gz" };
  signer.saveFile.mockResolvedValueOnce(result);
  await expect(save()).rejects.toThrow(/not confirmed/);
  await expect(savePart(p, signer, () => false)).rejects.toThrow(/changed/);
  expect(get).not.toHaveBeenCalled();
  expect(await save()).toEqual(pins[0]);
  signer.vr = ["files"];
  vi.spyOn(hosts, "learnFileHosts").mockResolvedValue([host]);
  signer.saveFile.mockResolvedValueOnce({ ...result, private: false, url: null });
  expect(await save()).toEqual(pins[0]);
  expect(signer.saveFile).toHaveBeenCalledWith(expect.objectContaining({ private: false, bytes: p.body }));
});

it("honours own-hosts-only and recovers identical bytes from an eligible mirror", async () => {
  const { game, pins, files, get } = await fixture();
  hosts.setOwnHostsOnly(true);
  try {
    for (const p of pins) files.set(hosts.fileHosts()[0] + p.hash, files.get(p.url)!);
    expect(await openRelease(releaseOf(game, pins))).toEqual(game);
    expect(get.mock.calls.every(([url]) => !url.startsWith(host))).toBe(true);
  } finally {
    hosts.setOwnHostsOnly(false);
  }
});

it("falls back to a pinned post when the latest Blossom release is missing", async () => {
  const { game, signer, event, files } = await fixture();
  const earlier = sign(await publicNote(game), event.created_at - 1);
  const ref = eventRef(earlier.id, pubkey, 1);
  const reply = { own: [], relays: {}, state: "found" as const };
  vi.spyOn(relays, "askOwn")
    .mockResolvedValueOnce({ ...reply, events: [earlier] })
    .mockResolvedValueOnce({ ...reply, events: [event] });
  files.clear();
  expect(await resolveWorld(ref, signer, true)).toEqual(game);
});

it("will not sign a review that changed during file verification", async () => {
  const { game, signer, pins } = await fixture();
  await expect(share(game, signer, undefined, pins, () => false)).rejects.toThrow(/changed/);
  expect(signer.sign).not.toHaveBeenCalled();
});
