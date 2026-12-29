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

async function setup(){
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
  const run=(id:string,...steps:object[])=>workshop.run(tag,"cast",{id,steps});
  const list=async()=>(await workshop.run(tag,"characters")).characters;
  const version=(who?:string)=>normalize({seed:7,terrain:{baseMm:0,heightMm:0},
    studio:{...studio(),...(who?{cast:[{...dog,who,x:4000}]}:{})}});
  return {f,cast,run,list,version};
}

// Forge.exchange is used for Go back and undoing the drawing joined from another device.
// Unlike leaving for another world this is one undoable edit of the current world.
it("A: an imported number listed before restoring an empty version cannot delete a replacement",async()=>{
  const {f,run,list,version}=await setup();
  expect(await list()).toMatchObject([{character:1,who:"dog"}]);
  expect(await f.exchange(version())).toBe(true);
  expect(await list()).toEqual([]);
  expect(await run("new",{do:"place",who:"mara",x:5,z:0})).toMatchObject({ok:true});
  const delayed=await run("old-selection",{do:"remove",character:1});
  expect({ok:delayed.ok,left:f.recipe().studio?.cast?.map(c=>c.who)??[]}).toEqual({ok:false,left:["mara"]});
},15000);

it("B: restoring an alternate drawing cannot transfer a local invitation to a different resident",async()=>{
  const {f,run,list,version}=await setup();
  expect(await run("invite",{do:"change",character:1,mode:"follow"})).toMatchObject({ok:true});
  expect(await list()).toMatchObject([{who:"dog",mode:"follow"}]);
  expect(await f.exchange(version("spider"))).toBe(true);
  const restored=await list();
  await f.undo();const previous=await list();
  await f.redo();const redone=await list();
  expect({restored,previous,redone}).toMatchObject({
    restored:[{who:"spider",mode:"stay"}],previous:[{who:"dog",mode:"follow"}],redone:[{who:"spider",mode:"stay"}]});
},15000);

it("C: a number encountered only in a restored drawing stays reserved when that restoration is undone",async()=>{
  const {f,run,list,version}=await setup();
  const other=version("spider");
  other.studio!.cast![0].id=2;
  expect(await f.exchange(other)).toBe(true);
  expect(await list()).toMatchObject([{character:2,who:"spider"}]);
  await f.undo();
  expect(await list()).toMatchObject([{character:1,who:"dog"}]);
  expect(await run("new",{do:"place",who:"mara",x:5,z:0})).toMatchObject({ok:true});
  await run("before-undo",{do:"remove",character:2});
  expect(f.recipe().studio?.cast?.map(c=>c.who)).toEqual(["dog","mara"]);
},15000);

it("keeps distinct command numbers for two dogs saved as 1, including edits by hand and repeated Undo",async()=>{
  const {f,cast,run,list,version}=await setup();
  const controls=new Map<string,{act:(v?:string)=>unknown}>();
  cast.actions(row=>controls.set(row.id,row));
  const press=(id:string,v?:string)=>controls.get("fg-cast-"+id)!.act(v);
  const scale=(by:number)=>{let grips:any;Object.defineProperty(f,"editorCamera",{value:{},configurable:true});vi.spyOn(f.handles,"show").mockImplementation(s=>{grips=s;});cast.handles(false);return grips.commit("size",by);};
  await run("invite",{do:"change",character:1,mode:"follow"});
  cast.active=true;await press("pick-0");
  expect(cast.stats().selected).toBe(1);
  expect(await f.exchange(version("dog"))).toBe(true);
  const [{character}]=await list() as {character:number}[];
  expect(character).not.toBe(1);
  expect(cast.stats().selected).toBe(0);
  expect(await run("late",{do:"remove",character:1})).toMatchObject({ok:false});
  expect(await run("size",{do:"change",character,size:105})).toMatchObject({
    ok:true,ids:[character],characters:[{character,mode:"stay",size:105}]});
  cast.active=true;
  await press("pick-0");await scale(120/105);
  expect(f.recipe().studio?.cast).toMatchObject([{id:1,size:120}]);
  expect(cast.stats().selected).toBe(1);
  await f.undo();await f.undo();await f.undo();
  expect(await list()).toMatchObject([{character:1,mode:"follow",size:100}]);
  expect(await run("late-alias",{do:"remove",character})).toMatchObject({ok:false});
  await f.redo();
  expect(await list()).toMatchObject([{character,mode:"stay",size:100}]);
  cast.close();
},15000);

it("keeps unchanged invitations and separates an incoming saved number from an existing command number",async()=>{
  const {f,run,list,version}=await setup();
  const spider=version("spider");
  expect(await f.exchange(spider)).toBe(true);
  const [{character}]=await list() as {character:number}[];
  expect(await run("invite-spider",{do:"change",character,mode:"follow"})).toMatchObject({ok:true});
  const pair=version("spider");
  pair.studio!.cast!.push({...pair.studio!.cast![0],id:character,x:-4000,who:"mara"});
  expect(await f.exchange(pair)).toBe(true);
  const [,mara]=await list() as {character:number}[];
  expect(mara.character).not.toBe(character);
  expect(await list()).toMatchObject([{who:"spider",character,mode:"follow"},{who:"mara",mode:"stay"}]);
  expect(await run("resize-mara",{do:"change",character:mara.character,size:115})).toMatchObject({ok:true});
  expect(f.recipe().studio?.cast).toMatchObject([{id:1,size:100},{id:character,size:115}]);
  await f.undo();await f.undo();
  expect(await list()).toMatchObject([{who:"spider",character,mode:"follow"}]);
  await f.redo();
  expect(await list()).toMatchObject([{who:"spider",character,mode:"follow"},{character:mara.character,mode:"stay"}]);
},15000);
