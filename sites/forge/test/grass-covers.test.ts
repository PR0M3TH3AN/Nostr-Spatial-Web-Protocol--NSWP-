import { expect, it, vi } from "vitest";
import * as T from "three";
import { covers, GrassCovers, type Cover } from "../src/grass-covers.js";
import type { Forge } from "../src/forge.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";
import { models } from "../src/tree-design.js";
import { Planting } from "../src/planting.js";
import { colourDifference, grassStrips } from "../../../trials/forge-grass-strips.mjs";

function setup() {
  const group=new T.Group(), wind=new Wind(), planting=new Planting(group,wind);
  planting.grassCover=true;
  const blockout={
    wind,planting,terrainRevision:0,plantBrush:true,plantRadius:1800,halfExtent:32000,maxHeightM:24,
    state:{paint:original,plants:[{kind:"grass",x:0,z:0}]},soil:()=>4000,
    water:{waterLevel:(_x:number,_z:number)=>-Infinity},clear:()=>true,
  };
  const preview=new GrassCovers({group,blockout,view:{active:false}} as unknown as Forge);
  const point=new T.Vector3(0,4,0);
  const paint=(key:Cover)=>{
    preview.choose(key);
    expect(preview.begin(point)).toBe(true);
    preview.move(point);
    preview.end();
    const eye=new T.Vector3(0,5.6,2);
    let frames=0;
    do {
      preview.view(eye,.016);
      if(++frames>200)throw Error("Preview still busy");
    } while(preview.busy);
  };
  return {preview,blockout,paint,point};
}

it("uses the library's plant identities and the existing Reed bank proportions",()=>{
  expect(covers.flowers.mix.map(([i])=>models[i][0])).toEqual(["Blue Fescue","Oxeye Daisy","Common Poppy"]);
  expect(models[covers.clover.mix[0][0]][0]).toBe("White Clover");
  expect(covers.reeds.mix.map(([i,w])=>[models[i][0],w])).toEqual([["Common Reed",30],["Tufted Hairgrass",42],["Purple Moor Grass",28]]);
});

it("paints independently of Studio and undoes an overlapping stroke or a cancellation",()=>{
  const {preview,blockout,paint,point}=setup();
  const before=JSON.stringify(blockout.state);
  paint("flowers");
  const flowers=preview.size;
  expect(flowers).toBeGreaterThan(10);
  paint("clover");
  expect(preview.size).toBeGreaterThan(flowers);
  preview.undo();
  expect(preview.size).toBe(flowers);
  preview.begin(point.set(4,4,0));
  preview.view(point,.016);
  expect(preview.size).toBeGreaterThan(flowers);
  preview.cancel();
  expect(preview.size).toBe(flowers);
  preview.undo();
  expect(preview.size).toBe(0);
  expect(preview.canUndo).toBe(false);
  expect(JSON.stringify(blockout.state)).toBe(before);
  expect(blockout.planting.instances).toHaveLength(0);
});

it("allows reeds in shallow water but skips deep water, roads and blocked ground",()=>{
  const {preview,blockout,paint}=setup();
  blockout.water.waterLevel=()=>4120;
  paint("clover");
  expect(preview.size).toBe(0);
  paint("reeds");
  expect(preview.size).toBeGreaterThan(0);
  preview.clear();
  blockout.water.waterLevel=()=>4700;
  paint("reeds");
  expect(preview.size).toBe(0);
  blockout.water.waterLevel=()=>-Infinity;
  blockout.clear=()=>false;
  paint("flowers");
  expect(preview.size).toBe(0);
  blockout.clear=()=>true;
  Object.assign(blockout,{plan:{roads:{has:()=>true}}});
  paint("flowers");
  expect(preview.size).toBe(0);
});

it("checks both brightness and colour against the two-sided 3 percent limit",()=>{
  const compare=(a:number[],b:number[])=>colourDifference([{rgb:a},{rgb:b}]);
  expect(compare([120,145,50],[119,146,51]).pass).toBe(true);
  expect(compare([120,145,50],[139,140,47]).pass).toBe(false);
  expect(compare([120,145,50],[126,152,53]).pass).toBe(false);
  expect(compare([197,197,197],[203,203,203]).pass).toBe(false);
  expect(()=>compare([0,0,0],[0,0,0])).toThrow();
});

it("offers the three temporary pictures first under Grasses and keeps the brush independent of the garden",async()=>{
  vi.stubGlobal("__treeGenWrite",true);
  try {
    const {treeTools}=await import("../src/tree-tools.js");
    const {blockout,preview,point}=setup();
    const f={blockout,coverPreview:preview} as unknown as Forge;
    const change=vi.fn(async()=>{}), say=vi.fn();
    const actions=new Map<string,import("nswp-sdk/ui").UiAction>();
    const noop=()=>{};
    const panel=treeTools(f,a=>actions.set(a.id,a),noop,change,kind=>{
      f.blockout.tool="plant";f.blockout.seed=kind;preview.selected=undefined;
    },noop,noop,say)!;
    const row=(key:string)=>actions.get("fg-plant-"+key)!;
    row("open").act();
    const first=()=>[...actions.values()].filter(a=>a.id.startsWith("fg-plant-result-")&&!a.hidden?.()).slice(0,4).map(a=>a.id);
    expect(first()[0]).toBe("fg-plant-result-0");
    row("family-grasses").act();
    expect(first()).toEqual(["flowers","clover","reeds","0"].map(k=>"fg-plant-result-"+(k==="0"?"":"cover-")+k));
    blockout.planting.grassCover=false;
    expect(first()[0]).toBe("fg-plant-result-0");
    blockout.planting.grassCover=true;
    row("result-cover-clover").act();
    expect(preview.selected).toBe("clover");
    expect(say).toHaveBeenCalledWith(expect.stringContaining("This visit only"));
    expect(panel.visible("fg-range-plant")).toBe(true);
    expect(row("single").hidden?.()).toBe(true);
    expect(row("cover-note").hidden?.()).toBe(false);
    preview.begin(point);
    preview.end();
    expect(preview.busy).toBe(true);
    expect(row("cover-undo").hidden?.()).toBe(false);
    row("cover-undo").act();
    preview.view(point,.016);
    expect(preview.busy).toBe(false);
    expect(preview.size).toBe(0);
    expect(change).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps the preview bounded and makes a discarded stroke leave no drawing",()=>{
  const {blockout,preview,paint,point}=setup();
  blockout.plantRadius=9000;
  preview.dryness=65;
  paint("clover");
  expect(preview.size).toBe(1024);
  preview.undo();
  blockout.planting.grassCover=false;
  preview.view(point,.016);
  expect(preview.size).toBe(0);
  expect(preview.selected).toBeUndefined();
  expect(preview.busy).toBe(false);
});

it("detects a boundary in one eye even when the other eye is uniform",async()=>{
  const localEye=new T.Vector3(0,5.6,0),group=new T.Group();
  group.position.y=-4;
  group.updateMatrixWorld();
  const cameras=[-.032,.032].map(x=>{
    const camera=new T.PerspectiveCamera(90,1,.05,100);
    camera.position.set(x,1.6,0);
    camera.updateMatrixWorld();
    return camera;
  });
  const f={group,localEye,inXR:true,blockout:{soil:()=>4000},renderer:{xr:{getCamera:()=>({cameras})}}};
  const width=1440,height=720;
  const data=new Uint8Array(width*height*4).fill(100);
  // Seven metres away at standing height projects to row 445 in this pose.
  for(let y=0;y<445;y++)data.fill(140,4*(y*width+720),4*(y+1)*width);
  vi.stubGlobal("window",{__forge:{theForge:()=>f}});
  vi.stubGlobal("createImageBitmap",async()=>({width,height,close(){}}));
  vi.stubGlobal("OffscreenCanvas",class {
    getContext(){return {drawImage(){},getImageData:()=>({data})};}
  });
  try {
    const {bands}=await grassStrips({png:"",radius:7,arc:.2});
    expect(bands).toHaveLength(2);
    const [inside,outside]=bands[1].views;
    expect(colourDifference(inside).pass).toBe(true);
    expect(colourDifference(outside).pass).toBe(false);
    expect(colourDifference(bands[0].views[1]).pass).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("resamples the bank after a terrain edit and restores clover after the water recedes",()=>{
  const {preview,blockout,paint,point}=setup();
  const apply=vi.spyOn(Planting.prototype,"apply");
  try {
    paint("clover");
    const change=()=>{
      blockout.terrainRevision++;
      for(let frames=0;frames<120;frames++){
        preview.view(point,.016);
        if(!preview.busy)return apply.mock.calls.at(-1)![0]!;
      }
      throw Error("Ground still pending");
    };
    blockout.soil=()=>4800;
    expect(change().every(p=>p.lift===4800)).toBe(true);
    blockout.water.waterLevel=()=>5000;
    expect(change().every(p=>Number.isNaN(p.lift))).toBe(true);
    blockout.water.waterLevel=()=>4000;
    expect(change().every(p=>p.lift===4800)).toBe(true);
    expect(preview.size).toBeGreaterThan(0);
  } finally {
    apply.mockRestore();
  }
});
