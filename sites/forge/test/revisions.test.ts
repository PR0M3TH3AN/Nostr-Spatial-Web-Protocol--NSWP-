import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { checkArrival, defaultEntrance } from "../src/entities.js";
import { Forge } from "../src/forge.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";

// Hold replies until a test explicitly releases them, including a stale preview.
const out: ((error?: string, empty?: boolean) => void)[] = [];
class ControlledWorker {
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys,repaint }: MeshJob) {
    for (const key of keys) out.push((error, empty) => {
      if(repaint){
        const weights=new Uint8Array(repaint[key].positions.length/3*8);
        weights[1]=255;
        this.onmessage({data:{job,key,weights,mesh:null,fieldMs:0,meshMs:0,digest:null,error}});
        return;
      }
      const points = new Float32Array([0,0,0, 0,0,1, 1,0,0]);
      this.onmessage({ data: { job, key, fieldMs: 1, meshMs: 1, digest: null, error,
        mesh: error || empty ? null : { positions: points, normals: points, wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0,1,2]) } } });
    });
  }
}

afterEach(() => {
  out.length = 0;
  vi.unstubAllGlobals();
});

function flush() {
  while (out.length) out.pop()!();
}

async function fixture(flat = false) {
  const notes: {root: string; strokes: number; ready: boolean; saved: boolean; revision: number}[] = [];
  const storage = new Map<string,string>();
  vi.stubGlobal("Worker", ControlledWorker);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem: (key: string, text: string) => storage.set(key, text) });
  const scene = new THREE.Scene();
  const move = vi.fn((change: () => void) => change());
  const f = new Forge({ scene, editView: move, sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {},
    note: (_: string, payload: typeof notes[number]) => notes.push(payload) } as unknown as WorldKit,
    flat ? normalize({seed:7, terrain:{heightMm:0}}) :
      normalize({ seed: 7, edits: [{ id: 1, op: "add", radiusMm: 1500, pointsMm: [[0,4000,0]] }] }));
  const load = f.build();
  flush();
  await load;
  const chunks = () => f.group.children.filter(o => o.name.startsWith("chunk ")).map(o => o.uuid).sort();
  return { f, storage, notes, chunks, move };
}

it("never reports the new stroke count with the old hash, even while undo is pending", async () => {
  const { f, notes } = await fixture();
  const before = await stateRoot(f.recipe());
  const undo = f.undo();
  f.note();
  const pending = notes.at(-1)!;
  flush();
  await undo;
  expect(pending).toMatchObject({ root: before, strokes: 1 });
  expect(notes.at(-1)).toMatchObject({ strokes: 0, root: await stateRoot({ seed: 7 }) });
});

it("retains the entire previous mesh and history on one failed reply", async () => {
  const { f, chunks, storage } = await fixture();
  const before = chunks(), root = f.root;
  const undo = f.undo();
  out.pop()!();
  const partial = chunks();
  out.pop()!("mesh failed");
  flush();
  await undo;
  expect(partial).toEqual(before);
  expect(chunks()).toEqual(before);
  expect(f.root).toBe(root);
  expect(f.strokes).toBe(1);
  expect(storage.get("forge:last")).toBe(root);
});

it("queues rapid history changes and publishes a consistent snapshot at every step", async () => {
  const { f, notes, storage } = await fixture();
  const original = f.root;
  const empty = await stateRoot({ seed: 7 });
  const undo = f.undo(), redo = f.redo();
  expect(notes.at(-1)?.ready).toBe(false);
  flush();
  await vi.waitFor(() => expect(out.length).toBeGreaterThan(0));
  flush();
  await Promise.all([undo, redo]);
  for (const n of notes) expect(n.root).toBe(n.strokes === 0 ? empty : original);
  expect(notes.at(-1)).toMatchObject({ ready: true, root: original, strokes: 1, revision: 3 });
  expect(storage.get("forge:last")).toBe(original);
});

it("restores a canceled preview and ignores its late answers, keeping redo", async () => {
  const { f, chunks } = await fixture();
  const undo = f.undo();
  flush();
  await undo;
  const before = chunks();
  f.mode = "dig";
  f.begin(new THREE.Vector3(0, 4, 0), "mouse");
  flush();
  await vi.waitFor(() => expect(chunks()).not.toEqual(before));
  f.cancel();
  expect(chunks()).toEqual(before);
  f.begin(new THREE.Vector3(0, 4, 0), "mouse");
  expect(out.length).toBeGreaterThan(0);
  f.cancel();
  flush();
  await Promise.resolve();
  expect(chunks()).toEqual(before);
  expect(f.canRedo).toBe(true);
});

it("removes geometry for a successful empty result, reports a quota failure and keeps the previous saved root", async () => {
  const { f, notes, storage, chunks } = await fixture();
  const saved = f.root;
  const count = chunks().length;
  vi.stubGlobal("localStorage", { setItem() { throw new Error("quota"); } });
  const undo = f.undo();
  out.pop()!(undefined, true);
  flush();
  await undo;
  expect(chunks()).toHaveLength(count - 1);
  expect(notes.at(-1)).toMatchObject({ saved: false, ready: true, strokes: 0 });
  expect(f.root).not.toBe(saved);
  expect(storage.get("forge:last")).toBe(saved);
});

it("rejects failed commits without losing the previous geometry, redo branch or root", async () => {
  const { f, chunks } = await fixture();
  const undo = f.undo();
  flush();
  await undo;
  const before = chunks(), root = f.root;
  f.mode = "add";
  f.begin(new THREE.Vector3(0, 4, 0), "mouse");
  flush();
  await vi.waitFor(() => expect(chunks()).not.toEqual(before));
  const commit = f.end();
  out.pop()!("bad chunk");
  flush();
  await commit;
  expect(chunks()).toEqual(before);
  expect(f.canRedo).toBe(true);
  expect(f.root).toBe(root);
});

it("keeps a stable number of live meshes through 100 reversals", async () => {
  const { f, chunks } = await fixture();
  const count = chunks().length;
  for (let i = 0; i < 100; i++) {
    const step = i % 2 ? f.redo() : f.undo();
    flush();
    await step;
    expect(chunks()).toHaveLength(count);
  }
});

it("verifies the last-used save and leaves it untouched on a failed open", async () => {
  const { opening } = await import("../src/opening.js");
  const { f, storage } = await fixture();
  const root = f.root!;
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: vi.fn() });
  const here = new URL("https://forge.test/");
  expect((await opening(here)).from).toBe("new");
  expect((await opening(here)).recipe.terrain.heightMm).toBe(0);
  const resume=new URL("?resume=1",here);
  expect((await opening(resume)).from).toBe("last");
  storage.set("forge:" + root, JSON.stringify({ seed: 5 }));
  const fallback = await opening(resume);
  expect(fallback.from).toBe("recovery");
  expect((await opening(new URL("?root=" + root, here))).from).toBe("recovery");
  const build = f.build(false);
  flush();
  await build;
  expect(localStorage.setItem).not.toHaveBeenCalled();
});

it.each(["volume","surface"])("keeps a %s preview from moving or burying the visitor", async (kind) => {
  const { f, chunks } = await fixture(kind === "surface");
  const before = chunks();
  f.follow(new THREE.Vector3(0, 1.6, 0), 0.01);
  const y = 1.6 + f.groundOffset;
  f.mode = "add";
  // A volume can be stamped directly at eye height. A surface brush
  // needs to start on the floor and lift that floor up to the eye.
  f.volume = kind === "volume";
  if (!f.volume) {
    f.radiusM = 4;
    f.profile.height = 1700;
  }
  expect(f.begin(new THREE.Vector3(0, f.volume ? y : y-1.6, 0), "mouse")).toBe(true);
  flush();
  await Promise.resolve();
  f.follow(new THREE.Vector3(0, 1.6, 0), 0.01);
  expect(chunks()).toEqual(before);
  expect(f.respawns).toBe(0);
  f.cancel();
});

it("keeps entrance tests strict and recovers visitors without editing the saved world", async () => {
  const { f, move, notes, storage } = await fixture();
  const root = f.root;
  const support = { height: () => 4000, water: () => 0, clear: () => false };
  const bad = checkArrival(defaultEntrance, support);
  const good = checkArrival(defaultEntrance, { ...support, clear: () => true });
  const checks = vi.spyOn(f, "checkEntrance").mockReturnValue(bad);
  f.testEntrance();
  expect(move).not.toHaveBeenCalled();
  checks.mockReturnValueOnce(bad).mockReturnValueOnce(good);
  f.arrivePublished(true);
  expect(move).toHaveBeenCalledWith(expect.any(Function), [0, 4], 0, expect.objectContaining({ position: [0, 0, 4] }));
  expect(notes).toContainEqual({ reason: bad.message, x: 0, z: 4000 });
  expect(f.exploring).toBe(true);
  expect(storage.get("forge:last")).toBe(root);
  expect(await stateRoot(f.recipe())).toBe(root);
  move.mockClear();
  f.arrivePublished(true);
  expect(move).not.toHaveBeenCalled();
  expect(notes).toContainEqual({ reason: bad.message, unavailable: true });
});

it("keeps the same geometry and baked relief for surface-only paint, including a failed reply",async()=>{
  const {f,chunks}=await fixture(true);
  const before=chunks(), bytes=f.stats.bytes;
  const m=f.group.children.find(o=>o.name==="chunk 0,0,0") as THREE.Mesh;
  const data=(m.geometry.getAttribute("landLayers") as THREE.InterleavedBufferAttribute).data.array;
  data[6]=83;
  const next={...f.blockout.state,marks:[{kind:"soil" as const,radius:1000,softness:65,facing:[2],points:[[0,0,4000] as [number,number,number]]}]};
  const failed=f.change(next);
  out.pop()!("test error");
  flush();
  await failed;
  expect(data[1]).toBe(0);
  const good=f.change(next);
  flush();
  await good;
  expect(data[1]).toBe(255);
  expect(data[6]).toBe(83);
  expect(f.stats.bytes).toBe(bytes);
  expect(chunks()).toEqual(before);
  expect(f.blockout.plan).toBeUndefined();
});

it("removes terrain and its collision without discarding edits, then restores them on undo", async () => {
  const { f, chunks } = await fixture();
  const edits = f.recipe().edits, count = chunks().length;
  expect(count).toBeGreaterThan(0);
  await f.change({ ...f.blockout.state, motion: { gravity:0, buoyancy:100, swim:false, ground:false } });
  expect(chunks()).toHaveLength(0);
  expect(f.groundBelow(f.recipe(),0,0,10)).toBeNull();
  expect(f.checkEntrance().ok).toBe(true);
  expect(f.recipe().edits).toEqual(edits);
  const undo = f.undo();
  flush();
  await undo;
  expect(chunks()).toHaveLength(count);
  expect(f.groundBelow(f.recipe(),0,0,10)).toBeGreaterThan(3);
});

it("uses station floors for walking, with no inherited terrain under the deck", async () => {
  const { f } = await fixture();
  await f.change({ ...f.blockout.state, motion: { gravity:16, buoyancy:100, swim:false, ground:false },
    blocks:[{ type:"floor", finish:"gray", x:-4500, z:-500, w:9000, d:9000, h:200, y:1000, thickness:100 }] });
  expect(f.checkEntrance().ok).toBe(true);
  expect(f.groundBelow(f.recipe(),0,4,10)).toBeCloseTo(1.2);
  expect(f.groundBelow(f.recipe(),10,4,10)).toBeNull();
  expect(f.canStand(10,4)).toBe(false);
});
