import {it,expect} from "vitest";
import * as T from "three";
import {Blockout,groundMaterial} from "../src/blockout.js";
import {RoomView} from "../src/room-view.js";
import {TerrainMesh} from "../src/visibility.js";
import {footprint,layout,studio} from "../src/voxel/studio.js";

function stage(turned=false){
  const scene=new T.Scene(),model=new T.Group(),b=new Blockout(scene,model,groundMaterial());
  scene.add(model);
  const window={wall:"+Z" as const,offset:0,width:1600,sill:1200,height:500};
  const house={...footprint("room",[0,0,0],[5,0,4],500,2800,300,"gray"),door:"-X" as const,roof:true,openings:[window],
    ...(turned?{frame:{angle:3000,x:2500,z:2000}}:{})};
  b.apply(layout({...studio(),blocks:[house]}));
  const frame=b.roomGeometry.plans[0]!.matrix;
  const tile=(x:number,z:number)=>{
    const g=new T.BoxGeometry(.1,.1,.1).translate(x,1.55,z).applyMatrix4(frame);
    g.computeBoundingBox();
    const m=new TerrainMesh(g,new T.MeshLambertMaterial());
    model.add(m);
    return m;
  };
  const far=tile(12,11),inner=tile(3.29,3.74);
  model.updateMatrixWorld();
  const room=new RoomView(),renderer={shadowMap:{render(){}}} as unknown as T.WebGLRenderer;
  function draw(z=2.55,other=z+.063,near=.05){
    const camera=new T.ArrayCamera([z,other].map(offset=>{
      const eye=new T.PerspectiveCamera(90,1260/1320,near,75);
      eye.position.set(1.9,1.6,offset).applyMatrix4(frame);
      eye.lookAt(new T.Vector3(4.2,1.6,offset-.15).applyMatrix4(frame));eye.updateMatrixWorld();
      return eye;
    }));
    room.begin(renderer,scene,model,camera,b);
    const visible=far.visible;
    expect(inner.visible).toBe(true);
    renderer.shadowMap.render([],scene,camera);
    expect(far.visible).toBe(true);
    room.end();
    return visible;
  }
  return {draw,room};
}

it("keeps land at the window but drops distant patches when only the inner reveal is in view",()=>{
  const {draw,room}=stage();
  expect(draw()).toBe(true); // first use still warms the geometry
  expect(room.stats.openings).toBe(1);
  expect(draw()).toBe(false);
  // Only the second eye reaches the padded exit.
  expect(draw(2.68,2.68)).toBe(false);
  expect(draw(2.68,2.743)).toBe(true);
  expect(draw()).toBe(false);
  room.enabled=false;
  expect(draw()).toBe(true);
});

it("doesn't hide land past a clipped wall or an opening in a rotated room",()=>{
  const {draw,room}=stage();
  draw();
  expect(draw()).toBe(false);
  expect(draw(2.55,2.613,1.35)).toBe(true);
  room.outerTerrain=false;
  expect(draw()).toBe(true);
  const turned=stage(true);
  turned.draw(2.91);
  expect(turned.draw(2.91)).toBe(true);
  expect(turned.room.stats.room).toBe(0);
});
