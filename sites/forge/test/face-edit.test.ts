import {it, expect} from "vitest";
import { Group, Scene, Vector3 } from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { canClip, clipCorner, pullEdge } from "../src/voxel/face-edit.js";
import { knots, trace, type Point } from "../src/voxel/sketch.js";
import { layout, studio, footprint, faces, type Block } from "../src/voxel/studio.js";
import { normalize, recipeText } from "../src/voxel/recipe.js";
import { pull } from "../src/handles.js";

const room=()=>footprint("room",[0,4,0],[9,4,9],500,3000,200,"gray");
function selected(p:Block){
  const b=new Blockout(new Scene(),new Group(),groundMaterial());
  b.apply(layout({...studio(),blocks:[p]}));
  b.tool="select";
  b.free=true;
  b.pick={index:0,light:false};
  b.highlight();
  return b;
}
const aim=(b:Blockout,x:number,z:number)=>b.aim(new Vector3(x,15,z),new Vector3(0,-1,0),null,false)!;
const outline:Point[]=[[0,0],[9000,0],[9000,8000],[0,8000]];

it("clips each corner without assigning the door to the new bevel or losing the kit on reload",()=>{
  for(const door of faces)for(let i=0;i<4;i++){
    const p={...room(),door,profile:"timber" as const,roof:true as const,windows:true as const,trim:true as const,frame:{angle:3300,x:0,z:0}};
    const next=clipCorner(p,i,1600);
    const r=normalize({seed:1,studio:{...studio(),blocks:[next]}});
    const restored=normalize(JSON.parse(recipeText(r))).studio!.blocks[0];
    expect(restored).toEqual(next);
    const pts=knots(next), k=next.sketch!.entrance!;
    expect(pts).toHaveLength(5);
    const axis=door.endsWith("X")?0:1;
    expect([pts[k][axis],pts[(k+1)%5][axis]]).toEqual(Array(2).fill(door.startsWith("+")?8900:100));
    expect(p.door).toBe(door);
  }
});

it("uses real desktop/controller rays for parallel edge edits in either winding and rotated frames",()=>{
  for(const pts of [outline,[...outline].reverse()]) {
    const b=selected({...trace("room",pts,4000,3000,200,"orange",0),frame:{angle:9000,x:0,z:0}});
    expect(b.begin(aim(b,0,4.5))).toBe(true);
    b.move(aim(b,1.5,4.2));
    expect(knots(b.state.blocks[0])).toEqual(pts);
    const next=b.finishDrag();
    expect(knots(next.blocks[0])).toEqual(pts.map(([x,z])=>[x,z||-1500]));
  }
});
it("bevel previews cancel or commit one new corner without mutating a rectangular brush",()=>{
  const b=selected(room());
  b.handles.clip=b.selectedBlock;
  b.highlight();
  for(const cancel of [true,false]){
    expect(b.begin(aim(b,.1,.1))).toBe(true);
    b.move(aim(b,1.3,1.0));
    expect(b.selectedBlock!.sketch).toBeUndefined();
    if(cancel)b.cancel();
    else expect(knots(b.finishDrag().blocks[0]).slice(0,2)).toEqual([[100,1600],[1600,100]]);
  }
});
it("refuses clipped joints, lofts and strips and preserves the original when dragged too far",()=>{
  const p=trace("floor",outline,4000,3000,200,"orange",0);
  expect(canClip(room(),true)).toBe(false);
  expect(canClip({...room(),loft:{rise:3000,bay:900,side:"left"}},false)).toBe(false);
  expect(canClip(trace("path",outline,4000,3000,200,"orange",1000),false)).toBe(false);
  expect(()=>pullEdge(p,0,0,9000,100)).toThrow(/corner/);
  expect(()=>clipCorner(p,0,8100)).toThrow(/corner/);
  expect(knots(p)).toEqual(outline);
});
it("keeps tall building pulls inside the active height band",()=>{
  expect(pull({...room(),y:300000},"up",2000,320000,true).h).toBe(5000);
  expect(pull({...room(),type:"floor",y:-120000},"up",-20000,320000,true).y).toBe(-128000);
});
