import { expect, it } from "vitest";
import { riverNetwork } from "../src/landscape-rivers.js";
import { landscapeWorld } from "../src/landscape-world.js";
import { checked } from "../src/library.js";
import { fieldAt, hillsHeight } from "../src/voxel/field.js";

it("traces bounded downhill tributaries with shared confluence heights across the four regional maps",()=>{
  for(const kind of ["canyon","rockies","moor","fold"] as const){
    const r=landscapeWorld(73,640,kind);
    const marks=riverNetwork(r);
    const streams=marks.filter(m=>m.kind==="river");
    expect(streams.length).toBeGreaterThan(1);
    expect(streams.length).toBeLessThanOrEqual(5);
    const trunk=streams.at(-1)!;
    for(const [i,m] of streams.entries()){
      expect(m.points.length).toBeLessThanOrEqual(81);
      expect(m.points.every(([x,z,y],k)=>x*x+z*z>5000**2 &&
        y<=Math.max(r.studio!.sea??-8000,hillsHeight(r,x,z)) &&
        (!k || m.points[k-1][2]>=y))).toBe(true);
      if(m!==trunk){
        expect(m.radius).toBeLessThan(trunk.radius);
        expect(streams.slice(i+1).flatMap(b=>b.points)).toContainEqual(m.points.at(-1));
      }
    }
    const [x,z,y]=trunk.points.at(-1)!;
    if(kind==="fold")expect(marks[0]).toMatchObject({kind:"pond",points:[[x,z,y]]});
    else if(kind==="rockies")expect(Math.max(Math.abs(x),Math.abs(z))).toBe(320000);
    else expect(y).toBe(r.studio!.sea);
  }
});

it("stores deterministic, removable river strokes that carve the native bed",()=>{
  for(const size of [64,320,640] as const){
    const r=landscapeWorld(73,size,"moor");
    const marks=riverNetwork(r);
    expect(marks).toEqual(riverNetwork(r));
    const saved=checked({...r,studio:{...r.studio,marks}});
    expect(saved.studio!.marks).toEqual(marks);
    const trunk=marks.at(-1)!;
    const [x,z,y]=trunk.points[Math.floor(trunk.points.length/2)];
    expect(fieldAt(saved,x,y,z)).toBeGreaterThan(0);
    const cleared=checked({...saved,studio:{...saved.studio,marks:[]}});
    expect(fieldAt(cleared,x,y,z)).toBeLessThan(0);
  }
});

it("never fabricates drainage on flat or fully submerged land",()=>{
  expect(riverNetwork(landscapeWorld(73,640,"flat"))).toEqual([]);
  const r=landscapeWorld(73,64,"moor");
  r.studio!.sea=24000;
  expect(riverNetwork(r)).toEqual([]);
});
