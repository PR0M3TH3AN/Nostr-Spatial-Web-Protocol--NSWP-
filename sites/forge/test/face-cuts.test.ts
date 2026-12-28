import {expect,it} from "vitest";
import {Group,Scene,Vector3,MeshBasicMaterial} from "three";
import {Blockout} from "../src/blockout.js";
import {faceCuts} from "../src/new-kinds.js";
import {rectangle,putCut} from "../src/face-pen.js";
import {type FaceCut} from "../src/voxel/face-cuts.js";
import {layout,studio,type Block} from "../src/voxel/studio.js";
import {normalize,recipeText,stateRoot} from "../src/voxel/recipe.js";
import {checked,pack,unpack} from "../src/library.js";
import {applyEdit,difference} from "../src/collaboration.js";

const cut=(depth=-200,on:FaceCut["on"]="-Z"):FaceCut=>({on,depth,points:rectangle(2200,0,3800,2300)});
const room=(more:Partial<Block>={}):Block=>({type:"room",x:0,y:1000,z:0,w:6000,d:5000,h:3000,thickness:200,finish:"gray",roof:true,roofStyle:"flat",...more});
const state=(more:Partial<Block>={})=>layout({...studio(),blocks:[room(more)]});
function build(...cuts:FaceCut[]){
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(state({cuts}));return b;
}

it("reads 32 while the normal authoring switch stays closed",async()=>{
  expect(faceCuts.open).toBe(false);
  expect(()=>putCut(room(),cut())).toThrow();
  const r=normalize({seed:8,studio:state({cuts:[cut()]})});
  expect(r.format).toBe(32);
  const bytes=await pack(new TextEncoder().encode(recipeText(r)));
  const next=checked(JSON.parse(new TextDecoder().decode(await unpack(bytes))));
  expect(await stateRoot(next)).toBe(await stateRoot(r));
});

it("keeps an older room's bytes and hash on reversing a shared edit",async()=>{
  const r=normalize({seed:9,studio:state()});
  const after=state({cuts:[cut()]});
  const d=difference(r.studio!,after);
  expect(JSON.stringify(d).length).toBeLessThan(3200);
  const changed=applyEdit(r,d);
  expect(changed.studio!.blocks[0].cuts).toEqual([cut()]);
  const restored=applyEdit(changed,difference(after,r.studio!));
  expect(recipeText(restored)).toBe(recipeText(r));
  expect(await stateRoot(restored)).toEqual(await stateRoot(r));
});

it.each([27,28,29,30,31])("reads existing terrain format %i",format=>{
  expect(normalize({seed:9,format}).seed).toBe(9);
});
it.each([26,36,37,39])("does not claim another reader's format %i",format=>{
  expect(()=>normalize({seed:9,format})).toThrow(/newer/);
});
it("rejects overlapping outlines",()=>expect(()=>state({cuts:[cut(),cut(200)]})).toThrow(/apart/));
it("keeps a corner intact",()=>expect(()=>state({cuts:[{...cut(),points:rectangle(100,0,900,1700)}]})).toThrow(/corner/));
it("keeps a fitted window intact",()=>expect(()=>state({cuts:[cut()],openings:[{wall:"-Z",width:1500,height:1100,offset:0,sill:800}]})).toThrow(/window/));
it("refuses a shortening that would remove the edge of a cut",()=>{
  expect(state({cuts:[cut()]}).blocks[0].cuts).toHaveLength(1);
  expect(()=>state({cuts:[cut()],w:3900})).toThrow(/corner/);
});
it("walks through a door and stops at its jamb",()=>{
  const b=build(cut());
  for(let z=-.5;z<.7;z+=.1)expect(b.clear(3,1,z,1.75)).toBe(true);
  expect(b.clear(2,1,.1,1.75)).toBe(false);
});
it("keeps a back wall inside a niche",()=>{
  const b=build(cut(-150));
  expect(b.clear(3,1,.1,1.75)).toBe(false);
  expect(b.aim(new Vector3(3,2,2),new Vector3(0,0,-1),null,false)!.z).toBeCloseTo(.05);
});
it("stands on a ledge",()=>{
  const b=build({...cut(600),points:rectangle(1500,400,4500,500)});
  expect(b.floor(3,.5,2,0)).toBe(1.5);
  expect(b.clear(3,1.5,.5,1.75)).toBe(true);
});
it("uses the same L-shaped outline for standing and walking",()=>{
  const b=build({on:"floor",depth:400,points:[[500,500],[4000,500],[4000,1500],[1500,1500],[1500,4000],[500,4000]]});
  expect(b.floor(1,3,2,0)).toBeCloseTo(1.4);
  expect(b.floor(3,1,2,0)).toBeCloseTo(1.4);
  expect(b.floor(3,3,2,0)).toBe(1);
});
it("opens a hole through the slab",()=>{
  const b=build({on:"floor",depth:-200,points:rectangle(1500,1500,4000,4000)});
  expect(b.floor(3,3,2,0)).toBe(0);
});
it("lowers headroom only below a ceiling projection",()=>{
  const b=build({on:"ceiling",depth:1400,points:rectangle(1500,1500,4000,4000)});
  expect(b.clear(3,1,3,1.75)).toBe(false);
  expect(b.clear(1,1,3,1.75)).toBe(true);
});
it("opens a flat ceiling including its visible cap",()=>{
  const b=build({on:"ceiling",depth:-180,points:rectangle(1500,1500,4000,4000)});
  expect(b.aim(new Vector3(3,2,3),new Vector3(0,1,0),null,false)).toBeNull();
  expect(b.roofs.cap.count).toBe(0);
});
it("uses the exact slab height unless a ceiling has been split",async()=>{
  const {roofPart}=await import("../src/blockout.js");
  const piece={...room(),y:4001};
  expect(roofPart(room(),piece)).toBe(false);
  expect(roofPart(room(),{...piece,y:4000})).toBe(true);
  expect(roofPart(room({cuts:[cut()]}),piece)).toBe(false);
  expect(roofPart(room({cuts:[cut(-80,"ceiling")]}),piece)).toBe(true);
});
it("carries stone across the full wall around a recess",async()=>{
  const {RoomSkins,SkinRows}=await import("../src/skin-draw.js");
  const {architecture}=await import("../src/voxel/architecture.js");
  const b=room({cuts:[cut(-150,"-X")],skins:[{on:"-X",side:"in",finish:"cobble"}]});
  const paint=new RoomSkins(b,new SkinRows());
  const wall=architecture(b).filter(p=>p.x===0&&p.y>=b.y&&p.w<=200);
  expect(wall.length).toBeGreaterThan(2);
  for(const p of wall)expect(paint.box(p,[0,0,0,0,0,0])[0]).toBeGreaterThan(0);
});
