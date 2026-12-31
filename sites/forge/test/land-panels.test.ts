import "../place-switches.js";
import * as T from "three";
import {expect,it} from "vitest";
import {RoomView} from "../src/room-view.js";
import {TerrainMesh} from "../src/visibility.js";
import {weathered} from "../src/weathering.js";
import {newRecipe} from "../src/voxel/recipe.js";

it("skips shore calculations only below both blend thresholds, preserving depth unwrap and paint",()=>{
  for(const grid of [false,true]){
    const material=weathered(new T.MeshLambertMaterial(),grid);
    const shader={...T.ShaderLib.lambert,uniforms:{}};
    material.onBeforeCompile(shader as never,{getContext:()=>({})} as never);
    const source=shader.fragmentShader;
    const guard=source.indexOf("if(depth+fleck>-.64)");
    expect(guard).toBeGreaterThan(source.indexOf("depth-=forgeTurns"));
    const end=source.indexOf("if(hasPaint)",guard);
    const branch=source.slice(guard,end);
    expect(branch).toContain("float lap=sin(");
    expect(branch).toContain("smoothstep(-.64,-.4,depth+fleck)");
    expect(branch).toMatch(/smoothstep\(-.64,-.17,depth\+fleck\)\*laid\);\s*}\s*}\s*$/);
    expect(branch).not.toMatch(/texture|dFdx|dFdy/);
  }
});

it("hides whole terrain behind an opaque wall for both eyes, restoring for shadows, openings and edits",async()=>{
  const {Blockout,groundMaterial}=await import("../src/blockout.js");
  const {footprint,studio,layout}=await import("../src/voxel/studio.js");
  const scene=new T.Scene(),model=new T.Group(),b=new Blockout(scene,model,groundMaterial());
  scene.add(model);
  const build=(open:boolean)=>{
    const block={...footprint("room",[0,0,0],[6,0,5],500,3000,200,"gray"),roof:true};
    if(open)block.openings=[{wall:"+X",offset:0,width:1800,sill:500,height:1700},{wall:"-X",offset:0,width:1800,sill:500,height:1700}];
    b.apply(layout({...studio(),blocks:[block]}));
    scene.updateMatrixWorld();
  };
  const eyes=[-1,1].map(side=>{
    const c=new T.PerspectiveCamera(90,1,.05,200);
    c.position.set(10,1.5+side*.032,2.5);c.lookAt(0,1.5,2.5);c.updateMatrixWorld();
    return c;
  });
  const camera=new T.ArrayCamera(eyes),room=new RoomView();
  const g=new T.BoxGeometry(1,1,1).translate(-6,1.5,2.5);g.computeBoundingBox();
  const land=new TerrainMesh(g);model.add(land);
  const recipe=newRecipe(7);
  const renderer={shadowMap:{render(){expect(land.visible).toBe(true);}}} as T.WebGLRenderer;
  const show=(settling=false)=>{
    for(let i=0;i<12;i++)room.begin(renderer,scene,model,camera,b,settling?undefined:recipe);
    const result=land.visible;
    renderer.shadowMap.render([],scene,camera);
    return result;
  };
  build(false);
  expect(show()).toBe(false);
  expect(show(true)).toBe(true);
  // The same geometry may be reused as the bounding box changes.
  g.translate(0,0,14);expect(show()).toBe(true);
  g.translate(0,0,-14);expect(show()).toBe(false);
  build(true);expect(show()).toBe(true);
  build(false);expect(show()).toBe(false);
  for(const eye of eyes){eye.position.z+=8;eye.updateMatrixWorld();}
  expect(show()).toBe(true);
});

it("checks the yard against both wall depth buffers in X10",async()=>{
  const {checked}=await import("../src/library.js");
  const recipe=checked(await (await import("../place-levels.js")).levelRecipe("guard"));
  const {scene,model,b}=await (await import("../bake-place-scene.js")).placeScene(recipe);
  const {chunkField,parseKey}=await import("../src/voxel/field.js");
  const {meshChunk}=await import("../src/voxel/mc.js");
  const {raster}=await import("./room-raster.js");
  const {x10}=await import("../src/x10-spots.js");
  const {x,y,z}=x10.find(s=>s.id==="yard")!,head=new T.Vector3(x,y+1.6,z);
  const eyes=[-1,1].map(side=>{
    const eye=new T.PerspectiveCamera(90,640/900,.05,500);
    eye.position.set(side*.032,0,0).add(head);eye.updateMatrixWorld();return eye;
  });
  const camera=new T.ArrayCamera(eyes),room=new RoomView();
  const tiles:TerrainMesh[]=[];
  for(let i=-2;i<=1;i++)for(let j=-1;j<=0;j++)for(let k=-8;k<=0;k++){
    const mesh=meshChunk(chunkField(recipe,parseKey([i,j,k].join(","))),recipe.grid.cellMm,true);
    if(!mesh.indices.length)continue;
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.BufferAttribute(mesh.positions,3));
    g.setIndex(new T.BufferAttribute(mesh.indices,1));g.computeBoundingBox();
    const tile=new TerrainMesh(g);tiles.push(tile);model.add(tile);
  }
  b.viewer(head);scene.updateMatrixWorld();
  const renderer={shadowMap:{render(){}},localClippingEnabled:true} as T.WebGLRenderer;
  const show=()=>{
    for(let i=0;i<100;i++)room.begin(renderer,scene,model,camera,b,recipe);
    const shown=tiles.filter(m=>m.visible);
    room.end();return shown;
  };
  const before=show();
  renderer.localClippingEnabled=false;
  const after=show(),missing=before.filter(m=>!after.includes(m));
  console.log("Yard terrain sample",before.length,after.length,missing.reduce((n,m)=>n+m.geometry.index!.count/3,0));
  expect(missing.length).toBeGreaterThan(0);
  const {boxes,near,cap}=b.roomBatches!;
  for(const eye of eyes){
    const r=raster(eye,true);
    for(const tile of missing){
      const mesh=new T.InstancedMesh(tile.geometry,tile.material,1);
      r.draw(mesh,0);
    }
    expect(r.owners.some(v=>v<0)).toBe(true);
    for(const wall of [boxes,near.mesh,cap])r.draw(wall,1);
    expect(r.owners.some(v=>v<0)).toBe(false);
  }
});
