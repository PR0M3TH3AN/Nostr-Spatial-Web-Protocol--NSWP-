import { expect, it, vi } from "vitest";
import { EditorPreview, lightLabel } from "../src/editor-preview.js";
import { solve } from "../src/probe-solve.js";
import { H, W, SITES, probeAt, spacing, type Solve, type Box } from "../src/probe-grid.js";
import { Wrist } from "../src/wrist.js";
import type { Forge } from "../src/forge.js";
import { Group, PerspectiveCamera } from "three";
import { LightingProbes } from "../src/lighting-probes.js";
import type { Blockout } from "../src/blockout.js";

function scene(): Solve {
  return { x:0,y:0,z:0,pitch:1, terrain:[0,1,0],heights:new Float32Array(2*W*W).fill(NaN),
    shapes:[],lamps:[],sky:[0,0,0],sun:[2,2,2],axis:[0,1,0] };
}
const floor: Box={x:0,y:-.1,z:0,w:22,h:.1,d:22,c:1,s:0,tint:[1,0,0]};
const middle=W/2+W*(H/2+H*W/2);
function sample(g:Solve,i=middle) {
  return Array.from(solve(g).data.slice(4*i,4*i+4));
}

it("shares two bounded levels and coarsens for overview and pressure unless locked",()=>{
  expect([1,.2,.05,.02].map(s=>spacing(s,0,0))).toEqual([1,2,4,8]);
  expect(spacing(1,.8,0)).toBe(2);
  expect(spacing(.02,.8,1)).toBe(1);
  const g=scene();
  expect(probeAt(g,middle)).toEqual({x:.5,y:.5,z:.5,pitch:1});
  expect(probeAt(g,middle+SITES)).toEqual({x:2,y:2,z:2,pitch:4});
  const result=solve(g);
  expect(result.data.byteLength).toBe(6912);
  expect(result.live).toBe(SITES*2);
});

it("blocks probes inside solid terrain without clamping either level to old world heights",()=>{
  for(const y of [-100,300]){
    const g={...scene(),y};
    g.heights.fill(y);
    expect(solve(g).live).toBe(SITES);
    for(const i of [middle,middle+SITES]){
      const [red,green,blue,valid]=sample(g,i);
      expect(red+blue).toBe(0);
      expect(green).toBeGreaterThan(0);
      expect(valid).toBe(255);
      expect(sample(g,i-W)).toEqual([0,0,0,0]);
    }
  }
});

it("reflects diffuse colour, masks roofed samples and never lights a solid",()=>{
  const g=scene();
  g.shapes.push(floor);
  const [red,green,blue]=sample(g);
  expect(red).toBeGreaterThan(0);
  expect(green+blue).toBe(0);
  g.shapes.push({...floor,y:2.5});
  expect(sample(g).slice(0,3)).toEqual([0,0,0]);
  expect(sample(g,middle+2*W)).toEqual([0,0,0,0]);
  expect(sample(g,middle+SITES+W)[0]).toBeGreaterThan(0);
});

it("occludes a local source at a rotated wall and honors the lamp range",()=>{
  const g=scene();
  g.shapes.push(floor);
  g.sun=[0,0,0];
  g.lamps.push({x:3,y:2,z:.5,range:8,rgb:[16,16,16]});
  expect(sample(g)[0]).toBeGreaterThan(0);
  g.shapes.push({...floor,x:2,y:1.5,h:2,d:.1,s:1,c:0});
  expect(sample(g)[0]).toBe(0);
  g.shapes.pop();
  g.lamps[0].range=1;
  expect(sample(g)[0]).toBe(0);
});

it("offers wrist diagnostics without changing the active brush or a saved setting",()=>{
  const p=new EditorPreview();
  const f={panel:"terrain",inXR:true,playing:false,mode:"add",previewMode:p,refreshActions:vi.fn()};
  const wrist=new Wrist(f as unknown as Forge);
  const actions=wrist.shortcuts([],()=>false);
  const action=(id:string)=>actions.find(a=>a.id==="arm-"+id)!;
  action("preview").act();
  expect(action("probe-pitch").hidden?.()).toBe(true);
  action("indirect-resolution").act();
  expect(p.lighting).toBe("resolution");
  action("preview").act();
  expect(action("probe-pitch").hidden?.()).toBe(false);
  action("probe-pitch").act();
  expect(lightLabel(p,"pitch")).toBe("Spacing · 1 m");
  action("probe-step").act();
  expect(p.lightFrozen).toBe(true);
  action("preview-game").act();
  expect([p.lighting,p.lightFrozen,p.lightPitch,f.mode]).toEqual(["off",false,0,"add"]);
});

it("skips idle jobs and drops a stale job after terrain changes, even when frozen",()=>{
  let time=1;
  const now=vi.spyOn(performance,"now").mockImplementation(()=>time);
  const workers:FakeWorker[]=[];
  class FakeWorker {
    constructor(){workers.push(this);}
    postMessage=vi.fn();
    terminate=vi.fn();
    onmessage?: (event: {data:ReturnType<typeof solve>})=>void;
    reply(){this.onmessage!({data:solve(this.postMessage.mock.lastCall![0])});}
  }
  vi.stubGlobal("Worker",FakeWorker);
  vi.stubGlobal("document",{baseURI:"https://forge.test/"});
  try {
    const p=new EditorPreview();
    const state={state:{},terrainRevision:1,water:{pressure:0},coatings:{shade:{contacts:{sources:[]}}},soil:vi.fn(()=>0)};
    const group=new Group(),camera=new PerspectiveCamera(),probes=new LightingProbes();
    const render=(meshes=1)=>{
      for(let i=0;i<10;i++){
        probes.render(p,state as unknown as Blockout,group,camera,false,false,undefined,meshes);
        probes.end();
      }
    };
    render();
    expect(workers.length).toBe(0);
    p.choose("game","probes");
    render();
    expect(workers.length).toBe(1);
    state.terrainRevision++;
    render();
    expect(workers[0].terminate).toHaveBeenCalledOnce();
    workers[0].reply();
    expect(probes.texture.value).toBeNull();
    workers[1].reply();
    expect(probes.texture.value).not.toBeNull();
    expect(state.soil).toHaveBeenCalledTimes(2*W*W*2);
    time+=500;
    render();
    expect(state.soil).toHaveBeenCalledTimes(2*W*W*2);
    expect(workers[1].postMessage).toHaveBeenCalledOnce();
    time+=500;
    render(2);
    expect(workers[1].postMessage).toHaveBeenCalledTimes(2);
    workers[1].reply();
    p.adjust("step");
    render();
    workers[1].reply();
    render();
    expect(p.lightReadout).toContain("frozen");
    state.terrainRevision++;
    render();
    expect(group.getObjectByName("forge-light-probes")?.visible).toBe(false);
    expect(workers[1].postMessage).toHaveBeenCalledTimes(4);
    p.choose("game");
    render();
    expect(probes.texture.value).toBeNull();
    expect(group.getObjectByName("forge-light-probes")).toBeUndefined();
    expect(workers[1].terminate).toHaveBeenCalledOnce();
  } finally {
    now.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("separates stair decks and walls in both cascades without closing a doorway",()=>{
  const g=scene();
  // Split the interpolation cube between (-.5,-.5,-.5) and (.5,.5,.5).
  const cell=middle-1-W-W*H;
  const wall={...floor,x:0,y:0,z:0,w:.1,h:8,d:8};
  g.shapes.push({...floor,y:0},wall);
  const result=solve(g);
  expect(result.workerMs).toBeGreaterThanOrEqual(0);
  expect(result.data.length).toBe(13824);
  const barrier=(i:number,data=result.data)=>Array.from(data.slice(8*SITES+4*i,8*SITES+4*i+3));
  for(const i of [cell,cell+SITES]){
    expect(barrier(i)).toEqual([127,127,0]);
    expect(barrier(i+W)).toEqual([127,0,0]);
  }
  g.shapes=[{...wall,z:-2,d:1},{...wall,z:2,d:1}];
  expect(barrier(cell,solve(g).data)).toEqual([0,0,0]);
  g.shapes=[{...wall,c:Math.SQRT1_2,s:Math.SQRT1_2}];
  expect(barrier(cell,solve(g).data)).toContain(255);
  g.shapes=[wall,{...wall,x:.3}];
  expect(barrier(cell,solve(g).data)).toContain(255);
});
