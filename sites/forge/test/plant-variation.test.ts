// "Start a variation" as a person uses it: shape it, see it change while a slider is held, find it again and plant it.
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import type {Forge} from "../src/forge.js";
import type {UiAction} from "nswp-sdk/ui";
import type {Studio} from "../src/voxel/studio.js";
import {original} from "../src/catalog.js";
import {trees} from "../src/tree-design.js";
import {appearance} from "../src/appearance-tools.js";
import {available,named,ownDesign,reserve,library} from "../src/plant-shelf.js";
import {portraits} from "../src/plant-pictures.js";

/** What the picture's worker was asked for, answered when the test says so. */
let asked:{key:string;form:Record<string,number>}[]=[],answer:((e:{data:unknown})=>void)|undefined;
const drawn:string[]=[];
const card=()=>({data:{card:{rows:[[0,0,1/8,1]],width:8*4,height:4,data:new Uint8Array(4*8*4*4)}}});
beforeEach(()=>{
  asked=[];answer=undefined;drawn.length=0;
  vi.stubGlobal("__treeGenWrite",true);vi.stubGlobal("__treeVersion","t");
  vi.stubGlobal("window",globalThis);
  vi.stubGlobal("Worker",class{
    onmessage?:(e:{data:unknown})=>void;
    postMessage(m:never){asked.push(m);answer=e=>this.onmessage?.(e);}
    terminate(){}
  });
  const context=()=>new Proxy({} as Record<string,unknown>,{get:(o,k)=>o[k as string]??(k==="createLinearGradient"?()=>({addColorStop(){}})
    :k==="createImageData"?(w:number,h:number)=>({data:new Uint8ClampedArray(w*h*4)})
    :(...a:unknown[])=>{if(k==="drawImage")drawn.push("plant "+Math.round(a.at(-1) as number));if(k==="fillText")drawn.push("words "+a[0]);}),
    set:(o,k,v)=>{o[k as string]=v;return true;}});
  vi.stubGlobal("document",{baseURI:"https://forge.localhost/",createElement:()=>{const c=context();return {dataset:{},width:0,height:0,getContext:()=>c};}});
});
afterEach(()=>{vi.unstubAllGlobals();});

async function panel(garden:NonNullable<Studio["paint"]>["garden"]={treeA:{model:1,height:140}}){
  const {treeTools}=await import("../src/tree-tools.js");
  const state={blocks:[],paint:{...original,garden},plants:[{kind:"treeA",x:0,z:0}]} as unknown as Studio;
  const blockout={state,tool:"plant",seed:"treeA",plantDensity:150,plantPictureRevision:0,planting:{}} as unknown as Forge["blockout"];
  const refused:string[]=[];
  const f={blockout,panel:"terrain",coverPreview:{},refuse:(s:string)=>refused.push(s)} as unknown as Forge;
  const actions=new Map<string,UiAction>(),add=(a:UiAction)=>{actions.set(a.id,a);};
  const change=async(edit:(s:Studio)=>void)=>{edit(blockout.state);};
  const {slider}=appearance(f,add,change as never) as never as {slider:Parameters<typeof treeTools>[2]};
  const tools=treeTools(f,add,slider,change as never,k=>{blockout.tool="plant";blockout.seed=k;},()=>{},()=>{},()=>{})!;
  const row=(k:string)=>actions.get("fg-plant-"+k)!,shown=(k:string)=>!!row(k)&&!row(k).hidden?.();
  const text=(k:string)=>{const l=row(k).label;return typeof l==="function"?l():l;};
  const shelf=()=>[...actions.values()].filter(a=>a.id.startsWith("fg-plant-result-")&&!a.id.includes("cover")&&!a.hidden?.())
    .map(a=>(a.label as ()=>string)()+" · "+(a.detail as ()=>string)());
  return {tools,row,shown,text,shelf,blockout,refused,garden:()=>blockout.state.paint!.garden!};
}

it("a new variation has a name of its own, everywhere it is spoken of",async()=>{
  const p=await panel();
  await p.row("new-group").act();
  expect(p.blockout.seed).toBe("treeB");
  expect(p.text("preview")).toBe("Silver Birch 2");
  expect(p.text("scope")).toContain("Silver Birch 2");
  expect(named("treeA",p.garden())).toBe("Silver Birch");
  // The next one is another tree, and not the same one once more.
  p.row("done").act();await p.row("new-group").act();
  expect(p.text("preview")).toBe("Silver Birch 3");
  expect(p.garden().treeC!.seed).not.toBe(p.garden().treeB!.seed);
});
it("a variation nobody has planted yet stands on the shelf, and a press takes it in hand",async()=>{
  const p=await panel();
  await p.row("new-group").act();
  await p.row("back").act();
  expect(p.shelf().slice(0,2)).toEqual(["Silver Birch · In this world","Silver Birch 2 · Your variation"]);
  p.row("family-in-this-world").act();
  expect(p.shelf()).toEqual(["Silver Birch · In this world","Silver Birch 2 · Your variation"]);
  p.blockout.seed="treeA";
  await p.row("result-1").act();
  expect(p.blockout.seed).toBe("treeB");
  expect(p.shown("shape-all")).toBe(true);
});
it("a shaped design is never given away to another plant, and can be taken off the shelf",async()=>{
  const garden=Object.fromEntries(trees.map((k,i)=>[k,{model:i,height:100,spread:120}]));
  const {next,taken}=available({blocks:[],paint:{...original,garden}} as unknown as Studio);
  expect(()=>reserve(library.find((l,i)=>i>=trees.length&&l.family==="tree")!,next,taken)).toThrow(/Every plant design is in use/);
  expect(ownDesign({model:1,height:140})).toBe(false);
  expect(ownDesign({model:1,height:140,seed:360})).toBe(true);
  const p=await panel();
  await p.row("new-group").act();p.row("done").act();
  expect(p.shown("forget")).toBe(true);
  await p.row("forget").act();
  expect(p.garden()).toEqual({treeA:{model:1,height:140}});
  // What stands in the world is not taken off.
  p.blockout.seed="treeA";p.row("done").act();
  expect(p.shown("forget")).toBe(false);
});
it("the picture follows a slider that is still held, and is never blank in between",async()=>{
  const p=await panel();
  await p.row("new-group").act();
  const picture=p.row("preview").picture as ()=>HTMLCanvasElement;
  const canvas=picture();
  answer!(card());
  expect(drawn.at(-1)).toMatch(/^plant/);
  drawn.length=0;
  // Three moves of the same drag: the second is out of date before its turn comes.
  for(const v of [10,20,30])p.tools.trying("fg-plant-tg-spread",v);
  expect(p.garden().treeB!.spread).toBeUndefined();
  expect(drawn).toEqual([]);
  answer!(card());answer!(card());
  expect(asked.map(a=>a.form.spread)).toEqual([undefined,35,55]);
  expect(drawn.filter(d=>d.startsWith("plant"))).toHaveLength(2);
  expect(drawn.some(d=>d.includes("Growing"))).toBe(false);
  expect(picture()).toBe(canvas);
});
it("a taller plant is drawn taller, beside a person for its size",()=>{
  const pics=portraits(()=>{});
  const size=(height:number)=>{
    pics.shaping({...library[1]!,kind:"treeA",form:{model:1,height}});answer!(card());
    return Number(drawn.filter(d=>d.startsWith("plant")).at(-1)!.split(" ")[1]);
  };
  const [low,usual,high]=[size(60),size(140),size(180)];
  expect(low).toBeLessThan(usual*.5);
  expect(high).toBeGreaterThan(usual*1.2);
});
