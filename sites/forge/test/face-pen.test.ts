import {it,expect,beforeEach,afterEach} from "vitest";
import {Group,Scene,Vector3,MeshBasicMaterial} from "three";
import {Blockout} from "../src/blockout.js";
import {faceCuts} from "../src/new-kinds.js";
import {lakeside} from "../src/lakeside.js";
import {furnished} from "../src/cut-examples.js";

beforeEach(()=>{faceCuts.open=true;});
afterEach(()=>{faceCuts.open=false;});

function cabin(mode:"Rectangle"|"Outline"="Rectangle"){
  const b=new Blockout(new Scene(),new Group(),new MeshBasicMaterial());
  b.apply(furnished(lakeside(),"cabin").studio!);
  b.tool="select";
  const eye=new Vector3(-2,1.65,-2.5);
  const aim=(z:number,y:number)=>b.aim(eye,new Vector3(-4.8,y,z).sub(eye).normalize(),null,false)!;
  b.begin(aim(-2.5,1.65));
  expect(b.materialTarget).toEqual({on:"-X",side:"in"});
  b.penFace.arm(mode);
  const draw=()=>{
    expect(b.begin(aim(-2.95,1.25))).toBe(true);
    b.move(aim(-2.05,1.95));
    expect(b.finishDrag()).toBe(b.state);
  };
  return {b,aim,draw};
}
it("draws the picture trial's outline then pulls it out as one finished change",()=>{
  const {b,aim,draw}=cabin();
  draw();
  expect(b.penFace.mesh.visible).toBe(true);
  expect(b.begin(aim(-2.5,1.6))).toBe(true);
  b.move(aim(-2.5,1.97));
  expect(b.dimensions).toContain("0.375 m");
  const next=b.finishDrag();
  expect(next.blocks[0].cuts!.at(-1)).toMatchObject({on:"-X",depth:375});
  expect(b.state.blocks[0].cuts).toHaveLength(4);
  expect(b.penFace.mesh.visible).toBe(false);
});
it("drags down through the full thickness and stops there",()=>{
  const {b,aim,draw}=cabin();draw();
  b.begin(aim(-2.5,1.6));b.move(aim(-2.5,1.1));
  expect(b.dimensions).toContain("through");
  expect(b.finishDrag().blocks[0].cuts!.at(-1)?.depth).toBe(-200);
});
it("drops the pending outline on cancel",()=>{
  const {b,draw}=cabin();draw();b.cancel();
  expect(b.penFace.mesh.visible).toBe(false);
  expect(b.penFace.mode).toBeUndefined();
  expect(b.state.blocks[0].cuts).toHaveLength(4);
});
it("lets go outside without an edit",()=>{
  const {b,aim,draw}=cabin();draw();
  b.begin(aim(-2.5,1.6));b.move(aim(1,1));
  expect(b.finishDrag()).toBe(b.state);
  expect(b.penFace.mesh.visible).toBe(false);
});
it("closes a stepped hand outline on release",()=>{
  const {b,aim}=cabin("Outline");
  b.begin(aim(-3,1.1));
  for(const [z,y] of [[-2,1.1],[-2,1.5],[-2.5,1.5],[-2.5,2],[-3,2]])b.move(aim(z,y));
  expect(b.finishDrag()).toBe(b.state);
  b.begin(aim(-2.8,1.3));b.move(aim(-2.8,1.5));
  expect(b.finishDrag().blocks[0].cuts!.at(-1)?.points).toHaveLength(6);
});
it.each(["floor","ceiling"] as const)("draws directly on the cabin %s",on=>{
  const {b}=cabin();
  const eye=new Vector3(-2,1.65,-2.5),y=on==="floor"?.1:3.1;
  b.screenUp.set(0,0,on==="floor"?-1:1);
  const hit=(x:number,z:number)=>b.aim(eye,new Vector3(x,y,z).sub(eye).normalize(),null,false)!;
  expect(b.begin(hit(-2.7,-2.9))).toBe(true);
  b.move(hit(-1.3,-2.1));
  expect(b.finishDrag()).toBe(b.state);
  expect(b.begin(hit(-2,-2.5))).toBe(true);
  b.move(hit(-2,-2.5+b.screenUp.z*.25));
  expect(b.finishDrag().blocks[0].cuts!.at(-1)).toMatchObject({on,depth:250,points:[[2300,2100],[3700,2100],[3700,2900],[2300,2900]]});
});
