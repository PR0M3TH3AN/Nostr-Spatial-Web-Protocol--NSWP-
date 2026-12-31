import "../place-switches.js";
import {expect,it,vi} from "vitest";
import * as T from "three";
import {x10} from "../src/x10-spots.js";
import {Landscape} from "../src/landscape.js";
import {RoomView} from "../src/room-view.js";
import {raster,W,H} from "./room-raster.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

it("X10 walls preserve both eyes' winning instance at all nine stops",async()=>{
  const drawing=await (await import("../place-levels.js")).levelRecipe("guard");
  const {scene,model,b,models,studio}=await (await import("../bake-place-scene.js")).placeScene(drawing);
  const recipe=(await import("../src/library.js")).checked(drawing);
  b.primeRoomDepth();
  const plan=new Landscape(1280);
  plan.refreshChannels(studio);
  b.water.rebuild(plan,studio.paint?.water??"Lagoon");
  const water=model.children.find(m=>m.name==="forge-water")!;
  const full=(water as T.Mesh).geometry;
  expect(full.index?.count).toBe(77040);
  const room=new RoomView(),eyes=[new T.PerspectiveCamera(90,W/H,.05,500),new T.PerspectiveCamera(90,W/H,.05,500)];
  const pair=new T.ArrayCamera(eyes),renderer={shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(W*2,H)} as T.WebGLRenderer;
  const {boxes,near,cap:roof}=b.roomBatches!;
  expect(b.coatings.maps.cut).toBe(false);
  for(const wall of [boxes,near.mesh,roof]){
    expect(wall.material).toMatchObject({depthTest:true,depthWrite:true,depthFunc:T.LessEqualDepth,
      transparent:false,alphaToCoverage:false,alphaTest:0,blending:T.NormalBlending});
  }
  expect(near.mesh.geometry.attributes.edgeRadius).toBeDefined();
  const run=(on:boolean)=>{
    room.wallsOnce=on;
    room.begin(renderer,scene,model,pair,b,recipe);
    const list=model.children.filter((m:any)=>m.isInstancedMesh && m.visible&&m.count);
    const get=(m:T.InstancedMesh)=>list.find((o:any)=>o===m||o.wallSource===m) as T.InstancedMesh|undefined;
    const flat=get(boxes),round=get(near.mesh),cap=get(roof);
    const objects=list.filter(o=>o.name.startsWith("forge-object-")&&!(o as any).material.transparent) as T.InstancedMesh[];
    const wet=water.visible,waterCount=(water as T.Mesh).geometry.drawRange.count;
    renderer.shadowMap.render([],scene,pair);
    expect((water as T.Mesh).geometry).toBe(full);
    expect(model.children).toContain(boxes);
    const result=eyes.map(eye=>{
      const r=raster(eye);
      for(const m of objects)r.draw(m,0);
      const driver={
        getRenderTarget:()=>null,xr:{isPresenting:true},info:{render:{frame:1}},
        renderBufferDirect:(_c:T.Camera,_s:T.Scene,_g:T.BufferGeometry,m:T.Material,o:T.InstancedMesh)=>{
          expect(m.colorWrite).toBe(false);
          r.draw(o,o===round?3:2,true);
        }
      } as unknown as T.WebGLRenderer;
      for(const [o,kind] of [[cap,1],[flat,2],[round,3]] as const){
        if(!o)continue;
        const m=o.material as T.Material,group=new T.Group();
        o.onBeforeRender(driver,scene,eye,o.geometry,m,group);
        m.onBeforeRender(driver,scene,eye,o.geometry,o,group);
        r.draw(o,kind);
      }
      for(const id of r.owners)if(id)r.totals.seen++;
      return r;
    });
    return {wet,waterCount,result,objects:objects.length,slots:[cap?.count,flat?.count,round?.count]};
  };
  let control=0;
  for(const spot of x10){
    const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    eyes.forEach((eye,i)=>{eye.rotation.y=spot.yaw*Math.PI/180;eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
    for(let i=0;i<32;i++){room.begin(renderer,scene,model,pair,b,recipe);room.end();}
    const before=run(false),after=run(true);
    const sum=(a:typeof before)=>Object.keys(a.result[0].totals).map(k=>a.result.reduce((n,r)=>n+r.totals[k as keyof typeof r.totals],0));
    console.log("DEPTH",spot.id,after.wet,before.objects,before.slots,after.slots,sum(before),sum(after));
    for(let i=0;i<2;i++)expect(before.result[i].owners.every((n,j)=>n===after.result[i].owners[j]),spot.id).toBe(true);
    expect(before.wet).toBe(true);
    if(spot.id==="flooded"||spot.id==="control")expect(after.wet).toBe(spot.id==="flooded");
    if(spot.id==="flooded")expect(after.waterCount).toBe(1750*3);
    if(spot.id==="control"){
      control=sum(before)[0]-sum(after)[0];
      expect(sum(before)[3]-sum(after)[3]).toBeGreaterThan(400000);
      expect(sum(after)[3]).toBe(sum(after)[4]);
    }
    if(["yard","road","mountain"].includes(spot.id))expect(sum(after)).toEqual(sum(before));
  }
  expect(control).toBeGreaterThan(10000);
  const head=new T.Vector3(3.34,1.6,.89);
  const check=()=>{
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    const before=run(false),after=run(true);
    for(let i=0;i<2;i++)expect(before.result[i].owners.every((n,j)=>n===after.result[i].owners[j])).toBe(true);
  };
  for(const angle of [Math.PI/2,0]){
    for(const [i,e] of eyes.entries()){
      e.rotation.y=angle;e.position.set((i-.5)*.063,0,0).applyQuaternion(e.quaternion).add(head);e.updateMatrixWorld();
    }
    check();
  }
  const i=room.stats.room,blocks=studio.blocks.slice(),block=blocks[i]!;
  expect(block.type).toBe("room");
  blocks[i]={...block,cuts:[{on:"-Z",depth:-block.thickness,points:[[1200,800],[3900,800],[3900,2100],[1200,2100]]}]};
  const old=b.roomGeometry.parts;
  b.apply({...studio,blocks});
  expect(b.roomGeometry.parts).not.toBe(old);
  check();
  expect(room.stats.openings).toBeGreaterThan(0);
  b.apply(studio);
  check();
},30000);
