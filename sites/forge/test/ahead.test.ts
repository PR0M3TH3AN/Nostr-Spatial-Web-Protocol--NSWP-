import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { MeshJobs } from "../src/jobs.js";
import { groundAhead } from "../src/voxel/ahead.js";
import { newRecipe, normalize, type Stroke } from "../src/voxel/recipe.js";
import type { Tile } from "../src/voxel/residency.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";

const dug = (id: number, x = 0): Stroke => ({ id, op: "dig", radiusMm: 2500, pointsMm: [[x, 4000, 0]] });
const world = normalize({ ...newRecipe(7), edits: [dug(1), dug(2, 1500), dug(3, 3000)] });
const tiles = new Map<string, Tile>([-2, -1, 0, 1].map((cx) => [`${cx},0,0`, { x: cx * 8, z: 0, cy: 0, span: 8, edges: [.25, .25, .25, .25] }]));
const blank = (job: number, key: string): MeshAnswer => ({ job, key, mesh: null, fieldMs: 0, meshMs: 0, digest: null });

// Off for people today. These say how it works for the day it comes back.
beforeAll(() => { groundAhead.open = true; });
afterAll(() => { groundAhead.open = false; });

/** Helpers that answer only when told to. */
function helpers(count: number, visit = () => false) {
  const all: { sent: MeshJob[]; back(n?: number): void }[] = [];
  vi.stubGlobal("Worker", class {
    onmessage!: (e: { data: MeshAnswer }) => void;
    sent: MeshJob[] = [];
    constructor() { all.push(this); }
    postMessage(m: MeshJob) { this.sent.push(m); }
    back(n = -1) { const m = this.sent.at(n)!; for (const key of m.keys) this.onmessage({ data: blank(m.job, key) }); }
  });
  vi.stubGlobal("document", { baseURI: "https://forge.test/" });
  return { jobs: new MeshJobs(count, visit), all };
}

it("fills one piece at a time, only in helpers with nothing to do, and sends a world to one helper at a time", async () => {
  try {
    const { jobs, all } = helpers(2), [a, b] = all;
    jobs.ahead(world, tiles);
    expect([a!.sent.length, b!.sent.length]).toEqual([1, 0]);
    expect(a!.sent[0]).toMatchObject({ ahead: true, keys: ["-2,0,0"] });
    expect(a!.sent[0]!.recipe!.edits).toHaveLength(3);
    // The next look at the aim: the second one gets the world, the first is still busy.
    jobs.ahead(world, tiles);
    expect([a!.sent.length, b!.sent.map((m) => m.keys[0])]).toEqual([1, ["-1,0,0"]]);
    // Done, it goes on by itself, and needs no world any more. Each piece once.
    a!.back();
    expect([a!.sent[1]!.keys[0], a!.sent[1]!.recipe, a!.sent[1]!.revision]).toEqual(["0,0,0", undefined, a!.sent[0]!.revision]);
    a!.back(); jobs.ahead(world, tiles);
    expect(a!.sent).toHaveLength(2);
    // A stroke's pieces go to the same helpers with the same world. While they are owed, nothing is made ahead there.
    b!.back(0); b!.back();
    const more = new Map([...tiles, ["3,0,0", { x: 24, z: 0, cy: 0, span: 8, edges: [.25, .25, .25, .25] } as Tile]]), drawn = jobs.preview(world, dug(4), ["-1,0,0"], tiles);
    expect(b!.sent.at(-1)).toMatchObject({ preview: true, recipe: undefined });
    const was = b!.sent.length;
    jobs.ahead(world, more);
    expect(b!.sent).toHaveLength(was);
    b!.back();
    await expect(drawn).resolves.toHaveLength(1);
    await vi.waitFor(() => expect(b!.sent.at(-1)).toMatchObject({ ahead: true, keys: ["3,0,0"] }));
    // Nobody aims any more.
    jobs.ahead(); b!.back();
    expect(b!.sent).toHaveLength(was + 1);
  } finally { vi.unstubAllGlobals(); }
});

it("in a headset only one helper at a time makes pieces ahead, and the other goes on when it is done", () => {
  try {
    const { jobs, all } = helpers(2), [a, b] = all, aim = () => jobs.ahead(world, tiles, 1);
    aim(); aim(); aim();
    expect([a!.sent.length, b!.sent.length]).toEqual([1, 0]);
    // The other one hasn't heard of this world: it gets it at the next look, not in the same picture as the answer.
    a!.back();
    expect([a!.sent.length, b!.sent.length]).toEqual([2, 0]);
    a!.back(); aim();
    expect([a!.sent.length, b!.sent.map((m) => m.keys[0])]).toEqual([2, ["-1,0,0"]]);
  } finally { vi.unstubAllGlobals(); }
});

it("makes nothing ahead where nobody can sculpt", () => {
  try {
    const { jobs, all } = helpers(1, () => true);
    jobs.ahead(world, tiles);
    expect(all[0]!.sent).toEqual([]);
  } finally { vi.unstubAllGlobals(); }
});

it("a helper lets the hand's preview in between two finished pieces, and gives the same ground for both", async () => {
  const answers: MeshAnswer[] = [], self = { onmessage: undefined as unknown as (e: { data: MeshJob }) => Promise<void>, postMessage(a: MeshAnswer) { answers.push(a); } };
  vi.resetModules(); vi.stubGlobal("self", self);
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys()], patches = Object.fromEntries(tiles), next = { ...world, edits: [...world.edits, dug(4, 800)] };
    const alone = async (m: MeshJob) => { await self.onmessage({ data: m }); return answers.splice(0); };
    const finished = await alone({ job: 1, revision: 1, recipe: next, keys, patches }), shown = await alone({ job: 2, revision: 2, recipe: next, keys: ["0,0,0"], patches, tip: dug(5, 1000), preview: true });
    // A piece ahead, a finished stroke and its shore's heights are under way. Then the hand asks.
    const ahead = self.onmessage({ data: { job: 3, revision: 3, recipe: world, keys: ["-1,0,0", "0,0,0"], patches, ahead: true } });
    const end = self.onmessage({ data: { job: 4, revision: 4, recipe: next, keys, patches } });
    const read = self.onmessage({ data: { job: 5, revision: 4, keys: ["p"], places: { p: [500, 500] } } });
    const hand = self.onmessage({ data: { job: 6, revision: 4, keys: ["0,0,0"], patches, tip: dug(5, 1000), preview: true } });
    await Promise.all([ahead, end, read, hand]);
    const order = answers.filter((a) => a.job !== 3).map((a) => a.job);
    expect(answers.map((a) => a.error).filter(Boolean)).toEqual([]);
    expect(order.indexOf(6)).toBeLessThan(order.lastIndexOf(4));
    // What was asked first is still finished first.
    expect(order.indexOf(5)).toBeGreaterThan(order.lastIndexOf(4));
    const of = (job: number) => answers.filter((a) => a.job === job).map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]);
    expect(of(4)).toEqual(finished.map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]));
    expect(of(6)).toEqual(shown.map((a) => [a.key, a.mesh?.positions, a.mesh?.indices]));
    expect(of(6)[0]![1]).toBeTruthy();

    // Converting a stack of blocks for a tunnel must let the earlier stroke finish.
    answers.length = 0;
    const stack = [...keys, "2,0,0"];
    const wide = { job: 8, revision: 4, keys: stack, tip: dug(5, 1000), preview: true, checkpoint: world.edits.length };
    await Promise.all([
      self.onmessage({ data: { job: 7, revision: 4, keys, patches } }),
      self.onmessage({ data: wide }),
    ]);
    expect(answers.map(a=>a.job)).toEqual([...keys.map(()=>7), ...stack.map(()=>8)]);
    expect(answers.filter(a=>a.error)).toEqual([]);
    const together = of(8);
    answers.length = 0;
    await self.onmessage({data: wide});
    expect(of(8)).toEqual(together);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("asks again for a piece the hand had left, because it may have given way meanwhile", () => {
  try {
    const { jobs, all } = helpers(1), [a] = all, only = (key: string) => new Map([[key, tiles.get(key)!]]), asked = () => a!.sent.map((m) => m.keys[0]);
    jobs.ahead(world, only("0,0,0")); a!.back(); jobs.ahead(world, only("0,0,0"));
    expect(asked()).toEqual(["0,0,0"]);
    jobs.ahead(world, only("1,0,0")); a!.back(); jobs.ahead(world, only("0,0,0"));
    expect(asked()).toEqual(["0,0,0", "1,0,0", "0,0,0"]);
  } finally { vi.unstubAllGlobals(); }
});

it("the hand draws on another map while a stroke on the last one is still being finished: nothing of the old ground stays", async () => {
  const answers: MeshAnswer[] = [], self = { onmessage: undefined as unknown as (e: { data: MeshJob }) => Promise<void>, postMessage(a: MeshAnswer) { answers.push(a); } };
  vi.resetModules(); vi.stubGlobal("self", self);
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys()], patches = Object.fromEntries(tiles), on = (seed: number) => normalize({ ...newRecipe(seed), edits: [dug(1), dug(2, 1500), dug(3, 3000), dug(4, 800)] }), a = on(7), b = on(8);
    const ask = (m: MeshJob) => self.onmessage({ data: m });
    const old = ask({ job: 1, revision: 1, recipe: a, keys, patches });
    for (let i = 0; i < 400 && !answers.length; i++) await new Promise((go) => setTimeout(go, 0));
    const begun = answers.length;
    const hand = ask({ job: 2, revision: 2, recipe: b, keys: ["-2,0,0"], patches, tip: dug(5, 1000), preview: true });
    await Promise.all([old, hand]); answers.length = 0;
    await ask({ job: 3, revision: 2, keys, patches, tip: dug(5, 1000), preview: true }); const got = answers.splice(0);
    await ask({ job: 4, forget: true } as never);
    await ask({ job: 5, revision: 5, recipe: { ...b }, keys, patches, tip: dug(5, 1000), preview: true }); const want = answers.splice(0);
    const wrong = keys.filter((k) => { const p = (l: MeshAnswer[]) => l.find((m) => m.key === k)!.mesh?.positions; return JSON.stringify(p(got)) !== JSON.stringify(p(want)); });
    expect(begun).toBeLessThan(keys.length);
    expect(wrong).toEqual([]);
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("makes nothing ahead while it is off", () => {
  groundAhead.open = false;
  try {
    const { jobs, all } = helpers(2);
    jobs.ahead(world, tiles);
    expect(all.map((w) => w.sent.length)).toEqual([0, 0]);
  } finally { groundAhead.open = true; vi.unstubAllGlobals(); }
});

it("aiming a 5 m tunnel at a surface warms the matching solid blocks, then stops when cutting or finishing", async () => {
  (await import("../src/voxel/ahead.js")).groundAhead.open = true;
  const { Forge } = await import("../src/forge.js");
  const requests: (ReadonlyMap<string,Tile>|undefined)[] = [];
  const f = {
    lookedAhead:0, mode:"dig", radiusM:5, spherical:true, inXR:true, built:true,
    brush:{visible:true}, elevation:{}, pen:{}, blockout:{}, editBase:()=>world, toMm:()=>[3000,4000,3000],
    tiles:new Map([["surface",{...tiles.get("0,0,0")!,surface:true}]]),
    resting:{x:3000,y:4000,z:3000,since:0}, calm:{recipe:world,since:0},
    jobs:{ahead:(_:unknown, near?:ReadonlyMap<string,Tile>, most?:number)=>{
      if(near) expect(most).toBe(1);
      requests.push(near);
    }},
    stroke:false, pending:false,
  };
  const look = (now:number) => Forge.prototype["lookAhead"].call(f as unknown as Forge,now);
  look(900);
  expect(requests[0]?.get("0,0,0")).toMatchObject({cy:0,span:8});
  expect([...requests[0]!.values()].every(tile=>!tile.surface)).toBe(true);
  f.stroke=true;
  look(1100);
  f.stroke=false;
  look(1300);
  f.pending=true;
  look(1500);
  expect(requests.map(Boolean)).toEqual([true,false,true,false]);
  f.pending=false;
  f.toMm=()=>[3000,7000,3000];
  look(1700);
  expect(requests.at(-1)).toBeUndefined();
  look(1900);
  expect(requests.at(-1)?.size).toBeGreaterThan(0);
});

it("a tunnel batch needs no extra message turns when preloading is enabled", async () => {
  vi.resetModules();
  const posted: MeshAnswer[] = [];
  const self = { onmessage: undefined as unknown as (e:{data:MeshJob})=>Promise<void>, postMessage(a:MeshAnswer){ posted.push(a); } };
  vi.stubGlobal("self", self);
  const channel = vi.fn();
  const Channel = MessageChannel;
  vi.stubGlobal("MessageChannel", class extends Channel { constructor() { super(); channel(); } });
  try {
    (await import("../src/voxel/ahead.js")).groundAhead.open = true;
    await import("../src/voxel/worker.js");
    const keys = [...tiles.keys(), "2,0,0"];
    await self.onmessage({data:{job:1,recipe:world,keys,volumeCommit:true}});
    expect(posted.map(a=>a.key)).toEqual(keys);
    expect(posted.some(a=>a.error)).toBe(false);
    expect(channel).not.toHaveBeenCalled();
  } finally { vi.unstubAllGlobals(); vi.resetModules(); }
});

it("a preview that interrupts preparation leaves its block eligible at the next rest", () => {
  try {
    const { jobs, all }=helpers(1), worker=all[0]!;
    jobs.ahead(world,tiles);
    const first=worker.sent[0]!, key=first.keys[0]!;
    jobs.ahead();
    worker.onmessage({data:{...blank(first.job,key),interrupted:true}});
    expect(worker.sent).toHaveLength(1);
    jobs.ahead(world,tiles);
    expect(worker.sent[1]?.keys).toEqual([key]);
    worker.back();
    expect(worker.sent[2]?.keys).not.toEqual([key]);
  } finally { vi.unstubAllGlobals(); }
});
