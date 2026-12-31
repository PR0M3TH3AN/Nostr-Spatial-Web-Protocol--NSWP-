import "../place-switches.js";
import * as T from "three";
import { expect, it } from "vitest";
import { BankCamera } from "../src/mirror-capture.js";
import { ViewInstances } from "../src/visibility.js";
import { MirrorGround } from "../src/mirror-ground.js";
import { mirrorEye } from "../src/mirror-plane.js";
import { RoomView } from "../src/room-view.js";
import { x10 } from "../src/x10-spots.js";
import { tilePlan, volumeField, border, hillGrid } from "../src/voxel/residency.js";
import { meshChunk } from "../src/voxel/mc.js";
import { surfaceWeights } from "../src/voxel/surface.js";
import { parseKey } from "../src/voxel/field.js";
import { terrainLevels } from "../src/voxel/distant.js";
import type { Recipe } from "../src/voxel/recipe.js";

async function bank(r:Recipe){
  const ground:T.Mesh[]=[];
  for(const [key,t] of tilePlan(r,[{x:8,z:-24}])){
    const f=t.surface||t.span>8&&!t.volume?undefined:volumeField(r,t,t.cy);
    if(f&&!f.crosses)continue;
    const m=f?meshChunk(f,t.span*1000/32,true,t.volume?r.boundsMm:undefined):hillGrid(r,t);
    if(!m.indices.length)continue;
    if(f&&t.edges.some(e=>e>.25))border(r,t,m);
    const paint=surfaceWeights(r.studio?.marks,parseKey(key.split("/")[0]),m.positions,m.normals,t.span,t.surface);
    if(m.relief)for(let i=0;i<m.relief.length;i+=2){
      paint[i*4+6]=m.relief[i];paint[i*4+7]=m.relief[i+1];
    }
    const levels=await terrainLevels(m,paint,t.span,true);
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(m.positions,3));
    g.setAttribute("normal",new T.BufferAttribute(m.normals,3));
    g.setIndex(new T.BufferAttribute(levels.indices,1));
    g.computeBoundingBox();
    g.userData={fullCount:m.indices.length,horizon:levels.horizon,errors:levels.errors};
    ground.push(new T.Mesh(g));
  }
  return ground;
}

it("bounds uploads during a flooded turn and sway at 72 Hz",async()=>{
  const r=await (await import("../place-levels.js")).levelRecipe("guard");
  const {scene,model,b,studio}=await (await import("../bake-place-scene.js")).placeScene(r);
  const ground=await bank(r);
  const spot=x10.find(s=>s.id==="flooded")!,level=studio.sea!/1000;
  const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,640/900,.05,500));
  const reflected=eyes.map(()=>new T.PerspectiveCamera()),pair=new T.ArrayCamera(eyes);
  const room=new RoomView(),inverse=new T.Matrix4();
  scene.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,head,.3);
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer;
  let turnTotal=0,turnStart=0,turnSettled=0;
  // Reference stereo totals over 145 poses with the exact cut (a5bc310d0).
  for(const [motion,pivot,exact] of [["turn",0,21488344],["sway",0,21431000],["neck",.1,20094388],["doors",0,21488344]] as const){
    const mirror=new MirrorGround();
    const meshes=mirror.collect(ground,new T.Vector3(head.x,level+.09,head.z),level-.001);
    const originals=new Set(meshes.map(m=>m.geometry));
    const versions=new Map<T.BufferAttribute,number>();
    let uploads=0,bytes=0,peak=0,total=0,ends=0;
    for(let frame=0;frame<=144;frame++){
      const t=frame/72, angle=motion==="sway"?5*Math.sin(Math.PI*t):60*t;
      const yaw=spot.yaw*Math.PI/180;
      eyes.forEach((eye,i)=>{
        eye.rotation.y=yaw+angle*Math.PI/180;
        eye.position.set((i-.5)*.063,0,-pivot).applyQuaternion(eye.quaternion).add(head);
        eye.position.x+=pivot*Math.sin(yaw);
        eye.position.z+=pivot*Math.cos(yaw);
        eye.updateMatrixWorld();
        mirrorEye(eye,reflected[i],inverse,level,1.12);
      });
      room.begin(renderer,scene,model,pair,b);
      room.end();
      const views=motion==="doors"?reflected.map(c=>new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse))):undefined;
      const keep=room.floodedLand(reflected,b,level,views)!;
      expect(keep).toBeDefined();
      mirror.trim(box=>keep(box,true),views&&keep);
      // trim leaves the safe ends-only range on each original geometry.
      for(const g of originals)ends+=g.drawRange.count*2/3;
      let changes=0;
      const before=total;
      for(const {geometry:g} of meshes){
        total+=g.drawRange.count*2/3;
        if(originals.has(g))continue;
        const index=g.index!,last=versions.get(index);
        if(last===index.version)continue;
        changes++;
        bytes+=last===undefined||!index.updateRanges.length?index.array.byteLength:
          index.updateRanges.reduce((n,r)=>n+r.count,0)*index.array.BYTES_PER_ELEMENT;
        versions.set(index,index.version);
        index.clearUpdateRanges();
      }
      peak=Math.max(peak,changes);
      uploads+=changes;
      if(motion==="turn"){
        if(frame===0)turnStart=total;
        if(frame===3)turnSettled=total-before;
      }
      if(motion==="doors"&&(frame===0||frame===3)){
        const reference=frame===0?turnStart:turnSettled;
        console.log("flooded",frame,{reference,current:total-before});
        expect.soft(total-before).toBeLessThan(reference*.5);
      }
      mirror.trim();
    }
    console.log(motion,{uploads,bytes,peak,total,ends});
    expect.soft(peak).toBe(1);
    expect.soft(uploads).toBeLessThanOrEqual(pivot?5:3);
    expect.soft(versions.size).toBe(3);
    expect.soft(bytes).toBeLessThan(pivot?1000000:640000);
    expect.soft(ends-total).toBeGreaterThanOrEqual((ends-exact)/2);
    if(motion==="turn")turnTotal=total;
    if(motion==="doors")expect.soft(total).toBeLessThan(turnTotal*.85);
    mirror.dispose();
  }
},30000);

function patch(x:number,count=6000){
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.Float32BufferAttribute([x,0,1,x+.1,0,1,x,1,1],3));
  g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(9),3));
  g.setIndex(Array.from({length:count},(_,i)=>i%3));
  g.userData.fullCount=count;
  g.computeBoundingBox();
  return new T.Mesh(g);
}

it("narrows both ends of a packed range on a turn with no index upload",()=>{
  const mirror=new MirrorGround();
  const [m]=mirror.collect([1,2,3,4,5].map(x=>patch(x)),new T.Vector3(),-1);
  const stable=(box:T.Box3)=>[1,3,5].includes(box.min.x);
  mirror.trim(stable,box=>box.min.x===3);
  const g=m.geometry;
  expect(g.drawRange).toEqual({start:6000,count:6000});
  expect(g.index!.array[6000]).toBe(6);
  mirror.trim();
  mirror.trim(stable,()=>false);
  expect(g.drawRange.count).toBe(0);
  mirror.trim();
  mirror.trim(stable,()=>true);
  expect(m.geometry).toBe(g);
  expect(g.drawRange).toEqual({start:0,count:18000});
  expect(g.index!.version).toBe(0);
  mirror.dispose();
});

it("holds a 25% superset, trims a larger one in place and falls back until every group catches up",()=>{
  const mirror=new MirrorGround();
  const meshes=mirror.collect([0,32].flatMap(base=>[1,2,3,4,5,6,7].map(x=>patch(x+base))),new T.Vector3(16,0,0),-1);
  const source=meshes.map(m=>m.geometry);
  const show=(ids:number[])=>{
    mirror.trim(box=>ids.includes(box.min.x%32));
    const result=meshes.map(({geometry:g})=>{
      const {start,count}=g.drawRange;
      const chosen=new Set<number>();
      for(let i=start;i<start+count;i+=6000)chosen.add(g.index!.getX(i)/3+1);
      for(const id of ids)expect(chosen.has(id)).toBe(true);
      return g;
    });
    mirror.trim();
    return result;
  };
  const initial=[1,2,3,4,7];
  expect(show(initial).filter(g=>source.includes(g))).toHaveLength(1);
  const cuts=show(initial),buffers=cuts.map(g=>g.index!);
  expect(cuts.every(g=>!source.includes(g))).toBe(true);
  show([1,2,3,7]);
  expect(buffers.map(i=>i.version)).toEqual([0,0]);
  const smaller=[1,2,7];
  show(smaller);show(smaller);
  for(const g of cuts)expect(g.drawRange.count).toBe(18000);
  const next=[1,5,7];
  expect(show(next).filter(g=>source.includes(g))).toHaveLength(1);
  show(next).forEach((g,i)=>{
    expect(g).toBe(cuts[i]);
    expect(g.index).toBe(buffers[i]);
    expect(g.index!.usage).toBe(T.DynamicDrawUsage);
    expect(g.index!.version).toBe(2);
    expect(g.index!.updateRanges).toEqual([{start:0,count:18000}]);
  });
  mirror.dispose();
});

it("preloads a fringe tile but keeps the full source when no interior gap pays",()=>{
  const mirror=new MirrorGround();
  const [m]=mirror.collect([patch(1),patch(2,1500),patch(4),patch(6)],new T.Vector3(),-1);
  const source=m.geometry;
  mirror.trim(box=>box.min.x<1.98||box.max.x>5.5);
  const cut=m.geometry;
  expect(cut.drawRange.count).toBe(13500);
  mirror.trim(box=>box.min.x<2.1||box.max.x>5.5);
  expect(m.geometry).toBe(cut);
  expect(cut.index!.version).toBe(0);
  mirror.trim(()=>true);
  expect(m.geometry).toBe(source);
  expect(source.drawRange.count).toBe(19500);
  mirror.dispose();
});

it("filters hidden reflected terrain through the next room",async()=>{
  const r=await (await import("../place-levels.js")).levelRecipe("guard");
  const {scene,model,b,studio}=await (await import("../bake-place-scene.js")).placeScene(r);
  const ground=await bank(r);
  const spot=x10.find(s=>s.id==="flooded")!,level=studio.sea!/1000;
  const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,1680/1760,.05,500));
  const reflected=eyes.map(()=>new T.PerspectiveCamera()),pair=new T.ArrayCamera(eyes);
  const room=new RoomView(),inverse=new T.Matrix4();
  scene.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,head,.3);
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer;
  for(const angle of [0,-28]){
    eyes.forEach((eye,i)=>{
      eye.rotation.set(angle*Math.PI/180,spot.yaw*Math.PI/180,0,'YXZ');
      eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);
      eye.updateMatrixWorld();
      mirrorEye(eye,reflected[i],inverse,level,1.12);
    });
    // Room discovery is bounded to one new room per frame.
    for(let i=0;i<5;i++){room.begin(renderer,scene,model,pair,b);room.end();}
    const views=reflected.map(c=>new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)));
    const keep=room.floodedLand(reflected,b,level,views)!;

    expect(keep.limit).toBeDefined();
    expect(keep.limit!.allows(new T.Box3().setFromCenterAndSize(
      new T.Vector3(7.2,-1.65,-24.1),new T.Vector3(.4,.4,.4)))).toBe(true);
    const mirror=new MirrorGround();
    const meshes=mirror.collect(ground,new T.Vector3(head.x,level+.09,head.z),level-.001);
    const count=()=>meshes.reduce((n,m)=>n+m.geometry.drawRange.count*2/3,0);
    const stable=(box:T.Box3)=>keep(box,true);
    for(let i=0;i<4;i++) {mirror.trim();mirror.trim(stable,keep);}
    const before=count();
    mirror.trim();
    mirror.trim(stable,keep,keep.limit);
    console.log("reflected terrain",{angle,before,after:count(),enclosed:!!keep.limit});
    expect.soft(before).toBeGreaterThan(0);
    expect.soft(count()).toBe(0);
    mirror.trim();
    mirror.trim(stable,keep);
    expect.soft(count()).toBe(before);
    mirror.dispose();
  }
  // A small stand above the hall lies in both broad doorway cones.
  // Keep the same batch when a crown moves into the reflected hallway.
  const trees=new ViewInstances(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial(),2);
  trees.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array(6),3));
  for(let i=0;i<2;i++)trees.setMatrixAt(i,new T.Matrix4().makeTranslation(-1+i*.2,9,-21.8));
  b.planting.batches.set("reflected trees",trees);
  const device=new BankCamera(),target=new T.WebGLRenderTarget(8,8);
  const surface={id:-2,x:8,z:-24,radius:22,river:false};
  const bankSpot={...surface,y:level+.09,surface};
  eyes.forEach((eye,i)=>{
    eye.lookAt(-1,2*level-9,-21.8);
    eye.updateMatrixWorld();
    mirrorEye(eye,reflected[i],inverse,level,1.12);
  });
  let drawn=false;
  const fake={autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{},shadowMap:{},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    render(s:T.Scene){drawn=s.children.some(m=>(m as T.Mesh).geometry.userData.of===trees.geometry);}};
  const visible=(narrow:boolean)=>{
    device.plane(fake as unknown as T.WebGLRenderer,target,reflected,bankSpot,b,model,[],true,undefined,undefined,
      views=>room.floodedLand(reflected,b,level,narrow?views:undefined));
    return drawn;
  };
  expect.soft(visible(false)).toBe(true);
  expect.soft(visible(true)).toBe(false);
  trees.setMatrixAt(1,new T.Matrix4().makeTranslation(6.5,-1.3,-24.1));
  expect.soft(visible(true)).toBe(true);
  device.dispose();target.dispose();
},30000);
