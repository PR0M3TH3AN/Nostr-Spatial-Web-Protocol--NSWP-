import {expect,it,vi} from "vitest";
import * as T from "three";
import "../place-switches.js";
import {guardScene} from "../bake-place-scene.js";
import {shaderFunction} from "./run-glsl.js";
vi.hoisted(()=>{vi.stubGlobal("__waterMirror",true);vi.stubGlobal("__questTour",true);});
import {BankCamera} from "../src/mirror-capture.js";
import {waterMirrorLight,waterMirrorPars} from "../src/mirror-light.js";

const edge=new T.Vector3(7.55,-2.22,-25.5);
async function flooded(){
  const {b,model,studio}=await guardScene();
  model.updateMatrixWorld();
  Object.defineProperty(b.water,"visible",{value:true});
  b.water.lamps.frame(b,edge,.3);
  const bank={x:edge.x,z:edge.z,y:studio.sea!/1000+.09,radius:12,surface:{id:-2,river:false,x:edge.x,z:edge.z,radius:12}};
  const camera=new BankCamera(),target=new T.WebGLRenderTarget(8,8);
  function capture(pair:boolean){
    const eye=new T.PerspectiveCamera(95,1,.02,100);
    eye.position.copy(edge);eye.position.y=2*(bank.y-.09)-edge.y;
    eye.rotation.y=Math.PI/2;eye.updateMatrixWorld();
    let copies:T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>[]=[];
    const render=vi.fn((scene:T.Scene)=>{copies=scene.children.slice() as typeof copies;});
    const renderer={autoClear:true,autoClearColor:true,autoClearDepth:true,xr:{},shadowMap:{},
      getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
      getClearColor(){},getClearAlpha(){},setClearColor(){},info:{render:{},autoReset:true},render};
    camera.plane(renderer as unknown as T.WebGLRenderer,target,pair?[eye,eye.clone()]:[eye],bank,b,model,[],false);
    expect(render).toHaveBeenCalledOnce();
    const wall=copies.find(m=>m.geometry.hasAttribute("finishKind"))!;
    return {wall,copies};
  }
  return {b,capture,bank};
}

it("the flooded guard room shares its finished walls and lamp light in both eyes",async()=>{
  const {b,capture}=await flooded(),u=b.coatings.shade.rooms.uniforms;
  u.fgPlaceOn.value=true;
  const {wall,copies}=capture(true),m=wall.material;
  expect(m.uniforms.fgPlaceWalls).toBe(u.fgPlaceWalls);
  expect(m.vertexShader).toContain("fgSharePlane(");
  expect(m.fragmentShader).toContain("fgPlaceRead(");
  expect(m.fragmentShader).toContain("fgRoomFill(");
  expect(m.vertexShader).toContain("finishKind");
  expect((wall.geometry.attributes.finishKind as T.InstancedBufferAttribute).meshPerAttribute).toBe(2);
  expect(copies.some(o=>o.material.vertexShader.includes("fgSharePiece(")&&o.material.uniforms.mirrorGlow)).toBe(true);
  b.water.lamps.frame(b,new T.Vector3(100,10,100),.3);
  const outside=capture(true);
  expect(outside.wall.material.uniforms.fgPlaceWalls).toBeUndefined();
  expect(outside.copies).toHaveLength(copies.length);
});

it("live light reaches the same wall without a finished sheet",async()=>{
  const {b,capture}=await flooded();
  b.coatings.shade.rooms.uniforms.fgPlaceOn.value=false;
  const {wall}=capture(false);
  expect(wall.material.uniforms.mirrorPoints).toBeDefined();
  expect(wall.material.fragmentShader).toContain("fgRoomLamp(");
  expect(wall.material.fragmentShader).toContain("fgRoomFill(");
});

it("the edge is under the roof even with all the lamps removed, and leaving clears it",async()=>{
  const {b,bank}=await flooded();
  const lamps=b.water.lamps;
  b.roomFixtures.length=0;
  lamps.frame(b,edge,.3);
  const roof=lamps.uniforms.waterRoof.value;
  expect(roof.x).toBeLessThanOrEqual(bank.y-.09);
  expect(roof.y).toBeGreaterThan(bank.y-.09);
  lamps.frame(b,new T.Vector3(100,10,100),.3);
  expect(roof.y).toBeLessThan(roof.x);
});

it("a miss and a half covered edge use room light, a hit keeps the full orange, outside keeps its old share",()=>{
  const above=shaderFunction(waterMirrorPars,"mirrorAbove"),mix=shaderFunction(waterMirrorPars,"mirrorOver");
  const pink=[1,.2,.8],room=[.4,.2,.1],orange=[1,.4,0,1];
  expect(above(pink,room,1)).toEqual([.2,.1,.05]);
  expect(above(pink,room,0)).toEqual(pink);
  expect(mix(room,orange,1,1)).toEqual(orange.slice(0,3));
  expect(mix(room,[.5,.2,0,.5],1,1)).toEqual([.7,.2+.1,.05]);
  expect(mix(pink,orange,1,0)).toEqual([.86,.86*.4,0]);
  expect(waterMirrorLight.indexOf("mirrorAbove(")).toBeLessThan(waterMirrorLight.indexOf("if(mirror>"));
  expect(waterMirrorLight).toContain("mirrorOver(");
});

it("tracks a live bulb and clears the indoor fallback when the same map switches to rolling water",async()=>{
  const {b,capture}=await flooded();
  const lamp=b.roomLamps[0]!;
  lamp.visible=true;
  lamp.intensity=3*Math.PI;
  lamp.distance=6;
  lamp.color.setRGB(1,.4,.1);
  const u=capture(true).wall.material.uniforms;
  expect(u.mirrorPoints.value.elements.slice(0,4)).toEqual([...lamp.position.toArray(),3]);
  expect(u.mirrorColors.value.elements.slice(0,4)).toEqual([1,.4,.1,6]);
  lamp.visible=false;
  capture(true);
  expect(u.mirrorPoints.value.elements[3]).toBe(0);
  Object.defineProperty(b.water,"rollingLevel",{value:b.state.sea!/1000});
  b.water.lamps.frame(b,edge,.3);
  const roof=b.water.lamps.uniforms.waterRoof.value;
  expect(roof.y).toBeLessThan(roof.x);
  expect(waterMirrorLight).toContain("mirrorAbove(sky,vec3(.097,.088,.078)+lampLit,roof)");
});
