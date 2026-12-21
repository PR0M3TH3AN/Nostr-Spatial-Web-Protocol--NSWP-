import { expect, it } from "vitest";
import { Group, PointLight, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { fieldReader } from "../src/voxel/field.js";
import { tilePlan } from "../src/voxel/residency.js";
import { newRecipe, normalize, recipeText, stateRoot } from "../src/voxel/recipe.js";
import { footprint, studio } from "../src/voxel/studio.js";
import { pull } from "../src/handles.js";
import { bake, read } from "../src/horizon.js";
import { packDistrict, unpackDistrict } from "../src/atlas-document.js";
import { thumbnail } from "../src/library.js";
import { sha256Hex } from "../src/voxel/canonical.js";
import type { AtlasStore } from "../src/world-atlas.js";

function mountain(size:320|640,op:"add"|"dig"){
  const r=newRecipe(75,size);
  r.terrain.heightMm=0;
  return normalize({...r,edits:[{id:1,op,radiusMm:160000,pointsMm:[[0,4000,0]],
    profile:{curve:"round",core:25,noise:0,scale:2000,pitchMm:4000,height:100000}}]});
}

it("places, edits and streams lit buildings at mountain and valley elevations",async()=>{
  for(const size of [320,640] as const)for(const op of ["add","dig"] as const){
    const r=mountain(size,op), y=op==="add"?104:-96;
    const group=new Group(), b=new Blockout(new Scene(),group,groundMaterial());
    b.halfExtent=r.boundsMm[3]; b.maxHeightM=r.boundsMm[4]/1000;
    b.soil=b.terrain=fieldReader(r).top;
    b.tool="room";
    b.begin(new Vector3(0,y,0));
    b.move(new Vector3(9,y,9));
    const next=b.finishDrag(0,true);
    const room=next.blocks[0];
    expect(room.y).toBe(y*1000+50);
    next.blocks[0]=pull(room,"up",500,b.halfExtent,true);
    expect(next.blocks[0].h).toBe(room.h+500);
    b.apply(next);
    b.tool="light";
    b.begin(new Vector3(-2,y,-2));
    b.apply(b.finishDrag());
    expect(b.floor(4,4,y+.25,y)).toBeCloseTo(y+.05);
    expect(b.clear(4,y+.05,4,1.8)).toBe(true);
    expect(b.clear(.05,y+.05,4,1.8)).toBe(false);
    expect(group.children.some(l=>l instanceof PointLight && l.position.y===y+2)).toBe(true);
    const recipe=normalize({...r,studio:b.state});
    expect(recipe.format).toBe(5);
    expect(normalize(JSON.parse(recipeText(recipe)))).toEqual(recipe);
    const plan=tilePlan(recipe,[{x:0,z:0}]);
    const levels=[...plan.values()].filter(t=>t.x===0&&t.z===0).map(t=>t.cy);
    expect(levels).toContain(y/8);
    expect(levels.every(cy=>Math.abs(cy-y/8)<=1)).toBe(true);
    if(size===640){
      const h=read(bake(recipe,r));
      expect(h.version).toBe(2);
      expect(()=>read({...h,version:1})).toThrow();
      expect(h.entries[0][3]).toBe(y*10-2);
    }
    const store=new Map<string,Uint8Array>();
    const atlas:AtlasStore={read:async hash=>store.get(hash)!,put:async bytes=>{
      const digest=await sha256Hex(bytes);store.set(digest,bytes);return digest;
    }};
    const doc={recipe,info:{name:"Lodge",world:"d".repeat(24),seed:r.seed,date:1,parent:null,
      thumb:thumbnail([],recipe),root:await stateRoot(recipe),count:1}};
    const release=await packDistrict(atlas,doc);
    expect(release.parts.some(p=>p.slot==="scene")).toBe(true);
    expect(await unpackDistrict(atlas,release)).toEqual(doc);
  }
});

it("requires the extended landscape and checks roofs, stairs, columns and light limits",()=>{
  const room=footprint("room",[0,104,0],[9,104,9],500,3000,200,"gray");
  const r=mountain(640,"add");
  const s={...studio(),blocks:[room]};
  expect(()=>normalize({...newRecipe(1,640),studio:s})).toThrow();
  expect(()=>normalize({...r,edits:[],studio:s})).toThrow();
  for(const extra of [{y:381000,roof:true},{y:-127000,steps:2000},{y:-127000,base:2000},{y:-127900},{y:384000}]){
    expect(()=>normalize({...r,studio:{...s,blocks:[{...room,...extra}]}})).toThrow();
  }
  const l={x:0,y:200000,z:0,color:0xffffff,power:100,range:4000};
  expect(()=>normalize({...newRecipe(1,640),studio:{...studio(),lights:[l]}})).toThrow();
  for(const y of [-128001,384001]){
    expect(()=>normalize({...r,studio:{...s,lights:[{...l,y}]}})).toThrow();
  }
});
