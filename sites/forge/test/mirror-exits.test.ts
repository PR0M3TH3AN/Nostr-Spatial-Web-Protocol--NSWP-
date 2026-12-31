import "../place-switches.js";
import * as T from "three";
import { expect, it } from "vitest";
import { MirrorGround } from "../src/mirror-ground.js";
import { mirrorLimit } from "../src/mirror-exits.js";
import type {Cell,Hole} from "../src/room-view.js";

const point=(x:number,y:number,z:number)=>new T.Vector3(x,y,z);
const box=(x:number,z:number)=>new T.Box3(point(-x,-1,z-1),point(x,3,z));
const eye=(x:number)=>{
  const camera=new T.PerspectiveCamera();
  camera.position.set(x,-1,0);
  camera.updateMatrixWorld();
  return camera;
};
const door:Hole={axis:"z",far:true,min:point(-.01,0,1),max:point(.01,2,1)};
const home:Cell={block:0,box:box(2,1),floor:-1,holes:[door]};

it("falls back if even one reflected eye can see through the next opening",()=>{
  // A ray from the left eye passes through (0, .25, 1) to (.1, 1.5, 2).
  const exit:Hole={axis:"z",far:true,min:point(.09,1.4,2),max:point(.11,1.6,2)};
  const hall:Cell={block:1,box:box(2,2),floor:-1,holes:[exit]};
  const rooms={behind:()=>hall},left=eye(-.1),right=eye(.1);
  const blocked=mirrorLimit(rooms,home,[door],[right],0)!;
  expect(blocked).toBeDefined();
  expect(blocked.allows(new T.Box3(point(-.2,1,1.9),point(0,1.7,2)))).toBe(true);
  expect(blocked.allows(new T.Box3(point(-.5,2,3),point(.5,5,4)))).toBe(false);
  expect(mirrorLimit(rooms,home,[door],[right,left],0)).toBeUndefined();
  expect(mirrorLimit({behind:()=>null},home,[door],[right],0)).toBeUndefined();
  hall.holes=[];
  expect(mirrorLimit(rooms,home,[door],[right,left],0)).toBeDefined();
});

it("keeps terrain crossing the room and rechecks an edited tile",()=>{
  const limit=mirrorLimit({behind:()=>null},{...home,holes:[]},[],[eye(0)],0)!;
  const mirror=new MirrorGround();
  function count(crossing:boolean){
    const g=new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([
      4,1,0, 5,1,0, 5,2,0, -4,1,0, -5,1,0, -5,2,0
    ],3));
    g.setAttribute("normal",new T.Float32BufferAttribute(new Float32Array(18),3));
    g.setIndex([0,1,crossing?5:2,3,4,5]);g.userData.fullCount=6;g.computeBoundingBox();
    const [mesh]=mirror.collect([new T.Mesh(g)],point(0,0,0),-.001);
    mirror.trim(()=>true,()=>true,limit);
    const n=mesh.geometry.drawRange.count;
    mirror.trim();
    return n;
  }
  expect(count(false)).toBe(0);
  expect(count(true)).toBe(6);
  mirror.dispose();
});
