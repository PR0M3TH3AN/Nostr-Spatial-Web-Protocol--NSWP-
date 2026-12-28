import { expect,it } from "vitest";
import { Group,Vector3 } from "three";
import { growth, type Growth } from "../src/growth.js";
import { pruneSketch, readSketch, sketchLimit, pointLimit, toBranchSketch } from "../src/tree-sketch.js";
import { TreePen } from "../src/tree-sketch-tools.js";
import { branchSketch, buildPlant, maxTriangles } from "../src/tree-worker.js";
import type { Forge } from "../src/forge.js";

const trunk={points:[[45,300,0],[-100,700,0],[70,970,0]],shoots:2};
const limb={points:[[100,50,0],[230,160,20]],at:40,parent:0};
it("round trips integer sketches, including attached twigs and independent A/B/C limbs",()=>{
  const sketch=readSketch({trunk,branches:[limb,{...limb,parent:1}]});
  const f=growth({sketch,aspan:15,cspan:20},"treeA");
  expect(growth(JSON.parse(JSON.stringify(f)),"treeA")).toEqual(f);
  expect(toBranchSketch(sketch).branches[1]).toMatchObject({parent:4,id:5,t:.4,points:[[.1,.05,0],[.23,.16,.02]]});
  expect(branchSketch(f)!.branches.map(b=>b.id)).toEqual([1,3,4,5]);
  expect(()=>growth({sketch},"plantA")).toThrow();
  expect(()=>growth({sketch},"oak")).toThrow();
  const {shape,card}=buildPlant({kind:"treeA",key:"drawn",form:f});
  expect(shape.index.length/3).toBeLessThanOrEqual(maxTriangles(false));
  expect(shape.position.every(Number.isFinite)).toBe(true);
  expect(card.data.some((v,i)=>i%4===3&&v>0)).toBe(true);
});
it("rejects malformed strokes and excessive or cyclic branch graphs before generation",()=>{
  for(const bad of [null,{}, {branches:[]},{trunk,branches:[],extra:3},
    {branches:Array(sketchLimit+1).fill(limb)}, {trunk:{points:[[0,-30,1]]},branches:[]},
    ...[{parent:1},{at:101},{shoots:9},{unknown:true},{points:[[Infinity,0,0]]},{points:[[1.2,66,0]]},
      {points:[[0,0,0]]},{points:[[0,30,0],[0,30,0]]},{points:[[0,1501,0]]},
      {points:Array.from({length:pointLimit+1},(_,i)=>[i+1,9,2])}].map(p=>({branches:[{...limb,...p}]}))])
    expect(()=>readSketch(bad)).toThrow();
});

it("captures a bounded gesture in specimen space, commits once, and discards cancelled and stale gestures",async()=>{
  const form:Growth={fixed:1,yaw:90};
  const tree={kind:"treeA",x:2000,z:3000,form};
  const b={selectedPlant:tree,state:{},soil:()=>2000,halfExtent:32000};
  const group=new Group();
  const strokes:number[][][]=[];
  const pen=new TreePen({blockout:b,group} as unknown as Forge,()=>false,async pts=>{strokes.push(pts);});
  function draw(){
    pen.arm(form,{at:50,parent:0,width:100,taper:6,shoots:4,reach:100,foliage:100},false);
    expect(pen.enabled()).toBe(true);
    const direction=new Vector3(0,0,-1);
    const start=pen.project(new Vector3(2,7,20),direction)!;
    expect(start.toArray()).toEqual([2,7,3]);
    pen.begin(start);
    expect(group.children).toHaveLength(1);
    for(let i=1;i<=500;i++)pen.move(pen.project(new Vector3(2+i/100,7,20),direction)!);
  }
  draw();
  expect(strokes).toHaveLength(0);
  await pen.end();
  expect(strokes).toHaveLength(1);
  expect(strokes[0].length).toBeLessThanOrEqual(pointLimit);
  expect(strokes[0].at(-1)?.slice(0,2)).toEqual([0,0]);
  expect(strokes[0].at(-1)![2]).toBeGreaterThanOrEqual(493);
  expect(strokes[0].at(-1)![2]).toBeLessThanOrEqual(500);
  expect(group.children).toHaveLength(0);
  draw();
  pen.cancel();
  draw();
  b.selectedPlant={...tree};
  await pen.end();
  expect(group.children).toHaveLength(0);
  expect(strokes).toHaveLength(1);
});

it("prunes a fork, remaps independent descendants and preserves the undo snapshot",()=>{
  const original=readSketch({branches:[limb,{...limb,parent:1},limb,{...limb,parent:3}]});
  const next=pruneSketch(original,1)!;
  expect(next.branches.map(b=>b.parent)).toEqual([0,1]);
  expect(original.branches.map(b=>b.parent)).toEqual([0,1,0,3]);
  expect(pruneSketch(next,1)).toBeUndefined();
});
