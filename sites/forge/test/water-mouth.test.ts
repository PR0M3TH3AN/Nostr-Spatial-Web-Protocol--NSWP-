import { expect, it } from "vitest";
import { Landscape, index } from "../src/landscape.js";
import { cascade } from "../src/voxel/basins.js";
import { fieldReader } from "../src/voxel/field.js";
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
