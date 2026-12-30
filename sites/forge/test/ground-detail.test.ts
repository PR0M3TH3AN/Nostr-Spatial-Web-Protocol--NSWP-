import {afterEach,expect,it,vi} from "vitest";
import * as T from "three";

import {groundTiles} from "../src/ground-tiles.js";
import {groundGain} from "../src/ground-detail.js";
import {closeKind,closeKinds,groundSide as n} from "../src/ground-kinds.js";
import {groundMaterial,weathered} from "../src/weathering.js";
import {original} from "../src/catalog.js";
import {LAYER_FLOATS,packLand} from "../src/terrain-rules.js";
import {newRecipe,recipeText} from "../src/voxel/recipe.js";
import {studio} from "../src/voxel/studio.js";

const tiles=groundTiles(),size=n*n*4;
it("builds four deterministic wrapped beds with two signed derivatives and a pigment channel",()=>{
  expect(tiles.length).toBe(size*4);
  expect(Buffer.compare(tiles,groundTiles())).toBe(0);
  for(const [layer,kind] of closeKinds.entries()){
    expect(kind.span/n).toBeLessThanOrEqual(.004);
    const start=layer*size;
    let diff=0,seam=0;
    const min=[255,255,255,255],max=[0,0,0,0];
    const at=(x:number,y:number)=>tiles[start+4*((x&(n-1))+n*(y&(n-1)))]!;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const a=at(x,y),dx=Math.abs(a-at(x-1,y)),dy=Math.abs(a-at(x,y-1));
      diff+=dx+dy;
      if(!x)seam+=dx;
      if(!y)seam+=dy;
      for(let j=0;j<4;j++){
        const c=tiles[start+(x+y*n)*4+j]!;
        min[j]=Math.min(min[j]!,c);max[j]=Math.max(max[j]!,c);
      }
    }
    expect(seam*n/diff).toBeLessThan(1.7);
    for(let j=0;j<4;j++)expect(max[j]!-min[j]!).toBeGreaterThan(35);
    for(let j=1;j<=2;j++){expect(min[j]).toBeLessThan(120);expect(max[j]).toBeGreaterThan(136);}
  }
});

it("puts kind and depth beside the right layer, with no change to recipe text",()=>{
  const paint={...original,layers:[{material:"pebbles"},{material:"sand",depth:0}],
    regions:[{layers:[{material:"moss",depth:200},{material:"granite",off:true as const}]}]};
  const world={...newRecipe(124),studio:{...studio(),paint}};
  const before=recipeText(world);
  const data=packLand(paint,()=>0);
  expect(LAYER_FLOATS).toBe(28);
  const entry=(i:number)=>Array.from(data.slice(4+i*28+24,4+i*28+26));
  expect(entry(0)).toEqual([1,0]);
  expect(entry(1)).toEqual([0,1]);
  expect(entry(8)).toEqual([3,2]);
  expect(closeKind("world-rock")).toBe(2);
  expect(closeKind("leaves")).toBe(-1);
  const m=groundMaterial();
  m.paint(paint);
  m.groundDetail!.mode="bumps";
  expect(recipeText(world)).toBe(before);
  m.dispose();
});

it("draws stones, bumps and depth on every device, and none of it fades when a picture is late",()=>{
  const gain=new T.Vector2();
  expect([groundGain(gain,"off").toArray(),groundGain(gain,"bumps").toArray(),groundGain(gain,"depth").toArray()]).toEqual([[0,0],[1,0],[1,1]]);
  // Natural ground and the grid have it from the start: no switch of a build, no level and no address asks for it.
  for(const m of [groundMaterial(),weathered(new T.MeshLambertMaterial(),true)]){
    expect(m.groundDetail.mode).toBe("depth");
    const s={...T.ShaderLib.lambert,uniforms:{} as Record<string,unknown>,defines:{}};
    m.onBeforeCompile(s as never,{} as never);
    expect(s.fragmentShader.match(/uniform highp sampler2DArray groundSheet/g)).toHaveLength(1);
    expect(s.fragmentShader).toContain("groundFinish(");
    // The old baker's three pictures are in no ordinary build.
    expect(s.fragmentShader).not.toContain("forgeBakeFine");
    m.dispose();
  }
});

class Job{
  terminate=vi.fn();
  onmessage?: (e:{data:Uint8Array})=>void;
  postMessage(kind:string){expect(kind).toBe("close-ground");jobs.push(this);}
}
const jobs:Job[]=[];
afterEach(()=>{vi.restoreAllMocks();jobs.length=0;vi.unstubAllGlobals();});
function setup(){
  vi.stubGlobal("document",{baseURI:"file:///trial/"});
  vi.stubGlobal("Worker",Job);
  const m=groundMaterial(),grid=weathered(new T.MeshLambertMaterial(),true);
  grid.shareGround(m.groundDetail);
  const detail=m.groundDetail!;
  const r={info:{render:{frame:0}},getRenderTarget:()=>null,initTexture:vi.fn()};
  const draw=()=>{
    r.info.render.frame++;
    for(const mat of [m,grid,m])(mat.onBeforeRender as Function)(r);
  };
  return {m,grid,detail,r,draw};
}
it("shares a single array and sends one slice per picture, including stereo and grid changes",()=>{
  const {m,grid,detail,r,draw}=setup();
  const flat={...original,layers:[{material:"sand",depth:0}]};
  m.paint(flat);grid.paint(flat);
  draw();expect(jobs).toHaveLength(0);
  m.paint(original);grid.paint(original);
  detail.mode="off";draw();expect(jobs).toHaveLength(0);
  detail.mode="depth";draw();expect(jobs).toHaveLength(1);
  let now=1000;
  vi.spyOn(performance,"now").mockImplementation(()=>now);
  jobs[0].onmessage!({data:tiles});
  for(let i=0;i<4;i++){
    draw();
    expect(r.initTexture).toHaveBeenCalledTimes(i+1);
    expect(detail.ready).toBe(i===3);
    expect(detail.uniforms.groundGain.value.x).toBe(0);
  }
  now+=160;
  draw();
  expect(detail.uniforms.groundGain.value.toArray()).toEqual([.5,.5]);
  now+=160;
  draw();
  const tex=detail.uniforms.groundSheet.value!;
  expect(tex.image.depth).toBe(4);
  expect(tex.minFilter).toBe(T.LinearMipmapLinearFilter);
  expect(tex.wrapT).toBe(T.RepeatWrapping);
  expect(detail.uniforms.groundGain.value.toArray()).toEqual([1,1]);
  expect(grid.groundDetail).toBe(detail);
  m.terrainPressure.value=1;draw();
  expect(detail.uniforms.groundGain.value.toArray()).toEqual([1,1]);
  const dispose=vi.spyOn(tex,"dispose");
  m.dispose();expect(dispose).not.toHaveBeenCalled();
  grid.dispose();expect(dispose).toHaveBeenCalledOnce();
});
it("ignores a late worker transfer and keeps a failed sheet out of the draw",()=>{
  const a=setup();a.draw();a.m.dispose();a.grid.dispose();
  expect(jobs[0].terminate).toHaveBeenCalledOnce();
  jobs[0].onmessage!({data:tiles});
  expect(a.detail.ready).toBe(false);
  const b=setup();b.draw();
  jobs[1].onmessage!({data:new Uint8Array(1)});
  b.draw();b.draw();
  expect(b.detail.failed).toBe(true);
  expect(jobs).toHaveLength(2);
  expect(b.r.initTexture).not.toHaveBeenCalled();
  b.m.dispose();b.grid.dispose();
});
