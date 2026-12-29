import {afterEach,expect,it,vi} from "vitest";
import * as THREE from "three";
import {Forge} from "../src/forge.js";
import {ChrLevel} from "../src/character-level.js";
import {AgentWorkshop} from "../src/workshop.js";
import {normalize} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";
import {memory} from "./device-memory.js";
import type {MeshAnswer, MeshJob} from "../src/voxel/worker.js";
import type {WorldKit} from "../../shared/world.js";

vi.hoisted(()=>vi.stubGlobal("__forgeCast",true));
class Answering {
  constructor(url:URL) {
    // Plant cards use the inline fallback on a page without a painter worker.
    if (String(url).endsWith("plant-card-worker.js")) throw Error("No painter worker");
  }
  onmessage!: (event: { data: MeshAnswer }) => void;
  postMessage({ job, keys }: MeshJob) {
    // Told to give back what it keeps: no answer comes to that.
    if (!keys) return;
    const points = new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0]);
    for (const key of keys) queueMicrotask(() => this.onmessage({ data: { job, key, fieldMs: 0, meshMs: 0, digest: null,
      mesh: { positions: points.slice(), normals: points.slice(), wear: new Uint8Array(3), paint: new Uint8Array(24), worn: false, indices: new Uint32Array([0, 1, 2]) } } }));
  }
}
afterEach(() => vi.unstubAllGlobals());

it("Forge orders local invitations with edits on disk, without rewriting a level to invite",async()=>{
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Answering);
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : () => pen, set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const kit = { audio: { context: { state: "suspended" } }, scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {} }, sound() {}, note() {} } as unknown as WorldKit;
  const dog={id:1,who:"dog",mode:"follow",x:-3000,y:0,z:0,size:100,ring:3000,turn:0};
  const f=new Forge(kit,normalize({seed:7,terrain:{baseMm:0,heightMm:0},studio:{...studio(),cast:[dog]}}));
  await f.build(true);
  const cast=f.cast=new ChrLevel(kit,f);
  const workshop=new AgentWorkshop(f.workshopPage()),tag=workshop.author({name:"Builder",kind:"agent"});
  let id=0;
  const change=async(values:object)=>{
    const reply=await workshop.run(tag,"cast",{id:"step-"+ ++id,steps:[{do:"change",character:1,...values}]});
    expect(reply).toMatchObject({ok:true});
  };
  const state=()=>[f.recipe().studio!.cast![0].size,cast.followed(1)];
  await change({size:125});
  const root=f.root,recipe=f.recipe(),kept=[...raw];
  await change({mode:"follow"});
  expect(state()).toEqual([125,true]);
  expect(f.recipe()).toBe(recipe);
  expect([...raw]).toEqual(kept);
  await f.undo();
  expect(state()).toEqual([125,false]);
  expect(f.root).toBe(root);
  await f.undo();
  expect(state()).toEqual([100,false]);
  await f.redo();await f.redo();
  expect(state()).toEqual([125,true]);
  await change({size:150,mode:"stay"});
  expect(state()).toEqual([150,false]);
  await f.undo();
  expect(state()).toEqual([125,true]);
  await f.redo();
  expect(state()).toEqual([150,false]);
},15000);
