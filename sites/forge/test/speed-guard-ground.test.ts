import { expect, it } from "vitest";
import * as T from "three";
import { behindGuardCorner, behindGuardWall, guardGround } from "../src/guard-ground.js";
import { TerrainMesh } from "../src/visibility.js";

const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const north=new T.Box3(point(2.5,0,4),point(7.5,2.8,4.3));
const east=new T.Box3(point(7.2,0,4.3),point(7.5,2.8,7.7));

it("has a solid wall across the rays to every skipped box, including every corner",()=>{
  let seed=1847,hidden=0;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  const walls=[north,east].map(w=>w.clone().expandByScalar(-.04));
  for(let i=0;i<512;i++){
    const eye=point(3.15+3.7*random(),.35+2.1*random(),4.65+2.7*random());
    const center=point(-12+32*random(),-3+6*random(),-12+32*random());
    if(i%4===0)center.set(5,0,-20);
    if(i%4===1)center.set(30,0,6);
    const box=new T.Box3().setFromCenterAndSize(center,point(random()*9,random()*6,random()*9));
    if(!behindGuardWall(eye,box))continue;
    hidden++;
    const rays=Array.from({length:8},(_,j)=>{
      const end=point(j&1?box.max.x:box.min.x,j&2?box.max.y:box.min.y,j&4?box.max.z:box.min.z);
      return {distance:eye.distanceTo(end),ray:new T.Ray(eye,end.sub(eye).normalize())};
    });
    expect(walls.some(w=>rays.every(({distance,ray})=>{
      const hit=ray.intersectBox(w,new T.Vector3());
      return hit && eye.distanceTo(hit)<distance;
    }))).toBe(true);
  }
  expect(hidden).toBeGreaterThan(100);
  const eye=point(5,1.6,6);
  for (const center of [point(5,1.6,20),point(-20,1.6,6),point(5,1.6,4.3),point(5,22,0)])
    expect(behindGuardWall(eye,new T.Box3().setFromCenterAndSize(center,point(1,1,1)))).toBe(false);
});

it("keeps shadow passes, the second eye at a corner, cutaways, missing walls and near clipping",()=>{
  const group=new T.Group(), mesh=new TerrainMesh();
  group.add(mesh);
  mesh.geometry.boundingBox=new T.Box3(point(4,0,-10),point(6,1,-8));
  const eyes=[0,1].map(i=>{
    const eye=new T.PerspectiveCamera(90,1,.05,80);
    eye.position.set(5+i*.06,1.6,6);
    eye.updateMatrixWorld();
    return eye;
  });
  const b={roomGeometry:{parts:[{index:0,box:north}],plans:[{matrix:new T.Matrix4()}]},solidRoomWalls:true,state:{}};
  const camera=new T.ArrayCamera(eyes), renderer={xr:{enabled:true,isPresenting:true,getCamera:()=>camera}};
  const view=new T.FrustumArray().setFromArrayCamera(camera);
  guardGround(group,b as never,renderer as never);
  expect(mesh.intersectsFrustum(view)).toBe(true);
  b.roomGeometry.parts.push({index:0,box:east});
  guardGround(group,b as never,renderer as never);
  expect(mesh.intersectsFrustum(view)).toBe(false);
  expect(mesh.intersectsFrustum(view.getFrustum(0)!)).toBe(true);
  b.solidRoomWalls=false;
  expect(mesh.intersectsFrustum(view)).toBe(true);
  b.solidRoomWalls=true;
  const right=eyes[1]!;
  right.near=.5;right.updateProjectionMatrix();
  expect(mesh.intersectsFrustum(view.setFromArrayCamera(camera))).toBe(true);
  right.near=.05;right.updateProjectionMatrix();
  right.position.x=6.851;right.updateMatrixWorld();
  expect(mesh.intersectsFrustum(view.setFromArrayCamera(camera))).toBe(true);
  right.position.x=5.06;right.updateMatrixWorld();
  expect(mesh.intersectsFrustum(view.setFromArrayCamera(camera))).toBe(false);
  // At a corner the left eye alone would reject this box. The right
  // eye projects just beyond the verified strip of wall.
  mesh.geometry.boundingBox.set(point(23,1,-8.1),point(23.3,1.1,-8));
  for(const e of eyes){e.fov=120;e.updateProjectionMatrix();}
  expect(behindGuardWall(eyes[0]!.position,mesh.geometry.boundingBox)).toBe(true);
  expect(behindGuardWall(right.position,mesh.geometry.boundingBox)).toBe(false);
  expect(mesh.intersectsFrustum(view.setFromArrayCamera(camera))).toBe(true);
  mesh.geometry.boundingBox.set(point(4,0,-10),point(6,1,-8));
  b.state={};
  expect(mesh.intersectsFrustum(view)).toBe(true);
});

const floor=new T.Box3(point(2.5,-.3,4),point(7.5,0,8));
const roof=new T.Box3(point(2.5,2.8,4),point(7.5,2.98,8));

it("keeps both open sides clear and requires a solid hit before the terrain across the corner",()=>{
  let seed=799, saved=0;
  const random=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let i=0;i<2048;i++){
    const eye=point(3.15+3.7*random(),.35+2.1*random(),4.65+2.7*random());
    const box=new T.Box3().setFromCenterAndSize(point(40*random()-15,14*random()-6,40*random()-14),
      point(8*random(),8*random(),8*random()));
    if(!behindGuardCorner(eye,box))continue;
    if(!behindGuardWall(eye,box))saved++;
    // Corners, edge midpoints, face centers, center and a random interior ray.
    for(let j=0;j<28;j++){
      const end=box.min.clone().lerp(box.max,random());
      if(j<27)for(let k=0;k<3;k++){
        const t=Math.floor(j/3**k)%3*.5;
        end.setComponent(k,box.min.getComponent(k)*(1-t)+box.max.getComponent(k)*t);
      }
      const ray=new T.Ray(eye,end.clone().sub(eye).normalize());
      if(![north,east,floor,roof].some(w=>{
        const hit=ray.intersectBox(w,new T.Vector3());
        return hit && eye.distanceToSquared(hit)<eye.distanceToSquared(end);
      }))throw Error("Uncovered path to terrain at "+i+"/"+j);
    }
  }
  expect(saved).toBeGreaterThan(200);
  for(const end of [point(-20,1,5),point(5,1,20),point(5,1,6)])
    expect(behindGuardCorner(point(5,1.6,6),new T.Box3(end,end))).toBe(false);
});

it("skips a tall exterior chunk only while the complete roof still stands",()=>{
  const group=new T.Group(), mesh=new TerrainMesh();
  const cap=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),1);
  const slab=new T.Matrix4().makeScale(5,.18,4).setPosition(5,2.89,6);
  cap.setMatrixAt(0,slab);
  group.add(mesh,cap);
  mesh.geometry.boundingBox=new T.Box3(point(8,0,-8),point(16,8,0));
  const eyes=[0,1].map(i=>{
    const eye=new T.PerspectiveCamera(90,1,.05,80);
    eye.position.set(4.4+i*.06,1.6,7.2);
    eye.lookAt(12,4,-4);
    eye.updateMatrixWorld();
    expect(behindGuardWall(eye.position,mesh.geometry.boundingBox!)).toBe(false);
    return eye;
  });
  const camera=new T.ArrayCamera(eyes), renderer={xr:{enabled:true,isPresenting:true,getCamera:()=>camera}};
  const view=new T.FrustumArray().setFromArrayCamera(camera);
  const parts=[north,east,floor].map(box=>({index:0,box,radius:0,floor:box===floor}));
  const b={roomGeometry:{parts,plans:[{matrix:new T.Matrix4()}]},solidRoomWalls:true,state:{},roofs:{cap}};
  expect(mesh.intersectsFrustum(view)).toBe(true);
  guardGround(group,b as never,renderer as never);
  expect(mesh.intersectsFrustum(view)).toBe(false);
  cap.visible=false;
  expect(mesh.intersectsFrustum(view)).toBe(true);
  cap.visible=true;
  cap.instanceMatrix.needsUpdate=true;
  expect(mesh.intersectsFrustum(view)).toBe(true);
});
