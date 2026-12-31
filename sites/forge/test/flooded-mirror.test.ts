import "../place-switches.js";
import * as T from "three";
import { expect, it } from "vitest";
import { RoomView } from "../src/room-view.js";
import { MirrorGround } from "../src/mirror-ground.js";
import { mirrorEye } from "../src/mirror-plane.js";
import { BankCamera } from "../src/mirror-capture.js";
import { ViewInstances } from "../src/visibility.js";
import { x10 } from "../src/x10-spots.js";

it("keeps both eyes' open paths through the flooded room, even just through the door",async()=>{
  const {scene,model,b,studio}=await (await import("../bake-place-scene.js")).guardScene();
  const spot=x10.find(s=>s.id==="flooded")!,level=studio.sea!/1000;
  const head=new T.Vector3(spot.x,spot.y+1.6,spot.z);
  scene.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,head,.3);
  const room=new RoomView(), eyes=[-.032,.032].map(dx=>{
    const eye=new T.PerspectiveCamera(90,1,.05,500);
    eye.position.copy(head);eye.position.x+=dx;
    eye.updateMatrixWorld();
    return eye;
  });
  const camera=new T.ArrayCamera(eyes);
  room.begin({xr:{isPresenting:true,getCamera:()=>camera}} as T.WebGLRenderer,scene,model,camera,b);
  room.end();
  const pair=eyes.map(eye=>{
    const c=new T.PerspectiveCamera();
    mirrorEye(eye,c,new T.Matrix4(),level,1.2);
    return c;
  });
  const keep=room.floodedLand(pair,b,level)!;
  const at=(x:number,y:number,z:number)=>new T.Box3().setFromCenterAndSize(new T.Vector3(x,y,z),new T.Vector3(.02,.02,.02));
  expect(keep(at(7,5,-26))).toBe(false); // crosses the water, hidden by the roof
  expect(keep(at(6.7,-1,-23.8))).toBe(true); // through the open +Z wall
  expect(keep(at(6,-2,-26))).toBe(true);
  const {plans,parts}=b.roomGeometry;
  const walls=parts.filter(p=>!p.sliding&&!p.ramp&&!p.stringer&&!p.optional&&!p.detail)
    .map(p=>p.box.clone().applyMatrix4(plans[p.index].matrix));
  const ray=new T.Ray(),hit=new T.Vector3(),point=new T.Vector3();
  let open=0;
  for(const eye of pair){
    ray.origin.setFromMatrixPosition(eye.matrixWorld);
    for(let i=0;i<33;i++)for(let j=0;j<33;j++){
      point.set(5.31+i*.105,level,-27.69+j*.105);
      ray.direction.copy(point).sub(ray.origin).normalize();
      const target=point.clone().addScaledVector(ray.direction,2);
      if(walls.some(w=>ray.intersectBox(w,hit)&&hit.y>=level&&hit.distanceToSquared(ray.origin)<target.distanceToSquared(ray.origin)))continue;
      open++;
      expect(keep(at(target.x,target.y,target.z))).toBe(true);
    }
  }
  expect(open).toBeGreaterThan(0);
  const front=pair.map(c=>new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse)));
  const outside=at(6.7,-1,-23.8);
  expect(room.floodedLand(pair,b,level,front)!(outside)).toBe(false);
  const right=eyes[1].clone();
  right.lookAt(6.7,2*level+1,-23.8);
  right.updateMatrixWorld();
  const rear=new T.PerspectiveCamera();
  mirrorEye(right,rear,new T.Matrix4(),level,1.2);
  front[1].setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(rear.projectionMatrix,rear.matrixWorldInverse));
  expect(room.floodedLand([pair[0],rear],b,level,front)!(outside)).toBe(true);
  Object.defineProperty(b,"solidRoomWalls",{value:false});
  expect(room.floodedLand(pair,b,level)).toBeUndefined();
});

it("skips a tree batch only when every crown is hidden from the flooded mirror",async()=>{
  const {model,b,studio}=await (await import("../bake-place-scene.js")).guardScene();
  const level=studio.sea!/1000,head=new T.Vector3(8.18,-1.4,-24.87);
  model.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,head,.3);
  const eye=new T.PerspectiveCamera(90,1,.05,500);
  eye.position.copy(head);eye.position.y=2*level-head.y;eye.updateMatrixWorld();
  const trees=new ViewInstances(new T.BoxGeometry(.1,.1,.1),new T.MeshBasicMaterial(),2);
  trees.geometry.setAttribute("forgeFade",new T.InstancedBufferAttribute(new Float32Array(6),3));
  trees.setMatrixAt(0,new T.Matrix4().makeTranslation(4,level+1,-30));
  trees.setMatrixAt(1,new T.Matrix4().makeTranslation(12,level+1,-30));
  b.planting.batches.set("test",trees);
  const camera=new BankCamera(),target=new T.WebGLRenderTarget(8,8);
  const surface={id:-2,x:8,z:-24,radius:22,river:false},bank={...surface,y:level+.09,surface};
  let drawn=false;
  const renderer={autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{},shadowMap:{},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},
    render(s:T.Scene){drawn=s.children.some(m=>(m as T.Mesh).geometry.userData.of===trees.geometry);}};
  const capture=()=>{
    camera.plane(renderer as unknown as T.WebGLRenderer,target,[eye,eye],bank,b,model,[],true,undefined,undefined,
      ()=>box=>box.min.x<=8&&box.max.x>=8);
    return drawn;
  };
  expect.soft(capture()).toBe(false);
  trees.setMatrixAt(1,new T.Matrix4().makeTranslation(8,level+1,-30));
  expect(capture()).toBe(true);
  expect(trees.count).toBe(2);
  camera.dispose();target.dispose();
});

it("trims only the merged mirror range and restores the entire bank without rewriting an index",()=>{
  const mirror=new MirrorGround(), ground=[1,2,3].map(x=>{
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([x,0,1,x+.1,0,1,x,1,1],3));
    g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(9),3));
    g.setIndex([0,1,2]);g.userData.fullCount=3;g.computeBoundingBox();
    return new T.Mesh(g);
  });
  const [m]=mirror.collect(ground,new T.Vector3(),-1);
  const g=m.geometry, version=g.index!.version;
  mirror.trim(box=>box.min.x===2);
  expect(g.drawRange).toEqual({start:3,count:3});
  mirror.trim(()=>false);
  expect(g.drawRange.count).toBe(0);
  mirror.trim();
  expect(g.drawRange).toEqual({start:0,count:Infinity});
  expect(g.index!.version).toBe(version);
  expect(ground[0].geometry.drawRange.count).toBe(Infinity);
});

it("omits hidden interior tiles in one draw, retaining the index until either eye needs a change",()=>{
  const mirror=new MirrorGround();
  const tiles=[1,2,3,4].map(x=>{
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([x,0,1,x+.1,0,1,x,1,1],3));
    g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(9),3));
    g.setIndex(Array.from({length:12000},(_,i)=>i%3));g.userData.fullCount=12000;g.computeBoundingBox();
    return new T.Mesh(g);
  });
  const [m]=mirror.collect(tiles,new T.Vector3(),-1), source=m.geometry;
  const keep=(box:T.Box3)=>box.min.x===1||box.min.x===4;
  mirror.trim(keep);
  const cut=m.geometry;
  expect(cut.drawRange.count).toBe(24000);
  expect(cut.index!.array[12000]).toBe(9);
  expect(cut.attributes.position).toBe(source.attributes.position);
  mirror.trim();
  expect(m.geometry).toBe(source);
  mirror.trim(keep);
  expect(m.geometry).toBe(cut);
  mirror.trim(box=>box.min.x!==3);
  expect(m.geometry.drawRange.count).toBe(36000);
  expect(m.geometry.index!.array[12000]).toBe(3);
  mirror.trim();
  expect(source.index!.count).toBe(48000);
  expect(source.index!.version).toBe(0);
  mirror.dispose();
});
