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
  const group = new T.Group(), plants = new Planting(group,new Wind());
  const rows = Array.from({length:800},(_,i)=>({
    kind: i%2 ? "grass" as const : "fern" as const,
    x: (i<400 ? -100000 : 100000) + (i%20)*500, z: Math.floor(i%400/20)*500,
  }));
  plants.apply([...rows,{kind:"pine",x:100000,z:0}],()=>4000,original,()=>true);
  for(const x of [-100,100,0,100,-100]){
    plants.viewer(x,0,false,5);
    const visible=[...plants.batches.values()].filter(m=>m.visible);
    const roots=visible.flatMap(m=>Array.from({length:m.count},(_,i)=>m.instanceMatrix.array[i*16+12]));
    const expected=rows.filter(p=>Math.abs(p.x/1000-x)<23).map(p=>p.x/1000);
    expect(roots.sort()).toEqual([...expected,100].sort());
  }
});
