import { expect, it, vi } from "vitest";
import * as T from "three";
import { covers, GrassCovers, type Cover } from "../src/grass-covers.js";
import type { Forge } from "../src/forge.js";
import { Wind } from "../src/wind.js";
import { original } from "../src/catalog.js";
import { sprigShape } from "../src/grass-sprigs.js";
import { Planting } from "../src/planting.js";
import { colourDifference, grassStrips, strip } from "../../../trials/forge-grass-strips.mjs";

function setup() {
  const group=new T.Group(), wind=new Wind(), planting=new Planting(group,wind);
  planting.grassCover=true;
  const blockout={
    wind,planting,terrainRevision:0,plantBrush:true,plantRadius:1800,halfExtent:32000,maxHeightM:24,
    state:{paint:original,plants:[{kind:"grass",x:0,z:0}]},soil:()=>4000,
    water:{waterLevel:(_x:number,_z:number)=>-Infinity},clear:()=>true,
  };
  const host={group,blockout,view:{active:false},inXR:false};
  const preview=new GrassCovers(host as unknown as Forge);
  const point=new T.Vector3(0,4,0);
  const paint=(key:Cover)=>{
    preview.choose(key);
    expect(preview.begin(point)).toBe(true);
    preview.move(point);
    preview.end();
    let frames=0;
    do {
      preview.view();
      if(++frames>200)throw Error("Preview still busy");
    } while(preview.busy);
  };
  return {preview,blockout,paint,point,group,host};
}

for(const xr of [false,true])it(`makes ankle-high trifoliate clover and a rounded thumb-sized head (${xr?"headset":"desk"})`,()=>{
  const g=sprigShape("clover",xr), pos=g.getAttribute("position"), parts=g.getAttribute("forgeFlex");
  const head=new T.Box3(), stems=new Map<string,number>(), point=new T.Vector3();
  for(let i=0;i<pos.count;i++) {
    point.fromBufferAttribute(pos,i);
    if(parts.getY(i)===2 && point.y>.09)head.expandByPoint(point);
    if(parts.getY(i)!==1 || g.getAttribute("uv").getY(i)!==0)continue;
    expect(point.y).toBeLessThan(.10);
    // The midpoint of the two base corners is the petiole attachment.
    if(g.getAttribute("uv").getX(i)!==-1)continue;
    point.add(new T.Vector3().fromBufferAttribute(pos,i+(xr?2:4))).multiplyScalar(.5);
    const key=[point.x,point.z].map(v=>v.toFixed(5)).join();
    stems.set(key,(stems.get(key)??0)+1);
  }
  expect(stems.size).toBe(xr?8:16);
  expect([...stems.values()].every(n=>n===3)).toBe(true);
  // All three blades of a leaf start at the actual top of its stem,
  // even when the cheaper mesh omits the middle fold.
  const tips=new Set<string>();
  for(let i=0;i<pos.count;i++)if(parts.getY(i)===0 && pos.getY(i)>0)tips.add(pos.getY(i).toFixed(6));
  for(let i=0;i<pos.count;i++)if(parts.getY(i)===1 && g.getAttribute("uv").getY(i)===0)
    expect(tips.has(pos.getY(i).toFixed(6))).toBe(true);
  expect(head.max.y).toBeLessThan(.13);
  expect(head.getSize(point).x).toBeGreaterThan(.017);
  expect(head.getSize(point).x).toBeLessThan(.027);
});

it("keeps every full stereo swatch under 90,000 triangles and in one draw",()=>{
  for(const key of Object.keys(covers) as Cover[]) {
    const g=sprigShape(key,true);
    expect(g.index!.count*1024/3).toBeLessThanOrEqual(90000);
    expect(Math.max(...g.index!.array)).toBeLessThan(g.getAttribute("position").count);
    const {group,blockout,paint}=setup();
    if(key==="reeds")blockout.water.waterLevel=()=>4180;
    paint(key);
    expect(group.children.map(c=>c.name)).toEqual(["forge-cover-"+key]);
    expect(group.children[0].castShadow).toBe(false);
    const mesh=group.children[0] as T.InstancedMesh;
    const mat=mesh.material as T.Material;
    const shader={...T.ShaderLib.lambert,uniforms:{}} as T.WebGLProgramParametersWithUniforms;
    mat.onBeforeCompile(shader,{} as T.WebGLRenderer);
    expect(shader.vertexShader).toContain("forgeWindAt(root)");
    expect(shader.fragmentShader.includes("cloverUV")).toBe(key==="clover");
  }
});

it("spreads four colours of single flowers through green blades",()=>{
  const {blockout,group,paint}=setup();
  blockout.plantRadius=3700;
  paint("flowers");
  const mesh=group.children[0] as T.InstancedMesh;
  const cells=new Set<number>(), shades=new Set<number>();
  const m=new T.Matrix4(),c=new T.Color();
  for(let i=0;i<mesh.count;i++) {
    mesh.getColorAt(i,c);
    if(!c.b)continue;
    mesh.getMatrixAt(i,m);
    shades.add(Math.floor(c.r*4));
    const cell=Math.floor(m.elements[12]/.3)*4096+Math.floor(m.elements[14]/.3);
    for(const delta of [-4096,-1,1,4096])expect(cells.has(cell+delta)).toBe(false);
    cells.add(cell);
  }
  expect(shades.size).toBe(4);
  expect(cells.size/mesh.count).toBeGreaterThan(.1);
  expect(cells.size/mesh.count).toBeLessThan(.3);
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
  preview.view();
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
  paint("reeds");
  expect(preview.size).toBe(0);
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
    preview.view();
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
  preview.view();
  expect(preview.size).toBe(0);
  expect(preview.selected).toBeUndefined();
  expect(preview.busy).toBe(false);
});

it("compares one strip near and far: a shadow in both pictures counts for nothing, other grass in one eye does",async()=>{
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
  // A strip 5.4 m away at standing height lies around row 470 in this pose. The hill's shadow ends right in it, in both pictures.
  const near=new Uint8Array(width*height*4).fill(140), {near:at,back}=strip(7);
  near.fill(70,4*470*width);
  const far=near.slice();
  for(let y=0;y<height;y++)for(let x=720*4;x<width*4;x++)far[4*y*width+x]*=1.08;
  const pictures=[near,far];
  expect(at+back).toBeGreaterThan(7);
  vi.stubGlobal("window",{__forge:{theForge:()=>f}});
  vi.stubGlobal("createImageBitmap",async()=>({width,height,close(){}}));
  vi.stubGlobal("OffscreenCanvas",class {
    getContext(){return {drawImage(){},getImageData:()=>({data:pictures.shift()})};}
  });
  try {
    const {bands}=await grassStrips({pngs:["",""],radius:7,near:at,arc:.2});
    expect(bands).toHaveLength(1);
    const [left,right]=bands[0].views;
    // Both the light and the shaded part of the strip are looked at.
    expect(left[0].rgb[0]).toBeGreaterThan(75);
    expect(left[0].rgb[0]).toBeLessThan(135);
    expect(colourDifference(left).pass).toBe(true);
    expect(colourDifference(right).pass).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("resamples the bank after a terrain edit and restores clover after the water recedes",()=>{
  const {preview,blockout,paint,group}=setup();
  paint("clover");
  const change=()=>{
    blockout.terrainRevision++;
    do preview.view(); while(preview.busy);
    const mesh=group.children[0] as T.InstancedMesh;
    return mesh?.instanceMatrix.array[13];
  };
  blockout.soil=()=>4800;
  expect(change()).toBeCloseTo(4.8);
  blockout.water.waterLevel=()=>5000;
  expect(change()).toBeUndefined();
  blockout.water.waterLevel=()=>4000;
  expect(change()).toBeCloseTo(4.8);
  expect(preview.size).toBeGreaterThan(0);
});

it("keeps meadow and reed buffers through unrelated terrain revisions and recovers after flooding",()=>{
  const {preview,blockout,group,paint}=setup();
  blockout.water.waterLevel=(x:number)=>x>0?4180:-Infinity;
  paint("flowers");
  paint("reeds");
  const batches=()=>group.children as T.InstancedMesh[];
  const original=batches().map(b=>b.count);
  expect(original).toHaveLength(2);
  const versions=()=>batches().map(b=>[b.instanceMatrix.version,b.instanceColor!.version]);
  const before=versions();
  function revision(){
    blockout.terrainRevision++;
    do preview.view();while(preview.busy);
  }
  for(let i=0;i<6;i++)revision();
  expect(versions()).toEqual(before);
  blockout.water.waterLevel=()=>4900;
  revision();
  expect(batches()).toHaveLength(0);
  blockout.water.waterLevel=(x:number)=>x>0?4180:-Infinity;
  revision();
  expect(batches().map(b=>b.count)).toEqual(original);
  preview.clear();
  expect(batches()).toHaveLength(0);
});

it("drops superseded tile samples without publishing partial lifts or losing a queued stroke",()=>{
  const {preview,blockout,group,paint,point}=setup();
  paint("flowers");
  const count=preview.size, mesh=group.children[0] as T.InstancedMesh;
  const version=mesh.instanceMatrix.version;
  expect(count).toBeGreaterThan(64);
  // One 32-cell slice per frame. Each new revision interrupts the last.
  let time=0;
  const clock=vi.spyOn(performance,"now").mockImplementation(()=>++time);
  try {
    for(let i=0;i<12;i++){
      blockout.soil=()=>4500+i;
      blockout.terrainRevision++;
      preview.view();
      expect(preview.busy).toBe(true);
      expect(mesh.instanceMatrix.version).toBe(version);
      if(i===0){
        preview.choose("reeds");
        expect(preview.begin(point.set(6,4,0))).toBe(true);
        preview.end();
      }
    }
    blockout.soil=()=>4000;
    blockout.water.waterLevel=(x:number)=>x>3500?4180:-Infinity;
    blockout.terrainRevision++;
    let frames=0;
    do {
      preview.view();
      if(++frames>20)throw Error("Old tile jobs held up the stroke");
    }while(preview.busy);
    expect(preview.size).toBeGreaterThan(count);
    expect(group.children.some(c=>c.name==="forge-cover-reeds")).toBe(true);
    // Every slice of the reed stroke must leave the meadow alone.
    expect(mesh.instanceMatrix.version).toBe(version);
    for(let i=0;i<mesh.count;i++)expect(mesh.instanceMatrix.array[i*16+13]).toBe(4);
    preview.undo();
    for(let i=0;preview.busy && i<20;i++)preview.view();
    expect(preview.busy).toBe(false);
    expect(preview.size).toBe(count);
    expect(mesh.instanceMatrix.version).toBe(version);
    expect(group.children).toEqual([mesh]);
    blockout.terrainRevision++;
    preview.view();
    expect(preview.busy).toBe(true);
    preview.clear();
    preview.view();
    expect(preview.busy).toBe(false);
    expect(group.children).toHaveLength(0);
  }finally{
    clock.mockRestore();
  }
});

it("refreshes both covers on season or headset changes after a reed-only edit",()=>{
  const {preview,blockout,group,paint,host}=setup();
  blockout.water.waterLevel=(x:number)=>x>0?4180:-Infinity;
  paint("flowers");
  paint("reeds");
  const meshes=()=>group.children as T.InstancedMesh[];
  const [flowers,reeds]=meshes();
  const before=flowers.instanceMatrix.version;
  preview.height=150;
  paint("reeds");
  expect(flowers.instanceMatrix.version).toBe(before);
  blockout.state.paint={...original,season:288};
  preview.view();
  for(const mesh of [flowers,reeds])expect(mesh.instanceColor!.getY(0)).toBeCloseTo(.73);
  const triangles=()=>meshes().map(m=>m.geometry.index!.count/3);
  const desk=triangles(), counts=meshes().map(m=>m.count);
  host.inXR=true;
  preview.view();
  expect(triangles()).toEqual([79,80]);
  expect(meshes().map(m=>m.count)).toEqual(counts);
  host.inXR=false;
  preview.view();
  expect(triangles()).toEqual(desk);
  expect(meshes().map(m=>m.count)).toEqual(counts);
  preview.clear();
});
