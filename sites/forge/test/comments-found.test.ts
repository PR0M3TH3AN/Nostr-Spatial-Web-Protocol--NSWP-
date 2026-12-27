// Comments on a drawing that was never saved, found again after the page ended: by a real Forge that writes real versions, without
// a browser. `window` doesn't exist here, so no page says goodbye, as when a headset ends the browser.
import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { Forge } from "../src/forge.js";
import { Notebook } from "../src/comment-book.js";
import { device, near } from "../src/device.js";
import { draftSearch } from "../src/draft-search.js";
import { stateOf } from "../src/drafts.js";
import { FORMAT, newRecipe, normalize } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import { memory } from "./device-memory.js";

// What the picture worker does with drawings (world-preview-worker.ts), on this thread.
vi.mock("../src/world-pictures.js", () => ({ pictureWorker: () => {
  const w = { onmessage: (_: { data: unknown }) => {}, terminate() {}, postMessage({ drafts: { roots, texts } }: { drafts: { roots: string[]; texts: Record<string, string> } }) {
    queueMicrotask(() => w.onmessage({ data: roots.map((r) => [r, stateOf(r, texts[r]!, FORMAT)]) }));
  } };
  return w;
} }));

class Workers {
  onmessage!: (event: { data: unknown }) => void;
  constructor(url: URL) { if (!/forge-worker/.test(String(url))) throw Error("not here"); }
  terminate() {}
  postMessage({ job, keys }: MeshJob) {
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys ?? []) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } satisfies MeshAnswer }));
  }
}
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

async function forge(store = memory()) {
  vi.stubGlobal("Worker", Workers);
  const brush: object = new Proxy({}, { get: (_, k) => (k === "measureText" ? () => ({ width: 10 }) : () => brush), set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => brush }), addEventListener() {} });
  vi.stubGlobal("localStorage", store.store);
  const kit = { scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} };
  const f = new Forge(kit as never, normalize({ seed: 7, terrain: { heightMm: 0 }, boundsMm: newRecipe(7).boundsMm }));
  await f.build();
  return { f, raw: store.raw };
}
async function comment(f: Forge, words: string) {
  f.panel = "comments";
  f.pen.open();
  f.pen.begin(new THREE.Vector3(1, 0, 1), "mouse", new THREE.PerspectiveCamera());
  f.pen.end();
  f.pen.book!.save(words);
  f.pen.close();
  f.panel = "terrain";
}
/** The page opens again: nothing of the visit before is known. */
const anew = (f: Forge) => { Object.assign(f.pen, { trail: undefined }); f.panel = "comments"; f.pen.open(); };
const sun = (f: Forge, degrees: number) => f.change({ ...f.blockout.state, sun: degrees });
const found = (root: string) => new Notebook(near, "forge:", root, null).saved.map((c) => c.text);

it("a comment is found by every version written after it, with its panel closed and no goodbye", async () => {
  const { f, raw } = await forge();
  await sun(f, 90);
  await comment(f, "A hut here.");
  for (const at of [100, 110, 120]) {
    await sun(f, at);
    expect(raw.get("forge:last")).toBe(f.root);
    expect(found(raw.get("forge:last")!)).toEqual(["A hut here."]);
  }
});

it("a comment an older Forge left behind is found by the drawings that led to this one, and nothing it kept is changed", async () => {
  const { f, raw } = await forge(), plants = [1, 2, 3, 4].map((x) => ({ kind: "oak" as const, x: x * 4000, z: 0, size: 1000, turn: 0 }));
  const grow = (n: number) => f.change({ ...f.blockout.state, plants: plants.slice(0, n) as never });
  // As it was until release 34: the versions made with the panel closed weren't noted.
  vi.spyOn(f.pen, "becomes").mockImplementation(() => {});
  await grow(1);
  await comment(f, "A hut here.");
  await grow(2);
  await grow(3);
  const last = f.root!, kept = [...raw].filter(([k]) => k.includes(":comments:")), search = draftSearch();
  expect(found(last)).toEqual([]);
  f.cameFrom = () => search.before("forge:", f.root!, () => f.recipe());
  anew(f);
  expect(f.pen.book!.saved).toEqual([]);
  await vi.waitFor(() => expect(f.pen.book!.saved.map((c) => c.text)).toEqual(["A hut here."]));
  // Nobody chose it for them, and the older place holds what it held.
  expect(f.pen.selected).toBeUndefined();
  for (const [k, v] of kept) expect(raw.get(k)).toBe(v);
  expect(found(last)).toEqual(["A hut here."]);
  // Deleted, it is gone from both.
  f.pen.book!.remove(f.pen.book!.saved[0]!);
  expect([found(last), found(kept.flatMap(([k, v]) => (k.endsWith(":roots") ? JSON.parse(v) : [])).at(-1))]).toEqual([[], []]);
});

it("what was said on another drawing stays with that one", async () => {
  const { f, raw } = await forge(), oak = (x: number) => ({ kind: "oak" as const, x, z: 0, size: 1000, turn: 0 }), search = draftSearch();
  vi.spyOn(f.pen, "becomes").mockImplementation(() => {});
  await f.change({ ...f.blockout.state, plants: [oak(4000)] as never });
  await comment(f, "On the first drawing.");
  await f.change({ ...f.blockout.state, plants: [oak(-8000)] as never });
  const before = new Map(raw), look = vi.fn(() => search.before("forge:", f.root!, () => f.recipe()));
  f.cameFrom = look;
  anew(f);
  await vi.waitFor(() => expect(look).toHaveBeenCalled());
  await look.mock.results[0]!.value;
  await new Promise((r) => setTimeout(r));
  expect(f.pen.book!.saved).toEqual([]);
  expect(new Map(raw)).toEqual(before);
  expect(device.getItem("forge:last")).toBe(f.root);
});

it("opened again by ?resume=1 the drawing still has no world: its comment goes along, though Comments is never opened", async () => {
  const kept = memory(), first = await forge(kept), oak = (x: number) => ({ kind: "oak" as const, x, z: 0, size: 1000, turn: 0 });
  await first.f.change({ ...first.f.blockout.state, plants: [oak(4000)] as never });
  await comment(first.f, "A hut here.");
  const drawn = first.f.recipe(), root = first.f.root!;
  // Another page: nothing in it has read a comment.
  const { f } = await forge(kept);
  await f.load(drawn, "forge:");
  expect(f.root).toBe(root);
  // Not a step the older drawing leads to: what was there is gone.
  await f.change({ ...f.blockout.state, plants: [oak(-8000)] as never });
  expect(f.pen.book).toBeUndefined();
  expect(found(f.root!)).toEqual(["A hut here."]);
});

it("a drawing is written down also where its comments can't be read", async () => {
  const { f, raw } = await forge();
  vi.spyOn(near, "getItem").mockImplementation(() => { throw Error("closed"); });
  vi.spyOn(near, "key").mockImplementation(() => { throw Error("closed"); });
  await sun(f, 90);
  vi.restoreAllMocks();
  expect(raw.get("forge:last")).toBe(f.root);
});

it("a comment left on the empty map doesn't follow into the next world begun there", async () => {
  const kept = memory(), first = await forge(kept);
  const start = first.f.recipe(), empty = first.f.root!;
  await comment(first.f, "An island here.");
  await sun(first.f, 90);
  expect(found(first.f.root!)).toEqual(["An island here."]);
  // Another day, another world: every one of them begins on this same map.
  const { f } = await forge(kept);
  await f.load(start, "forge:");
  expect(f.root).toBe(empty);
  await sun(f, 200);
  expect(f.pen.book).toBeUndefined();
  expect(found(f.root!)).toEqual([]);
  expect(found(first.f.root!)).toEqual(["An island here."]);
});
