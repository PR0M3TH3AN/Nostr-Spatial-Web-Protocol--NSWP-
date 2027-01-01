import * as T from "three";
import {expect,it} from "vitest";
import {terrainDetail} from "../src/detail.js";
import {terrainMesh} from "../src/terrain-batches.js";
import {speedHeightfield,terrainLevels} from "../src/voxel/distant.js";
import {normalize,type Stroke} from "../src/voxel/recipe.js";
import {hillGrid} from "../src/voxel/residency.js";

function patch(heightMm:number){
  const recipe=normalize({seed:7,terrain:{heightMm,baseMm:0}});
  const tile={x:0,z:0,span:32,edges:[1,1,1,1]};
  const source=hillGrid(recipe,tile);
  const paint=new Uint8Array(source.wear.length*8);
  for(let i=0;i<source.wear.length;i++)paint.set(source.relief!.subarray(2*i,2*i+2),8*i+6);
  const levels=(speed:boolean)=>terrainLevels(source,paint,tile.span,true,true,speed);
  return {recipe,tile,source,paint,levels};
}

it("releases the flat datum inside the heightfield without changing its perimeter or near surface",async()=>{
  const {source,levels}=patch(0);
  const old=await levels(false),fast=await levels(true),full=source.indices.length;
  expect(old.indices.length).toBe(full);
  expect(fast.speedTerrain).toBe(true);
  expect(fast.indices.slice(0,full)).toEqual(source.indices);
  const cut=fast.indices.slice(full,fast.horizon);
  expect(cut.length).toBeLessThan(full/10);
  const vertices=new Set(cut);
  for(let i=0;i<33;i++)for(const v of [i,32*33+i,33*i,33*i+32])expect(vertices.has(v)).toBe(true);
});

it("preserves upward faces, full patch area, relief and both close ranges on rolling ground",async()=>{
  const {source,levels,recipe,paint}=patch(3000);
  const old=await levels(false),fast=await levels(true),full=source.indices.length;
  expect(fast.speedTerrain).toBe(true);
  expect(fast.indices.slice(0,full)).toEqual(source.indices);
  expect(fast.horizon!-full).toBeLessThan((old.horizon!-full)*.9);
  expect(fast.indices.length-fast.horizon!).toBeLessThan(old.indices.length-old.horizon!);
  expect(fast.errors![0]).toBeLessThanOrEqual(.06875);
  expect(fast.errors![1]).toBeLessThanOrEqual(.2);
  const p=source.positions;
  for(const cut of [fast.indices.slice(full,fast.horizon),fast.indices.slice(fast.horizon)]){
    let area=0,least=Infinity;
    for(let i=0;i<cut.length;i+=3){
      const a=cut[i]*3,b=cut[i+1]*3,c=cut[i+2]*3;
      const twice=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
      area+=twice/2;least=Math.min(least,twice);
    }
    expect(least).toBeGreaterThan(0);
    expect(area).toBe(32*32);
    const vertices=new Set(cut);
    for(let i=0;i<source.wear.length;i++)if(paint[i*8+6]>32)expect(vertices.has(i)).toBe(true);
  }
  const box=new T.Box3().setFromArray(p);
  const g=terrainMesh("0,0,0/32",{...source,...fast,fullCount:full,paint,worn:false,
    bounds:[...box.min,...box.max]},recipe.grid,new T.MeshLambertMaterial()).geometry;
  const at=(d:number)=>{
    terrainDetail(g,new T.Vector3(-d,0,0),2,true);
    return g.drawRange.start;
  };
  expect([12,14,20,35,45,31,12].map(at)).toEqual([0,0,full,full,fast.horizon,full,0]);
  g.userData.exactPaint=true;
  expect(at(80)).toBe(0);
});

it("retains the previous cuts for wear, paint, volume meshes, profiles without reduction and risky shapes",async()=>{
  const {source,paint,levels,recipe,tile}=patch(3000);
  expect(speedHeightfield(recipe,tile)).toBe(true);
  expect(speedHeightfield(recipe,{...tile,volume:true})).toBe(false);
  const cut:Stroke={id:1,op:"dig",radiusMm:500,pointsMm:[[33000,0,16000]]};
  const edited={...recipe,edits:[cut]};
  expect(speedHeightfield(edited,tile)).toBe(false);
  expect(speedHeightfield(edited,{...tile,x:-64})).toBe(true);
  expect(await terrainLevels(source,paint,32,true,false,true)).toEqual(await terrainLevels(source,paint,32));
  expect(await terrainLevels(source,paint,32,false,true,true)).toEqual(await terrainLevels(source,paint,32,false));
  paint[100*8+5]=255;
  expect(await levels(true)).toEqual(await levels(false));
  paint[100*8+5]=0;source.wear[100]=128;
  expect(await levels(true)).toEqual(await levels(false));
  const crag=patch(7500);
  expect(await crag.levels(true)).toEqual(await crag.levels(false));
});

it("keeps the normal distant tiers when a full-size trial runs into protected ground",async()=>{
  const {source,paint}=patch(3000);
  const standard=()=>terrainLevels(source,paint,32);
  expect((await standard()).indices.length).toBeGreaterThan(source.indices.length);
  expect(await terrainLevels(source,paint,32,true,true,false,true)).toEqual(await standard());
  source.wear[100]=1;
  expect(await terrainLevels(source,paint,32,true,true,true,true)).toEqual(await standard());
  source.wear[100]=0;
  paint[200*8+5]=255;
  expect(await terrainLevels(source,paint,32,true,true,true,true)).toEqual(await standard());
});
