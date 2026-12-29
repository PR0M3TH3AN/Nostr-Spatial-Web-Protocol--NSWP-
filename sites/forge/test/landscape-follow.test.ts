import { afterEach,expect,it } from "vitest";
import { followLandscape } from "../src/landscape-follow.js";
import { generateLandscape } from "../src/landscape-generation.js";
import { prepareCover } from "../src/region-cover.js";
import { identityCurve,type ElevationCurve,type ElevationRegion } from "../src/voxel/elevation-curve.js";
import { adjustedStudio,fieldReader,hillsHeight,sculptedBasin } from "../src/voxel/field.js";
import { normalize,recipeText,type Recipe } from "../src/voxel/recipe.js";
import type { Mark } from "../src/voxel/studio.js";
import { highWater } from "../src/new-kinds.js";

afterEach(()=>{highWater.open=true;});

const steep={...identityCurve(),scale:200,terraces:8};
const flat={...identityCurve(),scale:25};
const options={erosion:60,rivers:true,vegetation:false};
function grade(before:Recipe,curve?:ElevationCurve,sea=before.studio?.sea,regions?:ElevationRegion[]) {
  return followLandscape(before,normalize({...before,studio:{...before.studio,sea},
    terrain:{...before.terrain,map:{...before.terrain.map,curve,regions}}}));
}

it("changes generated river levels without redrawing paths, reversing falls or drifting on reset",()=>{
  for(const size of [64,320,640] as const){
    const original=generateLandscape(73,size,"fold",100,60,options);
    const saved=recipeText(original);
    const raised=grade(original,steep);
    const marks=raised.studio!.marks!;
    expect(marks).toHaveLength(original.studio!.marks!.length);
    expect(marks.some(m=>m.followBank!==undefined)).toBe(true);
    for(const [i,m] of marks.entries()){
      expect(m.points.map(([x,z])=>[x,z])).toEqual(original.studio!.marks![i].points.map(([x,z])=>[x,z]));
      expect(m.points.every(([,,h],j)=>h>=-8000 && h<=384000 && (!j || h<=m.points[j-1][2]))).toBe(true);
      if(m.kind==="river" && i<marks.length-1)expect(marks.slice(i+1).flatMap(other=>other.points)).toContainEqual(m.points.at(-1));
      if(m.kind==="pond")expect(m.points[0]).toEqual(marks.at(-1)!.points.at(-1));
    }
    const lowered=grade(normalize(JSON.parse(recipeText(raised))),flat);
    expect(recipeText(grade(lowered))).toBe(saved);
    expect(recipeText(original)).toBe(saved);
  }
},15000);

// Traced again with water allowed at any height, its rivers come out longer: they weren't known as its own, and stayed where they were as the ground rose.
it("follows the ground in a world made while no water lay above 24 m, and goes back to its bytes on reset",()=>{
  for(const [kind,size] of [["moor",640],["fold",640],["fold",320],["fold",64]] as const){
    highWater.open=false;
    const original=generateLandscape(73,size,kind,100,60,options), saved=recipeText(original);
    highWater.open=true;
    const before=original.studio!.marks!;
    const tall={...identityCurve(),scale:160,terraces:5}, raised=grade(original,tall);
    const base=normalize({...raised,edits:[]});
    let up=0;
    for(const [i,m] of raised.studio!.marks!.entries()){
      expect(m.followBank).toBeGreaterThan(0);
      const [x,z,y]=m.points[0];
      expect(y).toBe(Math.max(raised.studio!.sea??-127000,hillsHeight(base,x,z)-m.followBank!));
      up=Math.max(up,y-before[i].points[0][2]);
    }
    if(size===640)expect(up).toBeGreaterThan(5000);
    expect(recipeText(grade(normalize(JSON.parse(recipeText(raised)))))).toBe(saved);
  }
},30000);

it("keeps a curved world's hand edits and deleted trunk through local grading and sea changes",()=>{
  const source=generateLandscape(73,640,"moor",100,60,{...options,curve:flat});
  const streams=source.studio!.marks!.slice(0,-1);
  expect(streams.length).toBeGreaterThan(0);
  streams[0].falls={seed:21,rocks:60,style:"silk"};
  const manual:Mark={kind:"river",natural:true,after:0,radius:1200,depth:610,points:[[0,0,6111],[1000,1000,5211]]};
  const pond:Mark={kind:"pond",natural:true,after:0,radius:1700,depth:350,points:[[1000,1300,5200]]};
  const authored=normalize({...source,studio:{...source.studio,marks:[...streams,manual,pond]},
    edits:[{id:1,op:"add",radiusMm:1000,pointsMm:[[0,4000,0]]}]});
  const [x,z]=streams[0].points[0];
  const changed=grade(authored,flat,8100,[{strokes:[[x,z,85000]],curve:steep}]);
  const marks=changed.studio!.marks!;
  expect(marks).toHaveLength(streams.length+2);
  expect(marks[0].falls).toEqual(authored.studio!.marks![0].falls);
  expect(marks[0].points.every(([,,y])=>y>=8100)).toBe(true);
  expect(marks.slice(-2)).toEqual([manual,pond]);
  expect(changed.edits).toEqual(authored.edits);
  expect(recipeText(grade(changed,flat,4000))).toBe(recipeText(authored));
},10000);

it("preserves planted rows, filters drowned roots and resamples ground when sea recedes",()=>{
  const r=generateLandscape(73,64,"moor",100,60,{...options,rivers:false,vegetation:true});
  r.studio!.plants!.shift();
  r.studio!.plants![0].scale=128;
  const before=prepareCover(r), submerged=grade(r,flat,24000);
  expect(prepareCover(submerged).plants).toHaveLength(0);
  expect(submerged.studio!.plants).toEqual(r.studio!.plants);
  const exposed=grade(submerged,flat,4000), cover=prepareCover(exposed);
  expect(cover.plants[0]).toEqual(before.plants[0]);
  expect(cover.heights[0]).not.toBe(before.heights[0]);
  expect(cover.heights[0]).toBe(fieldReader(exposed).top(cover.plants[0].x,cover.plants[0].z));
  expect(recipeText(grade(exposed))).toBe(recipeText(r));
});

it("only accepts bounded freeboard on generated channel shapes",()=>{
  const r=generateLandscape(73,64,"canyon",100,60,options);
  const m=r.studio!.marks!.at(-1)!;
  for(const change of [{followBank:119},{followBank:294},{followBank:180.1},{kind:"forest"},
    {after:3},{natural:undefined},{falls:{layer:true}}]){
    expect(()=>normalize({...r,studio:{...r.studio,marks:[{...m,followBank:230,...change}]}})).toThrow();
  }
});

it("keeps generated rivers on ground that a curve lifts high, and gives them back as they were",()=>{
  const original=generateLandscape(73,640,"fold",100,60,options);
  const high=grade(original,{points:[[-250,1000],[1000,1000]],scale:100,terraces:0}),{top}=fieldReader(high);
  expect(high.format).toBe(49);
  for(const m of adjustedStudio(high)!.marks!){
    expect(m.points.length).toBeGreaterThan(0);
    for(const [x,z,y] of m.points)expect(Math.abs(top(x,z)-y)).toBeLessThan(3000);
  }
  expect(recipeText(grade(high))).toBe(recipeText(original));
});

it("suspends unsupported reaches of a world from before without recutting the peak or losing mark indices",()=>{
  highWater.open=false;
  const original=generateLandscape(73,640,"fold",100,60,options);
  const raw=recipeText(original);
  const high=grade(original,{points:[[-250,1000],[1000,1000]],scale:100,terraces:0});
  const visible=adjustedStudio(high)!;
  expect(visible.marks).toHaveLength(original.studio!.marks!.length);
  expect(visible.marks!.every(m=>m.points.length===0)).toBe(true);
  expect(high.studio!.marks!.every(m=>m.points.length>0)).toBe(true);
  expect(sculptedBasin(high)).toBeNull();
  expect(prepareCover(high).plan.wet).toBe(false);
  expect(recipeText(grade(high))).toBe(raw);
  const partial=grade(original,steep);
  const subset=adjustedStudio(partial)!;
  expect(subset.marks!.some((m,i)=>m.points.length<original.studio!.marks![i].points.length)).toBe(true);
  expect(sculptedBasin(partial)).not.toBeNull();
},10000);
