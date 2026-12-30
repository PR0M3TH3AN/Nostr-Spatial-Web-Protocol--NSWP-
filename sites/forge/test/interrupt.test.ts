import { afterEach, expect, it, vi } from "vitest";
import * as THREE from "three";
import { device } from "../src/device.js";
import { Forge } from "../src/forge.js";
import { normalize, stateRoot } from "../src/voxel/recipe.js";
import type { MeshAnswer, MeshJob } from "../src/voxel/worker.js";
import type { WorldKit } from "../../shared/world.js";
import { memory } from "./device-memory.js";

// The Forge itself, without a screen: what the workshop builds goes the same way as a change by hand.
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

async function forge(drawing:unknown={ seed: 7, terrain: { heightMm: 0 } }, mode: "normal" | "tour" | "saved-tour" = "normal") {
  const { raw, store } = memory();
  vi.stubGlobal("Worker", Answering);
  const pen: object = new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 10 }) : () => pen, set: () => true });
  vi.stubGlobal("document", { baseURI: "https://forge.test/", createElement: () => ({ width: 1, height: 1, style: {}, getContext: () => pen }) });
  vi.stubGlobal("localStorage", store);
  const f = new Forge({ audio: { context: { state: "suspended" } }, scene: new THREE.Scene(), head: new THREE.Vector3(), editView: (c: () => void) => c(), sign: () => new THREE.Sprite(), controls: { say() {}, add() {}, means(){return {done(){}}}, signal(){} }, sound() {}, note() {} } as unknown as WorldKit,
    mode === "normal" ? normalize(drawing) : drawing as ReturnType<typeof normalize>);
  const g=f as any
  // Use the worker's real height tiles where the hand draws. The rest is the workshop test's dummy mesh.
  g.jobs.preview=async(base:any,tip:any,keys:string[],tiles:Map<string,any>)=>keys.map(key=>{
    const m=hillGrid({...base,edits:[...base.edits,tip]},tiles.get(key))
    return {key,job:1,fieldMs:0,meshMs:0,digest:null,mesh:{...m,paint:new Uint8Array(8*m.positions.length/3),worn:false,fullCount:m.indices.length}}
  })
  const run=g.jobs.run.bind(g.jobs)
  g.jobs.run=async(...args:any[])=>{
    const answers=await run(...args)
    for(const a of answers){
      const tile=args[6]?.get(a.key)
      if(tile?.x===0 && tile?.z===0){
        const m=hillGrid(args[0],tile)
        a.mesh={...m,paint:new Uint8Array(8*m.positions.length/3),worn:false,fullCount:m.indices.length}
      }
    }
    return answers
  }
  g.jobs.prepare=prepareStroke
  g.jobs.shore=async()=>undefined
  g.jobs.heights=async(r:any,places:number[])=>{
    const top=fieldReader(r).top, h=new Map()
    for(let i=0;i<places.length;i+=2)h.set(places[i]*1048576+places[i+1],top(places[i],places[i+1])??0)
    return h
  }
  expect(await f.build()).toBe(true)
  return {f,g,raw}
}
import {hillGrid} from "../src/voxel/residency.js"
import {newRecipe} from "../src/voxel/recipe.js"
import {prepareStroke} from "../src/voxel/stroke-job.js"
import {fieldReader} from "../src/voxel/field.js"
import {studio} from "../src/voxel/studio.js"
afterEach(()=>vi.restoreAllMocks())
it.each(["undo second","keep both","undo first","cancel second","early","after scatter","hold then cancel","hold then release","undo then hold","late reply"])("%s while the first plant install waits",async action=>{
  const r=newRecipe(7,320)
  r.terrain.heightMm=0;r.terrain.baseMm=4000
  r.studio={...studio(),sea:-4000,plants:[{kind:"grass",x:2000,z:2000},{kind:"grass",x:5000,z:2000}],
    ...(action==="after scatter"?{sea:4200}:{})}
  const {f,g,raw}=await forge(r)
  const undoSecond=["undo second","early","after scatter","undo then hold","late reply"].includes(action)
  const write=vi.spyOn(device,"write"), prepare=vi.spyOn(g.jobs,"prepare"), mesh=vi.spyOn(g.jobs,"run")
  const preview=vi.spyOn(g.jobs,"preview")
  let deliver!:()=>void, held: number | undefined
  const hidden:THREE.Mesh[]=[]
  g.renderer={xr:{isPresenting:action==="after scatter"}}
  f.setMode("add")
  let time=performance.now(),phase=0,ran=false
  vi.spyOn(performance,"now").mockImplementation(()=>time+=12)
  const pending:Promise<unknown>[]=[]
  const scatter=vi.spyOn(g.blockout,"prepareSwap")
  const between=g.betweenPictures.bind(g)
  const during=async()=>{
    expect(f.unfinished).toBe(true)
    expect(()=>f.snapshot()).toThrow("Finish sculpting")
    if(action==="after scatter")expect(scatter).toHaveBeenCalledOnce()
    ran=true
    expect(f.ready).toBe(false)
    await expect(f.load(newRecipe(3),"forge:")).rejects.toThrow("Finish sculpting")
    f.explore(true);expect(f.playing).toBe(false)
    if(action==="undo first"){pending.push(f.undo());return}
    if(action==="late reply"){
      const normal=g.jobs.preview
      const gate=new Promise<void>(resolve=>{deliver=resolve})
      g.jobs.preview=async(...args:unknown[])=>{
        const ready=await normal(...args)
        await gate
        return ready
      }
    }
    expect(f.begin(new THREE.Vector3(5,4,2),f.inXR?0:"mouse")).toBe(true)
    await new Promise(done=>setTimeout(done,10))
    if(action!=="late reply"){
      expect(g.previews.size).toBeGreaterThan(0)
      if(undoSecond){
        for(const key of g.previews.keys()){
          const original=g.meshes.get(g.over.get(key)??key)
          if(original && !original.visible)hidden.push(original)
        }
        expect(hidden.length).toBeGreaterThan(0)
      }
    }
    if(action.startsWith("hold"))return
    if(action==="cancel second"){f.cancel();return}
    pending.push(f.end())
    if(undoSecond)pending.push(f.undo())
    if(action==="undo then hold"){
      expect(f.begin(new THREE.Vector3(18,4,2),"mouse")).toBe(true)
      await new Promise(done=>setTimeout(done,0))
      held=g.blockout.soil(18000,2000)
      expect(held).toBeGreaterThan(4000)
    }
  }
  // Leave the real betweenPictures promise in control. No render loop in Node, so it uses the normal hidden-page timeout.
  let injected:Promise<void>|undefined
  g.betweenPictures=()=>{
    const pause=between()
    if(++phase===(action==="early"?1:action==="after scatter"?3:2)){
      let resumed=false
      void pause.then(()=>resumed=true)
      injected=new Promise<void>(resolve=>setTimeout(resolve,0)).then(during).then(()=>expect(resumed).toBe(false))
      void injected.catch(()=>{})
    }
    return pause
  }
  expect(f.begin(new THREE.Vector3(2,4,2),f.inXR?0:"mouse")).toBe(true)
  await new Promise(done=>setTimeout(done,10))
  await f.end()
  await injected
  if(action==="hold then cancel")f.cancel()
  if(action==="hold then release")await f.end()
  await Promise.all(pending)
  if(action==="late reply"){
    expect(g.previewBusy).toBe(true)
    deliver()
    await new Promise(done=>setTimeout(done,0))
    expect(g.previewBusy).toBe(false)
  }
  if(action==="undo then hold"){
    expect(g.blockout.soil(5000,2000)).toBe(4000)
    expect(g.blockout.soil(18000,2000)).toBe(held)
    expect(g.previewField?.edits.at(-1)?.pointsMm[0][0]).toBe(18000)
    f.cancel()
  }
  expect(ran,"no pause after root check: "+phase).toBe(true)
  expect(f.ready).toBe(true)
  expect(f.strokes).toBe(action==="undo first"?0:action==="keep both"||action==="hold then release"?2:1)
  expect(raw.get("forge:last")).toBe(await stateRoot(f.recipe()))
  const grass=()=>{
    const actual:number[]=[]
    for(const batch of g.blockout.planting.batches.values())for(let i=0;i<batch.count;i++){
      const m=batch.instanceMatrix.array
      if(Math.abs(m[i*16+12]-5)<.001&&Math.abs(m[i*16+14]-2)<.001)actual.push(Math.round(m[i*16+13]*1000))
    }
    return actual
  }
  const saved=fieldReader(f.recipe()).top(5000,2000)
  expect(grass()).toEqual(action==="after scatter"?[]:[saved])
  expect({support:g.blockout.soil(5000,2000),meshes:g.previews.size,field:!!g.previewField,canRedo:f.canRedo})
    .toEqual({support:saved,meshes:0,field:false,canRedo:undoSecond||action==="undo first"})
  if(!undoSecond)return

  // Undo of the queued second hill is a return to the already installed
  // first one. Only a real Redo may build and write the second drawing.
  expect(saved).toBe(4000)
  for(const original of hidden){
    expect(original.parent).toBe(f.group)
    expect(original.visible).toBe(true)
  }
  expect(g.made.size).toBe(0)
  expect(g.over.size).toBe(0)
  expect(g.ending).toBeNull()
  expect(await stateRoot(JSON.parse(raw.get("forge:"+f.root)!))).toBe(f.root)
  const count=(n:number)=>{
    for(const task of [prepare,mesh,write])expect(task).toHaveBeenCalledTimes(n)
    expect(preview).toHaveBeenCalledTimes(action==="undo then hold"?3:2)
  }
  count(1)
  const first=f.root
  await f.redo()
  count(2)
  expect(f.ready).toBe(true)
  expect(f.strokes).toBe(2)
  expect(f.canRedo).toBe(false)
  expect(g.previews.size).toBe(0)
  expect(g.previewField).toBeNull()
  expect(g.blockout.soil(5000,2000)).toBe(4400)
  expect(fieldReader(f.recipe()).top(5000,2000)).toBe(4400)
  expect(grass()).toEqual([4400])
  const root=raw.get("forge:last")
  expect(root).not.toBe(first)
  expect(root).toBe(await stateRoot(f.recipe()))
  expect(await stateRoot(JSON.parse(raw.get("forge:"+root)!))).toBe(root)
},60000)

it("draws the hand and river before the distant answers, then lands each piece once",async()=>{
  const r=newRecipe(7,320);
  r.terrain.heightMm=0;
  r.terrain.baseMm=4000;
  r.studio={...studio(),marks:[{kind:"river",after:0,radius:1300,
    points:[[2000,-12000,4250],[2000,12000,3800]]}]};
  const {f,g,raw}=await forge(r);
  f.view.active=true;
  f.setMode("add");
  f.volume=false;
  f.radiusM=5;
  const run=g.jobs.run,asks:string[][]=[];
  let early=false;
  g.jobs.run=async(...args:unknown[])=>{
    const keys=args[1] as string[];
    asks.push(keys);
    if(asks.length===2){
      await new Promise(done=>setTimeout(done,0));
      g.strokeClock.frame(performance.now());
      const end=g.strokeClock.ends.at(-1);
      early=!!end?.channelShown && !end.shown && asks[0]!.every(key=>g.previews.has(key));
    }
    return run(...args);
  };
  expect(f.begin(new THREE.Vector3(2,4,2),"mouse")).toBe(true);
  await f.end();
  expect(early).toBe(true);
  expect(asks).toHaveLength(2);
  expect(new Set(asks.flat()).size).toBe(asks.flat().length);
  expect(g.previews.size).toBe(0);
  expect(f.strokes).toBe(1);
  expect(raw.get("forge:last")).toBe(await stateRoot(f.recipe()));
});
