import { expect, it } from "vitest";
import * as T from "three";
import { Landscape } from "../src/landscape.js";
import { studio } from "../src/voxel/studio.js";
import { Crags } from "../src/crags.js";
import type { Mark } from "../src/voxel/studio.js";

const river:Mark={kind:"river",radius:1450,points:[[0,-2200,7100],[0,0,3000]],falls:{rocks:100}};
const bed=()=>3000;
const overhead=(x:number,z:number)=>new T.Ray(new T.Vector3(x*.001,24,z*.001),new T.Vector3(0,-1,0));

it("anchors rocks to terrain and restores the same stones after removing an override",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([river],undefined,bed);
  const mesh=group.getObjectByName("forge-crags") as T.Mesh;
  const start=mesh.geometry.attributes.position.array.slice();
  const hit=crags.hit(overhead(start[0]*1000,start[2]*1000))!;
  const stone=crags.pick(hit)!;
  expect(stone.mark).toBe(0);
  expect(crags.support(hit.x*1000,hit.z*1000,24000)).toBeCloseTo(hit.y*1000);
  const move={id:stone.id,x:7000,z:2000,scale:150};
  crags.rebuild([{...river,falls:{rocks:100,edits:[move]}}],undefined,bed);
  const moved=crags.hit(overhead(move.x,move.z))!;
  expect(crags.pick(moved)).toEqual({...move,mark:0});
  crags.rebuild([{...river,falls:{rocks:100,edits:[move]}}],undefined,()=>bed()+600);
  expect(crags.support(move.x,move.z,Infinity)).toBeCloseTo(moved.y*1000+600);
  crags.rebuild([{...river,falls:{rocks:100,edits:[{id:stone.id,hide:true}]}}],undefined,bed);
  expect(crags.hit(overhead(move.x,move.z))).toBeUndefined();
  expect(crags.support(move.x,move.z,Infinity)).toBe(-Infinity);
  expect(mesh.geometry.attributes.position.array.length).toBeLessThan(start.length);
  crags.rebuild([river],undefined,bed);
  expect(mesh.geometry.attributes.position.array).toEqual(start);
  expect(group.children).toHaveLength(1);
  crags.rebuild([{...river,falls:undefined}],undefined,bed);
  expect(mesh.visible).toBe(false);
  expect(crags.pick(hit)).toBeUndefined();
});

it("bounds a dense cliff to one opaque draw and skips missing beds",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([river],undefined,()=>NaN);
  expect(group.children).toHaveLength(0);
  let sampled=0;
  crags.rebuild(Array(128).fill(river),undefined,()=>{sampled++;return 3000;});
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry,T.MeshPhongMaterial>;
  expect(group.children).toHaveLength(1);
  expect(sampled).toBe(72);
  expect(mesh.geometry.index!.count/3).toBeLessThan(10000);
  expect(mesh.geometry.attributes.normal.array.every(Number.isFinite)).toBe(true);
  expect(mesh.material.transparent).toBe(false);
});

it("reduces remote clusters without changing contact, editing or the single draw",()=>{
  const group=new T.Group(),crags=new Crags(group);
  const shifted=(x:number):Mark=>({...river,points:[[x,5500,7100],[x,7700,3000]]});
  crags.rebuild([shifted(6000),shifted(-27000)],undefined,bed);
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry>;
  const g=mesh.geometry, ix=g.index!, pos=g.attributes.position;
  const exact=ix.array.slice();
  const ray=overhead(pos.getX(0)*1000,pos.getZ(0)*1000);
  const hit=crags.hit(ray)!;
  const stone=crags.pick(hit);
  crags.viewer(new T.Vector3(6,3,6));
  const mixed=g.drawRange.count;
  expect(mixed).toBeLessThan(exact.length);
  crags.viewer(new T.Vector3(6,3,80));
  expect(g.drawRange.count).toBeLessThan(mixed);
  expect(g.drawRange.count).toBeLessThan(exact.length*.61);
  expect(ix.array.slice(0,g.drawRange.count).every(i=>i<pos.count)).toBe(true);
  const version=ix.version;
  crags.viewer(new T.Vector3(6,3,30));
  expect(ix.version).toBe(version);
  expect(crags.hit(ray)).toEqual(hit);
  expect(crags.pick(hit)).toEqual(stone);
  expect(crags.support(hit.x*1000,hit.z*1000,24000)).toBeCloseTo(hit.y*1000);
  crags.viewer(new T.Vector3(-10,3,6));
  expect(g.index).toBe(ix);
  expect(g.drawRange.count).toBe(exact.length);
  expect(ix.array).toEqual(exact);
  expect(group.children).toHaveLength(1);
});

it("clips individual rocks on a moving table without disturbing full resolution editing",()=>{
  const group=new T.Group(),crags=new Crags(group);
  const second:Mark={...river,points:[[20000,-2200,7100],[20000,0,3000]]};
  crags.viewer(new T.Vector3(0,3,100));
  crags.rebuild([river,second],undefined,bed);
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry>;
  const g=mesh.geometry, ix=g.index!, pos=g.attributes.position;
  const ray=overhead(pos.getX(0)*1000,pos.getZ(0)*1000);
  const hit=crags.hit(ray)!;
  expect(hit).toBeDefined();
  const both=g.drawRange.count;
  expect(both).toBeLessThan(ix.count);
  const view=new T.Frustum();
  view.planes.forEach(p=>p.setComponents(1,0,0,-10));
  expect(mesh.intersectsFrustum(view)).toBe(true);
  expect(g.drawRange.count).toBeGreaterThan(0);
  expect(g.drawRange.count).toBeLessThan(both);
  const version=ix.version;
  expect(mesh.intersectsFrustum(view)).toBe(true);
  expect(ix.version).toBe(version);
  group.position.x=-50;
  group.updateMatrixWorld();
  expect(mesh.intersectsFrustum(view)).toBe(false);
  expect(crags.hit(ray)).toEqual(hit);
  group.position.x=50;
  group.updateMatrixWorld();
  expect(mesh.intersectsFrustum(view)).toBe(true);
  expect(g.drawRange.count).toBe(both);
});

it("stages dense rock contacts and normals without touching the prior river until commit",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([river],undefined,bed);
  const mesh=group.children[0] as T.Mesh<T.BufferGeometry>;
  const before=mesh.geometry,pos=before.attributes.position;
  const ray=overhead(pos.getX(0)*1000,pos.getZ(0)*1000);
  const prior=crags.hit(ray)!;
  expect(prior).toBeDefined();
  const marks=Array(12).fill(river);
  let probes=0;
  const pending=()=>{probes++;return 4800;};
  const abandoned=crags.stage(marks,undefined,pending);
  expect(abandoned.next().done).toBe(false);
  expect(probes).toBeLessThan(72);
  const work=crags.stage(marks,undefined,pending);
  let step=work.next(),slices=0;
  while(!step.done){
    expect(mesh.geometry).toBe(before);
    expect(crags.hit(ray)).toEqual(prior);
    slices++;
    step=work.next();
  }
  expect(slices).toBeGreaterThan(3);
  const next=step.value;
  expect(next.geometry!.attributes.normal.count).toBe(next.geometry!.attributes.position.count);
  expect(next.geometry!.boundingSphere!.radius).toBeGreaterThan(0);
  expect(mesh.geometry).toBe(before);
  crags.rebuild(marks,undefined,()=>{throw Error("bed sampled during commit");},next);
  expect(mesh.geometry).toBe(next.geometry);
  expect(crags.hit(ray)!.y).toBeCloseTo(prior.y+1.8);
  const reference=new T.Group();
  new Crags(reference).rebuild(marks,undefined,()=>4800);
  const direct=(reference.children[0] as T.Mesh<T.BufferGeometry>).geometry;
  for(const key of ["position","normal","color","dampness"]){
    const a=mesh.geometry.attributes[key].array,b=direct.attributes[key].array;
    expect(a.length).toBe(b.length);
    expect(a.every((v,i)=>v===b[i])).toBe(true);
  }
  expect(mesh.geometry.index!.array).toEqual(direct.index!.array);
});

it("rechecks rejected rock contacts and keeps the installed probes through cancelled staging",()=>{
  const crags=new Crags(new T.Group());
  crags.rebuild([river],undefined,()=>NaN);
  expect(crags.unchanged(()=>NaN)).toBe(true);
  expect(crags.unchanged(bed)).toBe(false);
  crags.rebuild([river],undefined,bed);
  const pending=crags.stage([river],undefined,()=>NaN);
  pending.next();
  expect(crags.unchanged(bed)).toBe(true);
  expect(crags.unchanged(()=>4000)).toBe(false);
});

// A stone as somebody walking meets it: from every side, at every size, on top, and when it moves.
const alone=(scale:number,x=7000,z=2000):Mark=>({...river,falls:{rocks:1,edits:[{id:2,x,z,scale}]}});
const walk=(crags:Crags,angle:number,feet=3)=>{
  // Two centimetres at a time towards the middle, as far as they are let.
  let at={x:7+6*Math.cos(angle),z:2+6*Math.sin(angle)};
  for(let d=5.98;d>0;d-=.02){
    const next={x:7+d*Math.cos(angle),z:2+d*Math.sin(angle)};
    feet=Math.max(3,crags.floor(next.x,next.z,feet+.501));
    if(!crags.clear(next.x,feet,next.z,1.6,at))return {...at,left:d,feet};
    at=next;
  }
  return {...at,left:0,feet};
};

it("stops a body at a tall stone's own outline, from every side, and lets it along the side",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([alone(300)],undefined,bed);
  const box=new T.Box3().setFromObject(group);
  expect(box.max.y-3).toBeGreaterThan(1.2);
  const reach=Math.max(...[box.min.x,box.max.x].flatMap(x=>[box.min.z,box.max.z].map(z=>Math.hypot(x-7,z-2))));
  for(let i=0;i<24;i++){
    const stop=walk(crags,i*Math.PI/12);
    expect(stop.left).toBeGreaterThan(.2);
    // No invisible wall: a drawn part of the stone, higher than a step, is within a body's radius.
    expect(stop.left).toBeLessThan(reach+.25);
    const near=Array.from({length:64},(_,k)=>crags.support(1000*(stop.x+.27*Math.cos(k*Math.PI/32)),1000*(stop.z+.27*Math.sin(k*Math.PI/32)),Infinity));
    expect(Math.max(...near)/1000).toBeGreaterThan(3.48);
  }
  // Over it and beside it nothing is in the way.
  expect(crags.clear(7,box.max.y,2,1.6)).toBe(true);
  expect(crags.clear(box.max.x+.24,3,2,1.6)).toBe(true);
  expect(crags.clear(7,3,2,1.6)).toBe(false);
});

it("holds somebody on top, and lets out somebody it was set down on",()=>{
  const group=new T.Group(),crags=new Crags(group);
  crags.rebuild([alone(300)],undefined,bed);
  const top=crags.floor(7,2,Infinity);
  expect(top).toBeCloseTo(crags.support(7000,2000,Infinity)/1000,4);
  expect(crags.clear(7,top,2,1.6)).toBe(true);
  // Feet on the ground don't rise onto it.
  expect(crags.floor(7,2,3.501)).toBe(-Infinity);
  const inside={x:7.1,z:2};
  expect(crags.clear(7.14,3,2,1.6,inside)).toBe(true);
  expect(crags.clear(7.06,3,2,1.6,inside)).toBe(false);
  expect(crags.clear(7.14,3,2,1.6)).toBe(false);
});

it("passes over shingle, and moves or removes what is solid with the stone",()=>{
  const crags=new Crags(new T.Group());
  crags.rebuild([alone(25)],undefined,bed);
  expect(crags.support(7000,2000,Infinity)).toBeGreaterThan(3000);
  expect(walk(crags,0).left).toBe(0);
  expect(crags.floor(7,2,Infinity)).toBe(-Infinity);
  crags.rebuild([alone(300)],undefined,bed);
  expect(crags.clear(7,3,2,1.6)).toBe(false);
  crags.rebuild([alone(300,12000)],undefined,bed);
  expect(crags.clear(7,3,2,1.6)).toBe(true);
  expect(crags.clear(12,3,2,1.6)).toBe(false);
  crags.rebuild([{...river,falls:{rocks:1,edits:[{id:2,hide:true}]}}],undefined,bed);
  expect(crags.clear(12,3,2,1.6)).toBe(true);
  crags.rebuild([],undefined,bed);
  expect(crags.clear(7,3,2,1.6)).toBe(true);
});

// A calm river on flat ground at 4 m, among the ground as it would be drawn.
const calm:Mark={kind:"river",radius:2500,depth:600,natural:true,after:0,points:Array.from({length:25},(_,i)=>[0,-24000+i*2000,3900]),falls:{rocks:100}};
const laid=(marks:Mark[],ground:(x:number,z:number)=>number,sea?:number)=>{
  const plan=new Landscape(); plan.compile({...studio(),marks,...(sea===undefined?{}:{sea})},[],()=>true);
  return new Crags(new T.Group()).prepare(marks,plan,ground).pieces;
};

it("finds the ground anew where it was dug away beside a rock, and leaves every other rock where it was",()=>{
  const flat=()=>3900,before=laid([calm],flat),large=before.filter(p=>p.box.max.x-p.box.min.x>1.8&&Math.abs(p.stone.x)>1500);
  expect(large.length).toBeGreaterThan(8);
  let slid=0,gone=0;
  for(const was of large){
    // A pit three metres deep, just beside it.
    const {x,z}=was.stone,pit=(a:number,b:number)=>Math.hypot(a-x-900,b-z)<900?900:3900;
    const after=laid([calm],pit),now=after.find(p=>p.stone.id===was.stone.id);
    if(!now)gone++;
    else if(now.stone.x!==x||now.stone.z!==z)slid++;
    for(const p of after){
      const old=before.find(q=>q.stone.id===p.stone.id);
      if(old&&Math.hypot(p.stone.x-x-900,p.stone.z-z)>4500)expect([p.stone,p.box]).toEqual([old.stone,old.box]);
      // Nothing with its middle over the pit still stands at the height of the old bank.
      if(pit(p.stone.x,p.stone.z)===900)expect(p.box.min.y).toBeLessThan(.95);
    }
  }
  expect(slid+gone).toBeGreaterThan(large.length/3);
});

it("keeps the rocks at a mouth small and out of the opening, and moves none of a river that has no mouth",()=>{
  const lake:Mark={kind:"pond",natural:true,after:0,points:[[0,30000,3900]],radius:9000,depth:1400};
  const wide=(p:{box:T.Box3})=>Math.max(p.box.max.x-p.box.min.x,p.box.max.z-p.box.min.z);
  const plain=laid([lake,calm],()=>3300),open=laid([lake,{...calm,joins:true}],()=>3300);
  const at=(list:typeof open,from:number,to:number)=>list.filter(p=>p.stone.z>=from&&p.stone.z<to);
  expect(Math.max(...at(plain,17000,24000).map(wide))).toBeGreaterThan(2.5);
  expect(Math.max(...at(open,19000,24000).map(wide))).toBeLessThan(1.7);
  expect(at(open,17000,24000).length).toBeGreaterThan(3);
  // Upstream only those that stood inside a larger one are gone, and no other moved.
  const above=at(plain,-24000,-6000).map(p=>JSON.stringify([p.stone,p.box])),kept=at(open,-24000,-6000).map(p=>JSON.stringify([p.stone,p.box]));
  expect(kept.filter(p=>!above.includes(p))).toEqual([]);
  expect(kept.length).toBeGreaterThan(.6*above.length);
});

/** Each stone's lowest ring of corners, and the widest one just above it, in mm. */
const rings=(marks:Mark[],ground:(x:number,z:number)=>number,sea?:number)=>{
  const plan=new Landscape(); plan.compile({...studio(),marks,...(sea===undefined?{}:{sea})},[],()=>true);
  const {pieces,full,geometry}=new Crags(new T.Group()).prepare(marks,plan,ground),at=geometry!.attributes.position;
  return pieces.map(p=>{
    const all=full.slice(p.start,p.end),first=Math.min(...all),count=Math.max(...all)-first+1,step=count===28?4:count===66?6:8;
    const ring=(k:number)=>Array.from({length:count/step},(_,j)=>first+j*step+k).map(i=>[at.getX(i)*1000,at.getY(i)*1000,at.getZ(i)*1000]);
    return {stone:p.stone,box:p.box,foot:ring(0),edge:ring(1)};
  });
};

it("stands every rock of a calm river in the ground with all of its foot, and as wide as it looks",()=>{
  // The river's own channel, and a ditch across its banks.
  const ground=(x:number,z:number)=>Math.abs(z%6000)<500?2700:Math.abs(x)<2300?3100:4000;
  const all=rings([calm],ground);
  expect(all.length).toBeGreaterThan(40);
  const shares:number[]=[];
  for(const {stone,foot,edge} of all){
    for(const [x,y,z] of foot)expect(y-ground(Math.round(x),Math.round(z)),`${stone.id}`).toBeLessThanOrEqual(0);
    const wide=(r:number[][])=>r.reduce((n,[x,,z])=>n+Math.hypot(x-stone.x,z-stone.z),0)/r.length;
    shares.push(wide(foot)/wide(edge));
  }
  // It was two thirds: the edge hung out over the water beside it.
  expect(shares.sort((a,b)=>a-b)[shares.length>>1]).toBeGreaterThan(.85);
});

it("steps a corner back from a drop deeper than the rock is wide, so that none grows a leg down it",()=>{
  const cliff=(x:number)=>x>2700?-20000:3900;
  const near=rings([calm],cliff).filter(s=>s.stone.x<=2700&&s.box.max.x>2.7);
  expect(near.length).toBeGreaterThan(3);
  for(const {box,foot} of near){
    const size=Math.max(box.max.x-box.min.x,box.max.z-box.min.z);
    expect(3.9-box.min.y).toBeLessThan(1.6*size);
    for(const [x] of foot)expect(x).toBeLessThanOrEqual(2701);
  }
});

it("sets no rock into a larger one along a joined river",()=>{
  const lake:Mark={kind:"pond",natural:true,after:0,points:[[0,30000,3900]],radius:9000,depth:1400};
  const inside=(list:ReturnType<typeof rings>)=>list.filter(a=>list.some(b=>{
    const c=b.box.getCenter(new T.Vector3()),s=b.box.getSize(new T.Vector3()),t=a.box.getSize(new T.Vector3());
    return a!==b&&s.x*s.z>1.5*t.x*t.z&&((a.stone.x/1000-c.x)/s.x)**2+((a.stone.z/1000-c.z)/s.z)**2<.1;
  })).length;
  const plain=rings([lake,calm],()=>3300),joined=rings([lake,{...calm,joins:true}],()=>3300);
  // The densest river there is: 23 of its 91 rocks stood inside others. The few left are nearly as large as what they stand in.
  expect(inside(plain)).toBeGreaterThan(15);
  expect(inside(joined)).toBeLessThan(5);
  expect(joined.length).toBeGreaterThan(.65*plain.length);
});

it("keeps every corner of a rock where part of the ground beside it is not loaded, and settles it once it is",()=>{
  const known=(x:number)=>x>2600?NaN:3900;
  const half=rings([calm],known),whole=rings([calm],()=>3900);
  expect(half.length).toBeGreaterThan(20);
  for(const {foot,edge} of half)for(const at of [...foot,...edge])expect(at.every(Number.isFinite)).toBe(true);
  // Those over known ground alone stand just as they do with all of it loaded.
  const at=(list:typeof half)=>new Map(list.filter(p=>p.box.max.x<2).map(p=>[p.stone.id,p.foot]));
  // (With fewer rocks in all, more small ones find room, so only those in both are compared.)
  const all=at(whole),both=[...at(half)].filter(([id])=>all.has(id));
  expect(both.length).toBeGreaterThan(20);
  for(const [id,foot] of both)expect(foot).toEqual(all.get(id));
  const plan=new Landscape(); plan.compile({...studio(),marks:[calm]},[],()=>true);
  const crags=new Crags(new T.Group()); crags.rebuild([calm],plan,known);
  expect([crags.unchanged(known),crags.unchanged(()=>3900)]).toEqual([true,false]);
});
