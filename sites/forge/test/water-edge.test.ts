import { expect, it } from "vitest";
import { Landscape } from "../src/landscape.js";
import { studio, type Mark } from "../src/voxel/studio.js";
import { waterGeometry } from "../src/water.js";

const river:Mark={kind:"river",natural:true,radius:1900,depth:500,
  points:[[0,-6000,8200],[0,-2000,7900],[0,0,4000],[0,3500,3850]]};

function draw(marks:Mark[],sea?:number) {
  const plan=new Landscape();
  plan.compile({...studio(),marks,sea},[],()=>true);
  return waterGeometry(plan,true);
}

it("pins wave displacement at exposed edges and raised side banks but keeps the waterfall moving",()=>{
  for(const sea of [undefined,4000]){
    const g=draw([river],sea);
    const {position:p,channel,shore,current}=g.attributes;
    // Each shared corner is transformed once, including along the fall.
    expect(p.count).toBeLessThan(g.index!.count/3);
    expect(new Set(g.index!.array).size).toBe(p.count);
    let rims=0,falls=0,bad=0;
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getX(i))===2 && p.getZ(i)>-6 && p.getZ(i)<-3 && p.getY(i)>5){
        rims++;
        if(channel.getX(i)!==-1 || shore.getX(i)!==Number(sea===undefined))bad++;
      }
      if(p.getX(i)===0 && current.getW(i)>.5){
        falls++;
        if(channel.getX(i)!==1 || shore.getX(i)!==0)bad++;
      }
    }
    expect(rims).toBeGreaterThan(0);
    expect(falls).toBeGreaterThan(0);
    expect(bad).toBe(0);
    g.dispose();
  }
});

it("shares vertices between adjacent pool levels without stretching the transition across open water",()=>{
  const g=draw([{kind:"pond",natural:true,radius:3100,points:[[0,0,6000]]}],4000);
  const {position:p,channel}=g.attributes;
  const corners=new Map<string,number>();
  let gaps=0,steps=0;
  for(let i=0;i<p.count;i++){
    const key=p.getX(i)+","+p.getZ(i);
    if(corners.has(key) && corners.get(key)!==p.getY(i))gaps++;
    corners.set(key,p.getY(i));
    if(p.getY(i)>4 && p.getY(i)<6){
      steps++;
      if(channel.getX(i)!==-1)gaps++;
    }
  }
  const indices=g.index!.array;
  for(let i=0;i<indices.length;i+=6){
    const left=indices[i];
    if(p.getX(indices[i+2])-p.getX(left)<=.25)continue;
    for(let k=i;k<i+6;k++){
      const j=indices[k];
      if(channel.getX(j)===-1 || p.getY(left)!==p.getY(j))gaps++;
    }
  }
  expect(gaps).toBe(0);
  expect(steps).toBeGreaterThan(0);
  g.dispose();
});

it("does not fade an entire single-cell legacy puddle",()=>{
  const g=draw([{kind:"pond",radius:250,points:[[125,125,4000]]}]);
  expect(g.attributes.shore.array.some(v=>v<.78)).toBe(true);
  g.dispose();
});
