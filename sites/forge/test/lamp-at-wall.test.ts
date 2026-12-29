import { expect, it } from "vitest";
import { Group, MeshBasicMaterial, Scene, Vector3 } from "three";
import { Blockout } from "../src/blockout.js";
import { layout, studio } from "../src/voxel/studio.js";

/** A room of 6 × 5 m with walls of 20 cm, and the Light tool in hand. */
function room(angle?:number){
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(layout({...studio(),blocks:[{type:"room",x:-3000,y:0,z:-2500,w:6000,d:5000,h:3000,thickness:200,finish:"gray",...(angle?{frame:{x:0,z:0,angle}}:{})}]} as never));
  b.tool="light";
  /** Press where somebody at `from` looks along `along`. */
  return (from:Vector3,along:Vector3,ground:Vector3|null=null)=>{
    const at=b.aim(from,along.normalize(),ground,false)!.clone();
    b.begin(at);
    const next=b.finishDrag()!;
    return {at,lamp:next.lights.at(-1)!};
  };
}

it("stands a lamp that is pressed onto a wall 10 cm before it, and not in its face",()=>{
  const press=room();
  const {at,lamp}=press(new Vector3(0,1,0),new Vector3(-1,0,0));
  expect(at.x).toBeCloseTo(-2.8);
  expect([lamp.x,lamp.y,lamp.z]).toEqual([-2700,3000,0]);
  // From outside it stands outside.
  expect(room()(new Vector3(-6,1,0),new Vector3(1,0,0)).lamp.x).toBe(-3100);
});

it("does so in a room that is turned, too",()=>{
  const {at,lamp}=room(30)(new Vector3(0,1,0),new Vector3(-1,0,0));
  const off=new Vector3(lamp.x/1000-at.x,0,lamp.z/1000-at.z);
  expect(off.length()).toBeCloseTo(.1,2);
  expect(off.x).toBeGreaterThan(0);
});

it("leaves a lamp over the ground or a floor where it was pressed",()=>{
  const {lamp}=room()(new Vector3(0,1.5,0),new Vector3(-1,-1,0));
  expect(lamp.y).toBeGreaterThanOrEqual(2000);
  const ground=new Vector3(9,0,9), {lamp:out}=room()(new Vector3(9,3,9),new Vector3(0,-1,0),ground);
  expect([out.x,out.z]).toEqual([9000,9000]);
});
