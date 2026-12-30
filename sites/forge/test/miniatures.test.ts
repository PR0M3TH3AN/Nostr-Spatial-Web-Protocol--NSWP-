import {share,type Border} from "../src/level-blend.js";
import { expect, it } from "vitest";
import * as T from "three";
import { Blockout, groundMaterial } from "../src/blockout.js";
import { original } from "../src/catalog.js";
import { Planting } from "../src/planting.js";
import { Wind } from "../src/wind.js";
import { putModel } from "../src/studio-assets.js";
import { lantern } from "../src/studio-model.js";
import { PlacedModels } from "../src/studio-instances.js";
import { footprint, layout, studio } from "../src/voxel/studio.js";
import { ViewInstances } from "../src/visibility.js";

const cost = (g:T.Group) => g.children.reduce((n, o) =>
  n + (o instanceof T.InstancedMesh && o.visible ? o.count * o.geometry.index!.count / 3 : 0), 0);

it("merges distant lantern finishes without merging source slots, collision or paint", () => {
  const group = new T.Group(), placed = new PlacedModels(group);
  const pose = { x: 0, y: 0, z: 0, yaw: 35, scale: 100, solid: 1 as const };
  const asset = putModel(putModel(undefined, lantern(), pose), lantern(), { ...pose, x: 25000 });
  placed.apply(asset, () => 0);
  const face = { hash: asset![0].hash, copy: 1, part: asset![0].model.parts[0].id };
  const target = placed.paintTarget(face)!;
  const facets = () => {
    let n = 0;
    placed.facets(() => ++n,true);
    return n;
  };
  const contacts = group.getObjectByName("studio-contact") as T.InstancedMesh;
  expect(contacts.count).toBe(2);
  const models = () => group.children.filter(m => m !== contacts);
  const exact = facets();
  expect(exact).toBeGreaterThan(0);
  placed.viewer(new T.Vector3(0,90,0));
  const medium = cost(group);
  expect(models().length).toBeGreaterThan(1);
  placed.viewer(new T.Vector3(0,150,0));
  expect(cost(group)).toBeLessThan(medium * .6);
  expect(models()).toHaveLength(1);
  const combined = models()[0] as ViewInstances;
  expect(contacts.parent).toBe(group);
  expect(contacts.count).toBe(2);
  expect(combined).toBeInstanceOf(ViewInstances);
  expect(combined.count).toBe(2);
  expect(facets()).toBe(exact);
  expect(placed.paintTarget(face)?.matrix).toBe(target.matrix);
  const color = combined.geometry.attributes.color;
  expect(color.itemSize).toBe(4);
  expect(color.array.every(Number.isFinite)).toBe(true);
  expect(Array.from({length:color.count},(_,i)=>color.getW(i))).toContain(1);
  placed.viewer(new T.Vector3(0,91,0));
  expect(models()).toEqual([combined]);
  expect(contacts.parent).toBe(group);
  placed.viewer(new T.Vector3(0,1,0));
  expect(cost(group)).toBeGreaterThan(medium);
  placed.apply([],()=>0);
  expect(group.children).toHaveLength(0);
});

it("reduces miniature forest geometry without changing trunk collision, then restores the normal canopy", () => {
  const group = new T.Group(), plants = new Planting(group,new Wind());
  const rows = Array.from({length:192},(_,i)=>({
    kind: i%2 ? "oak" as const : "pine" as const,
    x: (i%16)*2000, z: Math.floor(i/16)*2000,
  }));
  plants.apply(rows,()=>4000,original,()=>true);
  plants.viewer(0,0,true,70);
  const full = cost(group);
  plants.viewer(0,0,true,900);
  expect(cost(group)).toBeLessThan(full * .65);
  expect(cost(group)).toBe(22*rows.length);
  expect(plants.clear(.1,4,0,1.6)).toBe(false);
  plants.viewer(0,0,true,70);
  expect(cost(group)).toBe(full);
  expect(plants.clear(.1,4,0,1.6)).toBe(false);
});

it("restores shell detail on selection and zoom without moving the eye", () => {
  const group = new T.Group(), b = new Blockout(new T.Scene(),group,groundMaterial());
  const room = footprint("room", [0, 4, 0], [6, 4, 5], 500, 3000, 200, "gray");
  b.apply(layout({...studio(),blocks:[{...room,roof:true,windows:true}]}));
  const eye = new T.Vector3(0,300,0);
  group.scale.setScalar(1/300);
  b.viewer(eye,true);
  expect(b.distantRooms).toBe(1);
  const far = cost(group);
  b.pick = {index:0,light:false};
  b.viewer(eye,true);
  expect(b.distantRooms).toBe(0);
  expect(cost(group)).toBeGreaterThan(far);
  b.pick = null;
  b.viewer(eye,true);
  expect(b.distantRooms).toBe(1);
  group.scale.setScalar(1);
  b.viewer(eye,true);
  expect(b.distantRooms).toBe(0);
});

it("evicts distant groundcover and restores it after teleports, without losing a sparse tree",()=>{
  const rows = Array.from({length:800},(_,i)=>({
    kind: i%2 ? "grass" as const : "fern" as const,
    x: (i<400 ? -100000 : 100000) + (i%20)*500, z: Math.floor(i%400/20)*500,
  }));
  const planted=()=>{
    const p=new Planting(new T.Group(),new Wind());
    p.apply([...rows,{kind:"pine",x:100000,z:0}],()=>4000,original,()=>true);
    return p;
  };
  /** Every plant that is drawn, by its design and its place: each level it is drawn in, how much of that is seen, and whether a stroke's clock runs. */
  const drawn=(p:Planting)=>{
    const {borders,head}=p as unknown as {borders:Border[];head:T.Vector3}, out=new Map<string,{detail:number;seen:number;edge:number;range:number;clock:number}[]>();
    for(const m of p.batches.values())if(m.visible){
      const level=m.geometry.getAttribute("forgeLevel"),fade=m.geometry.getAttribute("forgeFade");
      for(let i=0;i<m.count;i++){
        const [x,y,z]=m.instanceMatrix.array.slice(i*16+12,i*16+15),edge=level.getX(i);
        const low=y-head.y,range=Math.hypot(x-head.x,Math.max(low,0)+Math.min(low+level.getZ(i),0),z-head.z)/level.getY(i);
        const finer=edge?share(borders[Math.abs(edge)],range):1, key=[m.userData.formKey,x,z].join();
        out.set(key,[...out.get(key)??[],{detail:m.userData.detail,seen:edge<0?1-finer:finer,edge,range,clock:fade.getX(i)}]);
      }
    }
    return out;
  };
  const visible=(d:ReturnType<typeof drawn>)=>[...d].map(([key,levels])=>key+" "+levels.filter(l=>l.seen>0).map(l=>l.detail+":"+l.seen.toFixed(5)).sort().join()).sort();
  const plants=planted();
  // With and without a clock that runs: a teleport is no walk.
  for(const dt of [0,1/72])for(const x of [-100,100,0,100,-100]){
    plants.viewer(x,0,false,5,undefined,dt);
    const all=drawn(plants), expected=rows.filter(p=>Math.abs(p.x/1000-x)<23).map(p=>p.x/1000);
    expect([...all.keys()].map(k=>Number(k.split(",")[1])).sort()).toEqual([...expected,100].sort());
    let doubled=0;
    for(const [key,levels] of all){
      // Nothing comes or goes by the clock, and all levels of a plant make exactly one plant.
      expect(levels.every(l=>l.clock===0),key).toBe(true);
      expect(levels.reduce((n,l)=>n+l.seen,0),key).toBeCloseTo(1,6);
      if(levels.length===1)continue;
      doubled++;
      // Two levels only where it stands in the stretch between them, or within the few steps before and after it.
      const [a,b]=levels,edge=(plants as unknown as {borders:Border[]}).borders[Math.abs(a.edge)];
      expect([levels.length,a.edge+b.edge,Math.abs(a.detail-b.detail)],key).toEqual([2,0,1]);
      expect(a.range,key).toBeGreaterThan(edge.x-1);
      expect(a.range,key).toBeLessThan(edge.y+1);
    }
    expect(doubled>0).toBe(x!==0);
    // Whoever arrives sees what somebody sees who was never anywhere else: nothing is left of the last place.
    const fresh=planted();
    fresh.viewer(x,0,false,5,undefined,dt);
    expect(visible(all)).toEqual(visible(drawn(fresh)));
  }
  // Where no plant is in such a stretch, each is drawn once.
  plants.viewer(-95.25,4.75,false,24.5);
  const roots=[...plants.batches.values()].reduce((n,m)=>n+(m.visible?m.count:0),0);
  expect([roots,drawn(plants).size]).toEqual([401,401]);
},20000);
