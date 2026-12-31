import "../place-switches.js";
import * as T from "three";
import {expect,it,vi} from "vitest";
import {RoomView} from "../src/room-view.js";
import {ViewInstances} from "../src/visibility.js";
import {x10} from "../src/x10-spots.js";
import {raster} from "./room-raster.js";
vi.hoisted(()=>{vi.stubGlobal("__roomFittings",true);vi.stubGlobal("__questTour",true);});

it("compares the eye lists at every real X10 stop",async()=>{
  const {scene,model,b,models}=await (await import("../bake-place-scene.js")).guardScene();
  const sky=new T.Mesh(new T.BoxGeometry(1,1,1));
  sky.name="forge-daylight";sky.frustumCulled=false;scene.add(sky);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,640/900,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(3360,1760)} as T.WebGLRenderer;
  const room=new RoomView(),view=new T.FrustumArray();
  for(const spot of x10){
    const {id,x,y,z}=spot,head=new T.Vector3(x,y+1.6,z);
    b.viewer(head);models.viewer(head);scene.updateMatrixWorld();
    eyes.forEach((eye,i)=>{eye.rotation.y=spot.yaw*Math.PI/180;eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);eye.updateMatrixWorld();});
    view.setFromArrayCamera(pair);
    const all=model.children.filter(o=>o instanceof ViewInstances&&o.name.startsWith("forge-object-")) as ViewInstances[];
    const active=all.filter(o=>o.visible&&o.count&&o.intersectsFrustum(view));
    const run=(on:boolean)=>{
      room.fromOutside=on;
      const frame=()=>{room.begin(renderer,scene,model,pair,b);room.end();};
      for(let i=0;i<40;i++)frame();
      const start=performance.now();
      for(let i=0;i<48;i++)frame();
      const ms=(performance.now()-start)/48;
      room.begin(renderer,scene,model,pair,b);
      const shown=active.filter(o=>o.visible);
      const triangles=shown.reduce((n,o)=>n+o.count*(o.geometry.index?.count??o.geometry.attributes.position!.count)/3,0);
      const {cap,boxes,near}=b.roomBatches!;
      const winners=eyes.map(eye=>{
        const r=raster(eye,true);
        for(const m of shown)r.draw(m,0);
        for(const [k,m] of [cap,boxes,near.mesh].entries())r.draw(m,k+1);
        return r.owners;
      });
      const empty=winners.reduce((n,owners)=>{
        const seen=new Set(owners);return n+shown.filter(m=>!seen.has(-m.id)).length;
      },0);
      const result={empty,draws:shown.length*2,triangles:triangles*2,sky:sky.visible,ms:+ms.toFixed(3)};
      room.end();
      expect(active.every(o=>o.visible)).toBe(true);
      return {winners,result};
    };
    const left=run(false),right=run(true);
    const before=left.result,after=right.result;
    // The same final model or wall owns every sample in each eye.
    for(let i=0;i<2;i++){
      const changed=left.winners[i].reduce((n,v,k)=>n+Number(right.winners[i][k]!==v),0);
      expect.soft(changed,id).toBe(0);
    }
    console.log(id,JSON.stringify([before,after]));
    if(id==="flooded")expect.soft(after.sky).toBe(false);
    expect(before.draws-before.empty).toBe(after.draws-after.empty);
    if(id==="road")expect.soft(after.draws).toBeLessThan(before.draws*.75);
  }
});

it("keeps a crest, removes the hollow behind it, restores after a terrain change",async()=>{
  const {newRecipe}=await import("../src/voxel/recipe.js");
  const {TerrainMesh}=await import("../src/visibility.js");
  const recipe=newRecipe(1);
  recipe.terrain.baseMm=5000;recipe.terrain.heightMm=0;
  const room=new RoomView(),scene=new T.Scene(),model=new T.Group(),camera=new T.PerspectiveCamera(90,1,.05,200);
  scene.add(model);
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer;
  const tile=(y:number,z:number)=>{
    const g=new T.BoxGeometry(2,1,2).translate(0,y,z);g.computeBoundingBox();
    const m=new TerrainMesh(g);model.add(m);return m;
  };
  const low=tile(-3,-36),high=tile(5,-18);
  camera.position.y=7;camera.updateMatrixWorld();
  const b={roomGeometry:{plans:[],parts:[]},groundCutaway:false,solidRoomWalls:true,state:{blocks:[]}} as never;
  for(let i=0;i<10;i++)room.begin(renderer,scene,model,camera,b,recipe);
  expect(high.visible).toBe(true);
  expect(low.visible).toBe(false);
  room.end();expect(low.visible).toBe(true);
  room.begin(renderer,scene,model,camera,b,{...recipe,terrain:{...recipe.terrain,baseMm:-4000}});
  expect(low.visible).toBe(true);
});

it("looks through successive openings, keeps mixed batches, and respects the mirror clip",async()=>{
  const {Blockout,groundMaterial}=await import("../src/blockout.js");
  const {footprint,studio,layout}=await import("../src/voxel/studio.js");
  const scene=new T.Scene(),model=new T.Group(),b=new Blockout(scene,model,groundMaterial());
  scene.add(model);
  const build=(window:boolean)=>{
    const blocks=[0,6].map(x=>({...footprint("room",[x,0,0],[x+6,0,5],500,3000,200,"gray"),roof:true}));
    if(window)blocks[1]!.openings=[{wall:"+X",offset:0,width:1800,sill:500,height:1700}];
    b.apply(layout({...studio(),blocks,joints:[[0,1]] as never}));
  };
  build(false);
  const mesh=new ViewInstances(new T.BoxGeometry(.15,.15,.15),new T.MeshBasicMaterial(),2);
  mesh.name="forge-object-test";model.add(mesh);
  mesh.count=1;mesh.setMatrixAt(0,new T.Matrix4().makeTranslation(3,1.5,2.5));
  const room=new RoomView(),camera=new T.PerspectiveCamera(90,1,.05,200);
  camera.position.set(16,1.5,2.5);camera.lookAt(0,1.5,2.5);camera.updateMatrixWorld();
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer;
  const shown=()=>{
    scene.updateMatrixWorld();
    for(let i=0;i<10;i++)room.begin(renderer,scene,model,camera,b);
    const result=mesh.visible;room.end();expect(mesh.visible).toBe(true);
    return result;
  };
  expect(shown()).toBe(false);
  const reflected=(y:number)=>{
    let hidden=false;
    for(let i=0;i<10;i++)hidden=room.mirrorObjects?.([camera],b,y)?.(mesh,false)??false;
    return hidden;
  };
  expect(reflected(-2)).toBe(true);
  expect(reflected(1)).toBe(false);
  build(true);
  expect(shown()).toBe(true);
  build(false);
  mesh.count=2;mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(14,1.5,2.5));
  mesh.instanceMatrix.needsUpdate=true;
  expect(shown()).toBe(true);
});

it("has distinct drop and return distances for subpixel model batches",()=>{
  const renderer={shadowMap:{render(){}},getDrawingBufferSize:(v:T.Vector2)=>v.set(1680,1760)} as T.WebGLRenderer;
  const scene=new T.Scene(),model=new T.Group(),camera=new T.PerspectiveCamera(90,1,.05,200),room=new RoomView();
  scene.add(model);
  const b={roomGeometry:{plans:[],parts:[]},groundCutaway:false,solidRoomWalls:true,state:{blocks:[]}} as never;
  const mesh=new ViewInstances(new T.BoxGeometry(.01,.01,.01),new T.MeshBasicMaterial(),1);
  mesh.name="forge-object-pin";model.add(mesh);
  function visible(z:number){
    camera.position.z=z;camera.updateMatrixWorld();
    room.begin(renderer,scene,model,camera,b);
    const result=mesh.visible;room.end();return result;
  }
  expect([25,36,50,36,25].map(visible)).toEqual([true,true,false,false,true]);
});

it("keeps the view down the pump shaft without drawing the land behind the shaft walls",async()=>{
  const {checked}=await import("../src/library.js");
  const recipe=checked(await (await import("../place-levels.js")).levelRecipe("guard"));
  const {scene,model,b}=await (await import("../bake-place-scene.js")).placeScene(recipe);
  const {chunkField,parseKey}=await import("../src/voxel/field.js");
  const {meshChunk}=await import("../src/voxel/mc.js");
  const {TerrainMesh}=await import("../src/visibility.js");
  const key="1,-1,-4",mesh=meshChunk(chunkField(recipe,parseKey(key)),recipe.grid.cellMm,true)!;
  const g=new T.BufferGeometry();
  g.setAttribute("position",new T.BufferAttribute(mesh.positions,3));
  g.setIndex(new T.BufferAttribute(mesh.indices,1));
  g.computeBoundingBox();
  const land=new TerrainMesh(g);
  model.add(land);
  const spot=x10.find(s=>s.id==="flooded")!;
  const eye=new T.Vector3(spot.x,spot.y+1.6,spot.z);
  const camera=new T.PerspectiveCamera(90,640/900,.05,500);
  camera.rotation.y=spot.yaw*Math.PI/180;camera.position.copy(eye);camera.updateMatrixWorld();
  b.viewer(eye);scene.updateMatrixWorld();
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer,room=new RoomView();
  for(const on of [false,true]){
    room.fromOutside=on;
    for(let i=0;i<12;i++)room.begin(renderer,scene,model,camera,b);
    expect(room.stats.openings).toBeGreaterThan(0);
    expect(land.visible).toBe(!on);
    room.end();
    expect(land.visible).toBe(true);
  }
});

it("skips the desk side window until a turn brings it near either eye",async()=>{
  const {scene,model,b}=await (await import("../bake-place-scene.js")).guardScene();
  const desk=x10.find(s=>s.id==="desk")!,head=new T.Vector3(desk.x,desk.y+1.6,desk.z);
  const eyes=[0,1].map(()=>new T.PerspectiveCamera(90,640/900,.05,500)),pair=new T.ArrayCamera(eyes);
  const renderer={shadowMap:{render(){}}} as T.WebGLRenderer;
  const room=new RoomView(),sky=new T.Mesh();
  sky.name="forge-daylight";sky.frustumCulled=false;scene.add(sky);
  scene.updateMatrixWorld();
  function frame(yaw:number){
    eyes.forEach((eye,i)=>{
      eye.rotation.y=yaw*Math.PI/180;
      eye.position.set((i-.5)*.063,0,0).applyQuaternion(eye.quaternion).add(head);
      eye.updateMatrixWorld();
    });
    room.begin(renderer,scene,model,pair,b);
    const visible=sky.visible;
    room.end();
    expect(sky.visible).toBe(true);
    return visible;
  }
  frame(desk.yaw);
  expect(frame(desk.yaw)).toBe(false);
  expect(room.stats.openings).toBe(0);
  expect(frame(-94)).toBe(true);
  const corner=new T.Vector3(5.8,1.6,7.72);
  expect(eyes.filter(e=>Math.abs(corner.clone().project(e).x)<1)).toHaveLength(1);
  expect(frame(-120)).toBe(true);
  expect(frame(desk.yaw)).toBe(false);
  scene.remove(sky);
});
