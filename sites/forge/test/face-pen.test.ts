import {it,expect,beforeEach} from "vitest";
import {Group,Scene,Vector3,MeshBasicMaterial} from "three";
import {Blockout} from "../src/blockout.js";
import {faceCuts} from "../src/new-kinds.js";
import {lakeside} from "../src/lakeside.js";
import {furnished} from "../src/cut-examples.js";
import {MENU_ORDER} from "../../../packages/sdk/src/console.js";

beforeEach(()=>{faceCuts.open=true;});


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
  expect(b.dimensions).toContain("0.38 m");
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
it("keeps pulling past the edge of a wall",()=>{
  const {b,aim,draw}=cabin();draw();
  b.begin(aim(-2.5,1.6));b.move(aim(-2.5,3.6));
  expect(b.penFace.body.visible).toBe(true);
  expect(b.finishDrag().blocks[0].cuts!.at(-1)?.depth).toBeGreaterThan(1900);
});
it("lets go outside during the outline without an edit",()=>{
  const {b,aim}=cabin();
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
it("selects the finished niche, moves it, resizes an edge and pulls again",()=>{
  const {b,aim}=cabin();b.penFace.cancel();
  const first=b.state.blocks[0].cuts!;
  expect(b.begin(aim(-3.75,1.5))).toBe(true);
  expect(b.finishDrag()).toBe(b.state);
  expect(b.penFace.selected?.index).toBe(0);
  expect(b.dimensions).toContain("1.2 × 0.95 m");
  b.begin(aim(-3.75,1.5));b.move(aim(-3.75,1.75));
  b.apply(b.finishDrag());
  expect(b.state.blocks[0].cuts!.slice(1)).toEqual(first.slice(1));
  expect(b.state.blocks[0].cuts![0].points[0]).toEqual([650,1200]);
  b.begin(aim(-3.75,2.24));b.move(aim(-3.75,2.44));b.apply(b.finishDrag());
  expect(b.state.blocks[0].cuts![0].points[2]).toEqual([1850,2350]);
  expect(b.penFace.selected?.index).toBe(0);
  b.penFace.pull();
  b.begin(aim(-3.75,1.5));b.move(aim(-3.75,1.6));
  expect(b.finishDrag().blocks[0].cuts![0].depth).toBe(-50);
});
it("can choose the empty space of a through cut",()=>{
  const {b,aim,draw}=cabin();draw();
  b.begin(aim(-2.5,1.6));b.move(aim(-2.5,1));b.apply(b.finishDrag());
  b.penFace.cancel();
  b.begin(aim(-2.5,1.6));
  expect(b.penFace.selected?.index).toBe(4);
});
it("pulls along the projected normal when seen from the side",()=>{
  const {b,aim,draw}=cabin();draw();
  const eye=new Vector3(-2,1.6,-.6);
  const pick=(z:number)=>b.aim(eye,new Vector3(-4.8,1.6,z).sub(eye).normalize(),null,false)!;
  b.begin(pick(-2.5));b.move(pick(-2.9));
  expect(b.finishDrag().blocks[0].cuts!.at(-1)!.depth).toBeGreaterThan(0);
});
it("keeps the original shape after a move would cut across its shelf",()=>{
  const {b,aim}=cabin();b.penFace.cancel();
  b.begin(aim(-3.75,1.5));b.move(aim(-3.75,1.25));
  expect(()=>b.finishDrag()).toThrow(/apart/);
  expect(b.penFace.selected?.index).toBe(0);
  expect(b.penFace.selected?.cut.points[0]).toEqual([650,950]);
});
it("locks the pull direction after two centimetres even if the hand turns downward",()=>{
  const {b,draw}=cabin();draw();
  const eye=new Vector3(-2,1.6,-.6);
  const point=(z:number,y:number)=>b.aim(eye,new Vector3(-4.8,y,z).sub(eye).normalize(),null,false)!;
  b.begin(point(-2.5,1.6));
  b.move(point(-2.5,1.59));
  b.move(point(-2.8,1.6));
  b.move(point(-2.8,.6));
  expect(b.finishDrag().blocks[0].cuts!.at(-1)!.depth).toBeGreaterThan(0);
});

import {Color,Matrix4,InstancedMesh,Raycaster} from "three";
it("gives the projection side and niche soffit outward normals and painted surfaces",()=>{
  const {b,draw,aim}=cabin();draw();
  b.begin(aim(-2.5,1.6));b.move(aim(-2.5,1.97));
  b.apply(b.finishDrag());
  const boxes=(b as unknown as {boxes:InstancedMesh}).boxes;
  for(const [origin,dir,normal] of [
    [[-4.6,1.6,-3.2],[0,0,1],[0,0,-1]],
    [[-4.9,1.6,-3.75],[0,1,0],[0,-1,0]],
  ]){
    const hit=new Raycaster(new Vector3(...origin),new Vector3(...dir)).intersectObject(boxes)[0];
    expect(hit.face!.normal.toArray()).toEqual(normal);
    const i=hit.instanceId!,c=new Color(),m=new Matrix4();
    boxes.getMatrixAt(i,m);boxes.getColorAt(i,c);
    expect(m.determinant()).toBeGreaterThan(0);
    expect(Math.min(c.r,c.g,c.b)).toBeGreaterThan(.05);
    expect(boxes.geometry.getAttribute("finishKind").getX(i)%8).toBe(3);
  }
});
it("in a headset every line, dot and shade in the world is drawn behind the menu",()=>{
  const {b,draw}=cabin();
  draw();
  const over:string[]=[];
  b.penFace.mesh.parent!.traverse(o=>{if(o.renderOrder>=MENU_ORDER)over.push(o.name||o.type+" "+o.renderOrder);});
  expect(over).toEqual([]);
  // Among themselves as before: the shade, its lines, its dots, and all of them over the arrows.
  const {body,mesh,dots}=b.penFace;
  expect([28,body.renderOrder,mesh.renderOrder,dots.renderOrder]).toEqual([28,body.renderOrder,mesh.renderOrder,dots.renderOrder].sort((x,y)=>x-y));
});
