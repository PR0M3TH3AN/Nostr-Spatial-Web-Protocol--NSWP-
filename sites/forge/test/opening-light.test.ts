import {expect,it} from "vitest";
import * as T from "three";
import {gateOpening,OpeningLight,openingPatch} from "../src/opening-light.js";
import {site} from "../src/fx-data.js";
import type {Blockout} from "../src/blockout.js";

function setup() {
  const gate=new T.Group(), root=new T.Group();
  const door={...site("Gate"),x:0,y:1000,z:0,w:1800,h:2000,yaw:0,track:{dx:2000}};
  gate.position.set(0,1,0);
  const roomSun=new T.DirectionalLight(0xffffff,2);
  roomSun.position.set(0,1,1);
  const place={ready:true,hasOutsideLight:false,finishedAt:(p:T.Vector3)=>p.z<0};
  const b={
    state:{blocks:[]},
    roomGeometry:{parts:[{floor:true,index:0,box:new T.Box3(new T.Vector3(-2,-.3,-3),new T.Vector3(2,0,3))}],
      plans:[{matrix:new T.Matrix4(),inverse:new T.Matrix4()}]},
    roomSun,roomFill:new T.HemisphereLight(),
    roomFixtures:[{power:10,range:5500,color:0xff9900}],
    roomPoints:[{position:new T.Vector3(0,1.5,-1.8),visible:true}],
    roomLamps:[],obstructed:()=>false,
    coatings:{shade:{rooms:{place,uniforms:{fgRoomOn:{value:true},fgRoomFade:{value:1}}}}},
  } as unknown as Blockout;
  const a=gateOpening(door as ReturnType<typeof site>,gate);
  const finish=()=>{
    const gen=openingPatch(b,a);
    let step=gen.next();
    while(!step.done)step=gen.next();
    return step.value;
  };
  return {b,gate,root,door,finish};
}
it("routes lamp light outside and skylight and sun inside, with no patch through a solid wall",()=>{
  const {b,finish}=setup();
  const g=finish()!;
  const p=g.getAttribute("position"),r=g.getAttribute("aperture"),l=g.getAttribute("light");
  const channels=new Set<number>();
  for(let i=0;i<p.count;i++)if(l.getX(i)>0){
    expect(p.getY(i)).toBe(0);
    expect(p.getZ(i)>0).toBe(r.getZ(i)===0);
    channels.add(r.getZ(i));
  }
  expect(channels).toEqual(new Set([0,1,2]));
  b.obstructed=()=>true;
  expect(finish()).toBeUndefined();
});
it("hides the patch when shut, moves the aperture with the gate and reuses geometry",()=>{
  const {b,gate,root,door}=setup(),lights=new OpeningLight(root);
  const eye=new T.Vector3(0,1.6,2);
  const frame=()=>lights.frame(b,[door as ReturnType<typeof site>],new Map([[0,gate]]),eye);
  for(let i=0;i<100;i++)frame();
  const mesh=root.children[0] as T.Mesh<T.BufferGeometry,T.ShaderMaterial>;
  expect(mesh.visible).toBe(false);
  const g=mesh.geometry;
  gate.position.x=1;
  frame();
  expect(mesh.visible).toBe(true);
  expect(mesh.material.uniforms.shift.value.x).toBe(1);
  gate.position.x=0;
  frame();
  expect(mesh.visible).toBe(false);
  expect(mesh.geometry===g).toBe(true);
  lights.clear();
  expect(root.children).toHaveLength(0);
});
