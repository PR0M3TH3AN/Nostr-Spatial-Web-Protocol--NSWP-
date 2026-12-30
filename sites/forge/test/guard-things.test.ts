import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { readPlace, matchFurniture, tourLight } from "../src/place-file.js";
import { RoomView } from "../src/room-view.js";
import { guardDepths } from "../src/guard-depths.js";
import { guardLand } from "../src/guard-land.js";

import { expect, it, vi } from "vitest";
import * as T from "three";
import { equipmentShelf,guardThings } from "../src/guard-things.js";
import { furnishedExample } from "../src/furniture-examples.js";
import { previewLevel } from "../src/preview-levels.js";
import { assetId, modelTriangles, modelBudget, type Pose } from "../src/studio-assets.js";
import { Parts } from "../src/studio-mesh.js";
import { isFineThing } from "../src/surface-things.js";
import { PlacedModels } from "../src/studio-instances.js";
import { readModel, writeModel } from "../src/studio-file.js";
import { recipeText } from "../src/voxel/recipe.js";
import { checked, MAX_BYTES } from "../src/library.js";
import { Blockout,groundMaterial } from "../src/blockout.js";
import { fieldReader } from "../src/voxel/field.js";

vi.hoisted(()=>{
  vi.stubGlobal("__forgeLibrary",true);
  vi.stubGlobal("__roomFittings",true);
});

const V=T.Vector3;
const tag=(p:Pose)=>p.x+","+p.z;
it("builds reusable Studio drawings, preserves the guard and keeps both layouts clear",async()=>{
  const shelf=equipmentShelf();
  const names=new Map(shelf.map(piece=>[piece.hash,piece.id]));
  const counts:string[]=[], errors:string[]=[];
  const bounds=new Map<string,T.Box3>();
  for(const piece of shelf){
    const m=piece.load(), name=piece.id, raw=writeModel(m,piece.title);
    expect(assetId(readModel(raw).model)).toBe(piece.hash);
    expect(m.parts.length).toBeLessThanOrEqual(128);
    expect(m.parts.every(p=>p.finish!=="Iron" && p.path?.length)).toBe(true);
    const parts=new Parts(true);
    parts.draw(m);
    const all=new T.Box3().setFromObject(parts.group,true);
    bounds.set(piece.hash,all);
    const boxes=parts.meshes.map(mesh=>new T.Box3().setFromObject(mesh,true).expandByScalar(.0001));
    const connected=new Set([boxes[0]]);
    for(const a of connected)for(const b of boxes)if(a.intersectsBox(b))connected.add(b);
    boxes.forEach((b,i)=>{if(!connected.has(b))errors.push(name+" detached "+m.parts[i].name+" "+i);});
    counts.push([name,m.parts.length,modelTriangles(m),raw.length].join(" "));
    parts.dispose();
  }
  const source=await furnishedExample("bunker"), before=structuredClone(source);
  const result=guardThings(source), s=result.studio!, old=before.studio!;
  expect(source).toEqual(before);
  const text=recipeText(result);
  expect(recipeText(guardThings(source))).toBe(text);
  expect(recipeText(checked(JSON.parse(text)))).toBe(text);
  expect(text.length).toBeLessThan(MAX_BYTES);
  expect(s.blocks).toEqual(old.blocks);
  expect(s.lights).toEqual(old.lights);
  expect(s.effects).toEqual(old.effects);
  expect(s.decals!.slice(0,old.decals!.length)).toEqual(old.decals);
  const replaced=["-7200,-1300","7000,-26850","5600,-1850","12850,-7000"];
  for(const a of old.models!){
    const remaining=a.poses.filter(p=>!replaced.includes(tag(p)) &&
      !(a.model.parts[0].name==="Housing" && p.z<=1000 && p.z>=-16000 && p.x!==15000));
    expect(s.models!.find(m=>m.hash===a.hash)?.poses??[],a.hash).toEqual(remaining);
  }
  expect(s.zones).toEqual(old.zones!.filter(z=>z.kind!=="boundary"||!replaced.includes(z.x+","+z.z)));
  const models=s.models!, pieces=models.reduce((n,a)=>n+a.poses.length,0);
  const triangles=models.reduce((n,a)=>n+a.poses.length*modelTriangles(a.model),0);
  process.stdout.write(JSON.stringify({counts,kinds:models.length,pieces,triangles,bytes:text.length,marks:s.decals?.length})+"\n");
  expect(models.filter(a=>names.has(a.hash))).toHaveLength(shelf.length);
  expect(models.length).toBeLessThanOrEqual(27);
  expect(pieces).toBeLessThanOrEqual(64);
  expect(triangles).toBeLessThanOrEqual(modelBudget);

  for(const r of [result,guardThings(await previewLevel("bunker"))]){
    const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
    b.soil=b.terrain=fieldReader(r).top;
    b.apply(r.studio!);
    const {parts}=b.roomGeometry;
    const placed:T.Box3[]=[];
    // Clear a person-sized path from each affected doorway into the room.
    const ways=[
      [-1.5,0,-1,-5.1,-1],[-1.5,0,-8.5,-5,-8.5],[1.5,0,0,5,0],[1.5,0,-8.5,10,-8.5],
      [0,0,3,0,-16],[7,-3,-24,7,-25.7],[1.5,-3,-22.5,13.5,-22.5],[7.5,-3,-21,7.5,-19]
    ].map(([x,y,z,X,Z])=>new T.Box3(new V(Math.min(x,X)-.45,y,Math.min(z,Z)-.45),
      new V(Math.max(x,X)+.45,y+2,Math.max(z,Z)+.45)));
    for(const a of r.studio!.models!)if(names.has(a.hash))for(const p of a.poses){
      const label=names.get(a.hash)+" "+tag(p), base=b.floor(p.x/1000,p.z/1000,p.y/1000+.08,-Infinity);
      if(base===null || Math.abs(base-p.y/1000)>.003)errors.push(label+" floor "+base);
      const box=bounds.get(a.hash)!.clone().applyMatrix4(new T.Matrix4().makeRotationY(p.yaw*Math.PI/180)
        .setPosition(p.x/1000,(p.y+(p.liftMm??0))/1000,p.z/1000));
      if(p.solid && Math.abs(box.min.y-p.y/1000)>.001)errors.push(label+" floats");
      if(!p.solid && !parts.some(w=>w.box.intersectsBox(box.clone().expandByScalar(.001))) &&
         !r.studio!.blocks.slice(0,13).some(w=>Math.abs((w.y+w.h)/1000-box.max.y)<.001))errors.push(label+" no support");
      const inside=box.clone().expandByScalar(-.001);
      for(const part of parts)if(!part.detail && part.box.intersectsBox(inside))
        errors.push(label+" hits "+part.index+" "+part.box.min.toArray().join(","));
      if(placed.some(other=>other.intersectsBox(inside)))errors.push(label+" overlaps");
      if(ways.some(way=>way.intersectsBox(inside)))errors.push(label+" blocks path");
      placed.push(box);
    }
    // Probe both eyes at the spawn, desk, bunk and doorway. Leave doors open.
    const walls=parts.filter(w=>!w.detail&&!w.sliding&&!w.optional&&!w.ramp&&!w.stringer&&w.index<13);
    const ray=new T.Ray(), hit=new V(), target=new V();
    for(const [x,z] of [[4.4,7.2],[6.1,6.4],[4.2,5.5],[3.1,6]])for(const dx of [-.032,.032]){
      ray.origin.set(x+dx,1.6,z);
      for(const box of placed)for(let i=0;i<=8;i++){
        if(i===8)box.getCenter(target);
        else target.set((i&1?box.max:box.min).x,(i&2?box.max:box.min).y,(i&4?box.max:box.min).z);
        ray.direction.subVectors(target,ray.origin).normalize();
        if(!walls.some(w=>ray.intersectBox(w.box,hit) && ray.origin.distanceTo(hit)<ray.origin.distanceTo(target)))
          errors.push("sight line "+x+","+z+" to "+target.toArray().map(v=>v.toFixed(2)));
      }
    }
  }
  expect([...new Set(errors)].slice(0,40)).toEqual([]);
});

const stock=equipmentShelf();
for(const {id,load} of stock){
  const model=load();
  it(`fine layer on compact stock ${id} · ${model.parts.length} parts · ${modelTriangles(model)} triangles · ${JSON.stringify(model).length} bytes`,()=>{
    const parts=new Parts(true);
    parts.draw(model);
    const merged=parts.compact(2).children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    expect(merged.map(m=>m.material.name).sort()).toEqual([...new Set(model.parts.map(p=>p.finish))].sort());
    for(const {geometry:g,material:m} of merged){
      if(isFineThing(m.name)){
        expect(g.attributes.fineUV?.count,m.name).toBe(g.attributes.position.count);
        expect(g.attributes.fineUV.array.every(Number.isFinite)).toBe(true);
      }
      g.dispose();
    }
    parts.dispose();
  });
}

const assembled=guardThings(await furnishedExample("bunker")), all=assembled.studio!.models!;
const total=(cost:(m:typeof all[number])=>number)=>all.reduce((n,a)=>n+cost(a)*a.poses.length,0);
it(`fine layer in place · ${all.length} versions · ${total(()=>1)} copies · ${total(a=>a.model.parts.length)} parts · ${total(a=>modelTriangles(a.model))} triangles · ${recipeText(assembled).length} bytes · ${assembled.studio!.decals!.length} marks`,()=>{
  const group=new T.Group(), placed=new PlacedModels(group);
  const b=new Blockout(new T.Scene(),new T.Group(),groundMaterial());
  b.soil=b.terrain=fieldReader(assembled).top;
  b.apply(assembled.studio!);
  placed.apply(all,(x,z,from)=>b.floor(x,z,from,-Infinity));
  for(const {hash,id} of stock){
    const asset=all.find(a=>a.hash===hash)!;
    const batch=placed["groups"].get(hash)!;
    expect(batch.copies.length,id).toBe(asset.poses.length);
    for(const [i,copy] of batch.copies.entries()){
      const p=asset.poses[i];
      expect(copy.matrix.elements[13]).toBeCloseTo((p.y+(p.liftMm??0))/1000,5);
    }
    if(id==="works-lamp")expect(batch.tube).toBeDefined();
  }
  placed.apply([],()=>null);
});

const base=await previewLevel("bunker");
const tour=guardThings(guardDepths(guardLand(base)));
const models=tour.studio!.models!;
it("uses the light of the air instead of the previous occupant's samples, in both moods",()=>{
  for(const mood of ["built","evening"]){
    const {book}=readPlace(gunzipSync(readFileSync(new URL("../places/guard-"+mood+".light",import.meta.url))));
    const old=base.studio!.models!;
    const keys=(m:typeof book)=>m.pieces.map(p=>p.origin.map(v=>Math.round(v*1000)).join());
    const before=keys(book), kept=keys(matchFurniture(book,old,models));
    for(const at of ["-7200,150,-1300","7000,-2700,-26850","5600,0,-1850","12850,0,-7000"]){
      expect(before).toContain(at);
      expect(kept).not.toContain(at);
    }
    expect(kept).toContain("6240,2708,6070");
    expect(keys(matchFurniture(book,old,old))).toEqual(before);
    const rotated=structuredClone(old);
    rotated.flatMap(a=>a.poses).find(p=>p.x===5600&&p.z===-1850)!.yaw=90;
    expect(keys(matchFurniture(book,old,rotated))).not.toContain("5600,0,-1850");
  }
});

it("hides glass with its opaque housing behind walls and restores the ordered copies inside",()=>{
  const scene=new T.Scene(), group=new T.Group(), view=new RoomView();
  scene.add(group);
  const b=new Blockout(scene,group,groundMaterial()), placed=new PlacedModels(group);
  b.apply(tour.studio!);
  const glass=stock.filter(a=>a.kind==="tank"||a.kind==="desk");
  placed.apply(models.filter(m=>glass.some(g=>g.hash===m.hash)),(_x,_z,y)=>y-.08);
  const panes=group.children.filter((m):m is T.InstancedMesh=>m instanceof T.InstancedMesh &&
    !Array.isArray(m.material) && m.material.transparent && m.name.startsWith("forge-object-"));
  expect(panes).toHaveLength(2);
  const order=panes.map(p=>p.instanceMatrix.array.slice());
  const renderer={shadowMap:{render(){}}} as unknown as T.WebGLRenderer;
  scene.updateMatrixWorld();
  const now=vi.spyOn(performance,"now").mockReturnValue(1000);
  try{
    for(const xr of [false,true]){
      const eyes=[-.032,.032].map(d=>{
        const c=new T.PerspectiveCamera(105,1.3,.04,120);
        c.position.set(4.4+d,1.6,7.2);c.updateMatrixWorld();return c;
      });
      const camera=xr?new T.ArrayCamera(eyes):eyes[0];
      for(let i=0;i<4;i++){view.begin(renderer,scene,group,camera,b);view.end();}
      view.begin(renderer,scene,group,camera,b);
      expect(view.stats.room).toBe(1);
      expect(panes.map(p=>p.visible)).toEqual([false,false]);
      view.end();
      for(const c of eyes){c.position.set(10,1.6,-8.6);c.updateMatrixWorld();}
      view.begin(renderer,scene,group,camera,b);
      expect(panes.every(p=>p.visible)).toBe(true);
      view.end();
      expect(panes.map(p=>p.instanceMatrix.array)).toEqual(order);
    }
  }finally{now.mockRestore();placed.apply([],()=>null);}
});

it("rounds instrument rings and pump castings without raising the placed triangle count",()=>{
  const minimum=new Map([["Rolled bezel",32],["Dial",32],["Fuse cap",16],["Volute",30],
    ["Motor",24],["Intake flange",24],["Feed pipe",24],["Brightness knob",16]]);
  const found=new Set<string>();
  for(const piece of stock){
    const m=piece.load(), parts=new Parts(true);
    parts.draw(m);
    for(const [i,p] of m.parts.entries()){
      const n=minimum.get(p.name);
      if(!n)continue;
      found.add(p.name);
      const {position,normal}=parts.meshes[i].geometry.attributes;
      const end=new Set<string>();
      for(let j=0;j<position.count;j++)if(position.getZ(j)===.5)end.add([position.getX(j),position.getY(j)].join());
      expect(end.size,p.name).toBeGreaterThanOrEqual(n);
      if(p.name==="Volute"||p.name==="Feed pipe"){
        // Adjacent quads share a rim point, across the circumference.
        expect(new V().fromBufferAttribute(normal,2).dot(new V().fromBufferAttribute(normal,1+4)),p.name).toBeGreaterThan(.9999);
      }
    }
    parts.dispose();
  }
  expect(found).toEqual(new Set(minimum.keys()));
  expect(total(a=>modelTriangles(a.model))).toBeLessThanOrEqual(108504);
});

it("packs a readable tour light without changing any samples or admitting ambiguous origins",()=>{
  for(const mood of ["evening","built"]){
    const source=gunzipSync(readFileSync(new URL("../places/guard-"+mood+".light",import.meta.url)));
    const old=base.studio!.models!;
    expect(tourLight(source,old,old)).toBe(source);
    const packed=tourLight(source,old,models);
    const offset=(d:Uint8Array)=>4+new DataView(d.buffer,d.byteOffset).getUint32(0,true);
    expect(Buffer.compare(source.subarray(offset(source)),packed.subarray(offset(packed)))).toBe(0);
    const {book}=readPlace(packed);
    const lookup=(x:number,z:number)=>book.pieces.some(p=>Math.abs(p.origin[0]-x)<.004&&Math.abs(p.origin[2]-z)<.004);
    expect(lookup(-7.2,-1.3)).toBe(false);
    expect(lookup(6.24,6.07)).toBe(true);
    const twin=structuredClone(models);
    const tube=twin.find(m=>m.poses.some(p=>p.x===6240&&p.z===6070))!;
    tube.poses.push({...tube.poses.find(p=>p.x===6240&&p.z===6070)!,x:6242});
    expect(matchFurniture(book,old,twin).pieces).toHaveLength(book.pieces.length-1);
  }
});
