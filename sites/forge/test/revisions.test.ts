import { afterEach, expect, it, onTestFinished, vi } from "vitest";
import * as THREE from "three";
import { checkArrival, defaultEntrance } from "../src/entities.js";
import { Forge } from "../src/forge.js";
import { original } from "../src/catalog.js";
import { Planting } from "../src/planting.js";
import { landscapeWriter } from "../src/landscape-writer.js";
import { FORMAT, newRecipe, normalize, stateRoot } from "../src/voxel/recipe.js";
import { prepareStroke } from "../src/voxel/stroke-job.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";

// Hold replies until a test explicitly releases them, including a stale preview.
const out: ((error?: string, empty?: boolean) => void)[] = [];
const preparations: ((error?: string) => Promise<void>)[] = [];
class ControlledWorker {
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys, repaint, prepare, recipe }: MeshJob) {
    // "Forget what you kept" asks for nothing back.
    if (!keys) return;
    if (prepare) {
      preparations.push(async error => {
        const prepared = error ? undefined : await prepareStroke(recipe!, prepare);
        this.onmessage({data: {job, key:keys[0], prepared, error, mesh:null, fieldMs:0, meshMs:0, digest:null}});
      });
      return;
    }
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
  preparations.length = out.length = 0;
  vi.unstubAllGlobals();
});

async function prepareNext() {
  expect(preparations).toHaveLength(1);
  await preparations.shift()!();
  // The worker answer passes through MeshJobs, then the commit continuation.
  await Promise.resolve();
}

function flush() {
  while (out.length) out.pop()!();
}

async function fixture(flat = false, wide = false) {
  const notes: {root: string; strokes: number; ready: boolean; saved: boolean; revision: number}[] = [];
  const storage = new Map<string,string>();
  vi.stubGlobal("Worker", ControlledWorker);
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  vi.stubGlobal("localStorage", { setItem: (key: string, text: string) => storage.set(key, text) });
  const scene = new THREE.Scene();
  const move = vi.fn((change: () => void) => change()), say=vi.fn();
  const f = new Forge({ scene, head:new THREE.Vector3(), editView: move, sign: () => new THREE.Sprite(), controls: { say, add() {} }, sound() {},
    note: (_: string, payload: typeof notes[number]) => notes.push(payload) } as unknown as WorldKit,
    wide ? normalize({...newRecipe(7,640),terrain:{heightMm:0}}) : flat ? normalize({seed:7, terrain:{heightMm:0}}) :
      normalize({ seed: 7, edits: [{ id: 1, op: "add", radiusMm: 1500, pointsMm: [[0,4000,0]] }] }));
  const load = f.build();
  flush();
  await load;
  const chunks = () => f.group.children.filter(o => o.name.startsWith("chunk ")).map(o => o.uuid).sort();
  return { f, storage, notes, chunks, move, say };
}

it("never reports the new stroke count with the old hash, even while undo is pending", async () => {
  const { f, notes } = await fixture();
  const before = await stateRoot(f.recipe());
  const undo = f.undo();
  f.note();
  const pending = notes.at(-1)!;
  await prepareNext();
  flush();
  await undo;
  expect(pending).toMatchObject({ root: before, strokes: 1 });
  expect(notes.at(-1)).toMatchObject({ strokes: 0, root: await stateRoot({ seed: 7 }) });
});

it("retains the entire previous mesh and history on one failed reply", async () => {
  const { f, chunks, storage } = await fixture();
  const before = chunks(), root = f.root;
  const undo = f.undo();
  await prepareNext();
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
  await prepareNext();
  flush();
  await vi.waitFor(() => expect(preparations).toHaveLength(1));
  await prepareNext();
  expect(out.length).toBeGreaterThan(0);
  flush();
  await Promise.all([undo, redo]);
  for (const n of notes) expect(n.root).toBe(n.strokes === 0 ? empty : original);
  expect(notes.at(-1)).toMatchObject({ ready: true, root: original, strokes: 1, revision: 3 });
  expect(storage.get("forge:last")).toBe(original);
});

it("restores a canceled preview and ignores its late answers, keeping redo", async () => {
  const { f, chunks } = await fixture();
  const undo = f.undo();
  await prepareNext();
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
  await prepareNext();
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
  await prepareNext();
  flush();
  await undo;
  const before = chunks(), root = f.root;
  f.mode = "add";
  f.begin(new THREE.Vector3(0, 4, 0), "mouse");
  flush();
  await vi.waitFor(() => expect(chunks()).not.toEqual(before));
  const commit = f.end();
  await prepareNext();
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
    await prepareNext();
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

it("weakens a stroke begun far away on foot, and holds one that runs off into the distance", async () => {
  const { f } = await fixture();
  const inside = f as unknown as { stroke: { s: { radiusMm: number; profile?: { height: number }; strength?: number; pointsMm: number[][] } } | null; localEye: THREE.Vector3 };
  inside.localEye.set(-30, 5.6, 0);
  const at = (x: number) => new THREE.Vector3(x, 4, 0);
  const begun = (x: number, set: () => void) => {
    set();
    expect(f.begin(at(x), "mouse")).toBe(true);
    const { radiusMm, profile, strength } = inside.stroke!.s;
    f.cancel();
    return { radiusMm, height: profile?.height, strength };
  };
  const raise = () => { f.mode = "add"; f.volume = false; f.radiusM = 4; f.profile.height = 1000; };
  const [near, far] = [begun(-26, raise), begun(18, raise)];
  expect(near).toMatchObject({ radiusMm: 4000, height: 1000 });
  expect(far.radiusMm).toBe(4000);
  expect(far.height).toBeCloseTo(250, -1);
  const ball = () => { f.mode = "dig"; f.volume = true; f.radiusM = 4; };
  expect([begun(-26, ball).radiusMm, Math.round(begun(18, ball).radiusMm / 100)]).toEqual([4000, 10]);
  const smooth = () => { f.mode = "smooth"; f.volume = false; f.strength = 3; };
  expect([begun(-26, smooth).strength, begun(18, smooth).strength]).toEqual([3, 1]);
  // A drag from one's feet to the far side of the map.
  raise();
  f.begin(at(-26), "mouse");
  for (let x = -25; x <= 28; x++) f.extend(at(x));
  const last = () => inside.stroke!.s.pointsMm.at(-1)![0]!;
  expect(last()).toBeGreaterThan(-9000);
  expect(last()).toBeLessThan(-5000);
  f.extend(at(-20));
  expect(last()).toBe(-20000);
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

it("coalesces broad 640 m previews, then saves and reverses the whole range as a single edit", async () => {
  const {f,storage,chunks}=await fixture(false,true);
  const initial=f.root, original=chunks();
  f.mode="add";
  f.view.active=true;
  f.group.scale.setScalar(.0017);
  f.showScale=false;
  f.radiusM=24;
  const jobs=vi.spyOn(ControlledWorker.prototype,"postMessage");
  expect(f.begin(new THREE.Vector3(-200,4,0),"mouse")).toBe(true);
  const first=jobs.mock.calls.length;
  expect(first).toBeGreaterThan(0);
  for(const [job] of jobs.mock.calls){
    expect(job.preview).toBe(true);
    for(const key of job.keys)expect(job.patches![key].span).toBeGreaterThan(8);
  }
  f.extend(new THREE.Vector3(-192,4,0));
  f.extend(new THREE.Vector3(-184,4,0));
  expect(jobs.mock.calls.length).toBe(first);
  flush();
  await vi.waitFor(()=>expect(jobs.mock.calls.length).toBeGreaterThan(first));
  expect(chunks()).not.toEqual(original);
  expect(f.root).toBe(initial);
  expect(f.strokes).toBe(0);
  f.cancel();
  flush();
  await Promise.resolve();
  expect(chunks()).toEqual(original);
  expect(f.begin(new THREE.Vector3(-200,4,0),"mouse")).toBe(true);
  for(let i=-192;i<=200;i+=8)f.extend(new THREE.Vector3(i,4,0));
  const finish=f.end();
  await prepareNext();
  flush();
  await finish;
  expect(f.recipe().edits[0].pointsMm).toEqual([[-200000,4000,0],[200000,4000,0]]);
  const saved=f.root;
  expect(saved).toBe(await stateRoot(f.recipe()));
  expect(storage.get("forge:last")).toBe(saved);
  const undo=f.undo();
  await prepareNext();
  flush();
  await undo;
  expect(f.root).toBe(initial);
  const redo=f.redo();
  await prepareNext();
  flush();
  await redo;
  expect(f.root).toBe(saved);
  jobs.mockRestore();
});

it("refuses oversized stamps before meshing and finishes an overlong drag at its last valid point", async () => {
  const {f,say}=await fixture(false,true);
  f.mode="add";
  f.view.active=true;
  f.showScale=false;
  vi.spyOn(f,"brushPitch","get").mockReturnValue(undefined); // Full resolution still observes the original guard.
  f.radiusM=500;
  expect(f.begin(new THREE.Vector3(0,4,0),"mouse")).toBe(false);
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/smaller radius/));
  expect(out).toHaveLength(0);
  expect(f.ready).toBe(true);
  f.radiusM=180;
  expect(f.begin(new THREE.Vector3(0,4,0),"mouse")).toBe(true);
  f.extend(new THREE.Vector3(46,4,0));
  expect(say).toHaveBeenCalledWith(expect.stringMatching(/Stopped at the sculpting limit/));
  await prepareNext();
  flush();
  await vi.waitFor(()=>expect(f.ready).toBe(true));
  expect(f.recipe().edits[0].pointsMm).toEqual([[0,4000,0]]);
});

it("resizes around existing content and preserves redo across map and layout changes", async () => {
  const {f,storage}=await fixture();
  const original=f.root;
  const enlarge=f.resizeMap(320); flush();
  expect(await enlarge).toBe(true);
  const wide=f.root;
  expect(f.view.side).toBe(320);
  expect(f.blockout.halfExtent).toBe(160000);
  expect(storage.get("forge:last")).toBe(wide);
  const change=f.change({...f.blockout.state,fill:89}); flush(); await change;
  const filled=f.root;
  const enlargeAgain=f.resizeMap(640); flush(); expect(await enlargeAgain).toBe(true);
  const large=f.root;
  for(const root of [filled,wide,original]){
    const undo=f.undo();flush();await undo;
    expect(f.root).toBe(root);
  }
  for(const root of [wide,filled,large]){
    const redo=f.redo();flush();await redo;
    expect(f.root).toBe(root);
  }
  expect(f.view.side).toBe(640);
  expect(f.recipe().edits).toHaveLength(1);
  const fail=f.resizeMap(64);out.pop()!("failed");flush();expect(await fail).toBe(false);
  expect(f.root).toBe(large);
  expect(f.view.side).toBe(640);
});

it("keeps a failed preparation out of the mesh queue and the next saved history", async () => {
  const { f, storage, chunks } = await fixture();
  const before = chunks(), root = f.root;
  const undo = f.undo();
  await preparations.shift()!("Invalid stroke");
  await undo;
  expect(out).toHaveLength(0);
  expect(chunks()).toEqual(before);
  expect(storage.get("forge:last")).toBe(root);
  expect(f.ready).toBe(true);
  expect(f.root).toBe(root);
  const retry = f.undo();
  await prepareNext();
  flush();
  await retry;
  expect(f.root).toBe(await stateRoot({seed:7}));
});

it("accepts a second press during preparation, then commits both in order", async () => {
  const {f, storage} = await fixture(true);
  f.mode = "add";
  const stamp = (x:number) => {
    expect(f.begin(new THREE.Vector3(x,4,0), "mouse")).toBe(true);
    return f.end();
  };
  const first = stamp(-4), second = stamp(4);
  expect(f.strokes).toBe(0);
  await prepareNext();
  flush();
  await vi.waitFor(() => expect(preparations).toHaveLength(1));
  expect(f.strokes).toBe(1);
  await prepareNext();
  flush();
  await Promise.all([first,second]);
  expect(f.recipe().edits.map(s=>s.pointsMm[0][0])).toEqual([-4000,4000]);
  expect(storage.get("forge:last")).toBe(await stateRoot(f.recipe()));
});

it("keeps bends across a 640 m world with a 21.75 m Raise brush at 1:236",async()=>{
  const {f,storage}=await fixture(false,true);
  const initial=f.root;
  f.mode="add";
  f.view.active=true;
  f.group.scale.setScalar(1/236);
  f.showScale=false;
  f.radiusM=21.75;
  f.profile.height=1450;
  expect(f.begin(new THREE.Vector3(-200,4,0),"mouse")).toBe(true);
  for(let i=1;i<=50;i++)f.extend(new THREE.Vector3(-200+8*i,4,3*(i%2)));
  const finish=f.end();
  await prepareNext();
  flush();
  await finish;
  expect(f.recipe().edits[0].pointsMm).toHaveLength(51);
  expect(storage.get("forge:last")).toBe(await stateRoot(f.recipe()));
  const undo=f.undo();
  await prepareNext();
  flush();
  await undo;
  expect(f.root).toBe(initial);
});

it("only a previewed Raise may draw before its plants are installed, never Undo or Redo",async()=>{
  const {f}=await fixture(false,true);
  f.mode="add";
  f.view.active=true;
  f.showScale=false;
  expect(f.begin(new THREE.Vector3(0,4,0),"mouse")).toBe(true);
  flush();
  const restore=vi.spyOn(f.blockout.planting,"restore");
  const refresh=f.blockout.refreshStroke.bind(f.blockout);
  const steps:{deferred:boolean;restored:boolean}[]=[];
  vi.spyOn(f.blockout,"refreshStroke").mockImplementation((...args)=>{
    steps.push({deferred:!!args[5],restored:restore.mock.calls.length>0});
    return refresh(...args);
  });
  for(const action of ["end","undo","redo"] as const){
    restore.mockClear();
    const pending=f[action]();
    await prepareNext();flush();await pending;
  }
  expect(steps.map(s=>s.deferred)).toEqual([true,false,false]);
  expect(steps.slice(1).every(s=>s.restored)).toBe(true);
});

it("commits a map-scale lift, picks below its extended sky and reverses the frame format with Undo",async()=>{
  const {f,say}=await fixture(false,true);
  const root=f.root;
  f.mode="add";
  f.view.active=true;
  f.showScale=false;
  f.radiusM=320;
  f.profile.height=100000;
  expect(f.begin(new THREE.Vector3(0,4,0),"mouse")).toBe(true);
  flush();
  const commit=f.end();
  await prepareNext();flush();await commit;
  const raised=f.recipe();
  expect(raised.format,JSON.stringify(say.mock.calls)).toBe(5);
  expect(raised.edits.at(-1)?.profile?.pitchMm).toBe(8000);
  expect(await stateRoot(raised)).toEqual(f.root);
  f.group.updateMatrixWorld();
  const origin=f.group.localToWorld(new THREE.Vector3(0,380,0));
  expect(f.hit(origin,new THREE.Vector3(0,-1,0))?.y).toBeCloseTo(104,2);
  const undo=f.undo();
  await prepareNext();flush();await undo;
  expect(f.root).toEqual(root);
  expect(f.recipe().boundsMm[4]).toBe(24000);
  const redo=f.redo();
  await prepareNext();flush();await redo;
  expect(f.root).toEqual(await stateRoot(raised));
});

it("accepts a map-wide Smooth from the controller, saves it, and restores both revisions",async()=>{
  const {f,storage}=await fixture(false,true);
  f.mode="smooth";
  f.view.active=true;
  f.group.scale.setScalar(.002);
  f.showScale=false;
  f.radiusM=320;
  const start=f.root;
  expect(f.begin(new THREE.Vector3(0,4,0),0)).toBe(true);
  const finish=f.end();
  await prepareNext();
  flush();
  await finish;
  const saved=await stateRoot(f.recipe());
  expect(f.recipe().edits[0]).toMatchObject({op:"smooth",radiusMm:320000});
  expect(saved).not.toBe(start);
  expect(storage.get("forge:last")).toBe(saved);
  const undo=f.undo();
  await prepareNext();
  flush();
  await undo;
  expect(f.root).toBe(start);
  const redo=f.redo();
  await prepareNext();
  flush();
  await redo;
  expect(f.root).toBe(saved);
});

it("undo and redo retain the exact surface sampled on a controller press",async()=>{
  landscapeWriter.open=true; // This release only reads such a stroke.
  onTestFinished(()=>{landscapeWriter.open=false;});
  const {f,storage}=await fixture();
  const before=f.root;
  f.mode="smooth"; f.radiusM=2;
  expect(f.begin(new THREE.Vector3(0,5.5,0),0)).toBe(true);
  const finish=f.end(); await prepareNext(); flush(); await finish;
  expect(f.recipe().edits.at(-1)!.skin).toBeDefined();
  const after=await stateRoot(f.recipe());
  expect(storage.get("forge:last")).toBe(after);
  const undo=f.undo(); await prepareNext();flush();await undo;
  expect(f.root).toBe(before);
  const redo=f.redo(); await prepareNext();flush();await redo;
  expect(f.root).toBe(after);
});

it("follows a slow downhill walk without turning stationary headset jitter into steps", async () => {
  const { f } = await fixture(true);
  f.published = true;
  const dt = 1 / 72;
  const head = new THREE.Vector3(0, 1.6, 0);
  const start = f.groundOffset;
  const floor = vi.spyOn(f, "footing").mockImplementation((_r, x) => start - x / 2);
  const frame = (x: number) => f.follow(head.setX(x), dt);
  frame(0);
  for (let i = 0; i < 72; i++) frame(Math.sin(i * .1) * .003);
  expect(floor).not.toHaveBeenCalled();
  // A metre in four seconds, then stop. Only the terrain should move.
  for (let i = 1; i <= 288; i++) frame(i / 288);
  const samples = floor.mock.calls.length;
  for (let i = 0; i < 72; i++) frame(1);
  expect(f.groundOffset).toBeCloseTo(start - .5, 1);
  expect(samples).toBeGreaterThan(0);
  expect(samples).toBeLessThan(100);
  expect(floor).toHaveBeenCalledTimes(samples);
  expect(head.toArray()).toEqual([1, 1.6, 0]);
  expect(f.respawns).toBe(0);
});

it.each(["tree", "grove"])("rejects a spawn inside a %s and recovers at a clear spot", async kind => {
  const { f, move } = await fixture(true);
  const ground = () => f.recipe().terrain.baseMm;
  f.blockout.soil = ground;
  expect(f.checkEntrance().ok).toBe(true);
  const trees = kind === "tree" ? f.blockout.planting : new Planting(f.group, f.blockout.wind);
  if (kind === "grove") Object.assign(f, { woods: [trees] });
  trees.apply([{kind:"pine", x:0, z:4200}], ground, original, () => true);
  expect(f.canStand(0, 4)).toBe(false);
  const status = f.checkEntrance();
  expect(status.spots[0].issue).toBeTruthy();
  expect(status.count).toBeGreaterThan(0);
  f.arrivePublished(true);
  const firstFree = status.spots.find(p => !p.issue)!;
  expect(move).toHaveBeenCalledWith(expect.any(Function), [firstFree.x/1000, firstFree.z/1000], 0, expect.any(Object));
  expect(f.canStand(firstFree.x/1000, firstFree.z/1000)).toBe(true);
});

it.each([false, true])("holds artificial steps through initial shader preparation (streamed %s)", async streamed => {
  const { f } = await fixture(true);
  f.published = true;
  const covered = vi.fn(() => true);
  if (streamed) Object.assign(f, { stream: { covered } });
  Object.assign(f, { built: false, opening: true });
  expect(f.canStand(0, 4)).toBe(false);
  Object.assign(f, { built: true });
  expect(f.canStand(0, 4)).toBe(false);
  Object.assign(f, { opening: false });
  expect(f.canStand(0, 4)).toBe(true);
  if (streamed) {
    covered.mockReturnValue(false);
    expect(f.canStand(0, 4)).toBe(false);
  }
});

it("a file of our own site from a newer Forge is refused with what to do about it, as a save is", async () => {
  const { opening } = await import("../src/opening.js"), sent = JSON.stringify({ ...newRecipe(1), format: FORMAT + 1 }), was = globalThis.fetch;
  globalThis.fetch = (async () => new Response(sent)) as typeof fetch;
  try {
    const o = await opening(new URL("https://forge.test/?recipe=/later.json"));
    expect([o.from, o.refused]).toEqual(["recovery", "1 world was made with a newer Forge. Reload this page to open it. Showing a temporary landscape."]);
  } finally {
    globalThis.fetch = was;
  }
});
