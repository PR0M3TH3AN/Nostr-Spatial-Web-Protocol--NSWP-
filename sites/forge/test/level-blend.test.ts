import {Group,PerspectiveCamera,type Vector3} from "three";
import {expect,it} from "vitest";
import {original} from "../src/catalog.js";
import {rankOf,share,type Border} from "../src/level-blend.js";
import {Planting,treeBudget} from "../src/planting.js";
import {prepareRoots} from "../src/prepared-roots.js";
import {buildPlant} from "../src/tree-worker.js";
import {Wind} from "../src/wind.js";
import type {Plant} from "../src/voxel/studio.js";

type Inside={borders:Border[];head:Vector3;forward:Vector3;coverFade:{value:number}};
/** Dense cover fades out from 16 m to 22 m, whatever its level. */
const left=(m:number)=>{const t=Math.min(1,Math.max(0,(m-16)/6));return 1-t*t*(3-2*t);};
/** How much of each level is drawn of every plant, 0 to 1, as the pixel program does it, and the triangles that costs. */
function seen(p:Planting){
  const {borders,head,forward,coverFade}=p as unknown as Inside,out=new Map<string,number[]>();
  let triangles=0;
  for(const m of p.batches.values())for(let i=0,a=m.instanceMatrix.array;i<m.count;i++){
    const level=m.geometry.getAttribute("forgeLevel"),edge=level.getX(i),span=level.getY(i);
    const x=a[i*16+12],z=a[i*16+14],dx=x-head.x,low=a[i*16+13]-head.y,dy=Math.max(low,0)+Math.min(low+level.getZ(i),0),dz=z-head.z,range=Math.hypot(dx,dy,dz)/span;
    const finer=edge?share(borders[Math.abs(edge)],range,rankOf(range,(dx*forward.x+dy*forward.y+dz*forward.z)/span)):1;
    const at=[x.toFixed(2),z.toFixed(2)].join();
    let s=out.get(at);if(!s)out.set(at,s=[0,0,0]);
    s[m.userData.detail]+=(edge<0?1-finer:finer)*(coverFade.value&&m.userData.low?left(Math.hypot(dx,low,dz)):1);
    if(m.userData.detail)triangles+=m.geometry.index!.count/3;
  }
  return {out,triangles};
}
/** A wood whose trees have their pictures and shapes, as after the first seconds in it. */
function wood(kind:Plant["kind"],form:object|undefined,apart=3500,n=24){
  const plants:Plant[]=[];
  for(let i=0;i<n;i++)for(let j=0;j<n;j++)plants.push({kind,x:(i-n/2)*apart+500,z:(j-n/2)*apart-40000,...(form?{form}:{})} as Plant);
  const p=new Planting(new Group(),new Wind());
  p.apply(plants,()=>0,original,()=>true);
  const own=kind.startsWith("tree")||kind.startsWith("plant");
  const {designs}=prepareRoots(plants,()=>0,()=>true,original);
  const {card}=buildPlant({kind:"treeA",key:"any",form:{model:3},compact:true});
  for(const d of designs)if(own)p.generated.add(d.key,buildPlant({kind:d.kind as "treeA",key:d.key,form:d.form}));else p.cards.add(d.key,card);
  return p;
}
const camera=new PerspectiveCamera();
const kinds:[string,Plant["kind"],object|undefined,number][]=[["our pines","pine",undefined,3500],["our oaks","oak",{style:3},3500],
  ["a maker's own trees","treeA",{model:3,seed:63},3500],["a maker's own ground plants","plantA",{model:121},900],["a maker's own small ground plants","plantA",{model:392},900],["our ferns","fern",undefined,900]];
for(const [name,kind,form,apart] of kinds)it("walks through a wood of "+name+" without a jump, and out again through the same pictures",()=>{
  const p=wood(kind,form,apart),pictures=new Map<number,ReturnType<typeof seen>["out"]>();
  const own=p as unknown as Inside&{held:number},dense=!!own.coverFade.value;
  let biggest=0,mixed=0,most=0,gap=0,last:ReturnType<typeof seen>["out"]|undefined;
  const step=(i:number)=>{
    camera.position.set(0,1.6,i*.02);camera.updateMatrixWorld();
    p.viewer(0,i*.02,false,1.6,undefined,1/72,camera);
    const {out,triangles}=seen(p);
    most=Math.max(most,triangles);
    for(const [k,s] of out){
      // Every pixel belongs to exactly one level.
      const whole=s[0]+s[1]+s[2],[x,z]=dense?k.split(",").map(Number):[0,0];
      gap=Math.max(gap,Math.abs(whole-(dense?left(Math.hypot(x,1.6,z-i*.02)):1)));
      if(whole>.99&&Math.max(...s)<.99)mixed++;
      // What was just passed gives its triangles away faster. Nobody sees it.
      const was=Number(k.split(",")[1])<i*.02?last?.get(k):undefined;if(was)biggest=Math.max(biggest,...s.map((v,j)=>Math.abs(v-was[j])));
    }
    return last=out;
  };
  step(100);
  const before=own.held;
  for(let i=100;i>=-1600;i--){step(i);if(i%100===0){for(let n=0;n<60;n++)step(i);pictures.set(i,last!);}}
  let apartBy=0;
  for(let i=-1600;i<=100;i++){step(i);if(i%100===0){for(let n=0;n<60;n++)step(i);for(const [k,s] of last!)apartBy=Math.max(apartBy,...s.map((v,j)=>Math.abs(v-(pictures.get(i)!.get(k)??s)[j])));}}
  expect(mixed).toBeGreaterThan(1000);
  expect(gap).toBeLessThan(.05);
  // Two centimetres of the way change no plant by more than a few of its pixels, and the way back looks as the way there.
  expect.soft(biggest).toBeLessThan(.25);
  expect.soft(apartBy).toBeLessThan(.05);
  // Both levels of every blend are inside the allowance, in every single picture. On such a walk the borders alone see to that.
  if(kind!=="fern")expect(most).toBeLessThanOrEqual(kind==="plantA"?18000:treeBudget);
  expect(own.held-before).toBe(0);
},120000);

it("draws one tree the same from every distance, walking in and walking out, on the ground and on a small table",()=>{
  for(const scale of [1,.03]){
    const p=new Planting(new Group(),new Wind()),plants:Plant[]=[{kind:"treeA",x:0,z:0,form:{model:3,fixed:1}} as Plant];
    p.apply(plants,()=>0,original,()=>true);
    const {key,form}=prepareRoots(plants,()=>0,()=>true,original).designs[0];
    p.generated.add(key,buildPlant({kind:"treeA",key,form}));
    const group=(p as unknown as {group:Group}).group,at=(z:number)=>{
      group.scale.setScalar(scale);group.updateMatrixWorld();
      p.viewer(0,z*scale,scale<1,1.6*scale,undefined,1/72);
      return seen(p).out.get("0.00,0.00")!;
    };
    const way=Array.from({length:800},(_,i)=>80-i/10),there=way.map(at),back=[...way].reverse().map(at).reverse();
    for(const [i,s] of there.entries())s.forEach((v,j)=>expect(back[i][j]).toBeCloseTo(v,2));
    expect(there[0]).toEqual([1,0,0]);
    expect(there.at(-1)).toEqual([0,0,1]);
    // Steps of 10 cm, each a small part of the change.
    for(let i=1;i<there.length;i++)there[i].forEach((v,j)=>expect(Math.abs(v-there[i-1][j])).toBeLessThan(.03));
  }
});

it("holds the mix while one stands still, however long",()=>{
  const p=wood("pine",undefined),look=()=>{p.viewer(0,-8,false,1.6,undefined,1/72);return seen(p).out;};
  for(let i=0;i<60;i++)look();
  const before=look();
  for(let i=0;i<300;i++)look();
  expect(look()).toEqual(before);
  expect([...before.values()].some(s=>Math.max(...s)<1)).toBe(true);
});
