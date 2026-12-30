import {describe,expect,it,beforeAll} from "vitest";
import {Group,Vector3,Matrix4} from "three";
import {Planting} from "../src/planting.js";
import {Wind} from "../src/wind.js";
import {prepareRoots} from "../src/prepared-roots.js";
import {lookOf,oldPlants,pickOf,shapeOf,readyGrown,standIns} from "../src/old-plants.js";
import {growPlant,finishPlant,type Request} from "../src/tree-worker.js";
import {packGrown,readGrown} from "../src/stand-pack.js";
import {slots} from "../src/tree-slots.js";
import {original} from "../src/catalog.js";
import type {Plant} from "../src/voxel/studio.js";

const wood=(n:number):Plant[]=>Array.from({length:n},(_,i)=>({kind:(["oak","pine","fern","grass","swordfern"] as const)[i%5],x:(i%24-12)*2437,z:(Math.floor(i/24)-6)*2611}));
type Inside={instances:{key:string;kind:string;saved:{kind:string};matrix:Matrix4;trunk:number;top:number;size:number;detail:number}[];generated:Planting["generated"]};
function plant(rows:Plant[],paint=original,renewed=true){
  const p=new Planting(new Group(),new Wind(),new Vector3(0,1.6,0));
  p.renewed=renewed;
  p.apply(rows,()=>0,paint,()=>true);
  return Object.assign(p,{inside:p as unknown as Inside});
}
const at=(p:{matrix:Matrix4})=>p.matrix.elements[12]+","+p.matrix.elements[14];

describe("the oldest kinds, drawn from the plant library",()=>{
  it("changes no byte of what is saved, and takes no slot of the garden",()=>{
    const garden=Object.fromEntries(slots.map(k=>[k,k.startsWith("tree")?{model:k.charCodeAt(4)-65,height:90}:{model:392,height:60}]));
    const paint={...original,garden:{...garden,oak:{height:140,lean:12},fern:{height:130,hue:9}}},rows=[...wood(120),{kind:"treeA",x:900,z:900} as Plant,{kind:"plantZ",x:1900,z:900} as Plant];
    const before=JSON.stringify([rows,paint]);
    const p=plant(rows,paint as never);
    expect(JSON.stringify([rows,paint])).toBe(before);
    // Every slot is in use, and still all of them have a design. The world's own two keep theirs.
    const own=p.inside.instances.filter(i=>i.saved.kind.startsWith("tree")||i.saved.kind.startsWith("plant"));
    expect(own.map(i=>i.key.slice(0,6))).toEqual(["treeA{","plantZ"]);
    for(const i of p.inside.instances)if(["oak","fern","swordfern"].includes(i.saved.kind))expect(i.key).toMatch(/^(oak|fern|sword)-[a-d]\{/);
    expect(p.inside.instances.find(i=>i.saved.kind==="oak")!.key).toContain('"lean":12');
  });
  it("gives a place the same design after a reload, and whoever comes or goes beside it",()=>{
    const rows=wood(200),all=new Map(plant(rows).inside.instances.map(i=>[at(i),i.key]));
    const fewer=plant(rows.filter((_,i)=>i%3).reverse()).inside.instances;
    expect(fewer.length).toBeGreaterThan(100);
    for(const i of fewer)expect(i.key).toBe(all.get(at(i)));
    // And a wood is not one tree again and again.
    expect(new Set(plant(rows).inside.instances.filter(i=>i.saved.kind==="oak").map(i=>i.key)).size).toBe(4);
  });
  it("chooses by where a plant first stood, so one that is moved keeps its design",()=>{
    const from={kind:"oak",x:4000,z:-3000} as Plant,moved={...from,x:9000,z:2000,origin:[4000,-3000]} as Plant;
    expect(plant([moved]).inside.instances[0].key).toBe(plant([from]).inside.instances[0].key);
  });
  it("keeps trunks, tops and distances as they were, and goes back and forth live",()=>{
    const rows=wood(150),old=plant(rows,original,false),now=plant(rows);
    const read=(p:typeof old)=>p.inside.instances.map(i=>[i.trunk,i.top].map(v=>v.toFixed(9)).join());
    expect(read(now)).toEqual(read(old));
    for(const [k,i] of now.inside.instances.entries()){const was=old.inside.instances[k];expect([at(i),i.saved.kind]).toEqual([at(was),was.kind]);}
    const keys=now.inside.instances.map(i=>i.key),matrix=now.inside.instances.map(i=>i.matrix.elements.map(v=>v.toFixed(9)).join());
    now.lowPoly=true;
    expect(now.inside.instances.map(i=>i.key)).toEqual(old.inside.instances.map(i=>i.key));
    expect(now.inside.instances.map(i=>i.matrix.elements.map(v=>v.toFixed(9)).join())).toEqual(old.inside.instances.map(i=>i.matrix.elements.map(v=>v.toFixed(9)).join()));
    now.lowPoly=false;
    expect(now.inside.instances.map(i=>i.key)).toEqual(keys);
    expect(now.inside.instances.map(i=>i.matrix.elements.map(v=>v.toFixed(9)).join())).toEqual(matrix);
  });
  it("leaves pines, palms and an oak in a style of its maker's choice alone",()=>{
    const rows=[{kind:"pine",x:-9000,z:9000},{kind:"pine",x:0,z:-9000,form:{height:120,density:2}},{kind:"coconut",x:0,z:0},{kind:"bamboo",x:9000,z:0},{kind:"banana",x:0,z:9000},{kind:"oak",x:9000,z:9000,form:{style:2}},{kind:"oak",x:-9000,z:0,form:{classic:1}}] as Plant[];
    for(const i of plant(rows).inside.instances)expect(i.kind).toBe(i.saved.kind);
    // One shaped before there were styles, and one in Realistic, are new.
    for(const form of [{height:120},{style:3}])expect(plant([{kind:"oak",x:0,z:0,form} as Plant]).inside.instances[0].kind).toBe("treeA");
  });
  it("draws the old plant where a design can't come, and nothing vanishes",()=>{
    const p=plant(wood(60)),// One between two levels is drawn in both: the coarser one has a minus.
      seen=()=>[...p.batches.values()].reduce((n,m)=>{for(let i=0;i<m.count;i++)n+=+(m.geometry.getAttribute("forgeLevel").getX(i)>=0);return n;},0),lost=p.inside.instances.filter(i=>i.kind==="treeA"||i.kind==="plantA");
    expect(lost.length).toBeGreaterThan(30);
    for(const i of lost)p.generated.lost.add(i.key);
    p.viewer(0,0,false,1.6,new Vector3(.5,1.6,0),.016);
    expect(p.inside.instances.every(i=>i.kind===i.saved.kind)).toBe(true);
    expect(seen()).toBe(60);
  });
  it("spreads its choice evenly, and follows a seed",()=>{
    const rows=wood(3000).filter(p=>p.kind==="oak"),{rows:r,designs}=prepareRoots(rows,()=>0,()=>true,original),n=new Map<string,number>();
    for(let i=0;i<r.length;i+=13){const d=designs[r[i]],k=lookOf(d.kind,d.key,d.form,pickOf(r[i+7]))!.plant!.name;n.set(k,(n.get(k)??0)+1);}
    expect(n.size).toBe(4);
    expect(Math.min(...n.values())/rows.length).toBeGreaterThan(.18);
    expect(lookOf("oak","a",{seed:400},3)!.plant).not.toBe(lookOf("oak","b",{seed:401},3)!.plant);
  });
});

describe("a shape the build made ready",()=>{
  let ask:Request,grown:ReturnType<typeof growPlant>;
  beforeAll(()=>{const plant=oldPlants.fern[0];ask={key:"x",kind:plant.kind,form:shapeOf(plant,{lean:20,hue:30}),stand:plant.stand};grown=growPlant(ask);});
  it("comes back from its file as it was grown",()=>{
    const {sources:_,...whole}=grown,back=readGrown(packGrown(whole));
    expect(back.shape.index).toEqual(whole.shape.index);
    for(const k of ["position","normal","color","uv"] as const)for(let i=0;i<whole.shape[k].length;i++)if(Math.abs(back.shape[k][i]-whole.shape[k][i])>.008)throw Error(k+" "+i);
    // Which half of the picture it reads never changes.
    for(let i=1;i<whole.shape.uv.length;i+=2)if((back.shape.uv[i]<0)!==(whole.shape.uv[i]<0))throw Error("uv "+i);
    const a=finishPlant(back,ask),b=finishPlant({...whole,shape:{...whole.shape,position:whole.shape.position.slice()}},ask);
    expect(a.shape.index.length).toBe(b.shape.index.length);
    expect(Math.max(...a.shape.position.filter((_,i)=>i%3===1))).toBeCloseTo(.8,2);
  });
  it("serves for what stretches, leans and tints, and for nothing else",()=>{
    const plant=oldPlants.oak[0];
    expect(readyGrown(shapeOf(plant,{height:140,spread:60,lean:-8,hue:20,seed:4,style:3}))).toBe(true);
    for(const form of [{roots:80},{density:2}])expect(readyGrown(shapeOf(plant,form))).toBe(false);
    expect(readyGrown(shapeOf(plant,{},285))).toBe(false);
  });
  it("stays light enough for a wood of them",()=>{
    expect(standIns.length).toBeLessThanOrEqual(12);
    for(const p of standIns)expect(p.stand.limit).toBeLessThanOrEqual(p.kind==="treeA"?4700:900);
    expect(grown.shape.index.length/3).toBeLessThanOrEqual(900);
  });
});
