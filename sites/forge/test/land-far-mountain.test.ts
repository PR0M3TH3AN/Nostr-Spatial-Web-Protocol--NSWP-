import "../place-switches.js";
import * as T from "three";
import { expect, it } from "vitest";
import { terrainDetail } from "../src/detail.js";
import { TerrainBatches, terrainMesh } from "../src/terrain-batches.js";
import { Visibility } from "../src/visibility.js";
import { terrainLevels } from "../src/voxel/distant.js";
import { parseKey } from "../src/voxel/field.js";
import { hillGrid, nextFocus, tilePlan } from "../src/voxel/residency.js";
import { surfaceWeights } from "../src/voxel/surface.js";
import { x10 } from "../src/x10-spots.js";

it("keeps every front-facing triangle and its order across the X10 mountain sample",async()=>{
  const r=await (await import("../place-levels.js")).levelRecipe("guard");
  const spot=x10.find(s=>s.id==="mountain")!;
  const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
  const eyes=[-1,1].map(side=>{
    const eye=new T.PerspectiveCamera(90,640/900,.05,500);
    eye.rotation.y=spot.yaw*Math.PI/180;
    eye.position.set(side*.032,0,0).applyQuaternion(eye.quaternion).add(head);
    eye.updateMatrixWorld();
    return eye;
  });
  const camera=new T.ArrayCamera(eyes), vis=new Visibility(),group=new T.Group(),batch=new TerrainBatches();
  const material=new T.MeshLambertMaterial(),chunks=new Map<string,T.Mesh>();
  for(const [key,t] of tilePlan(r,[nextFocus(spot.x,spot.z)])){
    if((!t.surface&&(t.span<=8||t.volume))||t.z>=0||t.z< -112||Math.abs(t.x)>96)continue;
    const m=hillGrid(r,t);
    const paint=surfaceWeights(r.studio?.marks,parseKey(key.split("/")[0]),m.positions,m.normals,t.span,t.surface);
    if(m.relief)for(let i=0;i<m.relief.length;i+=2){
      paint[4*i+6]=m.relief[i];paint[4*i+7]=m.relief[i+1];
    }
    const levels=await terrainLevels(m,paint,t.span);
    const box=new T.Box3().setFromArray(m.positions);
    const tile=terrainMesh(key,{...m,...levels,paint,bounds:[...box.min,...box.max],worn:false,fullCount:m.indices.length},r.grid,material);
    terrainDetail(tile.geometry,head);
    group.add(tile);chunks.set(key,tile);
  }
  batch.rebuild(chunks,true);
  const begin=()=>batch.begin(group,vis.begin(group,camera),camera);
  const end=()=>{batch.end();vis.end(group);};
  for(let i=0;i<chunks.size;i++){begin();end();}
  const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),v=new T.Vector3();
  let sent=0,removed=0;
  begin();
  const draws=group.children.filter((o):o is T.Mesh=>o instanceof T.Mesh && o.visible).map(o=>({o,cut:o.geometry}));
  end();
  for(const {o,cut} of draws){
    const g=o.geometry;
    if(g.drawRange.start)continue; // Already eligible in the original renderer.
    const p=g.attributes.position, src=g.index!.array, kept=cut.index!.array;
    sent+=g.drawRange.count/3;
    if(cut===g)continue;
    let j=0;
    for(let i=0;i<g.drawRange.count;i+=3){
      if(src[i]===kept[j]&&src[i+1]===kept[j+1]&&src[i+2]===kept[j+2]){j+=3;continue;}
      a.fromBufferAttribute(p,src[i]);
      b.fromBufferAttribute(p,src[i+1]).sub(a);
      c.fromBufferAttribute(p,src[i+2]).sub(a);
      const n=b.cross(c).normalize();
      for(const eye of eyes)if(n.dot(v.copy(a).sub(eye.position))<=3.9)throw Error("Missing possible front face");
      removed++;
    }
    expect(j).toBe(kept.length);
  }
  console.log("Mountain heightfield sample",{tiles:chunks.size,sent,removed});
  expect(removed).toBeGreaterThan(0);
});
