// How many of a carried model's own animations the kit keeps (core `MODEL_CLIPS`): the rifle has a pose for each of its
// thirty rounds beside a shot's and a reload's, and each one is there to play; a file with more than the most brings only
// the first of them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildItem, MODEL_CLIPS, parseItem, type Item, type ItemInput } from "@nswp/core";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import * as THREE from "three";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createItems } from "../src/items.js";

const items = join(__dirname, "..", "..", "..", "sites", "items");
const input = ["drafts.json", "items.json"].flatMap((f) => JSON.parse(readFileSync(join(items, f), "utf8")) as ItemInput[]).find((i) => i.d === "rifle")!;
const file = new Uint8Array(readFileSync(join(items, "models", `${input.model.sha256}.glb`)));
const read = (over: Partial<ItemInput> = {}): Item => parseItem({ ...buildItem({ ...input, ...over, now: 1 })!, pubkey: "1".repeat(64), id: "0".repeat(64), sig: "0".repeat(128) })!;
const kit = (bytes: Uint8Array) => createItems({ relays: [], fetchBytes: async () => bytes });

// The rifle brings pictures of its metal. Node can't read a picture, and hasn't even the name three's reader asks for
// (`self`): there the reader ends before it comes to the clips. No browser is without it.
beforeEach(() => {
  vi.stubGlobal("self", globalThis);
  vi.stubGlobal("createImageBitmap", async () => { throw new Error("no picture can be read here"); });
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it("shows a thing whose pictures can't be read without them, and keeps its clips", async () => {
  const item = read(), store = kit(file), model = await store.model(item);
  expect(vi.mocked(console.error).mock.calls.filter(([said]) => /Couldn't load texture/.test(String(said)))).toHaveLength(3);
  // The rifle itself, not the box that stands for what can't be shown.
  expect(model.getObjectByName("rounds16")).toBeTruthy();
  let pictures = 0;
  model.traverse((o) => { if (((o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map) pictures++; });
  expect(pictures).toBe(0);
  expect(store.clips(item)).toHaveLength(33);
});

it("keeps every clip of the rifle, and a pose leaves its magazine as the count says", async () => {
  const item = read();
  const store = kit(file);
  const model = await store.model(item);
  const clips = store.clips(item);
  expect(clips.length).toBe(33);
  const shown = (name: string) => {
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clips.find((c) => c.name === name)!).setLoop(THREE.LoopOnce, 1).play();
    mixer.update(0.049);
    return ["rounds16", "rounds8", "rounds4", "rounds2", "rounds1"].filter((n) => model.getObjectByName(n)!.scale.x > 0.5);
  };
  expect(shown("pose19")).toEqual(["rounds16", "rounds2", "rounds1"]);
  expect(shown("pose0")).toEqual([]);
});

it("keeps no more than the most, the first in the file", async () => {
  const head = new DataView(file.buffer).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(file.subarray(20, 20 + head))) as { animations: { name: string }[] };
  json.animations = Array.from({ length: MODEL_CLIPS + 5 }, (_, i) => ({ ...json.animations[0]!, name: `clip-${i}` }));
  const said = new TextEncoder().encode(JSON.stringify(json));
  const long = Math.ceil(said.length / 4) * 4;
  const many = new Uint8Array(20 + long + file.length - 20 - head).fill(0x20, 20, 20 + long);
  many.set(file.subarray(0, 20));
  many.set(said, 20);
  many.set(file.subarray(20 + head), 20 + long);
  new DataView(many.buffer).setUint32(8, many.length, true);
  new DataView(many.buffer).setUint32(12, long, true);
  const item = read({ model: { url: input.model.url, sha256: bytesToHex(sha256(many)) } });
  const store = kit(many);
  await store.model(item);
  expect(store.clips(item).map((c) => c.name)).toEqual(Array.from({ length: MODEL_CLIPS }, (_, i) => `clip-${i}`));
});
