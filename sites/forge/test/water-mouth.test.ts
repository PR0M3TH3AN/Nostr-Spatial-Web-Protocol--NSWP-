import { expect, it } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { Landscape, index } from "../src/landscape.js";
import { cascade } from "../src/voxel/basins.js";
import { adjustedStudio, fieldReader } from "../src/voxel/field.js";
import { normalize } from "../src/voxel/recipe.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { waterGeometry } from "../src/water.js";

const pond:Mark={kind:"pond",natural:true,points:[[0,0,4000]],radius:3200,depth:1300};
const river:Mark={kind:"river",natural:true,radius:1400,depth:600,
  points:[[-1700,-7500,9500],[-450,-4200,8500],[200,-2600,3930],[250,0,3400]]};
function draw(marks:Mark[],sea?:number){
  const r=normalize({seed:4,studio:{...studio(),marks,sea}});
  const l=new Landscape();
  l.compile(r.studio!,[],()=>true);
  return {l,read:fieldReader(r)};
}

it("meets a pool at its own level in either paint order, without an underwater bank or a dry seam",()=>{
  for (const marks of [[pond,river],[river,pond]]) {
    const {l,read}=draw(marks);
    expect(l.level(250,0)).toBe(4000);
    expect(read.top(0,0)).toBeLessThan(3000);
    for(let x=-1250;x<=1500;x+=125){
      expect(l.level(x,0)).toBe(4000);
      expect(l.bank[index(x,0)]).toBeLessThan(150);
      expect(read.top(x,0)).toBeLessThan(3900);
    }
    const g=waterGeometry(l,true);
    expect(g.getAttribute("impact").array.some(v=>v>0)).toBe(true);
    const pos=g.getAttribute("position"), seen=new Map<string,number[]>();
    for(let i=0;i<pos.count;i++){
      const key=pos.getX(i)+","+pos.getZ(i);
      const row=[pos.getY(i),...["shore","channel","lateral","impact"].map(name=>g.getAttribute(name).getX(i)),
        ...g.getAttribute("current").array.slice(4*i,4*i+4)];
      if(seen.has(key))expect(row).toEqual(seen.get(key));
      seen.set(key,row);
    }
    g.dispose();
  }
});

it("settles a high outlet into the pond without mutating the saved channel and clears flow under sea level",()=>{
  const end:Mark={...river,points:[[0,-6000,7000],[0,0,4230]]};
  const {l}=draw([end,pond]);
  expect(l.level(125,625)).toBe(4000);
  expect(end.points[1][2]).toBe(4230);
  const ocean=draw([river],4000).l;
  expect(ocean.level(0,0)).toBe(4000);
  expect(ocean.grade[index(0,0)]).toBe(0);
  expect(ocean.flow[2*index(0,0)+1]).toBe(0);
});

it("accelerates over a high lip and keeps filaments across the river in all four directions",()=>{
  expect(cascade(.5,0,3)).toBeCloseTo(.25);
  for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
    const {l}=draw([{...river,points:[[-1000*dx,-1000*dz,8500],[1000*dx,1000*dz,4000]]}]);
    const a=index(500*dz,-500*dx),b=index(-500*dz,500*dx);
    expect(l.lateral![a]-l.lateral![b]).toBe(1000);
    expect(l.flow[2*a]*dx+l.flow[2*a+1]*dz).toBe(100);
    expect(l.level(-500*dx,-500*dz)).toBeGreaterThan(l.level(500*dx,500*dz));
  }
});

// A lake with a river running in from the north and one running out to the south.
const lake:Mark={kind:"pond",natural:true,after:0,points:[[0,0,3900]],radius:6000,depth:1200};
const inflow:Mark={kind:"river",natural:true,after:0,radius:1800,depth:500,points:[[0,-20000,5000],[0,-10000,4000],[0,-2000,3900]]};
const outflow:Mark={kind:"river",natural:true,after:0,radius:1800,depth:500,points:[[0,2000,3900],[0,12000,3900],[0,22000,3000]]};
const sculpted=(op:"add"|"dig",z:number,times=3)=>{
  const edits=Array.from({length:times},(_,i)=>({id:i+1,op,joins:true as const,radiusMm:4000,pointsMm:[[0,3700,z]] as [number,number,number][],
    profile:{curve:"round" as const,height:900,core:20,noise:0,scale:8000}}));
  const r=normalize({seed:4,terrain:{heightMm:0},edits,studio:{...studio(),marks:[lake,inflow,outflow]}});
  const l=new Landscape(); l.compile(adjustedStudio(r)!,[],()=>true);
  return {r,l,read:fieldReader(r)};
};
const along=(l:Landscape)=>Array.from({length:161},(_,i)=>l.level(125,-20000+i*250));

it("keeps one falling surface from river to lake to river, however the ground at the joints is sculpted",()=>{
  for(const op of ["add","dig"] as const)for(const z of [-7000,-5000,5000,7000]){
    const {l,r}=sculpted(op,z), levels=along(l);
    expect(levels.every(v=>v>0)).toBe(true);
    // Never uphill, on the way in, over the lake or on the way out.
    for(let i=1;i<levels.length;i++)expect(levels[i]).toBeLessThanOrEqual(levels[i-1]+1);
    // The lake itself stands still, and the saved rivers are untouched.
    expect(l.level(125,125)).toBe(3900);
    expect(r.studio!.marks).toEqual([lake,inflow,outflow]);
  }
});

it("fills a reach dug deeper than its lake from the lake",()=>{
  const {l,read}=sculpted("dig",-8000), before=sculpted("dig",-8000,0);
  expect(read.top(0,-8000)).toBeLessThan(before.read.top(0,-8000)-300);
  expect(l.level(125,-7125)).toBeGreaterThanOrEqual(3900);
  // Below the lake a dug reach does run lower, and the water runs down to it: no drop at the lake's edge.
  const steps=along(sculpted("dig",7000).l);
  for(let i=1;i<steps.length;i++)expect(steps[i-1]!-steps[i]!).toBeLessThan(120);
  const out=sculpted("dig",10000);
  expect(out.l.level(125,14125)).toBeLessThan(3900);
});

it("paints a river out of a lake at the lake's own height, and ends it where the sea is deep",()=>{
  const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
  b.bed=()=>4000;b.soil=()=>4000;
  b.apply({...studio(),sea:2200,marks:[{...lake,points:[[0,0,3900]]}]});
  b.refreshPlants(true);
  b.tool="land";b.layer="river";b.waterDepth=600;
  // The pointer meets the lake's bed at 2.7 m, then the bank, the beach, the shallows and the deep.
  const path:[number,number][]=[[0,2.7],[2,2.75],[6,3.98],[9,4],[14,3],[18,1.9],[22,.2]];
  b.begin(new T.Vector3(0,path[0][1],path[0][0]));
  for(const [z,y] of path.slice(1))b.move(new T.Vector3(0,y,z));
  expect(b.finishDrag(0).marks!.at(-1)!.points.map(p=>p[2])).toEqual([3900,3900,3900,3900,2935,2200,135]);
});

it("slopes a lake's shore that is dug away, with no thin wall at the water and no ridge outside it",()=>{
  for(const half of [160000,320000]){
    const pool:Mark={...lake,radius:9000,depth:1400};
    const dig=(times:number)=>normalize({seed:4,boundsMm:[-half,-8000,-half,half,24000,half],terrain:{heightMm:0},studio:{...studio(),marks:[pool]},
      edits:Array.from({length:times},(_,i)=>({id:i+1,op:"dig" as const,joins:true as const,radiusMm:5000,pointsMm:[[9000,4000,-1000],[9000,4000,1000]] as [number,number,number][],
        profile:{curve:"round" as const,height:800,core:20,noise:0,scale:8000}}))});
    const r=dig(3), before=fieldReader(dig(0)).top, top=fieldReader(r).top, l=new Landscape(half/250);
    l.compile(adjustedStudio(r)!,[],()=>true);
    let steepest=0;
    for(let x=5000;x<14000;x+=250)for(let z=-7000;z<=7000;z+=250){
      steepest=Math.max(steepest,Math.abs(top(x+250,z)-top(x,z)),Math.abs(top(x,z+250)-top(x,z)));
      // What is put back is less than was dug: the bank never stands higher than the ground did.
      expect(top(x,z)).toBeLessThanOrEqual(before(x,z)+1);
    }
    expect(steepest).toBeLessThan(700);
    // It is dug on both sides, and the edge still holds the water.
    expect([top(6500,0),top(11500,0)].every(y=>y<2700)).toBe(true);
    expect(top(9000,0)).toBeGreaterThan(l.level(8375,125));
  }
});

it.each([[false, false], [true, false], [true, true]])("builds the same water from the last one after a stroke as afresh (waves %s, rolling sea %s)", (swell, rolls) => {
  const first: Mark = { kind: "river", natural: true, after: 0, radius: 1800, depth: 500, points: [[-60000, -40000, 3000], [-20000, -10000, 2200]] };
  const second: Mark = { kind: "river", natural: true, after: 0, radius: 1200, depth: 500, points: [[50000, 40000, 5000], [70000, 90000, 3000]] };
  const third: Mark = { kind: "pond", natural: true, after: 0, radius: 4000, depth: 900, points: [[-41000, -26000, 2600]] };
  const plan = new Landscape(1280), sea = rolls ? 2000 : undefined;
  let last: T.BufferGeometry | undefined;
  // One more, one more on top of another, one gone, and all gone but one.
  for (const marks of [[first], [first, second], [first, second, third], [second, third], [second]]) {
    plan.compile({ ...studio(), marks, sea }, [], () => true);
    const now: T.BufferGeometry = waterGeometry(plan, swell, rolls, last), fresh = waterGeometry(plan, swell, rolls);
    expect(now.index!.count).toBeGreaterThan(100);
    expect(now.index!.array).toEqual(fresh.index!.array);
    for (const name of Object.keys(fresh.attributes)) expect(now.getAttribute(name).array, name).toEqual(fresh.getAttribute(name).array);
    expect(now.boundingSphere).toEqual(fresh.boundingSphere);
    last = now;
  }
});
